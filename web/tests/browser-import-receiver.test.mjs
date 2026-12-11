import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';
const capture=JSON.parse(await readFile(new URL('./fixtures/academic-ahnu-sanitized.json',import.meta.url)));
test('receiver acknowledges preview, rejects closed target and never saves automatically',{timeout:120000},async()=>{
 const b=await startChrome();try{
  await b.call('Page.navigate',{url:new URL('../知星MindStellar-v1.0.html',import.meta.url).href});
  await b.waitFor('document.readyState==="complete" && !!window.openTimetableImportModal');await b.run('openTimetableImportModal()');await b.waitFor('!!window.pdfjsLib');
  await b.run('window.qaBefore=JSON.stringify(window.__mindstellarPageBridge.getState());window.qaAck=[];document.addEventListener("mindstellar-academic-ack",e=>qaAck.push(e.detail));openTimetableImportModal();selectTimetableImportSource("academic")');
  const send=(id,payload=capture)=>b.run(`document.dispatchEvent(new CustomEvent('mindstellar-academic-result',{detail:{requestId:${JSON.stringify(id)},payload:${JSON.stringify(payload)}}}))`);
  await send('one');await b.waitFor('qaAck.length===1');
  assert.equal(await b.run('qaAck[0].ok'),true);
  assert.equal(await b.run('JSON.stringify(window.__mindstellarPageBridge.getState())===qaBefore'),true);
  await send('one');await b.waitFor('qaAck.length===2');
  assert.equal(await b.run('qaAck[1].ok'),true);
  await send('bad',{});await b.waitFor('qaAck.length===3');assert.equal(await b.run('qaAck[2].ok'),false);
  await b.click('[data-import-action="close"]');await send('closed');await b.waitFor('qaAck.length===4');assert.equal(await b.run('qaAck[3].ok'),false);
  await b.run('openTimetableImportModal();document.querySelector("#academic-url").value=""');await b.click('[data-import-action="academic-open"]');
  assert.match(await b.run('document.querySelector("#timetable-import-status").textContent'),/先选择/);
  await b.click('[data-import-action="browser-install"]');
  await b.waitFor('document.activeElement?.closest("[data-plugin-id=mindstellar-browser]")');
  await b.click('[data-plugin-id="mindstellar-browser"] [data-action="browser-install"]');
  assert.match(await b.run('document.querySelector("#mindstellar-browser-install").textContent'),/尚未上架/);
  await b.screenshot(new URL('../../tmp/browser-install-desktop.png',import.meta.url));
  await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await b.screenshot(new URL('../../tmp/browser-install-narrow.png',import.meta.url));
 }finally{await b.close();}
});
