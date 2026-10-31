import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {startChrome} from '../../web/tests/helpers/chrome-browser.mjs';
const output=new URL('./',import.meta.url);
const b=await startChrome();
try {
 await b.call('Network.setBlockedURLs',{urls:['https://*','*/api/ai/*','*/api/advisor/*','*/api/codex/*']});
 await b.call('Page.navigate',{url:'http://127.0.0.1:18765/'});
 await b.waitFor('!!window.MindStellarExperience');
 await b.click('[aria-label="打开设置"]');
 await b.click('[data-settings-section="plugins"]');
 const installed=await b.run('!!document.querySelector(`[data-plugin-open="skill-tree"]`)');
 if (!installed) {
  await b.click('[aria-label="安装技能树"]');
  await b.waitFor('!!document.querySelector(`[data-plugin-open="skill-tree"]`)');
 }
 await b.click('[data-plugin-open="skill-tree"]');
 await b.waitFor('document.querySelector(`#page-tree.active .skill-workspace`)');
 const initial=await b.run('({url:location.href,ready:MindStellarExperience.skillTree.isReady(),nodes:document.querySelectorAll(`[data-skill-node]`).length,active:document.querySelector(`.page.active`)?.id,empty:!!document.querySelector(`[data-action="new-tree"]`)})');
 if (!initial.nodes) {
  await b.click('[data-action="templates"]');
  await b.click('[data-template="builtin-learning"]');
  await b.waitFor('document.querySelectorAll(`[data-skill-node]`).length===2');
 }
 const count=await b.run('document.querySelectorAll(`[data-skill-node]`).length');
 await b.screenshot(new URL('entry-desktop.png',output));
 await b.call('Page.reload',{ignoreCache:true});
 await b.waitFor('!!window.MindStellarExperience');
 await b.click('[aria-label="打开设置"]');
 await b.click('[data-settings-section="plugins"]');
 await b.click('[data-plugin-open="skill-tree"]');
 await b.waitFor('document.querySelector(`#page-tree.active .skill-workspace`)');
 assert.equal(await b.run('document.querySelectorAll(`[data-skill-node]`).length'),count);
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.screenshot(new URL('entry-narrow.png',output));
 const final=await b.run('({nodes:document.querySelectorAll(`[data-skill-node]`).length,overflow:document.documentElement.scrollWidth>innerWidth,oldShell:!!document.querySelector(`#tree-svg`),ready:MindStellarExperience.skillTree.isReady()})');
 assert.equal(final.overflow,false);
 assert.equal(final.oldShell,false);
 assert.equal(final.ready,true);
 assert.equal(b.exceptions.length,0);
 const result={initial,final,exceptions:b.exceptions.length,installedByUI:!installed,createdTemplateByUI:!initial.nodes,reloadPreserved:true};
 writeFileSync(new URL('entry-probe-result.json',output),JSON.stringify(result,null,2));
 console.log(JSON.stringify(result));
} finally {await b.close();}