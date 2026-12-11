import {readFile,writeFile} from 'node:fs/promises';
import {directoryCoverage,publicEntryUrl} from '../server/university-directory.mjs';
const target=new URL('../data/university-directory.json',import.meta.url),data=JSON.parse(await readFile(target,'utf8'));
const all=data.schools.flatMap(s=>s.endpoints);for(const e of all){e.reachability??='unchecked';e.reachableAt??=null;}
const jobs=all.filter(e=>process.argv.includes('--all')||e.verificationStatus==='official_navigation');
let cursor=0;
await Promise.all(Array.from({length:16},async()=>{while(cursor<jobs.length){
 const entry=jobs[cursor++];entry.reachabilityCheckedAt=new Date().toISOString();let url=entry.url;
 try{
  const root=new URL(url).hostname.match(/([a-z0-9-]+\.edu\.cn)$/i)?.[1];if(!root){entry.reachability='unchecked';continue;}
  let response;
  for(let i=0;i<4;i++){
   response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(6000)});await response.body?.cancel();
   if(response.status<300||response.status>=400)break;
   const next=publicEntryUrl(new URL(response.headers.get('location'),url).href);if(!next)throw Error('unsafe_redirect');
   const hostname=new URL(next).hostname;if(hostname!==root&&!hostname.endsWith('.'+root))throw Error('external_redirect');url=next;
  }
  entry.lastHttpStatus=response.status;entry.reachability=response.ok?'accessible':'unavailable';entry.reachableAt=response.ok?entry.reachabilityCheckedAt:null;
 }catch{entry.reachability='unavailable';entry.reachableAt=null;}
}}));
await writeFile(target,JSON.stringify(data,null,2)+'\n');console.log(JSON.stringify(directoryCoverage(data),null,2));
