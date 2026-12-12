// Discover actual official navigation links in batches; inferred hostnames are never published as facts.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {publicEntryUrl,directoryCoverage} from '../server/university-directory.mjs';
const target=new URL('../data/university-directory.json',import.meta.url);
const data=JSON.parse(await readFile(target,'utf8'));
const perProvince=Number(process.argv.find(a=>a.startsWith('--per-province='))?.split('=')[1]||8);
const counts=new Map(),jobs=[];
for(const school of data.schools){
 const host=school.endpoints.map(e=>new URL(e.url).hostname.match(/([a-z0-9-]+\.edu\.cn)$/i)?.[1]).find(Boolean);
 if(!host||(counts.get(school.province)||0)>=perProvince)continue;
 counts.set(school.province,(counts.get(school.province)||0)+1);jobs.push({school,host});
}
const attempts=[];
async function page(url,root){
 for(let i=0;i<4;i++){
  const response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(6000)});
  if(response.status>=300&&response.status<400){const next=new URL(response.headers.get('location'),url);if(next.hostname!==root&&!next.hostname.endsWith('.'+root))throw Error('external_redirect');url=next.href;continue;}
  if(!response.ok)throw Error('http_'+response.status);
  const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>2000000)throw Error('page_too_large');
  let encoding=response.headers.get('content-type')?.match(/charset=([^; ]+)/i)?.[1]||bytes.toString('ascii').match(/charset=["']?([a-z0-9-]+)/i)?.[1]||'utf-8';
  let html;try{html=new TextDecoder(encoding).decode(bytes);}catch{html=bytes.toString('utf8');}return {url,html};
 }throw Error('redirect_limit');
}
let cursor=0;
await Promise.all(Array.from({length:12},async()=>{while(cursor<jobs.length){
 const {school,host}=jobs[cursor++];const checkedAt=new Date().toISOString();
 try{
  const home=await page('https://www.'+host+'/',host);
  if(!home.html.includes(school.name)){attempts.push({code:school.code,url:home.url,status:'identity_not_confirmed',checkedAt});continue;}
  let found=0;
  for(const match of home.html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
   const label=match[2].replace(/<[^>]+>/g,'').replace(/\s/g,'');
   if(!/^(教务处|教务部|本科生院|本科生教育|本科教学|教学运行与质量管理处)$/.test(label))continue;
   const url=publicEntryUrl(new URL(match[1].replaceAll('&amp;','&'),home.url).href);if(!url)continue;
   const dest=new URL(url);if(dest.hostname!==host&&!dest.hostname.endsWith('.'+host))continue;
   const id=createHash('sha256').update(school.code+'|academic_office|'+url).digest('hex').slice(0,24);
   const endpoint={id,kind:'academic_office',label,url,systemFamily:'unknown',sources:[{url:home.url,checkedAt,license:'public_official_navigation',anchor:label}],sourceCheckedAt:checkedAt,verificationStatus:'official_navigation',verifiedAt:checkedAt,manualConfirmed:false,attemptable:false,tested:false,matchMethod:'official_homepage_navigation'};
   const existing=school.endpoints.findIndex(e=>e.id===id);if(existing<0)school.endpoints.push(endpoint);else if(!school.endpoints[existing].manualConfirmed)school.endpoints[existing]=endpoint;found++;
  }
  attempts.push({code:school.code,url:home.url,status:found?'official_links_found':'no_direct_office_link',links:found,checkedAt});
 }catch(e){attempts.push({code:school.code,url:'https://www.'+host+'/',status:'fetch_failed',reason:e.message,checkedAt});}
}}));
await writeFile(target,JSON.stringify(data,null,2)+'\n');
await writeFile(new URL('../data/university-office-discovery.json',import.meta.url),JSON.stringify({scope:'First '+perProvince+' schools with edu.cn source hosts per province; HTTPS public official navigation only',attempts},null,2)+'\n');
console.log(JSON.stringify(directoryCoverage(data),null,2));
