import test, {before,after} from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
let browser;
before(async()=>{browser=await startChrome();await browser.call('Page.navigate',{url:new URL('../知星MindStellar-v1.0.html',import.meta.url).href});await browser.waitFor('!!window.MindStellarExperience&&!!window.__mindstellarExperienceApi');});
after(async()=>{await browser?.close();});
test('formal reminders live in page management and open as a full page',async()=>{
 assert.equal(await browser.run('!!document.querySelector("[data-settings-section=reminders]")'),false);
 assert.equal(await browser.run('window.__mindstellarExperienceApi.getState().settings.homepageTabs.includes("reminders")'),false);
 await browser.run('switchPage("reminders")');
 await browser.waitFor('!!document.querySelector("#reminders-page-panel [data-reminder-new]")');
 assert.equal(await browser.run('document.querySelector("#page-reminders").classList.contains("active")'),true);
 assert.equal(await browser.run('typeof window.MindStellarExperience.reminders.openEditor'),'function');
 assert.equal(await browser.run('document.querySelector("#reminders-page-panel").textContent.includes("历史")'),true);
});
test('formal task and event rows open linked reminder editors and keep optional time fields',async()=>{
 await browser.run(`window.__mindstellarExperienceApi.commit(s=>{s.tasks=[{id:'reminder-integration-task',title:'报告提交',subject:'实验',priority:'medium',deadline:'2026-10-20',deadlineTime:'16:45',completed:false,createdAt:'2026-10-14T00:00:00Z'}];s.events=[{id:'reminder-integration-event',title:'实验讨论',date:'2026-10-20',startTime:'14:00',endTime:'15:30',completed:false,records:[]}];}).then(()=>window.__mindstellarExperienceApi.refresh())`);
 await browser.run('switchPage("learning-clock")');
 assert.equal(await browser.run('!!document.querySelector("[data-reminder-source-type=task][data-reminder-source-id=reminder-integration-task]")'),true);
 assert.equal(await browser.run('!!document.querySelector("#task-deadline-time")'),true);
 await browser.click('[data-reminder-source-type=task][data-reminder-source-id=reminder-integration-task]');
 await browser.waitFor('!!document.querySelector("dialog[data-reminder-editor][open]")');
 assert.equal(await browser.run('document.querySelector("[name=sourceType]").value'),'task');
 assert.equal(await browser.run('document.querySelector("[name=sourceId]").value'),'reminder-integration-task');
 assert.equal(await browser.run('document.querySelector("[name=date]").value'),'2026-10-20');
 assert.equal(await browser.run('document.querySelector("[name=time]").value'),'16:45');
 await browser.click('[data-reminder-save]');
 await browser.waitFor('!document.querySelector("dialog[data-reminder-editor]")');
 assert.equal(await browser.run('window.__mindstellarExperienceApi.getState().reminders.rules.some(r=>r.source.id==="reminder-integration-task")'),true);
 await browser.run('switchPage("events");renderEvents()');
 assert.equal(await browser.run('!!document.querySelector("[data-reminder-source-type=event][data-reminder-source-id=reminder-integration-event]")'),true);
 assert.equal(await browser.run('!!document.querySelector("#event-start-time")&&!!document.querySelector("#event-end-time")'),true);
 assert.deepEqual(browser.exceptions,[]);
});

test('timetable detail and important-day editor share reminder rules',async()=>{
 await browser.run(`window.__mindstellarExperienceApi.commit(s=>{s.keyDates=[{id:'qa-birthday',label:'生日',date:'2000-10-20'}];s.timetable.plans=[{id:'qa-plan',name:'验收课表',startDate:'2026-10-19',weekCount:4,active:true,cards:[{id:'qa-card',type:'general',title:'讨论',startTime:'10:00',endTime:'11:00',weekdays:[1],weekRule:{mode:'all',weeks:[1,2,3,4]}}]}];s.timetable.selectedPlanId='qa-plan';})`);
 await browser.run('switchPage("timetable");openTimetableReminderSource({type:"timetable",planId:"qa-plan",id:"qa-card"})');
 await browser.click('[data-v2-action=remind-card]');
 await browser.waitFor('!!document.querySelector("dialog[data-reminder-editor][open]")');
 assert.equal(await browser.run('document.querySelector("[name=sourceId]").value'),'qa-plan|qa-card');
 await browser.click('[data-reminder-save]');await browser.waitFor('!document.querySelector("dialog[data-reminder-editor]")');
 await browser.run('openImportantEvents()');await browser.click('[data-reminder-source-type=important-day][data-reminder-source-id=qa-birthday]');
 assert.equal(await browser.run('document.querySelector("[name=frequency]").value'),'yearly');
 await browser.click('[data-reminder-save]');await browser.waitFor('!document.querySelector("dialog[data-reminder-editor]")');
 assert.equal(await browser.run('window.__mindstellarExperienceApi.getState().reminders.rules.some(r=>r.source.id==="qa-birthday")'),true);
 assert.deepEqual(browser.exceptions,[]);
});
test('history completion writes source once, retains SP and survives reload',async()=>{
 await browser.run(`window.__mindstellarExperienceApi.commit(s=>{s.reminders.history.push({id:'qa-history-task',ruleId:s.reminders.rules.find(r=>r.source.id==='reminder-integration-task').id,at:Date.now(),title:'报告提交',source:{type:'task',id:'reminder-integration-task'},status:'delivered'});})`);
 await browser.run('openSettings();selectSettingsSection("reminders")');await browser.click('[data-reminder-tab=history]');
 await browser.click('[data-action=complete][data-id=qa-history-task]');
 await browser.waitFor('window.__mindstellarExperienceApi.getState().tasks[0].completed');
 assert.equal(await browser.run('document.querySelector("[data-reminder-source-id=reminder-integration-task]").closest(".task-item").classList.contains("completed")'),true,'real history button refreshes source task card');
 const before=await browser.run('JSON.stringify(window.__mindstellarExperienceApi.getState().spHistory)');
 await browser.run('window.MindStellarExperience.reminders.action("qa-history-task","complete")');
 assert.equal(await browser.run('JSON.stringify(window.__mindstellarExperienceApi.getState().spHistory)'),before);
 assert.equal(await browser.run('window.__mindstellarExperienceApi.getState().tasks[0].completed'),true);
 await browser.run('window.__reloadMarker=true');await browser.call('Page.reload');await browser.waitFor('!window.__reloadMarker&&!!window.MindStellarExperience');
 assert.equal(await browser.run('window.__mindstellarExperienceApi.getState().reminders.history.find(h=>h.id==="qa-history-task").status'),'handled');
 assert.equal(await browser.run('window.__mindstellarExperienceApi.getState().tasks[0].completed'),true);
 assert.deepEqual(browser.exceptions,[]);
});

test('important event edits stay in a draft until saved and use the same reminder source',async()=>{
 await browser.run('openKeyDatesModal()');
 await browser.fill('#key-dates-list [data-field=label]','未保存的更改');
 await browser.run('closeModal("key-dates-modal");openKeyDatesModal()');
 assert.equal(await browser.run('document.querySelector("#key-dates-list [data-field=label]").value'),'生日');
 await browser.fill('#key-dates-list [data-field=label]','我的生日');
 await browser.click('#key-dates-list [data-reminder-save-key-dates]');
 await browser.waitFor('!!document.querySelector("dialog[data-reminder-editor][open]")');
 assert.equal(await browser.run('window.__mindstellarExperienceApi.getState().keyDates[0].label'),'我的生日');
 assert.equal(await browser.run('document.querySelector("[name=sourceId]").value'),'qa-birthday');
 assert.equal(await browser.run('document.querySelector("#key-dates-modal").classList.contains("open")'),false);
 await browser.click('[data-close]');
 assert.deepEqual(browser.exceptions,[]);
});
