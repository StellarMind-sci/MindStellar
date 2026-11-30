const snapshots=new WeakMap();
const normalize=value=>String(value??'').normalize('NFKC').replace(/\s/g,'').toLowerCase();
const camel=key=>key.replace(/_([a-z])/g,(_,letter)=>letter.toUpperCase());
function fromCloud(row){
 const {school_code,university_directory_entries=[],...fields}=row;
 return {code:school_code,...Object.fromEntries(Object.entries(fields).map(([key,value])=>[camel(key),value])),endpoints:university_directory_entries.map(entry=>Object.fromEntries(Object.entries(entry).map(([key,value])=>[camel(key),value])))};
}
function publicConfig(config){
 try{const url=new URL(config?.url);return url.protocol==='https:'&&!url.username&&!url.password&&url.pathname==='/'&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(config?.publishableKey||'');}catch{return false;}
}
function filterValue(value){return '"'+value.replaceAll('\\','\\\\').replaceAll('"','\\"')+'"';}
export async function searchUniversities(query='',{fetch:request=globalThis.fetch,config=globalThis.MindStellarAccountConfig,localApi=!globalThis.location||['localhost','127.0.0.1','[::1]'].includes(globalThis.location.hostname)}={}){
 if(typeof query!=='string'||query.length>100)throw Error('学校搜索条件无效');
 const q=query.normalize('NFKC').trim();
 if(publicConfig(config))try{
  const url=new URL('/rest/v1/university_directory',config.url);
  url.searchParams.set('select','*,university_directory_entries(*)');
  url.searchParams.set('limit','40');url.searchParams.set('order','school_code.asc');
  if(q){
   const pattern=filterValue('%'+q.replace(/[\\%_*]/g,'\\$&')+'%');
   url.searchParams.set('or',`(name.ilike.${pattern},province.ilike.${pattern},school_code.ilike.${pattern},aliases.cs.{${filterValue(q)}})`);
  }
  const response=await request(url.href,{headers:{apikey:config.publishableKey,Prefer:'count=exact'},credentials:'omit',signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Error();const rows=await response.json();if(!Array.isArray(rows)||rows.some(row=>typeof row.school_code!=='string'||!Array.isArray(row.university_directory_entries)))throw Error();
  const total=Number(response.headers.get('content-range')?.split('/')[1]);
  return {items:rows.map(fromCloud),total:Number.isFinite(total)?total:rows.length,source:'cloud'};
 }catch{/* Public snapshot remains usable when the cloud is unavailable. */}
 if(localApi)try{
  const response=await request('/api/universities?q='+encodeURIComponent(query),{signal:AbortSignal.timeout(3000)});if(!response.ok)throw Error();
  const data=await response.json();if(!Array.isArray(data.items))throw Error();return {...data,source:'local'};
 }catch{}
 if(!snapshots.has(request))snapshots.set(request,request('./assets/university-directory.json',{signal:AbortSignal.timeout(5000)}).then(response=>{if(!response.ok)throw Error();return response.json();}).catch(error=>{snapshots.delete(request);throw error;}));
 const data=await snapshots.get(request),needle=normalize(query);
 const items=data.schools.filter(s=>[s.name,s.code,s.province,...s.aliases].some(value=>normalize(value).includes(needle)));
 return {items:items.slice(0,40),total:items.length,source:'snapshot'};
}
