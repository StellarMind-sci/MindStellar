let snapshot;
export async function searchUniversities(query,{fetch=globalThis.fetch}={}){
 try{const res=await fetch('/api/universities?q='+encodeURIComponent(query),{signal:AbortSignal.timeout(5000)});if(!res.ok)throw Error();const data=await res.json();if(!Array.isArray(data.items))throw Error();return data;}
 catch{
  snapshot??=fetch('./assets/university-directory.json').then(res=>{if(!res.ok)throw Error();return res.json();}).catch(error=>{snapshot=undefined;throw error;});
  const data=await snapshot,q=String(query).normalize('NFKC').replace(/\s/g,'').toLowerCase();
  const items=data.schools.filter(s=>[s.name,s.code,s.province,...s.aliases].some(v=>v.normalize('NFKC').replace(/\s/g,'').toLowerCase().includes(q)));
  return {items:items.slice(0,40),total:items.length};
 }
}
