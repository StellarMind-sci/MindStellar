import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';
test('formal page persists reminder navigation and automatically delivers with browser audio',{timeout:90000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.addScriptToEvaluateOnNewDocument',{source:`window.__qaNow=Date.now();Date.now=()=>window.__qaNow;window.__notices=[];window.Notification=class{static permission='granted';constructor(title,options){__notices.push({title,options});}close(){}};window.__audioStarts=0;const originalStart=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...args){__audioStarts++;return originalStart.apply(this,args);};`});
 await b.call('Page.navigate',{url:new URL('../知星MindStellar-v1.0.html',import.meta.url).href});await b.waitFor('!!window.MindStellarExperience?.reminders');
 await b.run('openSettings();selectSettingsSection("pages")');
 assert.equal(await b.run('!!document.querySelector("[data-page-id=reminders]")'),true);
 await b.run('moveSettingsPage("reminders","homepage",0);setSettingsDefaultPage("reminders");closeSettings()');
 await b.run('window.__reloadMarker=true');await b.call('Page.reload');await b.waitFor('!window.__reloadMarker&&!!window.MindStellarExperience?.reminders');
 assert.equal(await b.run('document.querySelector("#page-reminders").classList.contains("active")'),true);
 assert.equal(await b.run('window.__mindstellarExperienceApi.getState().settings.homepageTabs[0]'),'reminders');
 await b.run(`document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));window.__due=Math.floor(__qaNow/60000)*60000+60000;window.__dueDate=new Date(__due);window.__rule={id:'qa-auto',title:'准备参加讨论',location:'图书馆 302',note:'带上笔记',kind:'time',source:{type:'custom'},date:[__dueDate.getFullYear(),String(__dueDate.getMonth()+1).padStart(2,'0'),String(__dueDate.getDate()).padStart(2,'0')].join('-'),time:String(__dueDate.getHours()).padStart(2,'0')+':'+String(__dueDate.getMinutes()).padStart(2,'0'),createdAt:__qaNow,triggers:[{anchor:'start',offsetMinutes:0}],repeat:{frequency:'once'},presentation:{banner:true,system:true,sound:true}};window.MindStellarExperience.reminders.saveRule(__rule)`);
 assert.equal(await b.run('__notices.length'),0);
 await b.run('__qaNow=__due+1000');
 await b.waitFor('window.__mindstellarExperienceApi.getState().reminders.history.some(h=>h.ruleId==="qa-auto")','automatic interval delivers without manual tick');
 assert.equal(await b.run('__notices.length'),1);assert.equal(await b.run('__audioStarts'),1);assert.equal(await b.run('!!document.querySelector(".reminder-banner")'),true);
 await mkdir(new URL('../../docs/qa/reminders-2026-10-15/',import.meta.url),{recursive:true});
 await b.call('Emulation.setDeviceMetricsOverride',{width:1138,height:676,deviceScaleFactor:1,mobile:false});
 await b.run('document.querySelector(".reminder-banner")?.remove();switchPage("reminders")');
 await b.screenshot(fileURLToPath(new URL('../../docs/qa/reminders-2026-10-15/center-desktop.png',import.meta.url)));
 await b.click('[data-edit="qa-auto"]');
 assert.ok(await b.run('(()=>{const r=document.querySelector("dialog[data-reminder-editor]").getBoundingClientRect();return Math.abs(r.x+r.width/2-innerWidth/2)<2&&Math.abs(r.y+r.height/2-innerHeight/2)<2})()'),'editor centered on both axes');
 await b.screenshot(fileURLToPath(new URL('../../docs/qa/reminders-2026-10-15/editor-desktop.png',import.meta.url)));
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 await b.screenshot(fileURLToPath(new URL('../../docs/qa/reminders-2026-10-15/editor-mobile.png',import.meta.url)));
 assert.ok(await b.run('document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth'));
 assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});

