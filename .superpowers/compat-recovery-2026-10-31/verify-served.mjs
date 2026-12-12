import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {get} from 'node:http';
const root=new URL('../../web/',import.meta.url),base='http://127.0.0.1:18765';
const hash=value=>createHash('sha256').update(value).digest('hex');
const request=path=>new Promise((resolve,reject)=>{const req=get(base+path,res=>{const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));});req.setTimeout(10000,()=>req.destroy(Error('Local response timed out')));req.on('error',reject);});
const health=await request('/api/health');if(health.status!==200||JSON.parse(health.body).app!=='mindstellar-web')throw Error('Local service unavailable');
const artifacts=[];
for(const [route,file]of [['/','知星MindStellar-v1.0.html'],['/scripts/learning-workspace-runtime.js','scripts/learning-workspace-runtime.js'],['/scripts/timetable-import-runtime.js','scripts/timetable-import-runtime.js']]){
 const response=await request(route);if(response.status!==200)throw Error('Artifact HTTP error '+response.status);
 const served=hash(response.body),disk=hash(readFileSync(new URL(file,root)));if(served!==disk)throw Error('Served artifact differs: '+file);
 artifacts.push({route,sha256:served,cacheControl:response.headers['cache-control']});
}
const result={checkedAt:new Date().toISOString(),base,health:true,artifacts};writeFileSync(new URL('served-artifacts.json',import.meta.url),JSON.stringify(result,null,2));console.log(JSON.stringify(result));