import {readFile,writeFile} from 'node:fs/promises';
import {directoryCoverage} from '../server/university-directory.mjs';
const data=JSON.parse(await readFile(new URL('../data/university-directory.json',import.meta.url),'utf8'));
const notices=await Promise.all(['courseschedule-LICENSE','timetable-LICENSE','courseschedule-academic_school_directory_NOTICE.txt'].map(async name=>({name,text:await readFile(new URL('../data/university-sources/'+name,import.meta.url),'utf8')})));
const publicData={schemaVersion:data.schemaVersion,identityDate:data.identityDate,sourceCheckedAt:data.sourceCheckedAt,coverage:directoryCoverage(data),notices,schools:data.schools};
await writeFile(new URL('../assets/university-directory.json',import.meta.url),JSON.stringify(publicData)+'\n');
const previousReport=JSON.parse(await readFile(new URL('../data/university-coverage.json',import.meta.url),'utf8'));
await writeFile(new URL('../data/university-coverage.json',import.meta.url),JSON.stringify({...previousReport,...directoryCoverage(data)},null,2)+'\n');
if(process.argv.includes('--database')){
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw Error('Set server-side SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
 for(let offset=0;offset<data.schools.length;offset+=100){
  const result=await fetch(new URL('/rest/v1/rpc/import_university_directory',url),{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({payload:{schools:data.schools.slice(offset,offset+100)}}),signal:AbortSignal.timeout(30000)});
  if(!result.ok)throw Error('Directory database batch failed: HTTP '+result.status+' at '+offset);
 }
 console.log('Imported '+data.schools.length+' identities into database');
}
console.log(JSON.stringify(directoryCoverage(data)));
