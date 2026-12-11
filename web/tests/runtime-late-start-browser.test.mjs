import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';
test('runtime arriving after DOMContentLoaded while resources still load registers skill tree',{timeout:60000},async t=>{
 let held;
 const server=createServer(async(req,res)=>{try{
  if(req.url==='/hold'){held=res;res.writeHead(200,{'content-type':'image/png'});res.flushHeaders();return;}
  if(req.url==='/'){res.setHeader('content-type','text/html');const html=await readFile(new URL('../知星MindStellar-v1.0.html',import.meta.url),'utf8');return res.end(html.replace('<script defer src="./scripts/learning-workspace-runtime.js"></script>','').replace('</body>','<img src="/hold" hidden></body>'));}
  if(!/^\/(scripts|modules|assets)\/[a-zA-Z0-9_./-]+$/.test(req.url)||req.url.includes('..')){res.writeHead(404).end();return;}
  res.setHeader('content-type',req.url.endsWith('.js')||req.url.endsWith('.mjs')?'text/javascript':req.url.endsWith('.css')?'text/css':'application/octet-stream');res.end(await readFile(new URL('..'+req.url,import.meta.url)));
 }catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{held?.end();server.closeAllConnections();server.close();});
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});await b.waitFor('!!window.__mindstellarExperienceApi && document.readyState==="interactive"');
 await b.run('(()=>{const script=document.createElement("script");script.src="/scripts/learning-workspace-runtime.js";script.onload=()=>window.lateRuntimeLoaded=true;document.head.append(script);})()');await b.waitFor('window.lateRuntimeLoaded');
 assert.equal(await b.run('!!window.MindStellarExperience?.skillTree'),true);
 await b.run('MindStellarExperience.skillTree.ready');assert.equal(await b.run('MindStellarExperience.skillTree.isReady()'),true);
 await b.run(`window.firstExperience=MindStellarExperience;window.extraGlobalListeners=0;window.originalAddListener=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(...args){if(this===window||this===document)extraGlobalListeners++;return originalAddListener.apply(this,args);};`);
 await b.run(`new Promise(resolve=>{const script=document.createElement('script');script.src='/scripts/learning-workspace-runtime.js';script.onload=resolve;document.head.append(script);})`);
 assert.equal(await b.run('MindStellarExperience===firstExperience'),true);assert.equal(await b.run('extraGlobalListeners'),0);
 await b.run('EventTarget.prototype.addEventListener=originalAddListener');held.end();assert.deepEqual(b.exceptions,[]);
});
