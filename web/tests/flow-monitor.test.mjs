import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlowMonitor, classifyFlowTarget, normalizeFlowRules} from '../server/flow-monitor.mjs';

const rules=[{kind:'website',value:'github.com',classification:'allow'},{kind:'website',value:'github.com/games',classification:'block'},{kind:'application',value:'notepad.exe',classification:'allow'}];
function fixture(){let now=10000, emit, stops=0;const prompts=[];const monitor=createFlowMonitor({now:()=>now,nativeFactory:async callback=>{emit=callback;return {stop(){stops++;},prompt(value){prompts.push(value);}};},watchdog:false});return {monitor,prompts,get stops(){return stops;},tick(ms){now+=ms;},native(value){emit(value);}};}
test('external choices require the live session and current target, and block prompt carries a deadline',async()=>{
 const f=fixture();const start=await f.monitor.start({sessionId:'actions',rules:[]});
 f.native({type:'sample',application:'steam.exe',locked:false});f.monitor.observe({token:start.token,browser:'chrome',url:'https://github.com/'});
 const current=f.monitor.status().current;
 assert.equal(f.prompts[0].eventId,current.eventId);
 assert.throws(()=>f.monitor.action({sessionId:'old',eventId:current.eventId,choice:'block'}));
 const result=f.monitor.action({sessionId:'actions',eventId:current.eventId,choice:'block'});
 assert.equal(result.current.classification,'block');assert.equal(result.current.deadline,25000);
 assert.equal(result.events.filter(e=>e.type==='choice').length,1);
 assert.throws(()=>f.monitor.action({sessionId:'actions',eventId:current.eventId,choice:'allow'}));
 f.native({type:'sample',application:'notepad.exe',locked:false});
 assert.throws(()=>f.monitor.action({sessionId:'actions',eventId:result.current.eventId,choice:'return'}));
 await f.monitor.dispose();
});
test('presentation freezes and ends notices without replaying target or accepting old actions',async()=>{
 const f=fixture();const start=await f.monitor.start({sessionId:'presentation',rules:[{kind:'application',value:'steam.exe',classification:'block'}]});
 f.native({type:'sample',application:'steam.exe',locked:false});f.monitor.observe({token:start.token,browser:'chrome',url:'https://github.com/'});
 const current=f.monitor.status().current,identity={sessionId:'presentation',eventId:current.eventId};
 assert.throws(()=>f.monitor.presentation({...identity,eventId:'old',phase:'paused',deadline:25000}));
 f.monitor.presentation({...identity,phase:'paused',deadline:25000});assert.equal(f.prompts.at(-1).noticePhase,'paused');
 f.monitor.presentation({...identity,phase:'active',deadline:35000});assert.equal(f.prompts.at(-1).deadline,35000);
 assert.equal(f.monitor.status().events.filter(x=>x.type==='target').length,1);
 f.monitor.presentation({...identity,phase:'ended',deadline:null});assert.throws(()=>f.monitor.action({...identity,choice:'return'}));
 f.native({type:'sample',application:'other.exe',locked:false});assert.equal(f.monitor.status().current.noticePhase,'ended');
 await f.monitor.dispose();
});
test('website rules match exact host and path boundaries, with most specific priority',()=>{
 assert.equal(classifyFlowTarget('website','https://github.com/games/one?q=private',rules),'block');
 assert.equal(classifyFlowTarget('website','https://github.com/games-other',rules),'allow');
 assert.equal(classifyFlowTarget('website','https://github.com.evil.test/',rules),'grey');
 assert.equal(classifyFlowTarget('website','https://sub.github.com/',rules),'grey');
 assert.equal(classifyFlowTarget('application','NOTEPAD.EXE',rules),'allow');
 assert.throws(()=>normalizeFlowRules([{kind:'website',value:'https://user:pass@github.com/',classification:'allow'}]));
 assert.throws(()=>normalizeFlowRules([{kind:'website',value:'github.com?secret',classification:'allow'}]));
});
test('readiness requires real native and authenticated extension heartbeat, and expires',async()=>{
 const f=fixture();const start=await f.monitor.start({sessionId:'study-1',rules});
 assert.equal(start.status.ready,false);assert.equal(start.token.length>=32,true);
 f.native({type:'sample',application:'chrome.exe',locked:false});
 assert.equal(f.monitor.status().ready,false);
 assert.throws(()=>f.monitor.observe({token:'bad',browser:'chrome',url:'https://github.com/'}));
 f.monitor.observe({token:start.token,browser:'chrome',url:'https://github.com/?secret=redacted#fragment'});
 assert.equal(f.monitor.status().ready,true);
 assert.equal(f.monitor.status().current.value,'https://github.com/');
 assert.equal(JSON.stringify(f.monitor.status()).includes('secret'),false);
 f.tick(8001);assert.equal(f.monitor.status().ready,false);
 await f.monitor.stop();assert.equal(f.stops,1);
 assert.throws(()=>f.monitor.observe({token:start.token,browser:'chrome',url:'https://github.com/'}));
});
test('events deduplicate unchanged targets, rules take effect immediately, application prompt does not kill',async()=>{
 const f=fixture();const start=await f.monitor.start({sessionId:'study-1',rules});f.monitor.observe({token:start.token,browser:'chrome',url:'https://github.com/'});
 f.native({type:'sample',application:'steam.exe',locked:false});f.native({type:'sample',application:'steam.exe',locked:false});
 assert.equal(f.monitor.status().events.filter(e=>e.type==='target').length,1);
 assert.equal(f.prompts.length,1);
 f.monitor.rules([{kind:'application',value:'steam.exe',classification:'allow'}]);
 assert.equal(f.monitor.status().current.classification,'allow');
 assert.equal(f.monitor.status().events.filter(e=>e.type==='target').length,2);
 f.native({type:'locked'});f.native({type:'unlocked'});f.native({type:'suspend'});f.native({type:'resume'});
 assert.deepEqual(f.monitor.status().events.filter(e=>['locked','unlocked','suspend','resume'].includes(e.type)).map(e=>e.type),['locked','unlocked','suspend','resume']);
 await f.monitor.stop();
});
test('revoked tokens, unsupported browsers, invalid URLs and expired app lease cannot observe',async()=>{
 const f=fixture();const a=await f.monitor.start({sessionId:'one',rules});const b=await f.monitor.start({sessionId:'two',rules});
 assert.throws(()=>f.monitor.observe({token:a.token,browser:'chrome',url:'https://github.com/'}));
 assert.throws(()=>f.monitor.observe({token:b.token,browser:'firefox',url:'https://github.com/'}));
 assert.throws(()=>f.monitor.observe({token:b.token,browser:'chrome',url:'file:///private'}));
 f.tick(16001);assert.equal(f.monitor.status().active,false);assert.equal(f.stops,2);
});
test('website observation cannot mask a non-browser foreground application',async()=>{
 const f=fixture();const a=await f.monitor.start({sessionId:'one',rules});
 f.native({type:'sample',application:'steam.exe',locked:false});
 f.monitor.observe({token:a.token,browser:'chrome',url:'https://github.com/'});
 assert.equal(f.monitor.status().current.kind,'application');
 f.native({type:'sample',application:'chrome.exe',locked:false});
 assert.equal(f.monitor.status().current.kind,'website');await f.monitor.stop();
});
test('local host application with its real port is allowed without disclosing URL query',async()=>{
 let emit;const monitor=createFlowMonitor({appOrigin:()=> 'http://127.0.0.1:18765',nativeFactory:async callback=>{emit=callback;return {stop(){}};},watchdog:false});
 const start=await monitor.start({sessionId:'local',rules});emit({type:'sample',application:'chrome.exe',locked:false});
 monitor.observe({token:start.token,browser:'chrome',url:'http://127.0.0.1:18765/?private=1'});
 assert.equal(monitor.status().current.classification,'allow');assert.equal(monitor.status().ready,true);await monitor.dispose();
});
test('a live Chrome extension never authorizes foreground Edge through a browser application allow rule',async()=>{
 const f=fixture();const start=await f.monitor.start({sessionId:'one',rules:[{kind:'application',value:'msedge.exe',classification:'allow'}]});
 f.native({type:'sample',application:'msedge.exe',locked:false});f.monitor.observe({token:start.token,browser:'chrome',url:'https://github.com/'});
 assert.equal(f.monitor.status().ready,false);assert.equal(f.monitor.status().reason,'browser_unpaired');await f.monitor.dispose();
});
test('browser internal pages retain connection but never earn through browser application allow rule',async()=>{
 const f=fixture();const start=await f.monitor.start({sessionId:'one',rules:[{kind:'application',value:'chrome.exe',classification:'allow'}]});f.native({type:'sample',application:'chrome.exe',locked:false});
 f.monitor.observe({token:start.token,browser:'chrome',url:null});assert.equal(f.monitor.status().extension.connected,true);assert.equal(f.monitor.status().ready,false);assert.equal(f.monitor.status().reason,'website_unavailable');await f.monitor.dispose();
});
test('OS sleep preserves explicit monitor session until resume review, then disconnect evidence remains honest',async()=>{
 const f=fixture();await f.monitor.start({sessionId:'sleep',rules});f.native({type:'sample',application:'notepad.exe',locked:false});f.native({type:'suspend'});f.tick(60000);f.native({type:'resume'});
 assert.equal(f.monitor.status().active,true);assert.equal(f.monitor.status().ready,false);assert.ok(f.monitor.status().events.some(e=>e.type==='resume'));await f.monitor.dispose();
});
