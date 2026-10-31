import {mkdtemp,open,rm,realpath} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {AdvisorError} from '../modules/ai-provider-client.mjs';
import {openPath} from './native-shell.mjs';

export const MAX_OPEN_ATTACHMENT_BYTES=500*1024*1024;
const SOURCE_TYPES=new Set(['.py','.java','.cpp','.cc','.cxx','.hpp','.c','.h','.js','.ts','.rs','.go']);
const DOCUMENT_TYPES=new Set([...SOURCE_TYPES,'.epub','.txt','.md','.csv','.tsv','.json','.log','.pdf','.docx','.xlsx','.pptx','.doc','.xls','.ppt','.odt','.ods','.odp','.rtf','.png','.jpg','.jpeg','.gif','.webp','.bmp','.tif','.tiff','.mp3','.wav','.ogg','.mp4','.webm']);
export function validateAttachmentOpen(name,size){
 if(typeof name!=='string'||!name||name.length>180||/[\\/:*?"<>|\x00-\x1f\x7f]/.test(name)||/[. ]$/.test(name)||/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(name)||path.basename(name)!==name)throw new AdvisorError('attachment_open_name_invalid');
 if(!DOCUMENT_TYPES.has(path.extname(name).toLowerCase()))throw new AdvisorError('attachment_open_type_unsupported');
 if(!Number.isSafeInteger(size)||size<0||size>MAX_OPEN_ATTACHMENT_BYTES)throw new AdvisorError('attachment_open_size_invalid');
}
export function openWithDefaultApplication(filename,{spawnProcess,platform=process.platform,signal}={}){
 if(platform!=='win32')return Promise.reject(new AdvisorError('attachment_open_unavailable'));
 // Keep the injectable source-editor hook used by existing callers and tests.
 if(spawnProcess&&SOURCE_TYPES.has(path.extname(filename).toLowerCase()))return new Promise((resolve,reject)=>{
  const child=spawnProcess('notepad.exe',[filename],{windowsHide:true,shell:false,stdio:'ignore'});
  child.once('spawn',()=>{child.unref();resolve();});child.once('error',()=>reject(new AdvisorError('attachment_open_failed')));
 });
 return openPath(filename,{signal}).catch(error=>{throw new AdvisorError(error.code==='cancelled'?'cancelled':'attachment_open_failed');});
}
export function createLocalAttachmentOpener({temporaryRoot=os.tmpdir(),openFile=openWithDefaultApplication}={}){
 return async function openAttachment(stream,{name,size,signal}={}){
  validateAttachmentOpen(name,size);if(signal?.aborted)throw signal.reason??new AdvisorError('cancelled');
  const root=await realpath(temporaryRoot),directory=await mkdtemp(path.join(root,'MindStellar-open-')),filename=path.join(directory,name);
  let file,opened=false,total=0;
  try{
   file=await open(filename,'wx',0o600);
   for await(const chunk of stream){if(signal?.aborted)throw signal.reason??new AdvisorError('cancelled');total+=chunk.length;if(total>size||total>MAX_OPEN_ATTACHMENT_BYTES)throw new AdvisorError('attachment_open_size_invalid');await file.writeFile(chunk);}
   if(total!==size)throw new AdvisorError('attachment_open_incomplete');await file.close();file=null;
   if(signal?.aborted)throw signal.reason??new AdvisorError('cancelled');
   await openFile(filename);opened=true;
   return {opened:true,temporaryCopy:true};
  }finally{
   await file?.close().catch(()=>{});
   // Only failed uploads are removed; successfully opened copies remain for the user's app.
   if(!opened)await rm(directory,{recursive:true,force:true});
  }
 };
}
