import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';

async function pointer(b,selector){const point=await b.run(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);await b.call('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await b.call('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});await b.call('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});}

test('flow challenge handles native monitoring without a separate installer, handles permission and retry in place, and preserves quotes and accessible help',{timeout:120000},async t=>{
 const server=createServer(async(req,res)=>{if(req.url==='/'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--bg-card:#fff;--bg:#f8f8fa;--bg-elev:#f2f3f7;--text:#292c37;--text-muted:#636674;--border:#d5d8e2;--accent:#7865c1;--accent-ink:#6552aa;--on-accent:#fff}body{font:16px sans-serif;margin:12px}button svg{width:20px;height:20px}</style><main style="max-width:480px;margin:auto"></main>');return;}if(!['/modules/flow-workspace-ui.mjs','/modules/experience-ui.mjs','/modules/flow-domain.mjs','/modules/flow-component.mjs'].includes(req.url)){res.writeHead(404);res.end();return;}res.setHeader('content-type',req.url.endsWith('.mjs')?'text/javascript':'text/plain');res.end(await readFile(new URL('..'+req.url,import.meta.url)));});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));const entryUrl='http://127.0.0.1:'+server.address().port+'/';
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:entryUrl});await b.waitFor('!!document.querySelector("main")');

 await b.run(`(async()=>{const {createFlowWorkspaceUI}=await import('/modules/flow-workspace-ui.mjs');window.__mindstellarFlow={request(){}};window.attempts=[];window.ui=createFlowWorkspaceUI({api:{getState:()=>({}),toast(){},workspace:{settings:key=>window.testSettings=key}},getTimer:()=>({}),challengeHost:document.querySelector('main'),onOrdinary:minutes=>window.ordinaryMinutes=minutes,onStart:async(values)=>{attempts.push(values);throw Object.assign(Error('检查设备后重试'),{code:attempts.length===1?'flow_permission':'flow_connection'});}});ui.openConfig();})()`);
 await b.fill('#flow-threshold','60');await b.fill('#flow-stake','100');
 assert.match(await b.run('document.querySelector("[data-flow-quote]").textContent'),/收益\s*15 SP\s*←\s*心流专注加成\s*15%/);
 assert.match(await b.run('document.querySelector("[data-flow-quote]").textContent'),/失败\s*-115 SP\s*←\s*心流失败惩罚\s*115%/);
 assert.equal(await b.run('!!document.querySelector("#flow-config-dialog a[download]")'),false);
 assert.equal(await b.run('!!document.querySelector("[data-flow-installation]")'),false);
 await pointer(b,'[data-flow-start]');await b.waitFor('document.querySelector("dialog[open] [data-flow-retry]")?.textContent.includes("允许监测")');
 await pointer(b,'dialog[open] [data-flow-retry]');await b.waitFor('document.querySelector("dialog[open] [data-flow-retry]")?.textContent.includes("重试")');
 await pointer(b,'dialog[open] [data-flow-retry]');await b.waitFor('window.attempts.length===3');
 assert.deepEqual(await b.run('window.attempts.map(a=>a.authorize)'),[false,true,false]);
 assert.equal(await b.run('document.querySelector("#flow-threshold").value'),'60');
 assert.equal(await b.run('document.querySelector("#flow-stake").value'),'100');
 await pointer(b,'dialog[open] [data-flow-ordinary]');
 assert.equal(await b.run('window.ordinaryMinutes'),60);
 await b.call('Input.dispatchMouseEvent',{type:'mouseMoved',...await b.run('(()=>{const r=document.querySelector("[data-flow-help]").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()')});assert.equal(await b.run('document.querySelector("#flow-reward-help").checkVisibility()'),true);await b.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});
 await b.call('Emulation.setFocusEmulationEnabled',{enabled:true});await b.run('document.querySelector("[data-flow-help]").focus()');assert.equal(await b.run('document.querySelector("#flow-reward-help").checkVisibility()'),true);
 assert.match(await b.run('document.querySelector("#flow-reward-help").textContent'),/130 SP/);
 await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});assert.equal(await b.run('document.querySelector("#flow-reward-help").checkVisibility()'),false);
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.call('Emulation.setTouchEmulationEnabled',{enabled:true});const touch=await b.run('(()=>{const r=document.querySelector("[data-flow-help]").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');await b.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch]});await b.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});assert.equal(await b.run('document.querySelector("#flow-reward-help").checkVisibility()'),true);
 await b.click('[data-flow-help]');await b.fill('#flow-threshold','180');await b.fill('#flow-stake','3');
 assert.match(await b.run('document.querySelector("[data-flow-quote]").textContent'),/收益\s*1 SP\s*←\s*心流专注加成\s*50%/);
 assert.match(await b.run('document.querySelector("[data-flow-quote]").textContent'),/失败\s*-4 SP\s*←\s*心流失败惩罚\s*150%/);
 await b.fill('#flow-stake','0');assert.match(await b.run('document.querySelector("[data-flow-quote]").textContent'),/失败\s*0 SP/);
 assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth+1'),true);
 assert.deepEqual(b.exceptions,[]);
});
