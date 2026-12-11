import {readFile,writeFile,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {normalizeSchoolName,publicEntryUrl,mergeDirectory,directoryCoverage} from '../server/university-directory.mjs';
const base=new URL('../data/university-sources/',import.meta.url);
export function matchDirectory(identities,sources,checkedAt){
 const schools=identities.map(s=>({...s,endpoints:[]}));const names=new Map();
 for(const s of schools)for(const n of [s.name,...s.aliases]){const k=normalizeSchoolName(n);names.set(k,[...(names.get(k)||[]),s]);}
 const pendingMatches=[];
 for(const source of sources)for(const entry of source.entries){
  if(entry.category==='common')continue;
  const candidates=names.get(normalizeSchoolName(entry.name))||[];
  if(candidates.length!==1){pendingMatches.push({name:entry.name,url:entry.url||entry.referenceUrl||'',sourceUrl:source.url,candidateCodes:candidates.map(s=>s.code),status:'pending_review'});continue;}
  const school=candidates[0];
  for(const raw of [entry.url,entry.referenceUrl].filter(Boolean)){
   const url=publicEntryUrl(raw);if(!url){pendingMatches.push({name:entry.name,url:raw,sourceUrl:source.url,candidateCodes:[school.code],status:'unsafe_or_nonpublic_url'});continue;}
   const id=createHash('sha256').update(school.code+'|login|'+url).digest('hex').slice(0,24);
   const evidence={url:source.url,checkedAt,license:source.license,upstreamId:entry.id};
   const existing=school.endpoints.find(e=>e.id===id);if(existing){existing.sources.push(evidence);continue;}
   school.endpoints.push({id,kind:'login',label:'教务系统',url,systemFamily:entry.profile||entry.type||'unknown',sources:[evidence],verificationStatus:'source_recorded',verifiedAt:null,sourceCheckedAt:checkedAt,manualConfirmed:false,attemptable:true,tested:false,matchMethod:'exact_normalized_name'});
  }
 }
 return {schemaVersion:1,identityDate:'2026-06-17',sourceCheckedAt:checkedAt,schools,pendingMatches};
}
async function main(){
 const read=name=>readFile(new URL(name,base),'utf8').then(JSON.parse);
 const manifest=await read('manifest.json');
 for(const f of manifest.files){const bytes=await readFile(new URL(f.name,base));if(createHash('sha256').update(bytes).digest('hex')!==f.sha256)throw Error('Source checksum mismatch: '+f.name);}
 const sources=[];
 for(const name of ['courseschedule-academic_school_directory.json','timetable-schools.json']){const content=await read(name);const meta=manifest.files.find(f=>f.name===name);sources.push({url:meta.url,license:meta.license,entries:Array.isArray(content)?content:content.entries});}
 const target=new URL('../data/university-directory.json',import.meta.url);
 let previous={schools:[]};try{previous=JSON.parse(await readFile(target,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 const data=mergeDirectory(previous,matchDirectory(await read('identities.json'),sources,manifest.retrievedAt));
 await writeFile(new URL('../data/university-directory.tmp',import.meta.url),JSON.stringify(data,null,2)+'\n');await rename(new URL('../data/university-directory.tmp',import.meta.url),target);
 const report={...directoryCoverage(data),sourceRows:sources.map(s=>({url:s.url,rows:s.entries.length})),meaning:{attemptable:'Public HTTP(S) address recorded by a source; no reachability or login guarantee.',tested:'Successful schedule extraction tested by this project, never inferred from upstream support.'}};
 await writeFile(new URL('../data/university-coverage.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}
if(process.argv[1]===fileURLToPath(import.meta.url))await main();

