import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';

const OFFICIAL_IDS=new Set(['ai-advisor','knowledge-base','skill-tree','theme-appearance','flow-focus']);
export function createPluginFilesHandler({webContents,entryUrl,pluginsRoot}) {
 return async(event,id)=>{
  if(event.sender!==webContents||event.senderFrame!==webContents.mainFrame||event.senderFrame?.url!==entryUrl)throw Error('plugin_origin_denied');
  if(typeof id!=='string'||!OFFICIAL_IDS.has(id))throw Error('plugin_id_invalid');
  const filename=path.join(pluginsRoot,id+'.mindplugin'),info=await stat(filename);
  if(!info.isFile()||info.size>32*1024*1024)throw Error('plugin_size_invalid');
  const text=await readFile(filename,'utf8');if(Buffer.byteLength(text)>32*1024*1024)throw Error('plugin_size_invalid');return text;
 };
}
