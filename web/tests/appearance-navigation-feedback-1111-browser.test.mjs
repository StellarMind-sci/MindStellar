import test from 'node:test';
import assert from 'node:assert/strict';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('November feedback: unified appearance, effective themes and navigation motion', {timeout:180000}, async t=>{
 const server=await startWebServer({port:0,knowledgeFilesystem:false,localDirectory:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.plugins');await b.run('MindStellarExperience.ready.then(()=>true)');
 await b.run(`__mindstellarExperienceApi.workspace.navigate('learning-clock')`);
 await t.test('sidebar has real drawer and disclosure transitions',async()=>{
  assert.ok(await b.run(`getComputedStyle(document.querySelector('#workspace-sidebar')).transitionProperty.includes('transform')`));
  await b.click('[data-nav-action=expand]');
  await b.waitFor(`document.querySelector('[data-nav-action=expand]').getAttribute('aria-expanded')==='false'`);
  await b.waitFor(`document.querySelector('#workspace-extension-items').hidden`);
  await b.click('[data-nav-action=expand]');
  await b.waitFor(`document.querySelector('#workspace-extension-items').getAnimations().some(a=>a.playState==='running')`);
  await b.waitFor(`document.querySelector('#workspace-extension-items').getAnimations().length===0`);
  assert.equal(await b.run(`document.querySelector('#workspace-extension-items').inert`),false);
  await b.run(`(async()=>{const button=document.querySelector('[data-nav-action=expand]');button.click();await new Promise(r=>setTimeout(r,55));button.click();await new Promise(r=>setTimeout(r,40));button.click();})()`);
  await b.waitFor(`document.querySelector('#workspace-extension-items').hidden`);
  await b.click('[data-nav-action=expand]');await b.waitFor(`!document.querySelector('#workspace-extension-items').hidden`);
  const point=await b.run(`(()=>{const r=document.querySelector('[data-nav-page=report]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await b.call('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await b.waitFor(`getComputedStyle(document.querySelector('[data-nav-page=report]')).transform!=='none'`);
 });
 await t.test('statistics are readable at the default size',async()=>{
  assert.ok(await b.run(`parseFloat(getComputedStyle(document.querySelector('.workspace-stat-secondary span')).fontSize)>=13`));
 });
 await t.test('one appearance settings destination upgrades when the plugin is installed',async()=>{
  await b.run(`__mindstellarExperienceApi.workspace.settings('appearance')`);
  assert.equal(await b.run(`document.querySelector('[data-settings-section=appearance]')?.textContent.trim()`),'主题外观');
  assert.equal(await b.run(`document.querySelector('.settings-appearance-card details').open`),true);
  await b.fill('[data-appearance-theme]','5');
  await b.run(`MindStellarExperience.plugins.install('theme-appearance')`);
  await b.run(`__mindstellarExperienceApi.workspace.settings('appearance')`);
  await b.waitFor(`!!document.querySelector('#settings-theme-extension [data-te-style=nature]')`);
  await b.click('.te-advanced summary');
  assert.equal(await b.run(`document.querySelector('.te-advanced').open`),true);
  await b.run(`(async()=>{const summary=document.querySelector('.te-advanced summary');summary.click();await new Promise(r=>setTimeout(r,45));summary.click();})()`);
  await b.waitFor(`document.querySelector('.te-advanced').getAnimations().length===0`);
  assert.equal(await b.run(`document.querySelector('.te-advanced').open`),true);
  await b.click('.te-advanced summary');await b.waitFor(`!document.querySelector('.te-advanced').open`);
  await b.click('[data-te-style=nature]');await b.click('[data-te-action=save]');
  await b.fill('[data-appearance-theme]','1');
  assert.equal(await b.run(`MindStellarAppearance.getApplied().theme.light.background`),'#F5F9FF');
  assert.equal(await b.run(`document.documentElement.dataset.themeStyle`),'nature');
  await b.fill('[data-appearance-theme]','extension:sakura');
  assert.equal(await b.run(`MindStellarAppearance.getApplied().theme.light.accent`),'#A95676');
  await b.click('[data-appearance-color=accent]');await b.fill('.appearance-hex','#386A73');await b.click('[data-color-close]');
  assert.equal(await b.run(`MindStellarAppearance.getApplied().theme.light.accent`),'#386A73');
  await b.fill('[data-appearance-theme]','1');
  const origin=await b.run('performance.timeOrigin');await b.call('Page.reload');await b.waitFor(`performance.timeOrigin!==${origin}&&!!window.MindStellarExperience?.plugins?.hasRuntime('theme-appearance')`);
  assert.equal(await b.run(`MindStellarAppearance.getApplied().theme.light.background`),'#F5F9FF');
  await b.run(`__mindstellarExperienceApi.workspace.settings('other')`);
  assert.equal(await b.run(`!!document.querySelector('.settings-appearance-card')`),false);
 });
 await t.test('styles affect actual cards and controls, with accessible narrow layouts',async()=>{
  const measurements={};
  for(const style of ['default','soft','editorial','brutalist','nature']){
   await b.run(`__mindstellarExperienceApi.workspace.settings('appearance')`);
   await b.click(`[data-te-style=${style}]`);
   if(style==='nature')await b.fill('[data-te-background]','forest');
   await b.click('[data-te-action=save]');
   await b.run(`__mindstellarExperienceApi.workspace.navigate('learning-clock')`);
   await b.waitFor(`document.querySelector('#page-learning-clock').getAnimations().length===0`);
   measurements[style]=await b.run(`(()=>{const card=document.querySelector('#page-learning-clock .card'),s=getComputedStyle(card);return {shadow:s.boxShadow,radius:s.borderRadius,border:s.borderTopWidth,texture:s.backgroundImage,decoration:getComputedStyle(card,'::before').maskImage,input:getComputedStyle(document.querySelector('#task-input')).boxShadow}})()`);
   await b.screenshot(new URL('../../tmp/feedback-style-'+style+'.png',import.meta.url));
  }
  assert.notEqual(measurements.soft.shadow,measurements.default.shadow);assert.match(measurements.soft.input,/inset/);
  assert.notEqual(measurements.editorial.border,measurements.default.border);assert.equal(measurements.editorial.shadow,'none');
  assert.notEqual(measurements.brutalist.shadow,measurements.default.shadow);assert.notEqual(measurements.nature.texture,'none');assert.match(measurements.nature.decoration,/svg/);
  await b.run(`__mindstellarExperienceApi.workspace.settings('appearance')`);await b.screenshot(new URL('../../tmp/feedback-appearance-settings.png',import.meta.url));
  await b.run(`MindStellarAppearance.update({mode:'dark',fontSize:24})`);
  await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth'),true);
  await b.screenshot(new URL('../../tmp/feedback-appearance-narrow.png',import.meta.url));
  await b.run(`__mindstellarExperienceApi.workspace.navigate('learning-clock')`);await b.click('.workspace-mobile-menu');
  await b.waitFor(`document.querySelector('#workspace-sidebar').getAnimations().length===0`);
  assert.equal(await b.run(`document.querySelector('#workspace-sidebar').inert`),false);
  await b.screenshot(new URL('../../tmp/feedback-drawer-narrow.png',import.meta.url));
  await b.click('[data-nav-action=close]');await b.waitFor(`document.querySelector('#workspace-sidebar').inert`);
  await b.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await b.click('.workspace-mobile-menu');assert.equal(await b.run(`document.querySelector('#workspace-sidebar').getAnimations().length`),0);
  await b.run(`MindStellarAppearance.update({highContrast:true})`);assert.equal(await b.run(`getComputedStyle(document.querySelector('#page-learning-clock .card'),'::before').display`),'none');
 });
 assert.deepEqual(b.exceptions,[]);
});
