import test from 'node:test';import assert from 'node:assert/strict';import {existsSync} from 'node:fs';
const path=new URL('../modules/timetable-file-save.mjs',import.meta.url);const S=existsSync(path)?await import(path):{};
const file={blob:new Blob(['data'],{type:'application/json'}),filename:'课表.json'};
test('save as writes the generated file only after destination is picked',async()=>{
 assert.equal(typeof S.saveTimetableFile,'function');const effects=[];
 const r=await S.saveTimetableFile(file,{picker:async options=>{effects.push(options.suggestedName);return {createWritable:async()=>({write:async blob=>effects.push(await blob.text()),close:async()=>effects.push('closed')})};}});
 assert.equal(r.status,'saved');assert.deepEqual(effects,['课表.json','data','closed']);
});
test('cancelling save as never falls back to an unsolicited download',async()=>{
 assert.equal(typeof S.saveTimetableFile,'function');let downloaded=false;
 const r=await S.saveTimetableFile(file,{picker:async()=>{throw Object.assign(new Error('cancel'),{name:'AbortError'});},download:()=>{downloaded=true;}});
 assert.equal(r.status,'cancelled');assert.equal(downloaded,false);
});
test('unsupported folder picker invokes explicit download and accurately reports the fallback',async()=>{
 assert.equal(typeof S.saveTimetableFile,'function');let got;
 const r=await S.saveTimetableFile(file,{download:(blob,name)=>{got={blob,name};}});
 assert.equal(r.status,'downloaded');assert.equal(got.name,'课表.json');assert.equal(await got.blob.text(),'data');
});
