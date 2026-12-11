// Resolve login URLs from published official department pages, without authentication.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {publicEntryUrl,directoryCoverage,isTimetableLoginLabel} from '../server/university-directory.mjs';
const target=new URL('../data/university-directory.json',import.meta.url),data=JSON.parse(await readFile(target,'utf8'));
const jobs=data.schools.flatMap(s=>s.endpoints.filter(e=>e.kind==='academic_office'&&e.verificationStatus==='official_navigation').map(e=>({school:s,office:e})));
const attempts=[];let cursor=0;
await Promise.all(Array.from({length:12},async()=>{while(cursor<jobs.length){
 const {school,office}=jobs[cursor++],checkedAt=new Date().toISOString();let url=office.url;
 try{
  const domain=new URL(url).hostname.match(/([a-z0-9-]+\.edu\.cn)$/i)?.[1];if(!domain)continue;
  let response;
  for(let hop=0;hop<4;hop++){
   response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(6000)});
   if(response.status<300||response.status>=400)break;
   const next=new URL(response.headers.get('location'),url);if(!['http:','https:'].includes(next.protocol)||(next.hostname!==domain&&!next.hostname.endsWith('.'+domain)))throw Error('external_redirect');url=next.href;
  }
  if(!response.ok)throw Error('http_'+response.status);
  const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>2000000)throw Error('page_too_large');
  const charset=response.headers.get('content-type')?.match(/charset=([^; ]+)/i)?.[1]||bytes.toString('ascii').match(/charset=["']?([a-z0-9-]+)/i)?.[1]||'utf-8';
  let html;try{html=new TextDecoder(charset).decode(bytes);}catch{html=bytes.toString('utf8');}
  if(!html.includes(school.name))throw Error('identity_not_confirmed');
  let found=0;
  for(const match of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
   const label=match[2].replace(/<[^>]+>/g,'').replace(/\s/g,'');
   if(!isTimetableLoginLabel(label))continue;
   const address=publicEntryUrl(new URL(match[1].replaceAll('&amp;','&'),url).href);if(!address)continue;
   const host=new URL(address).hostname;if(host!==domain&&!host.endsWith('.'+domain))continue;
   const id=createHash('sha256').update(school.code+'|login|'+address).digest('hex').slice(0,24);
   let entry=school.endpoints.find(e=>e.id===id);if(entry?.manualConfirmed)continue;
   if(!entry){entry={id,kind:'login',label:'教务系统',url:address,systemFamily:school.endpoints.find(e=>e.kind==='login'&&new URL(e.url).hostname===host)?.systemFamily||'unknown',sources:[],manualConfirmed:false,attemptable:true,tested:false};school.endpoints.push(entry);}
   entry.sources=entry.sources.filter(s=>s.url!==url);entry.sources.push({url,checkedAt,license:'public_official_navigation',anchor:label});
   Object.assign(entry,{label,verificationStatus:'official_navigation',verifiedAt:checkedAt,sourceCheckedAt:checkedAt,matchMethod:'official_department_navigation'});found++;
  }
  attempts.push({code:school.code,url,status:found?'official_login_links_found':'no_direct_login_link',links:found,checkedAt});
 }catch(e){attempts.push({code:school.code,url,status:'fetch_failed',reason:e.message,checkedAt});}
}}));
await writeFile(target,JSON.stringify(data,null,2)+'\n');
await writeFile(new URL('../data/university-login-verification.json',import.meta.url),JSON.stringify({attempts},null,2)+'\n');
console.log(JSON.stringify(directoryCoverage(data),null,2));
