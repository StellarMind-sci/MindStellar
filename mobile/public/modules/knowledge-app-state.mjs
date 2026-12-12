const legacyKey='studyCockpitData_v2';
const ownerKey='mindstellar.study.owner';
const migratedOwnerKey='mindstellar.study.legacy-owner';

function storageKey(storage){
 const owner=storage.getItem(ownerKey);
 if(owner)return legacyKey+'/'+encodeURIComponent(owner);
 return storage.getItem(migratedOwnerKey)?legacyKey+'/guest':legacyKey;
}

function sameOriginParent(win){
 try{return win.parent!==win&&win.parent.document?win.parent:null;}catch{return null;}
}

export function createKnowledgeAppState(win=window){
 const parent=sameOriginParent(win);
 let initialKey,hostKey;
 try{
  initialKey=storageKey(win.localStorage);
  hostKey=parent?.__mindstellarStudyStorageKey;
 }catch{}
 const key=hostKey||initialKey;
 const host=()=>parent?.__mindstellarExperienceApi;
 // The document store stays bound to the account that opened this editor.
 // Never let a leftover window borrow another account's plugin permissions.
 function assertCurrent(){
  if(!key||storageKey(win.localStorage)!==initialKey||parent?.__mindstellarStudyStorageKey!==hostKey)
   throw Error('当前账号已变化，请重新打开知识库。');
 }
 function readSnapshot(){
  const value=win.localStorage.getItem(key);
  if(value===null&&key===legacyKey)return null;
  const state=JSON.parse(value);
  if(!state||typeof state!=='object'||Array.isArray(state))throw Error('工作区设置暂不可用，请重新打开知识库。');
  return state;
 }
 function getState(){
  try{
   assertCurrent();
   const api=host();
   return api?.getState?api.getState()||{settings:{}}:readSnapshot();
  }catch{return {settings:{}};}
 }
 async function commit(mutate,{guard}={}){
  const check=()=>{assertCurrent();guard?.();};
  const api=host();
  if(api?.commit){check();return api.commit(mutate,{guard:check});}
  const write=()=>{
   check();
   const state=readSnapshot()||{settings:{}};
   mutate(state);
   win.localStorage.setItem(key,JSON.stringify(state));
  };
  if(win.navigator.locks)return win.navigator.locks.request('mindstellar-app-state',write);
  return write();
 }
 const observesStorage=changed=>changed===null||changed===key||changed===ownerKey||changed===migratedOwnerKey;
 return {getState,commit,observesStorage};
}
