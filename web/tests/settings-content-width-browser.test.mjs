import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startWebServer} from '../server/main.mjs';
test('settings content fills the relocated sidebar layout under the actual legacy theme',{timeout:120000},async t=>{
 const server=await startWebServer({port:0,knowledgeFilesystem:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.navigation');
 await b.click('[data-nav-page="settings"]');
 for(const section of ['data','appearance','plugins','other']){
  await b.click(`[data-settings-section="${section}"]`);
  const r=await b.run('(()=>{const shell=document.querySelector(".settings-workspace").getBoundingClientRect(),body=document.querySelector("#settings-workspace-content").getBoundingClientRect();return {shell:shell.width,body:body.width};})()');assert.ok(r.body>=r.shell-4,JSON.stringify({section,...r}));
 }
 await b.click('[data-settings-section="data"]');await b.screenshot(new URL('../../tmp/settings-width-desktop.png',import.meta.url));
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await b.run('document.documentElement.style.fontSize="20px"');await b.screenshot(new URL('../../tmp/settings-width-narrow.png',import.meta.url));assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth+1'),true);
 assert.deepEqual(b.exceptions,[]);
});
