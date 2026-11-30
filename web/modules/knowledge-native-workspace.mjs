import {knowledgeOwner} from './knowledge-account.mjs';
import {knowledgeNativeRequest as request,knowledgeNativeFile,knowledgeNativeUpload,knowledgeNativeSession,knowledgeMime} from './knowledge-native.mjs';
import {chooseKnowledgeImport,showKnowledgeImportMenu} from './knowledge-import-ui.mjs';
import {portableText} from './knowledge-media.mjs';
const textType=name=>/\.(md|markdown|txt|json|csv|tsv|log|py|java|cpp|c|h|hpp|js|ts|css|html|xml|yaml|yml|sql|rs|go|rb|sh)$/i.test(name);
const nodeKey=loc=>(loc.mountId||'root')+':'+(loc.relativePath||'');
const childOf=(loc,parent)=>loc.mountId===parent.mountId&&(loc.relativePath===parent.relativePath||loc.relativePath.startsWith(parent.relativePath?parent.relativePath+'/':''));
const parentOf=loc=>({mountId:loc.mountId,relativePath:loc.relativePath.split('/').slice(0,-1).join('/')});
export function initializeNativeKnowledgeFiles({docs,current,tree,persist,loadFile,render,select,toast,media,handles,isSaving=()=>false,canEdit=()=>true}){
 let status=null,folders=[],entries=[],refreshing=null,ready=null,busy=false,enabled=false,initializing=false,connectionError=null;
 const rootLocator=()=>({mountId:'root',relativePath:''});
 function fileStatus(message=''){const el=document.getElementById('knowledge-file-status');if(el){el.textContent=message;el.hidden=!message;}const b=document.getElementById('drop-hint');if(b)b.setAttribute('aria-busy',String(!!message));}
 function basePath(loc){return loc.mountId==='root'?status?.rootPath:status?.mounts?.find(m=>m.id===loc.mountId)?.path;}
 function payload(loc){return {locator:loc,...(loc.mountId==='root'?{expectedRoot:status.rootPath}:{})};}
 function locator(id){return docs.find(d=>d.id===id)?.nativeLocation||folders.find(f=>f.id===id)?.nativeLocation;}
 function target(id){return id?folders.find(f=>f.id===id)?.nativeLocation:rootLocator();}
 function binding(d,entry){Object.assign(d,{name:entry.name,nativeLocation:entry.locator,nativePath:entry.locator.relativePath,nativeRoot:basePath(entry.locator),nativeParentId:entry.parentId,nativeHidden:false,nativeMissing:false,nativePending:false});}
 async function updateStatus(){status=await request('root/status');tree()?.setRootPath(status.rootPath);return status;}
 async function hydrate(d,entry,{force=false}={}){
  if(isSaving(d.id))return;
  if(d.nativeLoaded&&!force&&d.nativeStamp===entry.modified+':'+entry.size)return;
  if(d.type==='note'){
   const incoming=await request('file/read',payload(d.nativeLocation));
   if(incoming.fingerprint===d.nativeFingerprint){d.nativeStamp=entry.modified+':'+entry.size;return;}
   if(d.dirty||d.hasLocalEdits){d.pendingNative=incoming;d.conflict=true;return;}
   d.text=incoming.text;d.nativeFingerprint=incoming.fingerprint;d.nativeLoaded=true;d.nativeStamp=entry.modified+':'+entry.size;d.modified=entry.modified;d.size=entry.size;d.saved=true;delete d.nativeLoadError;await persist(d);
  }else{
   const incoming=await knowledgeNativeFile(d.nativeLocation,d.nativeLocation.mountId==='root'?status.rootPath:undefined);
   if(incoming.fingerprint===d.nativeFingerprint&&d.nativeLoaded){d.nativeStamp=entry.modified+':'+entry.size;return;}
   const loaded=await loadFile(incoming.file);d.pdf?.destroy();if(d.url)URL.revokeObjectURL(d.url);
   const id=d.id;Object.assign(d,loaded,{id,nativeLoaded:true,nativeStamp:entry.modified+':'+entry.size,nativeFingerprint:incoming.fingerprint});binding(d,entry);await persist(d);
  }
 }
 async function refresh({force=false}={}){
  if(!enabled)return; if(refreshing){await refreshing;if(!force)return;}
  refreshing=(async()=>{
   const inventory=await request('tree/list');status={...inventory,configured:true};entries=inventory.entries;tree()?.setRootPath(status.rootPath);
   folders=entries.filter(e=>e.kind==='folder').map(e=>({...e,nativeLocation:e.locator}));
   const found=new Set();let changed=false;
   for(const entry of entries.filter(e=>e.kind==='file')){
    const base=basePath(entry.locator);
    if(docs.some(d=>d.managementRemoved&&d.deleted&&!d.originalDeleted&&d.nativeRoot===base&&nodeKey(d.nativeLocation||{mountId:'root',relativePath:d.nativePath})===nodeKey(entry.locator)))continue;
    let d=docs.find(d=>d.nativeRoot===base&&nodeKey(d.nativeLocation||{mountId:'root',relativePath:d.nativePath})===nodeKey(entry.locator)&&!d.deleted);
    if(!d){d={id:crypto.randomUUID(),name:entry.name,type:textType(entry.name)?'note':/\.pdf$/i.test(entry.name)?'pdf':/\.epub$/i.test(entry.name)?'epub':knowledgeMime(entry.name).split('/')[0]==='image'?'image':knowledgeMime(entry.name).split('/')[0]==='audio'?'audio':knowledgeMime(entry.name).split('/')[0]==='video'?'video':'office',text:'',saved:true,nativeLoaded:false};docs.push(d);binding(d,entry);await persist(d);changed=true;}
    found.add(d.id);if(d.nativeHidden||d.name!==entry.name)changed=true;binding(d,entry);
    const shouldLoad=d.type==='note'||current()?.id===d.id;
    if(shouldLoad&&(force||!d.nativeLoaded||d.nativeStamp!==entry.modified+':'+entry.size))try{await hydrate(d,entry,{force});changed=true;}catch(error){d.nativeLoadError=error.message;if(current()?.id===d.id)toast(error.message);}
   }
   for(const d of docs.filter(d=>d.nativeLocation&&!d.deleted&&!found.has(d.id))){
    const offline=(inventory.errors||[]).some(e=>e.mountId===d.nativeLocation.mountId);
    if(offline)continue;
    if(d.dirty||d.hasLocalEdits){d.nativeMissing=true;d.conflict=true;continue;}
    if(!d.nativeHidden){d.nativeHidden=true;await persist(d);changed=true;}
   }
   tree()?.render();if(changed)await render();
   if(inventory.errors?.length)fileStatus(inventory.errors[0].message);
   return inventory;
  })();try{return await refreshing;}finally{refreshing=null;}
 }
 async function ensure(d){
  if(!enabled||d.nativeLocation)return d;
  // Old browser-only records are copied, never moved from an unknown original path.
  const virtual=tree()?.getPath(d.id)?.replace(/^知识库\//,'')||d.name;
  const relativePath=virtual.split('/').slice(0,-1).join('/');if(relativePath)await request('folder/create',payload({mountId:'root',relativePath}));
  const baseline=d.dirty||d.hasLocalEdits?d.baseText??'':d.text||'';
  const file=d.type==='note'?new File([await portableText(baseline,media)],d.name,{type:'text/plain'}):d.file;
  if(!file)throw Error('此文件的原内容不可用，请重新导入。');
  const result=await knowledgeNativeUpload(file,{relativePath,expectedRoot:status.rootPath});
  Object.assign(d,{nativeLocation:result.locator,nativeRoot:status.rootPath,nativePath:result.locator.relativePath,nativeParentId:relativePath?'root:'+relativePath:null,nativeFingerprint:result.fingerprint,nativeLoaded:true,nativePending:false});handles.delete(d.id);
  await persist({...d,text:baseline,dirty:false,hasLocalEdits:false});return d;
 }
 async function initialize(){
  if(knowledgeOwner)return false;
  if(ready)return ready;
  ready=(async()=>{initializing=true;try{await knowledgeNativeSession();enabled=true;await updateStatus();
   for(const d of docs.filter(d=>d.nativePath&&!d.nativeLocation))d.nativeLocation={mountId:'root',relativePath:d.nativePath};
   const legacy=docs.filter(d=>!d.deleted&&!d.nativeLocation&&!d.welcome);
   for(const folder of tree()?.getMetadata()?.folders||[])if(!folder.nativeLocation){const relativePath=tree().getPath(folder.id).replace(/^知识库\//,'');if(relativePath)await request('folder/create',payload({mountId:'root',relativePath}));}
   if(legacy.length){fileStatus('正在整理已有资料到知识库目录…');for(const d of legacy)try{await ensure(d);}catch(error){toast(d.name+'：'+error.message);}}
   const metadata=tree()?.getMetadata();if(metadata&&legacy.every(d=>d.nativeLocation)){metadata.folders=metadata.folders.filter(f=>f.nativeLocation);tree()?.restoreMetadata(metadata);}
   await refresh({force:true});connectionError=null;fileStatus('');return true;
  }catch(error){enabled=false;connectionError=error;ready=null;fileStatus(error.message);return false;}finally{initializing=false;}})();return ready;
 }
 async function requireAvailable(){if(!await initialize())throw connectionError;}
 async function task(label,action){if(busy)return;busy=true;fileStatus(label);try{await requireAvailable();if(!canEdit())throw Error('知识库已停用。');return await action();}catch(error){toast(error.message);throw error;}finally{busy=false;fileStatus('');}}
 async function importNative(kind){return task('正在打开系统选择窗口…',async()=>{const selected=await request('import/pick',{kind});if(selected.cancelled)return;fileStatus('请选择导入方式');const mode=await chooseKnowledgeImport(selected);if(!mode)return;fileStatus('正在导入'+(kind==='folder'?'文件夹':'文件')+'…');const result=await request('import/commit',{selectionId:selected.selectionId,mode,target:rootLocator(),expectedRoot:status.rootPath});await refresh({force:true});if(result.locators?.[0])await selectLocation(result.locators[0]);toast('已导入'+(kind==='folder'?'文件夹':'文件'));return result;});}
 async function selectLocation(loc){const d=docs.find(d=>d.nativeLocation&&nodeKey(d.nativeLocation)===nodeKey(loc)&&d.nativeRoot===basePath(loc)&&!d.nativeHidden);if(d)await select(d.id);}
 async function chooseRoot(){return task('正在打开目录选择窗口…',async()=>{const previous=status?.rootPath,result=await request('root/choose');if(result.cancelled)return result;status=result;await refresh({force:true});if(current()?.nativeHidden){const next=docs.find(d=>!d.deleted&&!d.nativeHidden&&!d.welcome);if(next)await select(next.id);}if(previous!==status.rootPath)toast('已切换知识库目录，原目录中的文件保持不变。');return result;});}
 async function load(d){if(!d?.nativeLocation||d.nativeLoaded&&d.type==='note')return;await requireAvailable();const entry=entries.find(e=>nodeKey(e.locator)===nodeKey(d.nativeLocation));if(entry)await hydrate(d,entry,{force:!d.nativeLoaded});}
 async function open(id,reveal=false){return task(reveal?'正在打开所在文件夹…':'正在打开文件…',async()=>{const d=docs.find(d=>d.id===id);if(d&&!d.nativeLocation){await ensure(d);await refresh({force:true});}const loc=locator(id);if(!loc)throw Error('该目录尚未关联真实位置，请重新导入。');if(d?.nativeRoot!==undefined&&loc.mountId==='root'&&d.nativeRoot!==status.rootPath)throw Error('请切回此文件所属的知识库目录。');return request(reveal?'node/reveal':d?'file/open':'folder/open',payload(loc));});}
 async function createFolder(folder){await initialize();if(!enabled)throw Error('无法连接本机目录，请重试。');const parent=target(folder.parentId);if(!parent)throw Error('请先将原有目录导入知识库。');const loc={mountId:parent.mountId,relativePath:[parent.relativePath,folder.name].filter(Boolean).join('/')};await request('folder/create',payload(loc));await refresh({force:true});return {id:nodeKey(loc),nativeLocation:loc};}
 async function createNote(name,parentId){await initialize();if(!enabled)return null;const parent=target(parentId);if(!parent)throw Error('请先选择知识库内的目录。');const loc={mountId:parent.mountId,relativePath:[parent.relativePath,name].filter(Boolean).join('/')};const result=await request('file/save',{...payload(loc),text:''});const d={id:crypto.randomUUID(),name,type:'note',text:'',baseText:'',saved:true,dirty:false,nativeLocation:loc,nativePath:loc.relativePath,nativeRoot:basePath(loc),nativeParentId:parentId||null,nativeLoaded:true,nativeFingerprint:result.fingerprint};docs.push(d);try{await persist(d);await refresh({force:true});return d;}catch(error){error.documentId=d.id;throw error;}}
 async function save(d,text){await initialize();if(!enabled)return false;await ensure(d);const loc=d.nativeLocation;if(loc.mountId==='root'&&d.nativeRoot!==status.rootPath)throw Error('请切回此文件所属目录后保存，或使用另存为。');const result=await request('file/save',{...payload(loc),text,expectedFingerprint:d.nativeFingerprint});d.nativeFingerprint=result.fingerprint;d.nativePending=false;return true;}
 async function relocateRecords(from,to){for(const d of docs.filter(d=>d.nativeLocation&&childOf(d.nativeLocation,from))){const suffix=d.nativeLocation.relativePath.slice(from.relativePath.length);const loc={mountId:to.mountId,relativePath:to.relativePath+suffix};Object.assign(d,{nativeLocation:loc,nativePath:loc.relativePath,nativeRoot:basePath(loc),name:loc.relativePath.split('/').at(-1),nativeParentId:parentOf(loc).relativePath?nodeKey(parentOf(loc)):loc.mountId==='root'?null:loc.mountId+':'});const baseline=d.dirty||d.hasLocalEdits?d.baseText??'':d.text;await persist({...d,text:baseline,dirty:false,hasLocalEdits:false});}}
 async function rename(id,name){await initialize();const d=docs.find(d=>d.id===id);if(d&&!d.nativeLocation)await ensure(d);const loc=locator(id);if(!loc)throw Error('目录位置不可用。');const result=await request('node/rename',{...payload(loc),name});await relocateRecords(loc,result.locator);await refresh({force:true});return result;}
 function selectedRoots(ids){const all=ids.map(id=>({id,loc:locator(id)})).filter(x=>x.loc);return all.filter(item=>!all.some(other=>other!==item&&childOf(item.loc,other.loc)));}
 async function move(ids,parentId){if(busy)return false;return task('正在整理文件…',async()=>{await initialize();const dest=target(parentId);if(!dest)throw Error('目标目录不可用。');const plans=[];for(const item of selectedRoots(ids)){if(!item.loc.relativePath)throw Error('关联目录根节点不能移动，请导入副本。');if(nodeKey(parentOf(item.loc))===nodeKey(dest))continue;const folder=folders.find(f=>f.id===item.id),name=folder?.name||docs.find(d=>d.id===item.id)?.name;
  let mode=null;if(item.loc.mountId!==dest.mountId){mode=await chooseKnowledgeImport({kind:folder?'folder':'file',names:[name],moving:true});if(!mode)return false;}plans.push({...item,mode});}
  for(const item of plans){if(item.mode){const result=await request('import/from-node',{...payload(item.loc),mode:item.mode,target:dest});if(item.mode==='move'&&result.locators?.[0])await relocateRecords(item.loc,result.locators[0]);}else{const result=await request('node/move',{...payload(item.loc),target:dest});await relocateRecords(item.loc,result.locator);}}
  await refresh({force:true});return !plans.some(p=>p.mode);});
 }
 async function remove(ids){await initialize();for(const item of selectedRoots(ids)){await request('node/delete',payload(item.loc));for(const d of docs.filter(d=>d.nativeLocation&&childOf(d.nativeLocation,item.loc))){d.nativeHidden=true;d.dirty=false;d.hasLocalEdits=false;await persist(d);}}await refresh({force:true});}
 async function importDropped(items){return task('准备导入…',async()=>{
  for(const item of items){const folder=item.handle?.kind==='directory',name=item.handle?.name||item.file?.name;if(!name)continue;const mode=await chooseKnowledgeImport({kind:folder?'folder':'file',names:[name]});if(!mode)continue;
   if(mode!=='copy'){fileStatus('请在系统窗口确认原位置');const selected=await request('import/pick',{kind:folder?'folder':'file'});if(selected.cancelled)continue;await request('import/commit',{selectionId:selected.selectionId,mode,target:rootLocator(),expectedRoot:status.rootPath});continue;}
   fileStatus('正在复制 '+name+'…');
   async function copyHandle(handle,parent,top=false){if(handle.kind==='directory'){let rel=[parent,handle.name].filter(Boolean).join('/');const created=await request('folder/create',{...payload({mountId:'root',relativePath:rel}),unique:top});rel=created.locator.relativePath;for await(const child of handle.values())await copyHandle(child,rel);}else await knowledgeNativeUpload(await handle.getFile(),{relativePath:parent,expectedRoot:status.rootPath});}
   if(item.handle)await copyHandle(item.handle,'',true);else await knowledgeNativeUpload(item.file,{expectedRoot:status.rootPath});
  }await refresh({force:true});
 });}
 async function importCapture(d,file,parentId){
  if(busy)throw Error('知识库正在整理文件，请稍后重试。');
  await task('正在保存到知识库…',async()=>{
   if(refreshing)await refreshing;
   const parent=target(parentId);
   if(!parent)throw Error('文件夹已变更，请重新选择。');
   const result=await knowledgeNativeUpload(file,{...parent,expectedRoot:status.rootPath});
   binding(d,{name:result.name,locator:result.locator,parentId});
   Object.assign(d,{nativeFingerprint:result.fingerprint,nativeLoaded:true});
   docs.push(d);
   // The file is already committed. A later inventory scan can rebuild its index.
   try{await persist(d);}catch{fileStatus('文件已写入目录。可重新打开知识库以刷新索引。');}
  });
 }
 return {initialize,requireAvailable,refresh,load,ensure,save,createFolder,createNote,rename,move,remove,chooseRoot,open,importNative,importDropped,importCapture,get folders(){return folders;},get available(){return enabled;},get busy(){return busy||initializing;},get status(){return status;},locator,
  menu(anchor){showKnowledgeImportMenu(anchor,kind=>importNative(kind).catch(()=>{}));},actualPath(id){const loc=locator(id);return loc?basePath(loc)?.replace(/[\/]+$/,'')+'/'+loc.relativePath:undefined;}};
}
