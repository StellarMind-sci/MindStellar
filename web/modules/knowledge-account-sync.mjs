import {openKnowledgeDatabase,knowledgeOwner,changedKey,notifyKnowledgeChanged} from './knowledge-account.mjs';

const prefix='knowledge/',chunkBytes=96*1024;
const types=new Set(['note','pdf','image','audio','video','office','epub']);
const fields=(source,keys)=>Object.fromEntries(keys.filter(k=>['boolean','number','string'].includes(typeof source?.[k])).map(k=>[k,source[k]]));
const styles=['fontFamily','fontSize','align','lineHeight','bold','italic','quote','page'];
const filename=name=>String(name||'文件').split(/[\\/]/).pop()||'文件';
function sourceUrl(value){
 try{
  const url=new URL(value);
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||/^(localhost|127\.|0\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i.test(url.hostname)||!url.hostname.includes('.'))return '';
  url.hash='';url.search='';return url.href;
 }catch{return '';}
}
function portable(store,r){
 if(!r||typeof r.id!=='string'||typeof r.name!=='string')throw Error('知识库资料标识无效。');
 if(store==='media'){
  if(!['image','audio','video'].includes(r.kind))throw Error('无效的媒体类型。');
  return {id:r.id,name:filename(r.name),kind:r.kind};
 }
 if(!types.has(r.type))throw Error('不支持的知识库文件类型。');
 const result={...fields(r,['id','type','text','group','modified','size','updatedAt','deleted','deletedAt','managementRemoved']),name:filename(r.name),saved:true};
 if(result.group&&/^[a-z]:[\\/]|^\\\\|^\//i.test(result.group))result.group=filename(result.group);
 if(r.sourceUrl)result.sourceUrl=sourceUrl(r.sourceUrl);
 if(r.formatting)result.formatting=fields(r.formatting,styles);
 if(Array.isArray(r.annotations))result.annotations=r.annotations.map(a=>fields(a,['id','page','quote','comment','author','createdAt']));
 if(Array.isArray(r.paragraphFormats))result.paragraphFormats=r.paragraphFormats.map(a=>fields(a,styles));
 if(Array.isArray(r.history))result.history=r.history.slice(-5).map(h=>({...fields(h,['text','at']),name:filename(h.name)}));
 return result;
}
const hash=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
function base64(bytes){let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text);}
function partKey(key,digest,index){return key+'/part/'+digest+'/'+index;}
async function uploadBlob(key,blob,known,write){
 const bytes=new Uint8Array(await blob.arrayBuffer()),digest=await hash(bytes);
 let changes=[];
 for(let i=0;i<bytes.length;i+=chunkBytes){
  const k=partKey(key,digest,i/chunkBytes);
  if(!known.get(k)?.value)changes.push({key:k,value:base64(bytes.subarray(i,i+chunkBytes))});
  if(changes.length===4){await write(changes);changes=[];}
 }
 if(changes.length)await write(changes);
 return {digest,size:bytes.length};
}
async function downloadBlob(key,ref,known){
 if(!ref||!Number.isSafeInteger(ref.size)||ref.size<0||!/^[0-9a-f]{64}$/.test(ref.digest))return null;
 const chunks=[];
 for(let i=0;i<ref.size;i+=chunkBytes){
  const value=known.get(partKey(key,ref.digest,i/chunkBytes))?.value;
  if(typeof value!=='string'||value.length!==4*Math.ceil(Math.min(ref.size-i,chunkBytes)/3))return null;
  const bytes=Uint8Array.from(atob(value),s=>s.charCodeAt(0));
  if(bytes.length!==Math.min(ref.size-i,chunkBytes))return null;
  chunks.push(bytes);
 }
 const blob=new Blob(chunks);
 return await hash(await blob.arrayBuffer())===ref.digest?blob:null;
}
async function pack(key,store,record,nonce,known,write){
 const body=portable(store,record),json=new Blob([JSON.stringify(body)]);
 const head={format:1,nonce};
 if(json.size>chunkBytes)head.metadata=await uploadBlob(key,json,known,write);else head.record=body;
 if(record.file){
  const binary=await uploadBlob(key,record.file,known,write);
  head.file={...binary,name:filename(record.file.name||record.name),type:record.file.type||'',lastModified:record.file.lastModified||0};
 }
 return head;
}
async function unpack(key,store,id,head,known){
 if(head?.format!==1)return null;
 let raw=head.record;
 if(head.metadata){const blob=await downloadBlob(key,head.metadata,known);if(!blob)return null;raw=JSON.parse(await blob.text());}
 if(raw?.id!==id)return null;
 const record=portable(store,raw);
 if(head.file){
  const blob=await downloadBlob(key,head.file,known);if(!blob)return null;
  record.file=new File([blob],filename(head.file.name),{type:String(head.file.type||''),lastModified:Number(head.file.lastModified)||0});
 }
 if((store==='media'||record.type!=='note')&&!record.file&&!record.deleted)return null;
 return record;
}
function request(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function done(tx){return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);});}
function read(db,store,id){return request(db.transaction(store).objectStore(store).get(id));}
async function finishLocal(db,item,row){
 const tx=db.transaction(['outbox','syncHeads'],'readwrite'),complete=done(tx),out=tx.objectStore('outbox');
 const req=out.get(item.id);req.onsuccess=()=>{
  if(req.result?.nonce!==item.nonce)return;
  out.delete(item.id);
  if(row.value?.nonce===item.nonce)tx.objectStore('syncHeads').put({id:item.id,stamp:row.stamp});
 };
 await complete;
}
async function applyRemote(db,key,store,id,row,record){
 const tx=db.transaction([store,'outbox','syncHeads'],'readwrite'),complete=done(tx);
 const target=tx.objectStore(store),heads=tx.objectStore('syncHeads');let changed=false;
 const out=tx.objectStore('outbox').get(key);
 out.onsuccess=()=>{
  if(out.result)return;
  const seen=heads.get(key);seen.onsuccess=()=>{
   if((seen.result?.stamp||'')>=row.stamp)return;
   const previous=target.get(id);previous.onsuccess=()=>{
    const old=previous.result;
    if(record)target.put({...record,...(store==='documents'?{revision:Number(old?.revision||0)+1,page:old?.page||1,browserCopy:true}:{}),knowledgeRemoteStamp:row.stamp});
    else if(old&&store==='documents')target.put({...old,deleted:true,revision:Number(old.revision||0)+1,knowledgeRemoteStamp:row.stamp});
    else target.delete(id);
    heads.put({id:key,stamp:row.stamp});changed=true;
   };
  };
 };
 await complete;if(changed)notifyKnowledgeChanged(id);
}

// The application starts this worker even when the knowledge plugin is closed.
// Both blob parts and the manifest are owner-scoped rows. Incomplete files stay
// invisible until all parts arrive and match the digest.
export function startKnowledgeSync(sync,win=window){
 if(!sync?.owner||sync.owner!==knowledgeOwner)return;
 const owner=sync.owner,known=new Map();
 let timer,running=false,again=false,stopped=false;
 const active=()=>!stopped&&win.localStorage.getItem('mindstellar.study.owner')===owner;
 const remember=row=>{if(row?.key?.startsWith(prefix)&&(known.get(row.key)?.stamp||'')<row.stamp)known.set(row.key,row);};
 async function pass(){
  if(!active())return;
  const db=await openKnowledgeDatabase(owner);
  for(const row of await sync.rows())remember(row);
  const outbox=await request(db.transaction('outbox').objectStore('outbox').getAll());
  for(const item of outbox){
   if(!active())return;
   const record=await read(db,item.store,item.recordId);if(!record)continue;
   const key=prefix+item.id;
   const write=async rows=>{if(!active())throw Error('账号已切换。');await sync.write(rows);};
   const head=await pack(key,item.store,record,item.nonce,known,write);
   await write([{key,value:head}]);
   const localRows=await sync.rows();for(const row of localRows)remember(row);
   const winner=known.get(key);if(winner)await finishLocal(db,item,winner);
  }
  const applied=new Map((await request(db.transaction('syncHeads').objectStore('syncHeads').getAll())).map(h=>[h.id,h.stamp]));
  for(const row of known.values()){
   if(!active())return;
   const match=/^knowledge\/(documents|media)\/([^/]+)$/.exec(row.key);if(!match)continue;
   const key=row.key.slice(prefix.length);if((applied.get(key)||'')>=row.stamp)continue;
   let record,id;
   try{
    id=decodeURIComponent(match[2]);
    record=row.value===null?null:await unpack(row.key,match[1],id,row.value,known);
   }catch{continue;}
   if(record||row.value===null)await applyRemote(db,key,match[1],id,row,record);
  }
 }
 async function run(){
  if(running){again=true;return;}running=true;
  try{if(win.navigator?.locks)await win.navigator.locks.request('mindstellar-knowledge-sync:'+owner,pass);else await pass();}
  catch{if(active())timer=win.setTimeout(run,5000);}
  finally{running=false;if(again){again=false;schedule();}}
 }
 function schedule(){if(!active())return;win.clearTimeout(timer);timer=win.setTimeout(run,80);}
 const stop=sync.subscribe(row=>{if(row?.key?.startsWith(prefix)){remember(row);schedule();}});
 const storage=e=>{if(e.key===changedKey)schedule();};
 win.addEventListener('storage',storage);win.addEventListener('mindstellar-knowledge-changed',schedule);win.addEventListener('online',schedule);
 schedule();
 return ()=>{stopped=true;stop();win.clearTimeout(timer);win.removeEventListener('storage',storage);win.removeEventListener('mindstellar-knowledge-changed',schedule);win.removeEventListener('online',schedule);};
}
