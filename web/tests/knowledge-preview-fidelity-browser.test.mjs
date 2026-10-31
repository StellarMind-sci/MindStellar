import test from 'node:test';
import assert from 'node:assert/strict';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';
import {knowledgeSections} from '../modules/knowledge-formats.mjs';
test('sections preserve original source without inserting navigation labels',()=>{
 for(const text of ['', '#', '#   ', 'plain text', '# Title\n\n## First\ntext\n## Second\nmore', 'intro\n## Heading\nbody', '```md\n## fenced\n```\n## Actual\nbody'])assert.equal(knowledgeSections({name:'fixture.md',text}).items.map(x=>x.source).join(''),text);
});
test('empty and heading-only Markdown previews are faithful, live preview includes all chapters',{timeout:90000},async t=>{
 const server=await startWebServer({knowledgeFilesystem:false,port:18823});t.after(()=>server.close());const b=await startChrome();t.after(()=>b.close());
 await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl+'knowledge-base.html'});await b.waitFor('!!window.knowledgeWorkspace');
 await b.run('knowledgeWorkspace.createNote()');await b.click('[data-action=preview]');
 for(const text of ['', '#', '# ', '#   ', '##', '##   ']){
  await b.fill('#editor',text);await b.waitFor('document.querySelector("#page").textContent.trim()===""');
  assert.equal(await b.run('document.querySelector("#page").textContent.trim()'),'');
  if(text)assert.equal(await b.run('document.querySelectorAll("#page h1,#page h2").length'),1);
 }
 const source='# 原文标题\n\n## 第一节\n第一节文字\n\n## 第二节\n第二节文字\n\n### 三级\n#### 四级\n##### 五级\n###### 六级\n\n```md\n# 代码内标题\n```';
 await b.fill('#editor',source);await b.waitFor('document.querySelector("#page").textContent.includes("第二节文字")');
 assert.equal(await b.run('document.querySelectorAll("#page h1").length'),1);assert.equal(await b.run('document.querySelectorAll("#page h2").length'),2);assert.equal(await b.run('document.querySelectorAll("#page h6").length'),1);assert.match(await b.run('document.querySelector("#page pre").textContent'),/# 代码内标题/);
 await b.screenshot(new URL('../test-results/task-6-2026-10-18-preview-fidelity.png',import.meta.url));await b.call('Emulation.setDeviceMetricsOverride',{width:720,height:800,deviceScaleFactor:1,mobile:false});await b.screenshot(new URL('../test-results/task-6-2026-10-18-preview-fidelity-narrow.png',import.meta.url));
 await b.click('[data-action=save]');await b.waitFor('document.querySelector("#save-state").textContent.includes("已保存")');await b.run('window.knowledgeWorkspace=undefined');await b.call('Page.reload');await b.waitFor('!!window.knowledgeWorkspace');
 assert.ok(await b.run('knowledgeWorkspace.docs.some(d=>d.text.includes("第二节文字"))'));assert.deepEqual(b.exceptions,[]);
});
