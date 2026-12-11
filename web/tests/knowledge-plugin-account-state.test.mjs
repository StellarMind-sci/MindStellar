import test from 'node:test';
import assert from 'node:assert/strict';

const legacyKey='studyCockpitData_v2';
const ownerKey='mindstellar.study.owner';
const accountKey=owner=>legacyKey+'/'+encodeURIComponent(owner);
const snapshot=enabled=>({settings:{plugins:{'knowledge-base':{status:'installed',enabled}}}});
const enabled=state=>state?.settings?.plugins?.['knowledge-base']?.enabled===true;

for(const platform of ['web','mobile']){
 const moduleUrl=new URL('../../'+(platform==='web'?'web/modules/':'mobile/src/modules/')+'knowledge-app-state.mjs',import.meta.url);
 test(platform+' knowledge uses the host and isolates standalone settings and writes by account',async()=>{
  const {createKnowledgeAppState}=await import(moduleUrl);
  const rows=new Map([[ownerKey,'account a'],[legacyKey,JSON.stringify(snapshot(false))],[accountKey('account a'),JSON.stringify(snapshot(true))]]);
  const win={localStorage:{getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,value)},navigator:{}};
  win.parent=win;
  const standalone=createKnowledgeAppState(win);
  assert.equal(enabled(standalone.getState()),true);
  await standalone.commit(state=>{state.test='account only';});
  assert.equal(JSON.parse(rows.get(accountKey('account a'))).test,'account only');
  assert.deepEqual(JSON.parse(rows.get(legacyKey)),snapshot(false));
  assert.equal(standalone.observesStorage(accountKey('account a')),true);
  assert.equal(standalone.observesStorage(legacyKey),false);
  rows.set(ownerKey,'b');
  rows.set(accountKey('b'),JSON.stringify(snapshot(true)));
  assert.equal(enabled(standalone.getState()),false);
  await assert.rejects(standalone.commit(()=>assert.fail('stale editor mutated state')));
  rows.delete(accountKey('b'));
  rows.set(legacyKey,JSON.stringify(snapshot(true)));
  assert.equal(enabled(createKnowledgeAppState(win).getState()),false);
  rows.delete(ownerKey);
  rows.set('mindstellar.study.legacy-owner','account a');
  rows.set(legacyKey+'/guest',JSON.stringify(snapshot(false)));
  assert.equal(enabled(createKnowledgeAppState(win).getState()),false);
  rows.delete('mindstellar.study.legacy-owner');
  rows.delete(legacyKey);
  assert.equal(createKnowledgeAppState(win).getState(),null);

  let hostState=snapshot(true),commits=0;
  win.parent={document:{},__mindstellarExperienceApi:{
   getState:()=>hostState,
   async commit(mutate,{guard}){guard();const next=structuredClone(hostState);mutate(next);hostState=next;commits++;}
  }};
  const embedded=createKnowledgeAppState(win);
  assert.equal(enabled(embedded.getState()),true);
  await embedded.commit(state=>{state.settings.plugins['knowledge-base'].enabled=false;});
  assert.equal(enabled(embedded.getState()),false);
  assert.equal(commits,1);
  assert.equal(rows.has(legacyKey),false);
 });
}
