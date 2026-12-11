import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {startChrome} from './helpers/chrome-browser.mjs';
const bundle=await build({stdin:{contents:`import {initializeReminders} from './web/modules/reminders-runtime.mjs';window.initializeReminders=initializeReminders;`,resolveDir:fileURLToPath(new URL('../../',import.meta.url))},bundle:true,write:false,format:'iife',platform:'browser'});
test('no-history banners remain actionable across silent batches and expose every pending item',{timeout:90000},async()=>{const b=await startChrome();try{
 await b.run(bundle.outputFiles[0].text);
 await b.run(`window.now=Date.parse('2026-10-15T09:00:00');window.views=[];window.state={reminders:{settings:{historyRetention:'none'},rules:['a','b','silent'].map(id=>({id,title:'提醒'+id,source:{type:'custom',id},kind:'time',date:'2026-10-15',time:id==='silent'?'09:01':'09:00',createdAt:now-60000,triggers:[{anchor:'start',offsetMinutes:0}],presentation:{banner:true,silent:id==='silent',sound:false,system:false}}))}};window.runtime=initializeReminders({getState:()=>state,clock:()=>now,autoStart:false,allowUnlockedScheduler:true,openSource:s=>views.push(s.id),commit:async fn=>{const d=structuredClone(state);fn(d);state=d;}});runtime.tick(now)`);
 assert.equal(await b.run('state.reminders.history.length'),0);
 assert.equal(await b.run('document.querySelector(".reminder-banner strong").textContent'),'提醒a');
 await b.run('now+=60000;runtime.tick(now)');
 await b.click('[data-banner-snooze]');await b.click('[data-snooze-preset="5"]');
 await b.waitFor('state.reminders.pendingSnoozes.length===1');
 assert.equal(await b.run('state.reminders.pendingSnoozes[0].ruleId'),'a');
 assert.equal(await b.run('document.querySelector(".reminder-banner strong").textContent'),'提醒b');
 await b.click('[data-banner-open]');assert.deepEqual(await b.run('views'),['b']);assert.equal(await b.run('!!document.querySelector(".reminder-banner")'),false);
 assert.equal(await b.run('state.reminders.history.length'),0);assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}});

test('no-history system notification opens actionable transient reminders',{timeout:90000},async()=>{const b=await startChrome();try{
 await b.run(bundle.outputFiles[0].text);
 await b.run(`window.notices=[];window.Notification=class{static permission='granted';constructor(){notices.push(this)}close(){}};window.now=Date.parse('2026-10-15T09:00:00');window.state={reminders:{settings:{historyRetention:'none'},rules:[{id:'a',title:'系统提醒',source:{type:'custom'},kind:'time',date:'2026-10-15',time:'09:00',createdAt:now-60000,triggers:[{anchor:'start',offsetMinutes:0}],presentation:{banner:false,system:true,sound:false}}]}};window.runtime=initializeReminders({getState:()=>state,clock:()=>now,autoStart:false,allowUnlockedScheduler:true,commit:async fn=>{const d=structuredClone(state);fn(d);state=d;}});runtime.tick(now)`);
 assert.equal(await b.run('notices.length'),1);assert.equal(await b.run('!!document.querySelector(".reminder-banner")'),false);
 await b.run('notices[0].onclick()');assert.equal(await b.run('document.querySelector(".reminder-banner strong")?.textContent'),'系统提醒');
 await b.click('[data-banner-complete]');await b.waitFor('!document.querySelector(".reminder-banner")');assert.equal(await b.run('state.reminders.history.length'),0);
 assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}});
