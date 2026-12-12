import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';

test('notice renders three direct actions, countdown, narrow dark layout and expired action feedback',{skip:process.env.MINDSTELLAR_FLOW_NOTICE_SMOKE!=='1',timeout:45000},async t=>{
 const browser=await startChrome();t.after(()=>browser.close());
 await browser.call('Page.navigate',{url:'about:blank'});
 await browser.run(`window.__messages=[];window.chrome={runtime:{id:'isolated',onMessage:{addListener:fn=>window.__noticeListener=fn},sendMessage:async data=>{__messages.push(data);return {ok:false};}}};const attach=Element.prototype.attachShadow;Element.prototype.attachShadow=function(options){const root=attach.call(this,options);window.__noticeRoot=root;return root;};`);
 await browser.run(await readFile(new URL('../flow-extension/notice.js',import.meta.url),'utf8'));
 await browser.run(`__noticeListener({type:'flow-notice',notice:{classification:'grey',value:'https://study.test/',sessionId:'isolated',eventId:'isolated:1',deadline:null}},{id:'isolated'},()=>{});`);
 assert.deepEqual(await browser.run(`Array.from(__noticeRoot.querySelectorAll('button'),x=>x.textContent)`),['允许学习','列入禁止','返回学习']);
 for(let i=0;i<3;i++){await browser.run(`__noticeRoot.querySelectorAll('button')[${i}].click()`);await browser.waitFor(`__messages.length===${i+1} && !__noticeRoot.querySelector('button').disabled`);}
 assert.deepEqual(await browser.run('__messages.map(x=>x.choice)'),['allow','block','return']);
 assert.match(await browser.run(`__noticeRoot.querySelector('[data-feedback]').textContent`),/失效/);
 await browser.call('Emulation.setDeviceMetricsOverride',{width:360,height:720,deviceScaleFactor:1,mobile:false});await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
 assert.equal(await browser.run(`(()=>{const rect=__noticeRoot.host.getBoundingClientRect();return rect.left>=0&&rect.right<=innerWidth})()`),true);
 await browser.screenshot(new URL('../test-results/flow-notice-grey-dark.png',import.meta.url));
 await browser.run(`__noticeListener({type:'flow-notice',notice:{classification:'block',value:'https://blocked.test/',sessionId:'isolated',eventId:'isolated:2',deadline:Date.now()+4000}},{id:'isolated'},()=>{});`);
 const before=await browser.run(`__noticeRoot.querySelector('[data-status]').textContent`);await browser.waitFor(`__noticeRoot.querySelector('[data-status]').textContent!==${JSON.stringify(before)}`);
 assert.equal(await browser.run(`__noticeRoot.querySelectorAll('button').length`),1);
 await browser.screenshot(new URL('../test-results/flow-notice-block-dark.png',import.meta.url));
 await browser.run(`__noticeRoot.querySelector('h2').click()`);await browser.waitFor('__messages.length===4');assert.equal(await browser.run('__messages.at(-1).choice'),'return');
 await browser.run(`__noticeListener({type:'flow-notice',notice:{classification:'block',value:'https://blocked.test/',sessionId:'isolated',eventId:'isolated:2',deadline:Date.now()+4000,noticePhase:'paused'}},{id:'isolated'},()=>{});`);
 assert.equal(await browser.run(`__noticeRoot.querySelector('[data-status]').textContent`),'心流已暂停');
 await browser.run(`__noticeListener({type:'flow-notice',notice:{classification:'block',value:'https://blocked.test/',sessionId:'isolated',eventId:'isolated:2',deadline:null,noticePhase:'ended'}},{id:'isolated'},()=>{});`);assert.equal(await browser.run('__noticeRoot.host.isConnected'),false);
 await browser.run(`__noticeListener({type:'flow-notice',notice:null},{id:'isolated'},()=>{});`);assert.equal(await browser.run('__noticeRoot.host.isConnected'),false);
});
