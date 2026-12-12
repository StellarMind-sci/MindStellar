import test from 'node:test';
import {get} from 'node:http';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createFlowExtensionInstaller} from '../server/flow-extension-install.mjs';
import {createPersonalServer} from '../server/personal-server.mjs';

test('installer accepts only browser choice and opens fixed bundled folder and browser manager',async()=>{
 const opened=[],launched=[],webRoot=path.resolve('web');
 const install=createFlowExtensionInstaller({webRoot,platform:'win32',env:{ProgramFiles:'C:/Program Files'},exists:async()=>{},resolvePath:async p=>p,stat:async()=>({isSymbolicLink:()=>false}),openDirectory:async p=>opened.push(p),launch:(exe,args,options)=>{launched.push({exe,args,options});const child=new EventEmitter();child.unref=()=>{};queueMicrotask(()=>child.emit('spawn'));return child;}});
 await assert.rejects(install({browser:'chrome --load-extension=evil'}));assert.equal(opened.length,0);
 const result=await install({browser:'chrome'});assert.equal(result.directory,path.join(webRoot,'browser-extension'));assert.deepEqual(opened,[result.directory]);assert.deepEqual(launched[0].args,['chrome://extensions/']);assert.equal(launched[0].options.shell,false);
 await install({browser:'edge'});assert.deepEqual(launched[1].args,['edge://extensions/']);
});

test('flow install endpoint requires session, origin, CSRF and strict fields before side effects',async t=>{
 const calls=[];const server=await createPersonalServer({connection:{request:async()=>({})},webRoot:fileURLToPath(new URL('../',import.meta.url)),flowInstaller:async payload=>{calls.push(payload);return {opened:true,directory:'fixture'};}});t.after(()=>server.close());
 const request=(headers={},payload={browser:'chrome'})=>fetch(server.origin+'/api/flow/install',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(payload)});
 assert.equal((await request()).status,401);
 const page=await new Promise(resolve=>get(server.entryUrl,res=>{res.resume();resolve(res);}));const cookie=page.headers['set-cookie'][0].split(';')[0];
 assert.equal((await request({cookie,origin:server.origin})).status,403);
 const session=await (await fetch(server.origin+'/api/knowledge/session',{headers:{cookie}})).json();
 const headers={cookie,origin:server.origin,'x-mindstellar-csrf':session.csrfToken};
 assert.equal((await request(headers,{browser:'chrome',url:'file:///anything'})).status,400);assert.equal(calls.length,0);
 assert.equal((await request(headers)).status,200);assert.deepEqual(calls,[{browser:'chrome'}]);
 assert.equal((await fetch(server.origin+'/flow-extension/README.md')).status,404);
 assert.equal((await fetch(server.origin+'/flow-extension/manifest.json')).status,404);
});

