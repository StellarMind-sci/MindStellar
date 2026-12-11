import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
test('both important event editors preserve undated records across reopen',{timeout:90000},async()=>{
 const b=await startChrome();try{
  await b.call('Page.navigate',{url:new URL('../知星MindStellar-v1.0.html',import.meta.url).href});
  await b.waitFor('!!window.MindStellarExperience?.reminders');
  await b.run(`window.__mindstellarExperienceApi.commit(s=>{s.keyDates=[];}).then(()=>switchPage('reminders'))`);
  await b.click('[data-important-new]');await b.fill('[data-important-form] [name=label]','合成待定事件');
  await b.click('[data-important-save]');
  assert.equal(await b.run('window.__mindstellarExperienceApi.getState().keyDates.length'),1,'save with empty date must commit');
  assert.equal(await b.run('window.__mindstellarExperienceApi.getState().keyDates[0].date'),'');
  assert.equal(await b.run('document.querySelector("[data-important-remind]").disabled'),true);
  await b.click('[data-important-edit]');
  assert.equal(await b.run('document.querySelector("[data-important-form] [name=date]").value'),'');
  await b.click('[data-important-cancel]');
  await b.run('openKeyDatesModal()');await b.fill('#key-dates-list [data-field=label]','合成待定事件更新');
  assert.equal(await b.run('saveKeyDates()'),true);
  assert.equal(await b.run('window.__mindstellarExperienceApi.getState().keyDates[0].date'),'');
  await b.run('openKeyDatesModal()');
  assert.equal(await b.run('document.querySelector("#key-dates-list [data-field=label]").value'),'合成待定事件更新');
  assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});
