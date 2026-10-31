import {mkdir,readFile,writeFile,rename,lstat,realpath,open,readdir,copyFile,unlink,rm} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import path from 'node:path';
import {chooseDirectory as nativeChooseDirectory,chooseFiles as nativeChooseFiles,revealPath as nativeRevealPath} from './native-shell.mjs';
import {openWithDefaultApplication,validateAttachmentOpen} from './local-attachments.mjs';
export class KnowledgeError extends Error { constructor(message){super(message);this.code='knowledge_failed';} }
const fail=message=>{throw new KnowledgeError(message);};
const fingerprint=text=>createHash('sha256').update(text).digest('hex');
function segments(value,empty=false){
 if(typeof value!=='string'||value.length>2000||(!value&&!empty))fail('请选择有效的知识库目录。');
 if(!value)return [];
 const parts=value.split('/');
 if(parts.some(s=>!s||s==='.'||s==='..'||s.length>180||/[\\:*?"<>|\x00-\x1f\x7f]/.test(s)||/[. ]$/.test(s)||/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(s)))fail('名称无效，请去掉特殊字符或相对路径符号。');
 return parts;
}
export const chooseNativeKnowledgeRoot=nativeChooseDirectory;
export function createKnowledgeFilesystem({dataDir,chooseDirectory=nativeChooseDirectory,chooseFiles=nativeChooseFiles,openPath=openWithDefaultApplication,revealPath=nativeRevealPath}={}){
 if(!dataDir)throw new Error('knowledge_data_directory_required');
 const setting=path.join(dataDir,'knowledge-root.json');let queue=Promise.resolve();const selections=new Map();
 async function config(){await mkdir(dataDir,{recursive:true});try{const saved=JSON.parse(await readFile(setting,'utf8'));if(typeof saved.rootPath==='string'&&path.isAbsolute(saved.rootPath))return saved;const fallback={...saved,rootPath:path.join(path.resolve(dataDir),'knowledge'),mounts:saved.mounts??[]};await mkdir(fallback.rootPath,{recursive:true});fallback.rootPath=await realpath(fallback.rootPath);await persist(fallback);return fallback;}catch(error){if(error.code!=='ENOENT')fail('无法读取知识库目录设置，请重新选择目录。');const value={rootPath:path.join(path.resolve(dataDir),'knowledge'),mounts:[]};await mkdir(value.rootPath,{recursive:true});value.rootPath=await realpath(value.rootPath);await persist(value);return value;}}
 async function persist(value){const tmp=setting+'.'+randomUUID()+'.tmp';await writeFile(tmp,JSON.stringify(value),{mode:0o600});await rename(tmp,setting);}
 async function root(){return (await config()).rootPath;}
 async function mount(id='root'){const c=await config();const value=id==='root'?{id:'root',path:c.rootPath}:c.mounts?.find(m=>m.id===id);if(!value)fail('目录链接已失效，请重新导入。');return value;}
 async function locate(locator={},allowMissing=false){const m=await mount(locator.mountId);let current=m.path;const base=await lstat(current);if(!base.isDirectory()||base.isSymbolicLink()||path.resolve(await realpath(current))!==path.resolve(current))fail('请选择真实目录。');const parts=segments(locator.relativePath??'',true);for(let i=0;i<parts.length;i++){current=path.join(current,parts[i]);try{const st=await lstat(current);if(st.isSymbolicLink()||(!st.isDirectory()&&i<parts.length-1)||st.isFile()&&st.nlink!==1)fail('请选择真实文件或文件夹。');}catch(e){if(allowMissing&&e.code==='ENOENT'&&i===parts.length-1)return current;throw e;}}return current;}
 const locatorOf=p=>p.locator??{mountId:p.mountId??'root',relativePath:p.relativePath??''};
 async function exists(p){try{await lstat(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}}
 async function freeName(parent,name){segments(name);const ext=path.extname(name),stem=name.slice(0,name.length-ext.length);let candidate=name,n=1;while(await exists(path.join(parent,candidate)))candidate=stem+' ('+(n++)+')'+ext;return candidate;}
 async function validateTree(source){const st=await lstat(source);if(st.isSymbolicLink()||st.isFile()&&st.nlink!==1)fail('不能导入符号链接或共享硬链接。');if(st.isDirectory())for(const e of await readdir(source)) {segments(e);await validateTree(path.join(source,e));}else if(!st.isFile())fail('此文件不可导入。');}
 async function copyTree(source,dest){const st=await lstat(source);if(st.isSymbolicLink()||st.isFile()&&st.nlink!==1)fail('不能导入符号链接或共享硬链接。');if(st.isDirectory()){await mkdir(dest);for(const e of await readdir(source))await copyTree(path.join(source,e),path.join(dest,e));}else await copyFile(source,dest,1);}
 async function importPaths(paths,kind,mode,target={mountId:'root',relativePath:''}){if(!['copy','move','link','link-parent'].includes(mode)||kind==='folder'&&!['copy','link'].includes(mode)||kind==='file'&&!['copy','move','link-parent'].includes(mode))fail('请选择有效的导入方式。');for(const source of paths)await validateTree(mode==='link-parent'?path.dirname(source):source);
  if(mode==='link'||mode==='link-parent'){const c=await config();c.mounts??=[];const added=[];for(const source of paths){const actual=await realpath(mode==='link-parent'?path.dirname(source):source);let m=c.mounts.find(x=>x.path===actual);if(!m){m={id:randomUUID(),path:actual,name:path.basename(actual)};c.mounts.push(m);}added.push(m);}await persist(c);return {imported:true,mounts:added};}
  const parent=await locate(target);if(!(await lstat(parent)).isDirectory())fail('请选择目标文件夹。');const results=[];for(const source of paths){const resolved=await realpath(source);const sourceBefore=mode==='move'?fingerprint(await readFile(source)):null;if(parent===resolved||parent.startsWith(resolved+path.sep))fail('不能将文件夹导入自身。');const name=await freeName(parent,path.basename(source)),dest=path.join(parent,name),stage=path.join(parent,'.import-'+randomUUID());try{await copyTree(source,stage);if(await exists(dest))fail('同名文件已存在，请重试。');await rename(stage,dest);}catch(e){await rm(stage,{recursive:true,force:true});throw e;}if(mode==='move'){if(fingerprint(await readFile(dest))!==sourceBefore||fingerprint(await readFile(source))!==sourceBefore)fail('源文件在导入期间已更改，副本已保留，原文件未移动。');await unlink(source);}results.push({mountId:target.mountId??'root',relativePath:[target.relativePath,name].filter(Boolean).join('/')});}return {imported:true,locators:results};}
 let activeMountPath=null;
 async function checked(relativePath,{create=false,empty=false}={}){
  const rootPath=activeMountPath??await root();
  let current=rootPath;const rootStat=await lstat(current);if(rootStat.isSymbolicLink()||!rootStat.isDirectory()||path.resolve(await realpath(current))!==path.resolve(current))fail('知识库目录不可用，请重新选择真实目录。');
  for(const part of segments(relativePath,empty)){
   current=path.join(current,part);
   let stat;try{stat=await lstat(current);}catch(error){if(error.code!=='ENOENT'||!create)throw error;await mkdir(current);stat=await lstat(current);}
   if(stat.isSymbolicLink()||!stat.isDirectory())fail('目录不可用，请选择知识库中的真实文件夹。');
  }
  return current;
 }
 async function run(action,payload={}){
  if(!payload||typeof payload!=='object'||Array.isArray(payload))fail('请求无效，请重试。');
  if(action==='root/status'){const c=await config();return {rootPath:c.rootPath,configured:true,mounts:c.mounts??[]};}
  if(action==='root/choose'){
   const selected=await chooseDirectory();if(!selected)return {...await run('root/status'),cancelled:true};
   const stat=await lstat(path.resolve(selected));if(stat.isSymbolicLink()||!stat.isDirectory())fail('请选择真实的文件夹。');const resolved=await realpath(selected);
   await mkdir(dataDir,{recursive:true});await persist({...await config(),rootPath:resolved});return {rootPath:resolved,configured:true,cancelled:false};
  }
  if(payload.expectedRoot!==undefined&&payload.expectedRoot!==await root())fail('知识库位置已在其他窗口更改，请切回此文件所属目录后重试。');
  const loc=locatorOf(payload);activeMountPath=(await mount(loc.mountId)).path;payload={...payload,relativePath:loc.relativePath};
  if(action==='tree/list'){const c=await config(),entries=[],errors=[];const mounts=[{id:'root',path:c.rootPath,name:path.basename(c.rootPath)},...(c.mounts??[])];async function walk(m,relativePath=''){const dir=await locate({mountId:m.id,relativePath});for(const e of await readdir(dir,{withFileTypes:true})){if(e.name==='.trash'||e.name.startsWith('.import-')||e.isSymbolicLink())continue;const rel=[relativePath,e.name].filter(Boolean).join('/');try{const filename=await locate({mountId:m.id,relativePath:rel}),st=await lstat(filename);entries.push({parentId:relativePath?m.id+':'+relativePath:(m.id==='root'?null:m.id+':'),id:m.id+':'+rel,locator:{mountId:m.id,relativePath:rel},name:e.name,kind:st.isDirectory()?'folder':'file',size:st.size,modified:st.mtimeMs});if(st.isDirectory())await walk(m,rel);}catch{errors.push({mountId:m.id,relativePath:rel,message:'无法读取此项目，请检查文件是否存在及访问权限。'});}}}for(const m of mounts)try{if(m.id!=='root')entries.push({id:m.id+':',parentId:null,locator:{mountId:m.id,relativePath:''},name:m.name,kind:'folder',linked:true});await walk(m);}catch{errors.push({mountId:m.id,relativePath:'',message:'目录不可用，请重新连接目录。'});}return {rootPath:c.rootPath,mounts,entries,errors};}
  if(action==='import/commit'){const selected=selections.get(payload.selectionId);if(!selected||selected.expires<Date.now())fail('选择已过期，请重新选择。');const result=await importPaths(selected.paths,selected.kind,payload.mode,payload.target);selections.delete(payload.selectionId);return result;}
  if(action==='import/from-node'){const source=await locate(loc),st=await lstat(source);return importPaths([source],st.isDirectory()?'folder':'file',payload.mode,payload.target);}
  if(action==='node/delete'){if(!loc.relativePath){if(!loc.mountId||loc.mountId==='root')fail('不能删除根目录。');const c=await config();c.mounts=(c.mounts??[]).filter(m=>m.id!==loc.mountId);await persist(c);return {deleted:true,unlinked:true};}const source=await locate(loc),m=await mount(loc.mountId),trash=path.join(m.path,'.trash');if(await exists(trash)){const st=await lstat(trash);if(!st.isDirectory()||st.isSymbolicLink())fail('回收目录不可用。');}else await mkdir(trash);await rename(source,path.join(trash,randomUUID()+'-'+path.basename(source)));return {deleted:true};}
  if(action==='node/rename'||action==='node/move'){if(!loc.relativePath)fail('不能移动根目录。');const source=await locate(loc);let target=payload.target??{mountId:loc.mountId,relativePath:loc.relativePath.split('/').slice(0,-1).join('/')};if((target.mountId??'root')!==(loc.mountId??'root'))fail('跨目录移动请选择导入方式。');const parent=await locate(target),name=payload.name??path.basename(source);if(segments(name).length!==1)fail('请输入单个名称。');const dest=path.join(parent,name);if(dest.startsWith(source+path.sep)||dest===source)fail('目标目录无效。');if(await exists(dest))fail('同名文件已存在，请换一个名称。');await rename(source,dest);return {renamed:true,locator:{mountId:loc.mountId??'root',relativePath:[target.relativePath,name].filter(Boolean).join('/')}};}
  if(action==='node/reveal'){await revealPath(await locate(loc),{selectFile:!!loc.relativePath});return {opened:true};}
  if(action==='folder/create'){if(payload.unique){const parts=segments(loc.relativePath),name=parts.pop(),parent=await checked(parts.join('/'),{empty:true}),chosen=await freeName(parent,name);await mkdir(path.join(parent,chosen));return {created:true,locator:{mountId:loc.mountId,relativePath:[...parts,chosen].join('/')}};}await checked(payload.relativePath,{create:true});return {created:true,locator:loc};}
  if(action==='folder/open'){await openPath(await checked(payload.relativePath??'',{empty:true}));return {opened:true};}
  if(action==='folder/rename'){
   const parts=segments(payload.relativePath),name=segments(payload.name);if(name.length!==1)fail('请输入单个文件夹名称。');
   const source=await checked(payload.relativePath),parent=await checked(parts.slice(0,-1).join('/'),{empty:true}),target=path.join(parent,name[0]);
   try{await lstat(target);fail('同名文件夹已存在，请换一个名称。');}catch(error){if(error.code!=='ENOENT')throw error;}
   await rename(source,target);return {renamed:true,relativePath:[...parts.slice(0,-1),name[0]].join('/')};
  }
  if(action==='file/read'){
   const parts=segments(payload.relativePath),name=parts.pop(),parent=await checked(parts.join('/'),{empty:true}),filename=path.join(parent,name);
   if(!/\.(md|txt|json|csv|tsv|log|py|java|cpp|c|h|hpp|js|ts|css|html|xml|yaml|yml|sql|rs|go|rb|sh)$/i.test(name))fail('此文件类型不支持作为文本读取。');
   const stat=await lstat(filename);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)fail('文件不可用，请重新导入。');
   if(stat.size>16*1024*1024)fail('内容超过 16 MiB，请拆分文件后读取。');
   const handle=await open(filename,'r');let bytes;
   try{const opened=await handle.stat();if(opened.dev!==stat.dev||opened.ino!==stat.ino||opened.size>16*1024*1024||opened.nlink!==1)fail('文件已更改，请重试。');bytes=await handle.readFile();}finally{await handle.close();}
   if(bytes.length>16*1024*1024)fail('内容超过 16 MiB，请拆分文件后读取。');
   let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{fail('文件不是 UTF-8 文本，请转换编码后重新导入。');}
   return {text,fingerprint:fingerprint(bytes),name,relativePath:payload.relativePath};
  }
  if(action==='file/rename'){
   const parts=segments(payload.relativePath),oldName=parts.pop(),names=segments(payload.name);if(names.length!==1)fail('请输入单个文件名称。');
   const parent=await checked(parts.join('/'),{empty:true}),source=path.join(parent,oldName),target=path.join(parent,names[0]);
   const stat=await lstat(source);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)fail('文件不可用，请重新导入。');
   validateAttachmentOpen(names[0],stat.size);
   if(typeof payload.expectedFingerprint!=='string'||fingerprint(await readFile(source))!==payload.expectedFingerprint)fail('磁盘文件已更改，请重新打开或另存为新文件。');
   try{await lstat(target);fail('同名文件已存在，请换一个名称。');}catch(error){if(error.code!=='ENOENT')throw error;}
   await rename(source,target);return {renamed:true,relativePath:[...parts,names[0]].join('/'),fingerprint:payload.expectedFingerprint};
  }
  if(action==='file/save'||action==='file/open'){
   const parts=segments(payload.relativePath),name=parts.pop(),parent=await checked(parts.join('/'),{empty:true}),filename=path.join(parent,name);
   if(action==='file/open'){const stat=await lstat(filename);if(!stat.isFile()||stat.isSymbolicLink())fail('文件不可用，请重新导入。');validateAttachmentOpen(name,stat.size);await openPath(filename);return {opened:true};}
   if(typeof payload.text!=='string'||Buffer.byteLength(payload.text)>16*1024*1024)fail('内容超过 16 MiB，请拆分内容或另存为其他文件。');
   if(!/\.(md|txt|json|csv|tsv|log|py|java|cpp|c|h|hpp|js|ts|css|html|xml|yaml|yml|sql|rs|go|rb|sh)$/i.test(name))fail('此文件类型不支持保存为文本。');
   let handle;
   try{
    if(payload.expectedFingerprint===undefined){handle=await open(filename,'wx',0o600);}
    else {const stat=await lstat(filename);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)fail('文件不可用，请另存为新文件。');handle=await open(filename,'r+');if(fingerprint(await handle.readFile())!==payload.expectedFingerprint)fail('磁盘文件已更改，请重新打开或另存为新文件。');}
    const bytes=Buffer.from(payload.text);await handle.write(bytes,0,bytes.length,0);await handle.truncate(bytes.length);
   }catch(error){if(error.code==='EEXIST')fail('同名文件已存在，请另存为新文件。');throw error;}finally{await handle?.close();}
   return {saved:true,fingerprint:fingerprint(payload.text),relativePath:payload.relativePath};
  }
  fail('此操作不可用。');
 }
 function enqueue(fn){const operation=queue.then(fn);queue=operation.catch(()=>{});return operation;}
 return {request(action,payload={}){if(action==='root/choose')return (async()=>{const selected=await chooseDirectory();if(!selected)return {...await run('root/status'),cancelled:true};return enqueue(async()=>{const st=await lstat(selected);if(st.isSymbolicLink()||!st.isDirectory())fail('请选择真实文件夹。');const resolved=await realpath(selected);await persist({...await config(),rootPath:resolved});return {...await run('root/status'),cancelled:false};});})();if(action==='import/pick')return (async()=>{const kind=payload.kind;if(!['file','folder'].includes(kind))fail('请选择文件或文件夹。');const picked=kind==='folder'?await chooseDirectory():await chooseFiles();const paths=typeof picked==='string'?[picked]:picked??[];if(!paths.length)return {cancelled:true};for(const p of paths){const st=await lstat(p);if(st.isSymbolicLink()||(kind==='folder'?!st.isDirectory():!st.isFile()))fail('请选择真实文件或文件夹。');}const selectionId=randomUUID();selections.set(selectionId,{paths,kind,expires:Date.now()+15*60000});return {cancelled:false,selectionId,kind,names:paths.map(p=>path.basename(p))};})();return enqueue(()=>run(action,payload));},
 readBinary(locator,{expectedRoot}={}){return enqueue(async()=>{if((locator.mountId??'root')==='root'&&expectedRoot!==undefined&&expectedRoot!==await root())fail('知识库位置已在其他窗口更改，请切回此文件所属目录后重试。');const filename=await locate(locator),st=await lstat(filename);if(!st.isFile()||st.size>256*1024*1024)fail('文件过大或不可用。');const bytes=await readFile(filename);return {bytes,name:path.basename(filename),fingerprint:fingerprint(bytes),size:bytes.length,modified:st.mtimeMs};});},
 importUpload({name,relativePath='',bytes,expectedRoot}){return enqueue(async()=>{if(expectedRoot!==undefined&&expectedRoot!==await root())fail('知识库位置已在其他窗口更改，请切回此文件所属目录后重试。');if(segments(name).length!==1)fail('文件名称无效。');const target={mountId:'root',relativePath};const parent=await locate(target),actual=await freeName(parent,name);await writeFile(path.join(parent,actual),bytes,{flag:'wx'});return {locator:{mountId:'root',relativePath:[relativePath,actual].filter(Boolean).join('/')},name:actual,fingerprint:fingerprint(bytes)};});}};
}




