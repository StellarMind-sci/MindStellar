import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('official HTTPS web app detects the extension on first use with its restricted bridge',async()=>{
 const origin='https://mindstellar.pages.dev';
 const manifest=JSON.parse(await readFile(new URL('../browser-extension/manifest.json',import.meta.url)));
 const scripts=manifest.content_scripts.filter(s=>s.matches.includes(origin+'/*')).flatMap(s=>s.js);
 assert.deepEqual(scripts,['app-bridge.js','study-link.js']);
});


test('ordinary hosts cannot invoke the extension executor or use privileged web launch',async()=>{
 const {createWebControl}=await import('../browser-extension/web-control.mjs');
 const chrome={runtime:{getURL:p=>'chrome-extension://fixture/'+p,onConnect:{addListener(){}}},tabs:{}};
 const control=createWebControl(chrome),sender={frameId:0,documentId:'doc',tab:{id:2,windowId:3},url:'https://other.example/'};
 await assert.rejects(control.openSchool(sender,'https://school.example'),/知星/);
 await assert.rejects(control.execute({command:'page',tabId:23}, {...sender,url:'https://mindstellar.pages.dev/'}),/失效/);
});
test('an authorized target blocked by the browser gives a site-specific recovery hint without revealing the page URL',async()=>{
 const {createWebControl}=await import('../browser-extension/web-control.mjs');
 const url='https://example.edu/private/learner-123',origin=new URL(url).origin;
 const chrome={runtime:{getURL:p=>'chrome-extension://fixture/'+p,onConnect:{addListener(){}}},
  tabs:{get:async id=>({id,url})},storage:{local:{get:async()=>({})},session:{get:async key=>({[key]:true})}},
  scripting:{executeScript:async()=>{throw Error('Cannot access contents of url '+url+'. Extension manifest must request permission.');}}};
 const control=createWebControl(chrome);
 const sender={url:chrome.runtime.getURL('desktop-academic.html')+'#handoff',frameId:0};
 await assert.rejects(control.execute({tabId:5,url,panelId:'panel',grantSession:'ticket',command:'academic'},sender),error=>
  error.message.includes('网站访问设置')&&!error.message.includes(origin)&&!error.message.includes('learner-123'));
});
