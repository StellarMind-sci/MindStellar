import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startWebServer} from '../server/main.mjs';
import {accountHttpFixture} from './helpers/account-http-fixture.mjs';
const root='.onboarding[open]',act=id=>`${root} [data-onboarding-action=${id}]`;
async function setup(t,extra=''){
 const server=await startWebServer({port:0,knowledgeFilesystem:false,localDirectory:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.addScriptToEvaluateOnNewDocument',{source:accountHttpFixture+'\n'+extra});
 const load=async()=>{await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.onboarding');await b.waitFor('MindStellarExperience.account.getState().status!=="loading"');};await load();return {b,load};
}
const step=(b,id)=>b.waitFor(`document.querySelector('.onboarding[open]')?.dataset.step===${JSON.stringify(id)}`);

test('review: clickable steps keep progress, one skip exit, and mobile web onboarding remains usable',{timeout:90000},async t=>{
 const {b,load}=await setup(t);
 assert.equal(await b.run('document.querySelectorAll(".ob-rail button").length'),4);
 assert.equal(await b.run('document.querySelector(".ob-rail").textContent.includes("每一步，都可以跳过。")'),false);
 assert.equal(await b.run('document.querySelectorAll(".ob-footer [data-onboarding-action=skip]").length'),0);
 assert.equal(await b.run('document.querySelector("[data-onboarding-action=exit]").textContent.trim()'),'SKIP');
 await b.click('[data-onboarding-step=theme]');await step(b,'theme');
 await b.click('[data-onboarding-theme=sky]');const theme=await b.run('MindStellarAppearance.get().theme.id');
 await b.click('[data-onboarding-step=welcome]');await step(b,'welcome');
 await b.click('[data-onboarding-step=plugins]');await step(b,'plugins');await load();await step(b,'plugins');
 assert.equal(await b.run('MindStellarAppearance.get().theme.id'),theme);
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.call('Emulation.setTouchEmulationEnabled',{enabled:true});
 await b.run('MindStellarAppearance.update({fontSize:20,mode:"dark"})');
 for(const id of ['account','welcome','theme','plugins']){
  await b.click(`[data-onboarding-step=${id}]`);await step(b,id);
  assert.equal(await b.run('document.querySelector(".onboarding").scrollWidth<=document.querySelector(".onboarding").clientWidth+1'),true);
  assert.equal(await b.run(`document.querySelector('[data-onboarding-step=${id}]').getAttribute('aria-current')`),'step');
 }
 await b.screenshot(new URL('../../tmp/onboarding-review-mobile.png',import.meta.url));
 await b.click(act('exit'));await load();assert.equal(await b.run('!!document.querySelector(".onboarding[open]")'),false);
 assert.deepEqual(b.exceptions,[]);
});

test('review: account dialogs center in the full application on desktop and mobile',{timeout:90000},async t=>{
 const {b}=await setup(t);await b.click(act('exit'));
 await b.run('__mindstellarExperienceApi.workspace.settings("account")');
 await b.fill('[data-account-panel] [name=email]','a@example.com');await b.click('[data-account-panel] [data-account-action=submit]');
 await b.waitFor('!!document.querySelector("[data-account-panel] [name=token]")');await b.fill('[data-account-panel] [name=token]','123456');await b.click('[data-account-panel] [data-account-action=submit]');
 await b.waitFor('!!document.querySelector("[data-account-panel] [data-action=avatar]")');
 for(const width of [1280,390,320]){
  await b.call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<500});
  await b.click('[data-action=security]');
  await b.waitFor('!!document.querySelector(".account-dialog[open]")');
  // Wait for the entrance animation before measuring the visual center.
  await b.run('Promise.all(document.querySelector(".account-dialog").getAnimations().map(a=>a.finished))');
  const box=await b.run('(()=>{const r=document.querySelector(".account-dialog").getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,vw:document.documentElement.clientWidth,vh:innerHeight}})()');
  assert.ok(Math.abs(box.x+box.w/2-box.vw/2)<2,JSON.stringify(box));
  assert.ok(Math.abs(box.y+box.h/2-box.vh/2)<2,JSON.stringify(box));
  assert.ok(box.x>=0&&box.y>=0&&box.x+box.w<=box.vw+1&&box.y+box.h<=box.vh+1);
  await b.screenshot(new URL(`../../tmp/account-dialog-centered-${width}.png`,import.meta.url));
  await b.click('.account-dialog [data-action=close]');
 }
 assert.deepEqual(b.exceptions,[]);
});
test('first visit: optional steps, guest entry, real timer, persisted completion and settings re-entry',{timeout:90000},async t=>{
 const {b,load}=await setup(t);await step(b,'welcome');assert.equal(await b.run('document.activeElement.id'),'onboarding-title');
 await b.screenshot(new URL('../../tmp/onboarding-welcome-desktop.png',import.meta.url));
 for(const id of ['account','plugins','theme']){await b.click(act('next'));await step(b,id);}
 assert.equal(await b.run(`document.querySelectorAll('${root} [data-onboarding-extension]').length`),0);
 const before=await b.run('JSON.stringify(MindStellarAppearance.get())');await b.click(act('next'));await b.waitFor('!document.querySelector(".onboarding[open]")');
 assert.equal(await b.run('document.getElementById("page-learning-clock").classList.contains("active")'),true);assert.equal(await b.run('MindStellarExperience.account.getState().user'),null);assert.equal(await b.run('JSON.stringify(MindStellarAppearance.get())'),before);assert.equal(await b.run('MindStellarExperience.timer.snapshot().running'),false);
 await b.click('#pomo-start');await b.waitFor('MindStellarExperience.timer.snapshot().running');await b.click('#pomo-pause');
 await load();assert.equal(await b.run('!!document.querySelector(".onboarding[open]")'),false);await b.run('__mindstellarExperienceApi.workspace.settings("other")');await b.click('[data-onboarding-entry]');await step(b,'welcome');await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await b.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await b.waitFor('!document.querySelector(".onboarding[open]")');await load();assert.equal(await b.run('!!document.querySelector(".onboarding[open]")'),false);assert.deepEqual(b.exceptions,[]);
});
test('onboarding login, refresh resume, actual plugin retry/install, extended themes and narrow reduced motion',{timeout:150000},async t=>{
 const {b,load}=await setup(t);await b.click(act('next'));await step(b,'account');await b.waitFor('!!document.querySelector(".onboarding [name=email]")');
 await b.fill('.onboarding [name=email]','a@example.com');await b.click('.onboarding [data-account-action=submit]');await b.waitFor('!!document.querySelector(".onboarding [name=token]")');await b.fill('.onboarding [name=token]','000000');await b.click('.onboarding [data-account-action=submit]');await b.waitFor('!MindStellarExperience.account.getState().busy&&MindStellarExperience.account.getState().message.includes("过期")');await b.fill('.onboarding [name=token]','123456');await b.click('.onboarding [data-account-action=submit]');await b.waitFor('!!document.querySelector(".ob-account-success")');assert.equal(await b.run('MindStellarExperience.account.getState().user.name'),'甲');
 await b.click(act('next'));await step(b,'plugins');await load();await step(b,'plugins');assert.equal(await b.run('MindStellarExperience.account.getState().user?.name'),'甲');
 await b.call('Network.setBlockedURLs',{urls:['https://*','*theme-appearance.mindplugin']});await b.click('.onboarding [data-plugin="theme-appearance"]');await b.waitFor('document.querySelector(".onboarding [data-plugin=theme-appearance]").textContent.includes("重试")');assert.notEqual(await b.run('__mindstellarExperienceApi.getState().settings.plugins["theme-appearance"]?.status'),'installed');
 await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.click('.onboarding [data-plugin="theme-appearance"]');await b.waitFor('document.querySelector(".onboarding [data-plugin=theme-appearance]").textContent.includes("已安装")');assert.equal(await b.run('!!MindStellarExperience.plugins.getRuntime("theme-appearance")'),true);
 for(const id of ['ai-advisor','knowledge-base','skill-tree']){await b.click('.onboarding [data-plugin="'+id+'"]');await b.waitFor('document.querySelector(".onboarding [data-plugin='+id+']").textContent.includes("已安装")');assert.equal(await b.run('!!MindStellarExperience.plugins.getRuntime("'+id+'")'),true);}
 await b.screenshot(new URL('../../tmp/onboarding-plugins-desktop.png',import.meta.url));await b.click(act('next'));await step(b,'theme');assert.equal(await b.run('document.querySelectorAll(".onboarding [data-onboarding-extension]").length'),2);
 await b.click('[data-onboarding-theme="extension:forest"]');await b.fill('[data-onboarding-extension=style]','editorial');await b.fill('[data-onboarding-extension=background]','forest');await b.waitFor('document.documentElement.dataset.themeStyle==="editorial"&&!document.querySelector(".te-background").hidden');
 await b.click('[data-mode=dark]');await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await b.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await b.run('MindStellarAppearance.update({fontSize:20})');
 assert.equal(await b.run('document.querySelector(".ob-scroll").scrollWidth<=document.querySelector(".ob-scroll").clientWidth+1'),true);assert.equal(await b.run('getComputedStyle(document.querySelector(".ob-content")).animationName'),'none');await b.screenshot(new URL('../../tmp/onboarding-theme-narrow-dark.png',import.meta.url));
 await load();await step(b,'theme');await b.waitFor('!!MindStellarExperience.plugins.getRuntime("theme-appearance")');assert.equal(await b.run('MindStellarExperience.plugins.getRuntime("theme-appearance").get().palette'),'forest');assert.equal(await b.run('MindStellarAppearance.get().mode'),'dark');await b.click(act('next'));await b.waitFor('!document.querySelector(".onboarding")');await b.run('__mindstellarExperienceApi.workspace.settings("account")');assert.match(await b.run('document.querySelector("[data-account-panel]").textContent'),/甲/);assert.deepEqual(b.exceptions,[]);
});
test('existing workspace is preserved, fresh storage failure never traps exit, back and keyboard focus work',{timeout:90000},async t=>{
 const {b,load}=await setup(t);await b.click(act('exit'));await b.run(`localStorage.removeItem('mindstellar.onboarding.v1');localStorage.setItem('onboarding-preserve','keep');`);await load();assert.equal(await b.run('!!document.querySelector(".onboarding[open]")'),false);await b.run('MindStellarExperience.onboarding.open()');await b.click(act('next'));await step(b,'account');await b.click(act('back'));await step(b,'welcome');
 await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await b.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});assert.equal(await b.run('!!document.activeElement.closest(".onboarding")'),true);
 await b.run(`window.originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='mindstellar.onboarding.v1')throw new DOMException('full','QuotaExceededError');return originalSetItem.call(this,k,v);}`);await b.click(act('next'));await step(b,'account');await b.click(act('exit'));assert.equal(await b.run('!!document.querySelector(".onboarding")'),false);assert.equal(await b.run('localStorage.getItem("onboarding-preserve")'),'keep');assert.deepEqual(b.exceptions,[]);
});

test('pending install can be skipped, is not duplicated, updates theme choices; save failures retain appearance',{timeout:90000},async t=>{
 const {b,load}=await setup(t);await b.click(act('next'));await b.click(act('next'));await step(b,'plugins');
 await b.run(`window.qaPackageRequests=0;window.qaFetch=fetch;window.fetch=async(...args)=>{if(String(args[0]).includes('theme-appearance.mindplugin')){qaPackageRequests++;await new Promise(resolve=>window.qaReleasePackage=resolve);}return qaFetch(...args);};`);
 await b.click('.onboarding [data-plugin="theme-appearance"]');await b.waitFor('!!window.qaReleasePackage');await b.click('.onboarding [data-plugin="theme-appearance"]');await b.click(act('next'));await step(b,'theme');assert.equal(await b.run('document.querySelectorAll("[data-onboarding-extension]").length'),0);
 await b.run('qaReleasePackage()');await b.waitFor('document.querySelectorAll("[data-onboarding-extension]").length===2');assert.equal(await b.run('qaPackageRequests'),1);
 const before=await b.run('JSON.stringify(MindStellarAppearance.get())');await b.run(`window.qaSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='mindstellar.appearance.v1')throw new DOMException('full','QuotaExceededError');return qaSetItem.call(this,k,v);};`);await b.click('[data-onboarding-theme=sky]');assert.equal(await b.run('JSON.stringify(MindStellarAppearance.get())'),before);assert.match(await b.run('document.querySelector(".ob-status").textContent'),/未保存/);
 await b.run('Storage.prototype.setItem=qaSetItem;MindStellarAppearance.update({highContrast:true})');await b.click(act('back'));await b.click(act('next'));assert.equal(await b.run('document.querySelector("[data-onboarding-theme=sky]").disabled'),true);assert.equal(await b.run('document.querySelector("[data-onboarding-extension=background]").disabled'),true);await b.click(act('next'));
 await b.call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__mindstellarNativeStorage={};'});await load();assert.equal(await b.run('!!document.querySelector("[data-onboarding-entry]")'),false);assert.equal(await b.run('!!document.querySelector(".onboarding")'),false);assert.deepEqual(b.exceptions,[]);
});
