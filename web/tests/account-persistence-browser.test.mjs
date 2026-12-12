import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,resolve} from 'node:path';
import {startChrome} from './helpers/chrome-browser.mjs';
import {accountHttpFixture} from './helpers/account-http-fixture.mjs';

for (const [browser, executablePath] of [
 ['Chrome','C:/Program Files/Google/Chrome/Application/chrome.exe'],
 ['Edge','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
]) test(`${browser} restores real SDK login after complete browser exit with its same normal profile`, {timeout:300000}, async t => {
 const bundle=await build({stdin:{contents:`import {createClient} from '@supabase/supabase-js';import {createAccountManager} from './modules/account-manager.mjs';import {createAccountView} from './modules/account-view.mjs';window.manager=createAccountManager({createClient,config:MindStellarAccountConfig});window.view=createAccountView({manager});view.render(document.querySelector('main'));manager.start();`,resolveDir:fileURLToPath(new URL('../',import.meta.url))},bundle:true,write:false,format:'iife',platform:'browser'});
 const server=createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/app.js'?'text/javascript':'text/html');res.end(req.url==='/app.js'?bundle.outputFiles[0].text:'<!doctype html><meta charset="utf-8"><style>body{font:16px system-ui;margin:24px}main{max-width:700px;margin:auto}</style><main></main><script src="/app.js"></script>');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const address=`http://127.0.0.1:${server.address().port}/account`;
 const load=async b=>{await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.addScriptToEvaluateOnNewDocument',{source:accountHttpFixture});await b.call('Page.navigate',{url:address});await b.waitFor('window.manager&&!manager.getState().busy&&manager.getState().status!=="loading"');};
 let b=await startChrome({executablePath,headless:false,preserveProfile:true});const profile=b.profile,exceptions=[];
 t.after(async()=>{await b.close();assert.equal(dirname(profile),resolve(tmpdir()));assert.ok(basename(profile).startsWith('mindstellar-formal-qa-'));await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});});
 const version=await b.call('Browser.getVersion');t.diagnostic(`${browser}: ${version.product}; ordinary window, headless=false, separate persistent profile`);
 const close=async()=>{exceptions.push(...b.exceptions);await b.close();};await load(b);
 assert.equal(await b.run(`(async()=>{await manager.send('a@example.com');return manager.verify('123456')})()`),true);
 assert.equal(await b.run('manager.getState().user.email'),'a@example.com');
 await close(); // Includes OS-level verification that owned processes have all exited.
 b=await startChrome({executablePath,headless:false,profile,preserveProfile:true});await load(b);
 assert.equal(await b.run(`localStorage.getItem('mindstellar-account-v2-session-11111111-1111-4111-8111-111111111111')!==null`),true,'durable SDK credential remains on disk');
 assert.equal(await b.run('manager.getState().user?.email'),'a@example.com','fresh tab restores selected account from durable storage');
 await b.screenshot(new URL(`../../tmp/account-persistence-${browser.toLowerCase()}.png`,import.meta.url));
 const {targetId}=await b.call('Target.createTarget',{url:'about:blank'});
 const {sessionId}=await b.call('Target.attachToTarget',{targetId,flatten:true});
 const other={call:(method,params)=>b.call(method,params,sessionId),run:async expression=>{const value=await b.call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);if(value.exceptionDetails)throw Error(JSON.stringify(value.exceptionDetails));return value.result.value;},waitFor:async expression=>{for(let i=0;i<120;i++){if(await other.run(expression))return;await new Promise(r=>setTimeout(r,50));}throw Error('second tab did not settle');}};
 for(const method of ['Runtime.enable','Page.enable','Network.enable'])await other.call(method,{});
 await load(other);
 assert.equal(await other.run(`(async()=>{await manager.send('b@example.com');return manager.verify('123456')})()`),true);
 assert.equal(await b.run('manager.getState().user.email'),'a@example.com','other tab login does not select its account here');
 await b.call('Page.navigate',{url:address});await b.waitFor('window.manager&&!manager.getState().busy&&manager.getState().status==="signed-in"');
 assert.equal(await b.run('manager.getState().user.email'),'a@example.com','reload preserves the tab selection over the global default');
 assert.equal(await other.run('manager.getState().user.email'),'b@example.com');
 await b.run(`manager.switchAccount('11111111-1111-4111-8111-111111111111')`);
 await other.run('manager.dispose()');
 await b.run(`(()=>{manager.dispose();const key='mindstellar-account-v2-session-11111111-1111-4111-8111-111111111111',session=JSON.parse(localStorage.getItem(key));localStorage.setItem('qa-before-refresh',session.refresh_token);session.expires_at=Math.floor(Date.now()/1000)-60;localStorage.setItem(key,JSON.stringify(session))})()`);
 await close();b=await startChrome({executablePath,headless:false,profile,preserveProfile:true});await load(b);
 assert.equal(await b.run('manager.getState().user?.email'),'a@example.com');
 assert.equal(await b.run(`JSON.parse(localStorage.getItem('mindstellar-account-v2-session-11111111-1111-4111-8111-111111111111')).refresh_token!==localStorage.getItem('qa-before-refresh')`),true,'expired access session rotates refresh token through the real SDK');
 const offlineScript=await b.call('Page.addScriptToEvaluateOnNewDocument',{source:'window.accountOffline=true;'});
 await b.call('Page.navigate',{url:address});await b.waitFor('window.manager&&!manager.getState().busy&&manager.getState().status==="offline"');
 assert.equal(await b.run('manager.getState().user.email'),'a@example.com');
 assert.equal(await b.run('manager.getState().accounts.find(x=>x.id==="11111111-1111-4111-8111-111111111111").needsLogin'),false,'temporary Auth network failure does not invalidate durable session');
 assert.equal(await b.run('sessionStorage.getItem("mindstellar-account-v2-current")'),'11111111-1111-4111-8111-111111111111');
 await b.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:offlineScript.identifier});
 await b.run('window.accountOffline=false;window.dispatchEvent(new Event("online"))');await b.waitFor('manager.getState().status==="signed-in"&&!manager.getState().busy');
 assert.equal(await b.run('manager.getState().user.email'),'a@example.com');
 await b.click('[data-action=logout]');await b.click('[data-action=logout-confirm]');await b.waitFor('manager.getState().status==="signed-out"&&!manager.getState().busy');
 await close();b=await startChrome({executablePath,headless:false,profile});await load(b);
 assert.equal(await b.run('manager.getState().user'),null,'explicit logout survives browser restart');
 assert.equal(await b.run('manager.getState().accounts.find(x=>x.email==="b@example.com").needsLogin'),false,'logout leaves the other saved account available without silently selecting it');
 assert.equal(await b.run(`manager.switchAccount('22222222-2222-4222-8222-222222222222')`),true);
 await b.run('window.accountExpired=true;manager.start()');
 assert.equal(await b.run('manager.getState().user'),null,'server-rejected session does not restore the signed-in identity');
 assert.equal(await b.run('manager.getState().accounts.find(x=>x.email==="b@example.com").needsLogin'),true);
 assert.deepEqual([...exceptions,...b.exceptions],[]);
 t.diagnostic(`${browser}: restart, refresh rotation, independent tabs, offline retry, logout restart, invalid-session rejection all passed`);
});
