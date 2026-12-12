import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createDataManagementService,previewDataBackup,RESTORE_GUARD_KEY,AUTOMATIC_BACKUP_KEY} from '../modules/data-management.mjs';
import {readImportBackup} from '../modules/timetable-importers.mjs';
const output=new URL('../../.superpowers/compat-recovery-2026-10-31/generated-backups/',import.meta.url);
const base=()=>({version:2,sp:58,goals:{dailyHours:4,dailyTasks:3},tasks:[{id:'task-safe',title:'脱敏任务'}],events:[],sessions:[],keyDates:[],settings:{},timetable:{plans:[],semesters:[],courses:[]}});
function setup(current=base()){
 const saved=new Map(),files=[],messages=[];let failGuard=false,replaces=0;
 const storage={getItem:key=>saved.get(key)??null,setItem:(key,value)=>{if(key===RESTORE_GUARD_KEY&&failGuard)throw new Error('quota');saved.set(key,value);}};
 const save=async file=>{mkdirSync(output,{recursive:true});const path=new URL(`${files.length}-${file.filename}`,output);writeFileSync(path,Buffer.from(await file.blob.arrayBuffer()));files.push({path,filename:file.filename,data:JSON.parse(readFileSync(path,'utf8'))});return {status:'saved'};};
 const api={getState:()=>current,today:()=> '2026-10-31',getDefaults:()=>base(),replace:async next=>{replaces++;current=structuredClone(next);},saveFile:save,shareFile:async file=>{await save(file);return {status:'shared'};},toast:m=>messages.push(m)};
 return {service:createDataManagementService(api,{storage}),storage,saved,files,messages,api,current:()=>current,replaces:()=>replaces,failGuard:value=>failGuard=value};
}
const badCurrent=()=>({...base(),skillTree:{version:1,unknownField:{keep:'原始未知字段'}},keyDates:[{id:'undated',label:'待定考试',date:''}]});

test('valid restore preserves anomalous current state as an explicit raw guard instead of deadlocking',async()=>{
 const s=setup(badCurrent()),before=structuredClone(s.current()),target={...base(),sp:17};
 const result=await s.service.restoreBackup(JSON.stringify(target));
 assert.equal(result.status,'restored');assert.equal(s.replaces(),1);assert.deepEqual(s.current(),target);
 const guard=s.service.getGuard();assert.equal(guard.kind,'raw-protection');assert.deepEqual(guard.data,before);assert.match(guard.validationError,/技能/);assert.match(result.warning,/原始|直接恢复/);
});

test('raw protection is durably saved before replace and quota failure permits later safe retry',async()=>{
 const s=setup(badCurrent()),before=structuredClone(s.current());const previous=JSON.stringify({date:'2026-10-30',createdAt:'2026-10-30T01:00:00Z',data:base()});s.saved.set(RESTORE_GUARD_KEY,previous);s.failGuard(true);
 await assert.rejects(s.service.restoreBackup(JSON.stringify(base())),/保护副本/);assert.equal(s.replaces(),0);assert.deepEqual(s.current(),before);assert.equal(s.saved.get(RESTORE_GUARD_KEY),previous);
 s.failGuard(false);const replace=s.api.replace;s.api.replace=async next=>{assert.deepEqual(JSON.parse(s.saved.get(RESTORE_GUARD_KEY)).data,before);return replace(next);};
 await s.service.restoreBackup(JSON.stringify(base()));assert.equal(s.replaces(),1);
});

test('malformed target still rejects before any guard write or replace even with malformed current data',async()=>{
 const s=setup(badCurrent()),before=structuredClone(s.current());s.saved.set(RESTORE_GUARD_KEY,'existing-protection');
 await assert.rejects(s.service.restoreBackup(JSON.stringify({...base(),skillTree:{version:1,extra:true}})),/技能/);
 assert.deepEqual(s.current(),before);assert.equal(s.replaces(),0);assert.equal(s.saved.get(RESTORE_GUARD_KEY),'existing-protection');
});

test('raw guard export writes an explicitly non-restorable file without losing unknown records',async()=>{
 const s=setup(badCurrent()),before=structuredClone(s.current());await s.service.restoreBackup(JSON.stringify(base()));await s.service.exportGuard();
 const file=s.files.at(-1);assert.match(file.filename,/raw/);assert.equal(file.data.schema,'mindstellar.raw-protection.v1');assert.deepEqual(file.data.data,before);
 assert.throws(()=>readImportBackup(readFileSync(file.path,'utf8')),/原始保护副本/);assert.throws(()=>previewDataBackup(readFileSync(file.path,'utf8')),/原始保护副本/);
});

test('valid snapshots stay restorable and raw envelopes are never silently admitted into automatic archives',async()=>{
 const s=setup();await s.service.restoreBackup(JSON.stringify({...base(),sp:9}));await s.service.exportGuard();
 assert.deepEqual(readImportBackup(readFileSync(s.files[0].path,'utf8')).data,base());
 s.saved.set(AUTOMATIC_BACKUP_KEY,JSON.stringify({version:1,enabled:true,snapshots:[{date:'2026-10-31',createdAt:new Date().toISOString(),kind:'raw-protection',validationError:'invalid',data:badCurrent()}]}));
 assert.throws(()=>s.service.getStatus(),/原始|技能/);
});

test('legacy custom tree and undated important events survive actual export share daily file and restore round trips',async()=>{
 const old={...base(),skillTree:{branches:[{id:'domain-safe',name:'自定义领域'}],nodes:[{id:'custom-safe',name:'自定义能力',branch:'domain-safe',hours:8,prereqs:[],resources:[]}]},skillProgress:{'custom-safe':{hoursAccumulated:2,spInjected:1,manualNotes:'保留笔记',history:[]}},keyDates:[{id:'date-pending',label:'待定考试',date:'',note:'附加信息'},{id:'date-known',label:'确定考试',date:'2026-12-01'}]};
 const s=setup(old),before=structuredClone(old);
 assert.equal((await s.service.exportBackup()).status,'saved');assert.equal((await s.service.shareBackup()).status,'shared');
 s.service.setAutomaticBackupEnabled(true);assert.equal((await s.service.checkAutomaticBackup()).status,'created');await s.service.exportSnapshot('2026-10-31');
 assert.equal(s.files.length,3);for(const file of s.files){assert.deepEqual(readImportBackup(readFileSync(file.path,'utf8')).data,before);assert.deepEqual(file.data.keyDates.map(x=>x.id),['date-pending','date-known']);}
 s.current().sp=61;await s.service.restoreBackup(readFileSync(s.files[0].path,'utf8'));
 assert.deepEqual(s.current(),before);assert.equal(s.service.getGuard().data.sp,61);assert.deepEqual(s.service.getGuard().data.keyDates,before.keyDates);
});

test('nonempty invalid dates cannot be exported as a valid backup but do not block guarded valid recovery',async()=>{
 const invalid={...base(),keyDates:[{id:'bad-date',label:'日期错误',date:'2026-02-31'}]},s=setup(invalid);
 assert.throws(()=>s.service.exportBackup(),/日期|重要事件/);assert.equal(s.files.length,0);
 await s.service.restoreBackup(JSON.stringify(base()));assert.deepEqual(s.service.getGuard().data,invalid);assert.equal(s.service.getGuard().kind,'raw-protection');
});