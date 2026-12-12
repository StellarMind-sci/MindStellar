import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {mkdir,readFile,readdir,realpath,lstat,open,rename,unlink} from 'node:fs/promises';
import {chooseDirectory} from './native-shell.mjs';
import {CURRENT,STAGED,DIRECTORY_FILE,isRollingFile} from '../modules/local-directory-service.mjs';

/** Only OS-picked directories receive opaque ids. Request data cannot add roots. */
export function createLocalDirectoryHost({dataDir,picker=chooseDirectory}={}) {
  const config=path.join(dataDir,'local-directory.json'),roots=new Map();let active=null,loaded=false,tail=Promise.resolve();
  async function load(){if(loaded)return;try{const saved=JSON.parse(await readFile(config,'utf8'));if(saved.version!==1||typeof saved.id!=='string'||typeof saved.path!=='string'||!path.isAbsolute(saved.path))throw Error('invalid config');active=saved;roots.set(saved.id,saved);}catch(error){if(error.code!=='ENOENT')throw error;}loaded=true;}
  const info=value=>value?{id:value.id,label:value.path,atomicPromotion:true}:null;
  async function directory(id){const entry=roots.get(id);if(!entry)throw Error('directory not authorized');const stat=await lstat(entry.path);if(!stat.isDirectory()||stat.isSymbolicLink()||await realpath(entry.path)!==entry.path)throw Error('directory changed');return entry.path;}
  async function file(id,name){if(!DIRECTORY_FILE.test(name))throw Error('invalid filename');const root=await directory(id),filename=path.join(root,name);try{const stat=await lstat(filename);if(!stat.isFile()||stat.isSymbolicLink())throw Error('invalid file');}catch(error){if(error.code!=='ENOENT')throw error;}return filename;}
  async function handle({action,payload={}}={}) {
    await load();
    if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('invalid payload');
    const fields={status:[],choose:[],use:['id'],list:['id'],read:['id','name'],write:['id','name','text','promote'],remove:['id','name']}[action];
    if(!fields||Object.keys(payload).some(k=>!fields.includes(k)))throw Error('invalid request');
    if(action==='status')return info(active);
    if(action==='choose') {const selection=await picker();const selected=typeof selection==='string'?selection:selection?.path;if(!selected)return null;const root=await realpath(selected),entry={version:1,id:randomUUID(),path:root};if(!(await lstat(root)).isDirectory())throw Error('not directory');roots.set(entry.id,entry);return info(entry);}
    if(action==='use') {
      await directory(payload.id);const entry=roots.get(payload.id);await mkdir(dataDir,{recursive:true});const temporary=config+'.'+randomUUID()+'.tmp';
      const value=JSON.stringify(entry),writer=await open(temporary,'wx');try{await writer.writeFile(value,'utf8');await writer.sync();}finally{await writer.close();}
      if(await readFile(temporary,'utf8')!==value)throw Error('config verification failed');await rename(temporary,config);active=entry;return info(active);
    }
    if(action==='list')return (await readdir(await directory(payload.id))).filter(name=>DIRECTORY_FILE.test(name));
    const filename=await file(payload.id,payload.name);
    if(action==='read'){if((await lstat(filename)).size>32*1024*1024)throw Error('too large');return readFile(filename,'utf8');}
    if(action==='write') {
      if(typeof payload.text!=='string'||Buffer.byteLength(payload.text)>32*1024*1024)throw Error('too large');
      if(payload.promote===true) {
        if(payload.name!==CURRENT)throw Error('invalid promotion');
        const source=await file(payload.id,STAGED);
        if((await lstat(source)).size>32*1024*1024||await readFile(source,'utf8')!==payload.text)throw Error('staging verification failed');
        await rename(source,filename);
        return {written:true};
      }
      const writer=await open(filename,isRollingFile(payload.name)?'w':'wx');try{await writer.writeFile(payload.text,'utf8');await writer.sync();}finally{await writer.close();}return {written:true};
    }
    if(action==='remove'){await unlink(filename);return {removed:true};}
  }
  return {request(message){const next=tail.then(()=>handle(message));tail=next.catch(()=>{});return next;}};
}

export function createLocalDirectoryIpcHandler({host,webContents,entryUrl}) {
  return async(event,message)=>{
    if(event.sender!==webContents||event.senderFrame!==webContents.mainFrame||event.senderFrame?.url!==entryUrl)throw Error('directory_origin_denied');
    try{return await host.request(message);}catch(error){throw Error(/EACCES|EPERM/.test(error.code)?'目录权限已失效，请重新选择目录。':error.code==='ENOSPC'?'目录空间不足，请释放空间后重试。':'目录操作未完成，请检查目录权限后重试。');}
  };
}
