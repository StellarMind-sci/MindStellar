import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalDirectoryService, readDirectoryHistory, isRollingFile, CURRENT} from '../modules/local-directory-service.mjs';
import {previewDataBackup,createDataManagementService} from '../modules/data-management.mjs';

const state=(sp=1)=>({version:2,tasks:[],sessions:[{id:'record-'+sp,startAt:'2026-11-10T00:00:00.000Z',durationSec:900,focus:4}],events:[],goals:{dailyHours:4,dailyTasks:3},timetable:{plans:[],semesters:[],courses:[]},sp});
function directory(label='test') {const files=new Map();return {label,files,fail:null,async list(){if(this.fail==='permission')throw Object.assign(Error(),{name:'NotAllowedError'});return [...files.keys()];},async read(name){if(this.fail==='permission')throw Object.assign(Error(),{name:'NotAllowedError'});if(!files.has(name))throw Error('missing');return files.get(name);},async write(name,text){if(this.fail==='write'||this.fail==='permission')throw Object.assign(Error(),{name:this.fail==='permission'?'NotAllowedError':'QuotaExceededError'});if(this.fail==='index'&&name===CURRENT){files.set(name,'partial');throw Error('interrupted');}if(files.has(name)&&!isRollingFile(name))throw Error('exists');files.set(name,this.fail==='corrupt'?'partial':text);},async remove(name){files.delete(name);}};}
function setup(options={}) {let current=state(),active=null;const adapter=directory();const service=createLocalDirectoryService({getState:()=>current,validate:text=>previewDataBackup(text),persist:async value=>{active=value;},...options});return {service,adapter,set:v=>current=v,active:()=>active};}
test('latest records and SP survive controller reload; validated history can recover a clean environment',async()=>{const s=setup();await s.service.switchDirectory(s.adapter);s.set(state(9));await s.service.flush();const history=await readDirectoryHistory(s.adapter,previewDataBackup);assert.equal(history.length,2);assert.equal(JSON.parse(history[0].text).sp,9);let clean=state(0);const values=new Map();const restore=createDataManagementService({getState:()=>clean,today:()=> '2026-11-10',replace:async next=>{clean=next;}},{storage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}});await restore.restoreBackup(history[0].text);assert.equal(clean.sp,9);assert.equal(clean.sessions[0].id,'record-9');const reloaded=setup();await reloaded.service.connect(s.adapter);assert.equal(reloaded.service.status().lastSuccess,history[0].createdAt);assert.equal((await reloaded.service.history()).length,2);});
test('interruption and corrupt readback never publish invalid latest or prune old history',async()=>{for(const failure of ['write','index','corrupt']){const s=setup();await s.service.switchDirectory(s.adapter);s.set(state(3));s.adapter.fail=failure;await assert.rejects(s.service.flush());s.adapter.fail=null;const history=await s.service.history();assert.equal(JSON.parse(history[0].text).sp,1);assert.equal(history.length,1);}});
test('failed directory migration retains prior active configuration and files',async()=>{const s=setup();await s.service.switchDirectory(s.adapter);const old=[...s.adapter.files.entries()];const next=directory('next');next.fail='write';await assert.rejects(s.service.switchDirectory(next));assert.equal(s.active(),s.adapter);assert.equal(s.service.status().directory,'test');assert.deepEqual([...s.adapter.files.entries()],old);});
test('revoked permission gives retry guidance and retry writes latest state',async()=>{const s=setup();await s.service.switchDirectory(s.adapter);s.adapter.fail='permission';s.set(state(7));await assert.rejects(s.service.flush(),/权限|重新选择/);assert.equal(s.service.status().phase,'error');s.adapter.fail=null;await s.service.flush();assert.equal(JSON.parse((await s.service.history())[0].text).sp,7);});
test('unchanged state makes no writes, bounded debounce commits continuous meaningful changes',async()=>{const s=setup({debounceMs:25,maxWaitMs:60});await s.service.switchDirectory(s.adapter);const count=s.adapter.files.size;await s.service.flush();assert.equal(s.adapter.files.size,count);for(let i=2;i<8;i++){s.set(state(i));s.service.changed();await new Promise(r=>setTimeout(r,15));}await new Promise(r=>setTimeout(r,45));assert.equal(JSON.parse((await s.service.history())[0].text).sp,7);assert.ok((await s.service.history()).length===2);s.service.dispose();});
test('retains latest plus separate history; malformed indexes and uncommitted revisions are ignored',async()=>{const s=setup({retention:2});await s.service.switchDirectory(s.adapter);for(let i=2;i<6;i++){s.set(state(i));await s.service.flush();}s.adapter.files.set('mindstellar-index-invalid.json','{}');assert.deepEqual((await s.service.history()).map(v=>JSON.parse(v.text).sp),[5,4]);});
test('reopening reset primary state reports a difference without overwriting the surviving directory backup',async()=>{const s=setup();s.set(state(33));await s.service.switchDirectory(s.adapter);const count=s.adapter.files.size;const fresh=setup();await fresh.service.connect(s.adapter);assert.equal(fresh.service.status().phase,'different');assert.equal(s.adapter.files.size,count);assert.equal(JSON.parse((await fresh.service.history())[0].text).sp,33);});
test('startup state events cannot promote older primary data over a newer directory until explicit resolution',async()=>{const s=setup();s.set(state(33));await s.service.switchDirectory(s.adapter);const fresh=setup({debounceMs:5,maxWaitMs:10});await fresh.service.connect(s.adapter);fresh.set(state(2));fresh.service.changed();await new Promise(resolve=>setTimeout(resolve,30));assert.equal(fresh.service.status().phase,'different');assert.equal(JSON.parse((await fresh.service.history())[0].text).sp,33);await fresh.service.flush();assert.equal(JSON.parse((await fresh.service.history())[0].text).sp,33);await fresh.service.flush({resolveConflict:true});assert.equal(JSON.parse((await fresh.service.history())[0].text).sp,2);fresh.set(state(3));fresh.service.changed();await new Promise(resolve=>setTimeout(resolve,30));assert.equal(JSON.parse((await fresh.service.history())[0].text).sp,3);fresh.service.dispose();});

test('reminder checkpoints neither stop automatic backups on restart nor create redundant revisions',async()=>{
 const original={...state(33),reminders:{lastTick:100,items:[{id:'reminder',title:'复习'}]}},s=setup({validate:JSON.parse});s.set(original);await s.service.switchDirectory(s.adapter);
 const fresh=setup({validate:JSON.parse,debounceMs:5,maxWaitMs:10}),current=structuredClone(original);current.reminders.lastTick=200;fresh.set(current);await fresh.service.connect(s.adapter);assert.equal(fresh.service.status().phase,'updated');
 await fresh.service.flush();assert.equal((await fresh.service.history()).length,1);assert.equal(JSON.parse((await fresh.service.history())[0].text).reminders.lastTick,100);
 current.reminders.items[0].title='复习第二章';fresh.service.changed();await new Promise(resolve=>setTimeout(resolve,40));const latest=JSON.parse((await fresh.service.history())[0].text);assert.equal(latest.reminders.items[0].title,'复习第二章');assert.equal(latest.reminders.lastTick,200);assert.equal(latest.sp,33);fresh.service.dispose();
 const stale=setup({validate:JSON.parse});stale.set(original);await stale.service.connect(s.adapter);assert.equal(stale.service.status().phase,'different');
});


test('pristine startup restores newest valid directory while matching a previous state still requires a choice',async()=>{
 const saved=setup();await saved.service.switchDirectory(saved.adapter);
 saved.set(state(15));await saved.service.flush();
 let primary=state(0),restores=0;
 const service=createLocalDirectoryService({getState:()=>primary,validate:previewDataBackup,
   isPristine:snapshot=>snapshot.sp===0,restore:async(text,expected)=>{
     assert.deepEqual(expected,primary);
     primary=JSON.parse(text);restores++;
   }});
 await service.connect(saved.adapter);
 assert.equal(primary.sp,15);assert.equal(restores,1);
 primary=state(1);
 await service.connect(saved.adapter);
 assert.equal(service.status().phase,'different');
 assert.equal(primary.sp,1);assert.equal(restores,1);
});

test('a business edit during startup directory reads prevents automatic restoration',async()=>{
 const saved=setup();saved.set(state(15));await saved.service.switchDirectory(saved.adapter);
 let primary=state(0),restores=0;
 const adapter={...saved.adapter,async list(){primary=state(19);return saved.adapter.list();}};
 const service=createLocalDirectoryService({getState:()=>primary,validate:previewDataBackup,
   isPristine:snapshot=>snapshot.sp===0,restore:async()=>{restores++;}});
 await service.connect(adapter);
 assert.equal(service.status().phase,'different');
 assert.equal(primary.sp,19);assert.equal(restores,0);
});
