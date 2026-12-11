import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createPersonalServer} from '../server/personal-server.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';
test('nationwide directory searches by code and only selects verified entries in actual import UI',{timeout:90000},async()=>{
 const server=await createPersonalServer({connection:{request:async()=>({})},webRoot:fileURLToPath(new URL('../',import.meta.url))});let b;
 try{
  b=await startChrome();await b.call('Network.setBlockedURLs',{urls:['https://*']});
  await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('document.readyState==="complete" && !!window.openTimetableImportModal');await b.waitFor('!!window.MindStellarExperience?.onboarding');await b.run('document.querySelector(".onboarding[open] [data-onboarding-action=exit]")?.click()');await b.run('openTimetableImportModal()');await b.waitFor('!!document.querySelector("#academic-school-search")');
  await b.waitFor('document.querySelector("#academic-search-status").textContent.includes("3196")');
  assert.ok(await b.run('document.querySelector("#academic-school").options.length>10'));
  await b.fill('#academic-school-search','清华大学');await b.waitFor('document.querySelector("#academic-search-status").textContent.includes("找到")');
  await b.run('var s=document.querySelector("#academic-school");s.value="4111010003";s.dispatchEvent(new Event("change",{bubbles:true}))');
  assert.equal(await b.run('document.querySelector("#academic-school").selectedOptions[0].textContent'),'清华大学 · 北京市');
  assert.ok(await b.run('document.querySelector("#academic-support").textContent.length>0'));
  await b.fill('#academic-school-search','北京大学');await b.waitFor('document.querySelector("#academic-search-status").textContent.includes("找到")');
  await b.run('var s=document.querySelector("#academic-school");s.value="4111010001";s.dispatchEvent(new Event("change",{bubbles:true}))');
  assert.equal(await b.run('document.querySelector("#academic-url").value'),'');
  assert.match(await b.run('document.querySelector("#academic-support").textContent'),/待核验/);
  await b.fill('#academic-school-search','天津工业');
  await b.waitFor('!!document.querySelector("#academic-school option[value=\\"4112010058\\"]")');
  await b.run('var s=document.querySelector("#academic-school");s.value="4112010058";s.dispatchEvent(new Event("change",{bubbles:true}))');
  assert.equal(await b.run('document.querySelector("#academic-url").value'),'https://jwxs.tiangong.edu.cn/login');
  await b.fill('#academic-school-search','安徽师范大学');await b.waitFor('document.querySelector("#academic-search-status").textContent.includes("找到")');
  assert.match(await b.run('document.querySelector("#academic-school").textContent'),/安徽师范大学/);
  await b.run('var s=document.querySelector("#academic-school");s.value=[...s.options].find(o=>o.textContent.startsWith("安徽师范大学 ·")).value;s.dispatchEvent(new Event("change",{bubbles:true}))');
  assert.match(await b.run('document.querySelector("#academic-support").textContent'),/已核验/);
  assert.match(await b.run('document.querySelector("#academic-url").value'),/^https?:\/\//);
  await b.screenshot(new URL('../../tmp/university-search-desktop.png',import.meta.url));
  await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await b.screenshot(new URL('../../tmp/university-search-narrow.png',import.meta.url));
  assert.ok(await b.run('document.documentElement.scrollWidth<=innerWidth'));
 }finally{await b?.close();await server.close();}
});
