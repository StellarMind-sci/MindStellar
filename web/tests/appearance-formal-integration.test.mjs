import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';
const output=fileURLToPath(new URL('../../tmp/oct14-qa/',import.meta.url));
test('formal pages apply light/dark palettes and selected font at 10–30px without phone overflow',{timeout:90000},async t=>{
 const server=await startWebServer({port:0,knowledgeFilesystem:false,localDirectory:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();mkdirSync(output,{recursive:true});
 try{
  await b.call('Network.setBlockedURLs',{urls:['https://*']});
  await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience&&!!window.MindStellarAppearance');
  await b.run(`document.head.insertAdjacentHTML('beforeend','<style>*{transition:none!important;animation:none!important}</style>');window.__mindstellarExperienceApi.commit(s=>{s.settings.enabledModules=[...new Set([...(s.settings.enabledModules||[]),'health','events'])];}).then(()=>{window.MindStellarExperience.advisor.hydrate();window.__mindstellarExperienceApi.refresh();})`);
  await b.run(`MindStellarExperience.plugins.install('ai-advisor')`);
  async function settings(){await b.run('openSettings();selectSettingsSection("appearance");document.querySelector(".settings-appearance-card details").open=true;scrollTo(0,0)');}
  await settings();await b.fill('select[data-appearance-font]','serif');assert.equal(await b.run('MindStellarAppearance.get().theme.font.kind'),'serif');
  const cases=[['learning-clock','.card'],['timetable','.tt-planner'],['health','.hx-card'],['report','.rx-panel']];
  for(const mode of ['light','dark']){
   await settings();await b.click('[data-appearance-mode='+mode+']');
   await b.click('[data-appearance-color=background]');await b.fill('[data-color-popover=background] .appearance-hex',mode==='dark'?'#101827':'#FFF8EF');await b.click('[data-color-popover=background] [data-color-close]');
   await b.click('[data-appearance-color=accent]');await b.fill('[data-color-popover=accent] .appearance-hex',mode==='dark'?'#78AAFF':'#315DAD');await b.click('[data-color-popover=accent] [data-color-close]');
   await b.call('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});await b.screenshot(output+'appearance-'+mode+'-desktop.png');
   await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
   for(const size of [10,30]){
    await settings();await b.fill('input[type=number][data-appearance-size]',String(size));
    for(const [page,selector] of cases){
     await b.run(`switchPage(${JSON.stringify(page)});scrollTo(0,0)`);
     const sample=await b.run(`(()=>{const root=document.documentElement,node=document.querySelector('#page-'+${JSON.stringify(page)}+' '+${JSON.stringify(selector)});if(!node)return null;const c=getComputedStyle(node),colors=['--bg','--bg-card','--bg-soft','--surface-hover'].map(v=>{const e=document.createElement('i');e.style.color='var('+v+')';document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c;});return {scheme:root.dataset.appearanceScheme,font:c.fontFamily,bg:c.backgroundColor,colors,overflow:root.scrollWidth>innerWidth,scale:getComputedStyle(root).getPropertyValue('--appearance-font-scale')}})()`);
     assert.ok(sample,page+' renders real card');assert.equal(sample.scheme,mode);assert.match(sample.font,/Noto Serif SC/,page+' uses selected font');assert.ok(sample.colors.includes(sample.bg),page+' surface uses theme palette: '+sample.bg);assert.equal(sample.overflow,false,page+' fits phone');assert.ok(Math.abs(Number(sample.scale)-size/14)<.001);
     if(size===30)await b.screenshot(output+page+'-'+mode+'-30.png');
    }
    for(const section of ['data','reminders','advisor']){
     await b.run(`openSettings();selectSettingsSection(${JSON.stringify(section)});scrollTo(0,0)`);
     assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth'),true,section+' fits phone');
     if(section==='data')assert.equal(await b.run('[...document.querySelectorAll(".msdm-card h3,.msdm-button")].every(e=>e.querySelector("svg"))'),true,'data titles and actions retain SVG icons');
    }
    assert.equal(await b.run('window.MindStellarExperience.advisor.open()'),true);
    assert.equal(await b.run('(()=>{const p=document.querySelector("#ai-advisor-window"),r=p.getBoundingClientRect();return !p.hidden&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()'),true,'chat stays inside phone viewport');
    assert.match(await b.run('getComputedStyle(document.querySelector("#ai-advisor-window textarea")).fontFamily'),/Noto Serif SC/);
    if(size===30)await b.screenshot(output+'chat-'+mode+'-30.png');
    await b.run('document.querySelector("#ai-advisor-window").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
   }
  }
  assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});
