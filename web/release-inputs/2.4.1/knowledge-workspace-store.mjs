const localLocks=new Map();
export async function withDocumentLock(id,action){
 const name='mindstellar-knowledge-document:'+id;
 if(globalThis.navigator?.locks)return navigator.locks.request(name,action);
 const previous=localLocks.get(name)||Promise.resolve();let release;const waiting=new Promise(r=>release=r);localLocks.set(name,waiting);await previous;
 try{return await action();}finally{release();if(localLocks.get(name)===waiting)localLocks.delete(name);}
}
let database;
function openDatabase(){
 if(database)return database;
 database=new Promise((resolve,reject)=>{
  const request=indexedDB.open('mindstellar-knowledge-workspace-v1',2);let settled=false;
  request.onupgradeneeded=()=>{for(const name of ['documents','media','evidence','turns'])if(!request.result.objectStoreNames.contains(name))request.result.createObjectStore(name,{keyPath:'id'});};
  request.onblocked=()=>{settled=true;database=null;reject(Error('请关闭其他知识库窗口后重新打开，以完成存储升级。'));};
  request.onsuccess=()=>{const db=request.result;if(settled){db.close();return;}db.onversionchange=()=>{db.close();database=null;};resolve(db);};
  request.onerror=()=>{database=null;reject(request.error);};
 });
 return database;
}
export async function listRecords(store){const db=await openDatabase();return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function writeRecord(store,value,method,guard=()=>{}){const db=await openDatabase();guard();return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store)[method](value);tx.oncomplete=()=>{if(store==='documents')notifyKnowledgeChanged(value.id);resolve();};tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
export function putRecord(store,value){if(store==='evidence')return Promise.reject(Error('历史引用不能修改。'));return writeRecord(store,value,'put');}
export function addRecord(store,value,guard){return writeRecord(store,value,'add',guard);}

const workspaceStores=['documents','media','evidence','turns'];
export async function snapshotRecords(){
 const db=await openDatabase();return new Promise((resolve,reject)=>{
  const tx=db.transaction(workspaceStores,'readonly'),snapshot={};
  for(const name of workspaceStores){const request=tx.objectStore(name).getAll();request.onsuccess=()=>{snapshot[name]=request.result;};}
  tx.oncomplete=()=>resolve(snapshot);tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
 });
}
export async function importRecords(records){
 const db=await openDatabase();return new Promise((resolve,reject)=>{
  const tx=db.transaction(workspaceStores,'readwrite');
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('恢复失败，现有资料未改变。'));
  try{for(const name of workspaceStores)for(const record of records[name])tx.objectStore(name).add(record);}catch(error){tx.abort();reject(error);}
 });
}

export async function getRecord(store,id){const db=await openDatabase();return new Promise((resolve,reject)=>{const request=db.transaction(store).objectStore(store).get(id);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
export function updateDocument(id,expectedRevision,change,guard=()=>{}){return withDocumentLock(id,()=>updateDocumentUnlocked(id,expectedRevision,change,guard));}
async function updateDocumentUnlocked(id,expectedRevision,change,guard){
 const db=await openDatabase();return new Promise((resolve,reject)=>{
  const tx=db.transaction('documents','readwrite'),store=tx.objectStore('documents'),request=store.get(id);let next,failure;
  request.onsuccess=()=>{try{guard();const old=request.result;if(!old||Number(old.revision||0)!==expectedRevision)throw Error('资料已变化，请重新读取后再修改。');next={...change(old),id,revision:expectedRevision+1};store.put(next);}catch(error){failure=error;tx.abort();}};
  tx.oncomplete=()=>{notifyKnowledgeChanged(id);resolve(next);};tx.onabort=()=>reject(failure||tx.error||Error('保存失败，请重试。'));tx.onerror=()=>reject(tx.error);
 });
}
export function notifyKnowledgeChanged(id){try{localStorage.setItem('mindstellar.knowledge.changed',JSON.stringify({id,at:Date.now(),nonce:Math.random()}));globalThis.dispatchEvent?.(new CustomEvent('mindstellar-knowledge-changed',{detail:{id}}));}catch{}}

export async function saveDocument(record,{locked=false}={}){
 if(!locked)return withDocumentLock(record.id,()=>saveDocument(record,{locked:true}));
 const db=await openDatabase();return new Promise((resolve,reject)=>{
  const tx=db.transaction('documents','readwrite'),store=tx.objectStore('documents'),request=store.get(record.id);let next,failure;
  request.onsuccess=()=>{try{const old=request.result,expected=Number(record.revision||0);if(old&&Number(old.revision||0)!==expected||!old&&expected!==0)throw Error('资料已变化，请重新读取后再保存；当前草稿仍保留。');next={...record,revision:expected+1};store.put(next);}catch(error){failure=error;tx.abort();}};
  tx.oncomplete=()=>{notifyKnowledgeChanged(record.id);resolve(next);};tx.onabort=()=>reject(failure||tx.error||Error('保存失败，请重试。'));tx.onerror=()=>reject(tx.error);
 });
}
export async function saveReadingPosition(id,page){
 if(!Number.isSafeInteger(page)||page<1)return;
 const db=await openDatabase();return new Promise((resolve,reject)=>{const tx=db.transaction('documents','readwrite'),store=tx.objectStore('documents'),request=store.get(id);request.onsuccess=()=>{if(request.result)store.put({...request.result,page});};tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);});
}
