import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import runtime from '../scripts/page-settings-runtime.js';
test('reminders is hidden by default and participates in existing page pin/default/order persistence',()=>{
 const fresh=runtime.normalizeSettings();assert.ok(runtime.getHiddenPageOrder(fresh).includes('reminders'));assert.ok(!runtime.getHomepageTabs(fresh).includes('reminders'));
 let s=runtime.movePage(fresh,'reminders','homepage',0);s=runtime.setDefaultPage(s,'reminders');s=runtime.normalizeSettings(JSON.parse(JSON.stringify(s)));assert.equal(s.homepageTabs[0],'reminders');assert.equal(s.defaultPage,'reminders');s=runtime.movePage(s,'reminders','hidden',0);assert.equal(s.hiddenPageOrder[0],'reminders');assert.notEqual(s.defaultPage,'reminders');
});
test('formal reminder page has one route and reuses important event data',async()=>{
 const html=await readFile(new URL('../知星MindStellar-v1.0.html',import.meta.url),'utf8');assert.match(html,/<main class="page" id="page-reminders">/);assert.doesNotMatch(html,/data-settings-section="reminders"/);assert.match(html,/id="important-events-list"/);assert.match(html,/function renderImportantEvents/);
});
