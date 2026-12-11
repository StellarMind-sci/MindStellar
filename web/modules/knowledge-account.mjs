function pageOwner(win){
 try{
  if(!win)return null;
  if('__mindstellarStudyOwner' in win)return win.__mindstellarStudyOwner||null;
  if(win.parent!==win&&'__mindstellarStudyOwner' in win.parent)return win.parent.__mindstellarStudyOwner||null;
  return win.localStorage.getItem('mindstellar.study.owner')||null;
 }catch{return null;}
}
// Fixed for the lifetime of this page. Account changes recreate the workspace.
export const knowledgeOwner=pageOwner(globalThis.window);
export const scopedKnowledgeKey=(name,owner=knowledgeOwner)=>owner?name+':account:'+encodeURIComponent(owner):name;
export const changedKey=scopedKnowledgeKey('mindstellar.knowledge.changed');
export const stores=['documents','media','evidence','turns'];
const opened=new Map();
export function openKnowledgeDatabase(owner=knowledgeOwner){
 const name=scopedKnowledgeKey('mindstellar-knowledge-workspace-v1',owner);
 if(opened.has(name))return opened.get(name);
 const pending=new Promise((resolve,reject)=>{
  const request=indexedDB.open(name,owner?3:2);let blocked=false;
  request.onupgradeneeded=()=>{
   const db=request.result;
   for(const key of owner?[...stores,'outbox','syncHeads']:stores)if(!db.objectStoreNames.contains(key))db.createObjectStore(key,{keyPath:'id'});
  };
  request.onblocked=()=>{blocked=true;opened.delete(name);reject(Error('请关闭其他知识库窗口后重新打开，以完成存储升级。'));};
  request.onsuccess=()=>{const db=request.result;if(blocked){db.close();return;}db.onversionchange=()=>{db.close();opened.delete(name);};resolve(db);};
  request.onerror=()=>{opened.delete(name);reject(request.error);};
 });
 opened.set(name,pending);return pending;
}
export function knowledgeWrite(db,names){
 const list=Array.isArray(names)?names:[names];
 return db.transaction(knowledgeOwner?[...list,'outbox']:list,'readwrite');
}
export function queueKnowledgeRecord(tx,store,record){
 if(!knowledgeOwner||!['documents','media'].includes(store)||record.welcome||record.dirty||record.hasLocalEdits)return;
 const id=store+'/'+encodeURIComponent(record.id);
 tx.objectStore('outbox').put({id,store,recordId:record.id,nonce:crypto.randomUUID()});
}
export function notifyKnowledgeChanged(id){
 try{localStorage.setItem(changedKey,JSON.stringify({id,nonce:crypto.randomUUID()}));globalThis.dispatchEvent?.(new CustomEvent('mindstellar-knowledge-changed',{detail:{id}}));}catch{}
}
