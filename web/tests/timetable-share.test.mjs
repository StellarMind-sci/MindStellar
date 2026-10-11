import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
const url=new URL('../modules/timetable-share.mjs',import.meta.url);
const S=existsSync(url)?await import(url):{};
const payload=()=>({file:new File(['png'],'test.png',{type:'image/png'}),title:'课表',text:'当前周'});
test('exports only selected plan and makes filesystem-safe filenames',()=>{
  assert.equal(typeof S.buildPlanExport,'function');
  const selected={id:'one',name:'秋季/计划:*?',cards:[{id:'a'}]};
  const result=S.buildPlanExport(selected);
  assert.deepEqual(JSON.parse(result.data),selected);
  assert.equal(result.filename.includes('/'),false);
  assert.equal(result.filename.endsWith('.json'),true);
  assert.equal(JSON.stringify(selected),'{"id":"one","name":"秋季/计划:*?","cards":[{"id":"a"}]}');
});
test('four share destinations contain truthful manual fallback guidance',()=>{
  assert.ok(Array.isArray(S.SHARE_TARGETS));
  assert.deepEqual(S.SHARE_TARGETS.map(x=>x.label),['QQ好友','QQ空间','微信好友','微信朋友圈']);
  assert.ok(S.SHARE_TARGETS.every(x=>x.help.includes('图片')));
});
test('browser file share sends the supplied file through system chooser',async()=>{
  assert.equal(typeof S.shareTimetableFile,'function');
  const data=payload();let sent;
  const result=await S.shareTimetableFile(data,{navigator:{canShare:({files})=>files[0]===data.file,share:async value=>{sent=value;}}});
  assert.equal(result.status,'shared');assert.equal(sent.files[0],data.file);assert.equal(sent.title,'课表');
});
test('unsupported devices return unsupported without invoking share',async()=>{
  assert.equal(typeof S.shareTimetableFile,'function');
  let called=false;
  const result=await S.shareTimetableFile(payload(),{navigator:{canShare:()=>false,share:async()=>{called=true;}}});
  assert.equal(result.status,'unsupported');assert.equal(called,false);
});
test('share cancellation is not a failure or an automatic download',async()=>{
  assert.equal(typeof S.shareTimetableFile,'function');
  const result=await S.shareTimetableFile(payload(),{navigator:{canShare:()=>true,share:async()=>{throw Object.assign(new Error('cancelled'),{name:'AbortError'});}}});
  assert.equal(result.status,'cancelled');
});
test('native bridge gets same PNG without web-share duplication',async()=>{
  assert.equal(typeof S.shareTimetableFile,'function');
  const data=payload();let count=0;
  const result=await S.shareTimetableFile(data,{nativeShareFile:async file=>{assert.equal(file,data.file);count++;},navigator:{share:()=>assert.fail('native must not also share on web')}});
  assert.equal(result.status,'shared');assert.equal(count,1);
});
test('unexpected share errors are reported without false success',async()=>{
  assert.equal(typeof S.shareTimetableFile,'function');
  const result=await S.shareTimetableFile(payload(),{navigator:{canShare:()=>true,share:async()=>{throw new Error('permission denied');}}});
  assert.equal(result.status,'failed');assert.match(result.message,/permission denied/);
});

