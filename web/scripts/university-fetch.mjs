import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../data/university-sources/',import.meta.url);
await mkdir(root,{recursive:true});
const source='https://www.moe.gov.cn/jyb_xxgk/s5743/s5744/202606/t20260618_1441074.html';
const manifest={retrievedAt:new Date().toISOString(),files:[]};
async function save(name,url,bytes,extra={}) {await writeFile(new URL(name,root),bytes);manifest.files.push({name,url,sha256:createHash('sha256').update(bytes).digest('hex'),...extra});}
async function get(url){const r=await fetch(url,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error(`${r.status}: ${url}`);return Buffer.from(await r.arrayBuffer());}
const html=await get(source);await save('moe.html',source,html);
const links=[...new Set([...html.toString().matchAll(/(?:href|oldsrc)="([^"<>]+\.xls)"/g)].map(m=>new URL(m[1],source).href))];
if(links.length!==2)throw Error('Expected two MOE workbooks; review source before importing');
for(let i=0;i<links.length;i++)await save(i?'adult.xls':'regular.xls',links[i],await get(links[i]));
for(const [repo,prefix,paths] of [
 ['cakeni/CourseSchedule','courseschedule',['app/src/main/assets/academic_school_directory.json','app/src/main/assets/academic_school_directory_NOTICE.txt','LICENSE']],
 ['baoozak/timetable','timetable',['utils/schools.json','LICENSE']]
]){
 const commit=JSON.parse((await get(`https://api.github.com/repos/${repo}/commits/main`)).toString()).sha;
 for(const p of paths){const url=`https://api.github.com/repos/${repo}/contents/${p}?ref=${commit}`;const x=JSON.parse((await get(url)).toString());if(!x.content)throw Error('GitHub content missing');await save(prefix+'-'+p.split('/').pop(),`https://github.com/${repo}/blob/${commit}/${p}`,Buffer.from(x.content,'base64'),{commit,license:'MIT'});}
}
await writeFile(new URL('manifest.json',root),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify(manifest,null,2));
