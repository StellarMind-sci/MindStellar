import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,readFile} from 'node:fs/promises';
import {get,request} from 'node:http';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {createPersonalServer} from '../server/personal-server.mjs';
import {createLocalDirectoryHost} from '../server/local-directory-host.mjs';
import {createLocalDirectoryService,readDirectoryHistory} from '../modules/local-directory-service.mjs';
import {remoteDirectory} from '../modules/local-directory-adapters.mjs';
import {previewDataBackup} from '../modules/data-management.mjs';

async function fixture(t){
 const temp=await mkdtemp(path.join(os.tmpdir(),'mindstellar-directory-http-'));t.after(()=>rm(temp,{recursive:true,force:true}));const directory=path.join(temp,'chosen');await mkdir(directory);let picks=0,providerCalls=0;
 const host=createLocalDirectoryHost({dataDir:path.join(temp,'config'),picker:async()=>{picks++;return directory;}});
 const server=await createPersonalServer({webRoot:fileURLToPath(new URL('..',import.meta.url)),connection:{request:async()=>{providerCalls++;throw Error('not needed');}},localDirectory:host});t.after(()=>server.close());
 const cookie=await new Promise((resolve,reject)=>get(server.origin,res=>{res.resume();resolve(res.headers['set-cookie'][0].split(';')[0]);}).on('error',reject));
 const session=await (await fetch(server.origin+'/api/local-directory/session',{headers:{Cookie:cookie}})).json();
 const headers={Cookie:cookie,Origin:server.origin,'X-MindStellar-CSRF':session.csrfToken,'Content-Type':'application/json'};
 const send=(action,payload={},override={})=>fetch(server.origin+'/api/local-directory/'+action,{method:'POST',headers:{...headers,...override},body:JSON.stringify(payload)});
 const remote=async({action,payload})=>{const response=await send(action,payload);const result=await response.json();if(!result.ok)throw Object.assign(Error('request failed'),{code:result.code});return result.data;};
 return {server,send,headers,remote,directory,host,session,picks:()=>picks,providerCalls:()=>providerCalls};
}
test('authenticated HTTP transport saves verified revisions to the chosen real directory without provider/account calls',async t=>{
 const f=await fixture(t);assert.equal(f.session.available,true);const reference=await f.remote({action:'choose'});const adapter=remoteDirectory(reference,f.remote);let state={version:2,tasks:[],sessions:[],events:[],goals:{dailyHours:4,dailyTasks:3},timetable:{plans:[],semesters:[],courses:[]},sp:5};
 const service=createLocalDirectoryService({getState:()=>state,validate:previewDataBackup,persist:a=>f.remote({action:'use',payload:{id:a.id}})});await service.switchDirectory(adapter);state={...state,sp:17};await service.flush();
 const history=await readDirectoryHistory(adapter,previewDataBackup);assert.equal(history.length,2);assert.equal(JSON.parse(history[0].text).sp,17);assert.equal(await readFile(path.join(f.directory,history[0].revision),'utf8'),history[0].storedText);assert.equal((await f.remote({action:'status'})).id,reference.id);assert.equal(f.providerCalls(),0);assert.equal(f.picks(),1);
});
test('directory HTTP boundary rejects missing cookies, CSRF, foreign origins, unsafe paths and oversized requests',async t=>{
 const f=await fixture(t);assert.equal((await fetch(f.server.origin+'/api/local-directory/session')).status,401);
 assert.equal((await f.send('choose',{}, {Cookie:''})).status,401);assert.equal((await f.send('choose',{}, {'X-MindStellar-CSRF':''})).status,403);assert.equal((await f.send('choose',{}, {Origin:'https://untrusted.example'})).status,403);assert.equal(f.picks(),0);
 assert.equal((await f.send('arbitrary')).status,404);assert.equal((await f.send('status',{}, {'Content-Type':'text/plain'})).status,415);
 const reference=await f.remote({action:'choose'});const invalid=await f.send('read',{id:reference.id,name:'../private.json'});assert.equal(invalid.status,400);assert.deepEqual(await invalid.json(),{ok:false,code:'directory_failed'});
 const missing=await f.send('read',{id:reference.id,name:'mindstellar-revision-missing.json'});assert.equal(missing.status,400);assert.deepEqual(await missing.json(),{ok:false,code:'ENOENT'});
 const oversized=await new Promise((resolve,reject)=>{const req=request(f.server.origin+'/api/local-directory/write',{method:'POST',headers:{...f.headers,'Content-Length':String(32*1024*1024+1)}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);req.end();});assert.equal(oversized,413);
});
