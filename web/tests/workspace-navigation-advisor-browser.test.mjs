import test from 'node:test';
import assert from 'node:assert/strict';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('extension settings and AI page share one conversation with floating launcher',{timeout:120000},async t=>{
 let saved=null;const server=await startWebServer({port:0,knowledgeFilesystem:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>saved,save:async value=>{saved=structuredClone(value);}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.navigation');
 await b.run(`__mindstellarExperienceApi.commit(draft=>{for(const id of ['ai-advisor','knowledge-base','skill-tree'])draft.settings.plugins[id]={status:'installed',enabled:true,visible:true,version:'1.0.0'};})`);
 await b.waitFor('!!document.querySelector("[data-nav-settings=advisor]")');
 assert.equal(await b.run('document.querySelectorAll("[data-nav-handle],[data-nav-sort],[draggable=true].workspace-nav-row").length'),0);
 assert.equal(await b.run('document.querySelector("[data-nav-page=health]").parentElement.querySelectorAll("[data-nav-settings]").length'),0);
 assert.equal(await b.run('document.querySelector("[data-nav-page=events]").parentElement.querySelectorAll("[data-nav-settings]").length'),0);
 await b.run('document.querySelector("[data-nav-page=learning-clock]").focus()');
 assert.equal(await b.run('getComputedStyle(document.querySelector("[data-nav-settings=advisor]")).opacity'),'0');
 await b.run('document.querySelector("[data-nav-settings=advisor]").focus()');assert.equal(await b.run('getComputedStyle(document.querySelector("[data-nav-settings=advisor]")).opacity'),'1');
 for(const section of ['advisor','knowledge','skills']){await b.run(`document.querySelector('[data-nav-settings=${section}]').focus()`);await b.click(`[data-nav-settings=${section}]`);await b.waitFor(`document.querySelector('[data-settings-section=${section}][aria-current=page]')`);await b.click('.settings-back-button');}
 await b.run('document.querySelector("[data-nav-settings=reminders]").focus()');await b.click('[data-nav-settings="reminders"]');await b.waitFor('document.querySelector("[data-reminder-tab=settings][aria-selected=true]")');
 await b.click('[data-nav-page="ai-advisor"]');await b.waitFor('document.querySelector("#page-ai-advisor.active #ai-advisor-window[data-advisor-page]")');
 assert.equal(await b.run('document.querySelectorAll("#ai-advisor-window").length'),1);
 await b.run(`window.savedAdvisorPanel=document.querySelector('#ai-advisor-window');document.querySelector('#ai-advisor-input').value='保留主页面草稿';`);
 const layout=await b.run(`(()=>{const r=document.querySelector('#ai-advisor-window').getBoundingClientRect(),s=document.querySelector('#workspace-sidebar').getBoundingClientRect();return {left:r.left,sidebar:s.right,width:r.width,height:r.height,view:innerWidth};})()`);assert.ok(Math.abs(layout.left-layout.sidebar)<2);assert.ok(Math.abs(layout.width-(layout.view-layout.sidebar))<2,JSON.stringify(layout));assert.ok(layout.height>600);
 await b.screenshot(new URL('../../tmp/navigation-advisor-desktop.png',import.meta.url));
 await b.click('[data-nav-page="learning-clock"]');assert.equal(await b.run('document.querySelector("#ai-advisor-window").getClientRects().length'),0);await b.click('#ai-advisor-launcher');assert.equal(await b.run('document.querySelector("#ai-advisor-input").value'),'保留主页面草稿');assert.equal(await b.run('document.querySelector("#ai-advisor-window")===savedAdvisorPanel'),true);
 await b.click('[data-nav-page="ai-advisor"]');assert.equal(await b.run('document.querySelector("#ai-advisor-input").value'),'保留主页面草稿');
 await b.click('#ai-advisor-launcher');await b.waitFor('!document.querySelector("#ai-advisor-window").hasAttribute("data-advisor-page")');assert.equal(await b.run('document.querySelector("#ai-advisor-window")===savedAdvisorPanel'),true);assert.equal(await b.run('document.querySelector("#ai-advisor-input").value'),'保留主页面草稿');assert.ok(await b.run('document.querySelector("#ai-advisor-window").getBoundingClientRect().width<600'));
 await b.click('[data-nav-page="ai-advisor"]');
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await b.call('Emulation.setTouchEmulationEnabled',{enabled:true});await b.run('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
 assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth+1'),true);assert.equal(await b.run('document.querySelector("#ai-advisor-window").getBoundingClientRect().bottom<=innerHeight+1'),true);await b.screenshot(new URL('../../tmp/navigation-advisor-narrow.png',import.meta.url));
 await b.click('.workspace-mobile-menu');assert.equal(await b.run('getComputedStyle(document.querySelector("[data-nav-settings=advisor]")).opacity'),'1');await b.click('[data-nav-settings="advisor"]');await b.waitFor('document.querySelector("#workspace-sidebar.is-settings:not(.is-open)")');
 await b.run(`__mindstellarExperienceApi.commit(draft=>{draft.settings.plugins['ai-advisor'].enabled=false;})`);await b.waitFor('!document.querySelector("[data-nav-page=ai-advisor]")');assert.equal(await b.run(`__mindstellarExperienceApi.workspace.navigate('ai-advisor')`),false);
 assert.deepEqual(b.exceptions,[]);
});
