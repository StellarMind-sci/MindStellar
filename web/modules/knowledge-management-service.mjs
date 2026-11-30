import {listRecords,getRecord,addRecord,saveDocument,withDocumentLock,snapshotRecords,importRecords,notifyKnowledgeChanged} from './knowledge-workspace-store.mjs';
import {knowledgeNativeRequest,knowledgeNativeFile,knowledgeNativeUpload,knowledgeMime} from './knowledge-native.mjs';
import {createKnowledgeBackup,readKnowledgeBackup,prepareKnowledgeRestore} from './knowledge-backup.mjs';

const textFile=/\.(md|txt|json|csv|tsv|log|py|java|cpp|c|h|hpp|js|ts|css|html|xml|yaml|yml|sql|rs|go|rb|sh)$/i;
const fileType=name=>textFile.test(name)?'note':/\.pdf$/i.test(name)?'pdf':/\.epub$/i.test(name)?'epub':['image','audio','video'].includes(knowledgeMime(name).split('/')[0])?knowledgeMime(name).split('/')[0]:'office';
const locationKey=(locator,root)=>JSON.stringify([root||'',locator?.mountId||'root',locator?.relativePath||'']);
const safeName=value=>{const name=String(value||'').trim();if(!name||name.length>180||/[<>:"/\\|?*\x00-\x1f]/.test(name)||/[. ]$/.test(name)||['.','..'].includes(name))throw Error('请输入有效名称，避免特殊字符及末尾句点。');return name;};
const safeMessage=error=>/^[\u3400-\u9fff]/.test(error?.message||'')?error.message:'操作未完成，请刷新列表后重试。';
const defaultStore={list:()=>listRecords('documents'),get:id=>getRecord('documents',id),add:d=>addRecord('documents',d),modify:(id,revision,change)=>withDocumentLock(id,async()=>{const old=await getRecord('documents',id);if(!old||Number(old.revision||0)!==revision)throw Error('资料已变化，请刷新列表后重试。');return saveDocument(await change(old),{locked:true});})};
function hasLiveKnowledgeDraft(id){
 const seen=new Set();function inspect(win){if(!win||seen.has(win))return false;seen.add(win);try{const d=win.knowledgeWorkspace?.docs?.find(d=>d.id===id);if(d&&(d.dirty||d.hasLocalEdits))return true;for(const frame of win.document?.querySelectorAll('iframe')||[])if(inspect(frame.contentWindow))return true;}catch{}return false;}
 let root=globalThis.window;try{if(root?.top?.location.origin===root.location.origin)root=root.top;}catch{}return inspect(root);
}

export function createKnowledgeManagementService({store=defaultStore,nativeRequest=knowledgeNativeRequest,nativeFile=knowledgeNativeFile,nativeUpload=knowledgeNativeUpload,enabled=()=>true,hasLiveDraft=hasLiveKnowledgeDraft}={}){
 let inventory=null,nativeError='',refreshing=null;
 const guard=()=>{if(!enabled())throw Error('知识库已停用，请先启用后再操作。');};
 const rootFor=loc=>loc.mountId==='root'?inventory?.rootPath:inventory?.mounts?.find(m=>m.id===loc.mountId)?.path;
 const payload=d=>({locator:d.nativeLocation,...(d.nativeLocation?.mountId==='root'?{expectedRoot:d.nativeRoot}:{})});
 const clean=d=>{if(d.dirty||d.hasLocalEdits||hasLiveDraft(d.id))throw Error('资料有未保存修改，请先保存或取消编辑。');if(d.deleted)throw Error('资料已移出知识库，请先恢复。');};
 async function modify(item,change,{allowRemoved=false}={}){guard();if(!item||!Number.isSafeInteger(item.revision))throw Error('请刷新列表后重新选择资料。');return store.modify(item.id,item.revision,async d=>{guard();if(!allowRemoved)clean(d);return {...await change(d),updatedAt:new Date().toISOString()};});}
 async function batch(items,change,options){const succeeded=[],failed=[];for(const item of items){try{await modify(item,change,options);succeeded.push(item.id);}catch(error){failed.push({id:item.id,message:safeMessage(error)});}}return {succeeded,failed};}
 async function refresh(){
  if(refreshing)return refreshing;
  refreshing=(async()=>{
   let documents=await store.list();try{
    inventory=await nativeRequest('tree/list');nativeError='';
    for(const entry of inventory.entries.filter(e=>e.kind==='file')){
     const root=rootFor(entry.locator),key=locationKey(entry.locator,root),existing=documents.find(d=>!d.originalDeleted&&d.nativeLocation&&locationKey(d.nativeLocation,d.nativeRoot)===key);
     if(existing)continue;
     const d={id:crypto.randomUUID(),name:entry.name,type:fileType(entry.name),group:'未分类',text:'',saved:true,revision:0,nativeLocation:entry.locator,nativeRoot:root,nativePath:entry.locator.relativePath,nativeParentId:entry.parentId,nativeLoaded:false,size:entry.size||0,modified:entry.modified||0};
     if(d.type==='note'){try{const source=await nativeRequest('file/read',payload(d));d.text=source.text;d.nativeFingerprint=source.fingerprint;d.nativeLoaded=true;}catch(error){d.nativeLoadError=safeMessage(error);}}
     await store.add(d);documents.push(d);
    }
   }catch(error){inventory=null;nativeError=safeMessage(error);}
   documents=await store.list();
   const available=d=>!d.nativeHidden&&(!inventory||!d.nativeLocation||rootFor(d.nativeLocation)===d.nativeRoot&&inventory.entries.some(e=>e.kind==='file'&&locationKey(e.locator,rootFor(e.locator))===locationKey(d.nativeLocation,d.nativeRoot)));
   return {documents:documents.filter(d=>!d.deleted&&available(d)),removed:documents.filter(d=>d.deleted&&d.managementRemoved&&!d.originalDeleted),native:!!inventory,rootPath:inventory?.rootPath||'',mounts:inventory?.mounts||[],folders:[...(inventory?[{name:'知识库根目录',locator:{mountId:'root',relativePath:''}}]:[]),...(inventory?.entries.filter(e=>e.kind==='folder')||[])],errors:inventory?.errors||[],nativeError};
  })();try{return await refreshing;}finally{refreshing=null;}
 }
 async function rename(item,name){name=safeName(name);return modify(item,async d=>{if(d.name===name)return d;if(d.nativeLocation){const result=await nativeRequest('node/rename',{...payload(d),name});return relocate(d,result.locator);}return {...d,name};});}
 function relocate(d,locator){return {...d,name:locator.relativePath.split('/').at(-1),nativeLocation:locator,nativeRoot:rootFor(locator)||d.nativeRoot,nativePath:locator.relativePath,nativeParentId:locator.relativePath.includes('/')?locator.mountId+':'+locator.relativePath.split('/').slice(0,-1).join('/'):locator.mountId==='root'?null:locator.mountId+':',nativeHidden:false};}
 async function move(items,target){guard();if(!target?.mountId||typeof target.relativePath!=='string')throw Error('请选择目标文件夹。');return batch(items,async d=>{
  if(!d.nativeLocation)throw Error('此资料尚未关联磁盘文件，请先导出或导入到本机目录。');
  let locator;if(d.nativeLocation.mountId===target.mountId)locator=(await nativeRequest('node/move',{...payload(d),target})).locator;
  else{inventory??=await nativeRequest('root/status');locator=(await nativeRequest('import/from-node',{...payload(d),...(target.mountId==='root'?{expectedRoot:inventory.rootPath}:{}),target,mode:'move'})).locators?.[0];}
  if(!locator)throw Error('文件已处理，请刷新列表核对目标位置。');return relocate(d,locator);
 });}
 async function classify(items,group){group=String(group||'').trim();if(!group||group.length>80)throw Error('请输入 1–80 字的分类名称。');return batch(items,d=>({...d,group}));}
 const remove=items=>batch(items,d=>({...d,deleted:true,managementRemoved:true,deletedAt:new Date().toISOString()}));
 const restore=items=>batch(items,d=>{if(d.originalDeleted)throw Error('原文件已删除，请从磁盘回收目录恢复后重新导入。');return {...d,deleted:false,managementRemoved:false,deletedAt:null};},{allowRemoved:true});
 async function deleteOriginal(items,{confirmed=false}={}){if(!confirmed)throw Error('请先确认删除磁盘原文件。');return batch(items,async d=>{if(!d.nativeLocation)throw Error('此资料没有可删除的磁盘原文件。');let retained=d;if(d.type!=='note'&&!d.file){const source=await nativeFile(d.nativeLocation,d.nativeLocation.mountId==='root'?d.nativeRoot:undefined);retained={...d,file:source.file};}await nativeRequest('node/delete',payload(d));return {...retained,deleted:true,originalDeleted:true,managementRemoved:true,nativeHidden:true,deletedAt:new Date().toISOString()};});}
 async function importSelection(kind,chooseMode){guard();const selection=await nativeRequest('import/pick',{kind});if(selection.cancelled)return {cancelled:true};const mode=await chooseMode(selection);if(!mode)return {cancelled:true};guard();inventory??=await nativeRequest('root/status');const result=await nativeRequest('import/commit',{selectionId:selection.selectionId,mode,target:{mountId:'root',relativePath:''},expectedRoot:inventory.rootPath});notifyKnowledgeChanged();await refresh();return result;}
 async function importFiles(files){guard();const succeeded=[],failed=[];for(const file of files)try{if(inventory)await nativeUpload(file,{expectedRoot:inventory.rootPath});else{const type=fileType(file.name);await store.add({id:crypto.randomUUID(),name:safeName(file.name),type,group:'未分类',...(type==='note'?{text:await file.text()}:{file}),revision:0,size:file.size,modified:file.lastModified,saved:true});}succeeded.push(file.name);}catch(error){failed.push({id:file.name,message:safeMessage(error)});}notifyKnowledgeChanged();return {succeeded,failed};}
 async function exportFile(item){const d=await store.get(item.id);if(!d||d.deleted)throw Error('资料不存在，请刷新列表。');if(d.nativeLocation&&!d.dirty&&!d.hasLocalEdits)return (await nativeFile(d.nativeLocation,d.nativeLocation.mountId==='root'?d.nativeRoot:undefined)).file;if(d.type==='note'){const {portableText}=await import('./knowledge-media.mjs');const media=new Map((await listRecords('media')).map(m=>[m.id,m]));return new File([await portableText(d.text||'',media)],d.name,{type:'text/plain;charset=utf-8'});}if(!d.file)throw Error('原文件不可用，请重新连接目录。');return new File([d.file],d.name,{type:d.file.type});}
 async function backup(){const records=await snapshotRecords();for(const d of records.documents){d.group??='未分类';if(d.nativeLocation&&!d.originalDeleted&&!d.nativeHidden&&(!d.nativeLoaded||d.type!=='note'&&!d.file)){const file=(await nativeFile(d.nativeLocation,d.nativeLocation.mountId==='root'?d.nativeRoot:undefined)).file;if(d.type==='note'&&!d.dirty&&!d.hasLocalEdits)d.text=await file.text();else if(d.type!=='note')d.file=file;}}return createKnowledgeBackup(records);}
 async function restoreBackup(file){guard();const archive=await readKnowledgeBackup(file),records=prepareKnowledgeRestore(archive);guard();await importRecords(records);notifyKnowledgeChanged();return records.documents.length;}
 async function chooseRoot(){guard();const result=await nativeRequest('root/choose');if(!result.cancelled){inventory=result;notifyKnowledgeChanged();}return result;}
 async function reveal(item){const d=await store.get(item.id);if(!d?.nativeLocation)throw Error('此资料保存在浏览器中，可先导出文件。');return nativeRequest('node/reveal',payload(d));}
 return {refresh,rename,move,classify,remove,restore,deleteOriginal,importSelection,importFiles,exportFile,backup,restoreBackup,chooseRoot,reveal};
}
