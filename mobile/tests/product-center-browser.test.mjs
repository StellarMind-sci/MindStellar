import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {startChrome} from '../../web/tests/helpers/chrome-browser.mjs';

test('Android parity center search, flow, help, feedback and about work at phone sizes',{timeout:180000},async t=>{
 const root=fileURLToPath(new URL('../www/',import.meta.url));
 const server=createServer(async(req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(path.resolve(root)+path.sep))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.mindplugin':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const b=await startChrome();t.after(()=>b.close());
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.call('Network.setBlockedURLs',{urls:['https://*']});
 await b.call('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});
 await b.waitFor('!!window.MindStellarExperience?.productCenter');
 const tap=async selector=>{const p=await b.run(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);await b.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await b.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
 const shot=async name=>{await b.run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');return b.screenshot(fileURLToPath(new URL('../../tmp/android-'+name+'.png',import.meta.url)));};

 await b.click('[data-mobile-tab="mobile-settings"]');
 await b.click('[data-mobile-product="search"]');
 await b.fill('.settings-search-dialog input','深色');
 await b.click('[data-settings-results] button');
 assert.equal(await b.run('document.querySelector(".page.active").id'),'page-settings');
 assert.ok(await b.run('!!document.querySelector("[data-appearance-mode=dark]")'));
 await b.run('MindStellarExperience.navigation.handleBack()');
 for(const id of ['help','feedback','about','flow']){
  await b.click('[data-mobile-product="'+id+'"]');
  assert.ok(await b.run('!!document.querySelector("#product-'+id+'")'));
  if(id!=='flow')assert.ok(await b.run('document.querySelector("#product-'+id+'").open'));
  if(id==='feedback'){
   await b.fill('[name=description]','Android 验证反馈');await b.click('[data-feedback] [type=submit]');
   await b.waitFor('document.querySelector("[data-feedback-status]").textContent.includes("尚未发送")');
   assert.equal(await b.run('document.querySelector("[name=description]").value'),'Android 验证反馈');
   assert.ok(await b.run('document.querySelector("[data-mail]").href.startsWith("mailto:")'));
  }
  if(id==='flow'){
   await b.click('[data-flow-settings-entry]');
   assert.ok(await b.run('!!document.querySelector("dialog[open]")'));
   await b.fill('[data-new-value]','android-parity.example');await b.click('[data-add-rule]');
   await b.waitFor('document.querySelector("dialog[open]").textContent.includes("android-parity.example")');
   await b.run(`(()=>{const row=[...document.querySelectorAll('[data-rule-index]')].find(x=>x.textContent.includes('android-parity.example'));const select=row.querySelector('select');select.value='block';select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
   await b.waitFor('document.querySelector("[data-rule-drop=block]").textContent.includes("android-parity.example")');
   await b.run('document.querySelector("dialog[open]").close()');
  }
  await shot('parity-'+id+'-390');
  assert.ok(await b.run('document.documentElement.scrollWidth<=innerWidth+1'),'no page overflow '+id);
  await b.run('MindStellarExperience.navigation.handleBack()');
 }
 await b.click('[data-mobile-product="notices"]');assert.ok(await b.run('!!document.querySelector("dialog[open]")'));await b.run('document.querySelector("dialog[open]").close()');
 await b.call('Emulation.setDeviceMetricsOverride',{width:320,height:740,deviceScaleFactor:1,mobile:true});
 await b.click('[data-mobile-product="about"]');await shot('parity-about-320');
 assert.ok(await b.run('document.documentElement.scrollWidth<=innerWidth+1'));
 await b.run('MindStellarExperience.navigation.handleBack()');
 await b.click('[data-mobile-product="search"]');await b.fill('.settings-search-dialog input','心流');await b.click('[data-settings-results] button');
 assert.equal(await b.run('document.querySelector(".page.active").id'),'page-settings');
 assert.ok(await b.run('!!document.querySelector("#product-flow")'));
 await shot('parity-flow-search-320');
 await b.call('Page.reload');await b.waitFor('!!window.MindStellarExperience?.productCenter');
 await b.click('[data-mobile-tab="mobile-settings"]');await b.click('[data-mobile-product="flow"]');await b.click('[data-flow-settings-entry]');
 assert.ok(await b.run('document.querySelector("[data-rule-drop=block]").textContent.includes("android-parity.example")'),'saved classification survives reload');
 await b.run('document.querySelector("dialog[open]").close()');
 await b.run('MindStellarExperience.navigation.handleBack()');await b.click('[data-mobile-setting="appearance"]');await b.click('[data-appearance-mode=dark]');
 await b.run('MindStellarExperience.navigation.handleBack()');await b.click('[data-mobile-product="about"]');await b.run(`document.querySelector('#product-about').scrollIntoView({block:'start',behavior:'instant'})`);await shot('parity-about-dark-320');await b.run(`document.querySelector('#product-about .about-support').scrollIntoView({block:'center',behavior:'instant'})`);await shot('parity-about-bottom-320');assert.ok(await b.run(`document.querySelector('#product-about .about-support').getBoundingClientRect().bottom<=document.querySelector('.mobile-bottom-nav').getBoundingClientRect().top`),'about content scrolls above bottom navigation');
 assert.ok(await b.run('document.documentElement.scrollWidth<=innerWidth+1'));

});
