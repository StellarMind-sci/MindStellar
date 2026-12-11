import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';

test('account marketplace actions, shared browser install entry and Android narrow layout', {timeout:120000}, async t=>{
 const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--bg:#f5f6f8;--bg-card:#fff;--bg-elev:#edf0f5;--text:#253047;--text-muted:#627088;--border:#dce1e9;--accent:#3f63c7;--accent-ink:#3457b5;font:16px/1.5 system-ui}*{box-sizing:border-box}body{margin:0;padding:16px}main{max-width:1050px;margin:auto}</style><main id="market"></main><button id="timetable-entry">课表安装入口</button><script>
 window.data={supported:true,signedIn:true,status:'ready',owner:'alice',autoRestore:false,items:[{id:'official-one',kind:'official',name:'官方插件',enabled:false},{id:'thirdparty',kind:'sandbox',name:'第三方插件',enabled:true}]};window.listeners=new Set();window.mutations=[];window.emit=()=>{for(const f of listeners)f()};
 window.library={getSnapshot:()=>structuredClone(data),subscribe:f=>{listeners.add(f);return()=>listeners.delete(f)},refresh:async()=>{},add:async item=>{mutations.push({owner:data.owner,item});data.items.push(item);emit()},remove:async id=>{data.items=data.items.filter(x=>x.id!==id);emit()},setDefaultEnabled:async(id,value)=>{data.items.find(x=>x.id===id).enabled=value;emit()},setAutoRestore:async value=>{data.autoRestore=value;emit()}};
 window[Symbol.for('mindstellar.accountPluginLibrary.v1')]=library;
 if(location.search.includes('android'))window.Capacitor={getPlatform:()=> 'android'};
 </script><script type="module">
 import {initializePluginMarketplace} from '/modules/plugin-marketplace.mjs';import {openBrowserInstall} from '/modules/browser-install.mjs';
 window.openInstall=()=>openBrowserInstall(window);document.querySelector('#timetable-entry').onclick=openInstall;
 window.packages=[];window.calls=[];window.state={settings:{plugins:{}}};
 window.market=initializePluginMarketplace({getState:()=>state},{catalog:[{id:'official-one',name:'官方插件',version:'1.0.0',description:'学习工具',tags:[]}],library,store:{list:async()=>structuredClone(packages)},install:async(id,options)=>{calls.push({id,enabled:options.enabled});packages.push({manifest:{id}});state.settings.plugins[id]={status:'installed',enabled:options.enabled!==false}},uninstall:async()=>{},open:async()=>{},importPackage:async()=>{}});
 await market.render(document.querySelector('main'));window.ready=true;</script>`;
 const server=createServer(async(req,res)=>{
  if(req.url.startsWith('/modules/')&&/^\/modules\/[a-z-]+\.mjs$/.test(req.url)){res.setHeader('content-type','text/javascript');try{res.end(await readFile(new URL('..'+req.url,import.meta.url)));}catch{res.writeHead(404);res.end()}return;}
  if(req.url.endsWith('.zip')){res.setHeader('content-type','application/zip');res.end('test');return;}
  res.setHeader('content-type','text/html;charset=utf-8');res.end(html);
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const b=await startChrome();t.after(()=>b.close());const base='http://127.0.0.1:'+server.address().port;
 await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:base});await b.waitFor('window.ready');
 assert.equal(await b.run('calls.length'),0,'automatic restore is opt-in');
 await b.click('[data-market-scope=personal]');
 assert.equal(await b.run('document.querySelector("[data-account-library] h3").textContent'),'我的插件');
 assert.equal(await b.run('document.querySelector("[data-library-action=restore]").textContent'),'恢复到此设备');
 assert.equal(await b.run('document.querySelector("[data-library-action=import]").textContent'),'导入文件');
 await b.click('[data-library-action=restore]');await b.waitFor('calls.length===1 && !!document.querySelector("[data-action=open]")');
 assert.deepEqual(await b.run('calls'),[{id:'official-one',enabled:false}]);
 await b.click('[data-market-scope=public]');
 await b.click('[data-action=browser-install]');await b.waitFor('!!document.querySelector("#mindstellar-browser-install[open]")');
 assert.match(await b.run('document.querySelector("[data-download]").textContent'),/下载并加入我的插件/);
 assert.equal(await b.run('!!document.querySelector("[data-action=account-add][data-id=mindstellar-browser]")'),false,'no duplicate market add action');
 await b.click('[data-download]');await b.waitFor('data.items.some(x=>x.id==="mindstellar-browser")');
 assert.match(await b.run('document.querySelector("[data-browser-account]").textContent'),/已加入我的插件 · 此浏览器待安装或授权/);
 assert.deepEqual(await b.run('mutations[0]'),{owner:'alice',item:{id:'mindstellar-browser',name:'知星Browser',kind:'external-browser',enabled:true}});
 await b.click('[data-close]');await b.waitFor('!document.querySelector("#mindstellar-browser-install")');
 await b.run('data.items=data.items.filter(x=>x.id!=="mindstellar-browser");emit();window.__mindstellarBrowserConnectedAt=Date.now()');
 await b.click('#timetable-entry');await b.waitFor('!!document.querySelector("[data-browser-account-add]")');await b.click('[data-browser-account-add]');await b.waitFor('mutations.length===2');
 assert.match(await b.run('document.querySelector("[data-browser-account]").textContent'),/此浏览器已连接/);
 await b.run('data={...data,owner:"bob",items:[]};emit()');
 assert.doesNotMatch(await b.run('document.querySelector("[data-browser-account]").textContent'),/已加入/);
 await b.run('data={...data,owner:null,signedIn:false,status:"signed-out"};emit()');
 assert.equal(await b.run('document.querySelector("[data-browser-account]").textContent'),'');
 assert.equal(await b.run('document.querySelector("[data-download]").textContent'),'下载测试安装包');
 await b.click('[data-close]');
 await b.call('Page.navigate',{url:base+'/?android'});await b.waitFor('window.ready');
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.run("document.documentElement.style.cssText='font-size:24px;--bg:#141b29;--bg-card:#1d2738;--bg-elev:#2a3549;--text:#edf1fa;--text-muted:#bbc6d9;--border:#43506a;--accent:#5879d4;--accent-ink:#afc4ff';document.body.style.background='var(--bg)';document.body.style.color='var(--text)';openInstall()");
 assert.equal(await b.run('!!document.querySelector("[data-plugin-id=mindstellar-browser],#mindstellar-browser-install")'),false);
 assert.equal(await b.run('!!document.querySelector("[data-market-import]")'),true);
 assert.ok(await b.run('document.documentElement.scrollWidth<=innerWidth'));
 await b.screenshot(new URL('../../docs/qa/plugin-account-android-390.png',import.meta.url));
 await b.click('[data-market-scope=personal]');await b.click('[data-library-action=auto]');await b.waitFor('calls.length===1');assert.deepEqual(await b.run('calls.map(x=>x.id)'),['official-one']);
 assert.deepEqual(b.exceptions,[]);
});
