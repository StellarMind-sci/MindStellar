import {safeFilename,shareTimetableFile} from './timetable-share.mjs';
export const APP_SHARE_URL='https://mindstellar.pages.dev/';
export const basename=value=>safeFilename(String(value||'文件').split(/[\\/]/).pop());
export function appShare(){return {kind:'app',title:'知星 MindStellar',scope:'应用链接',text:'和我一起用知星安排学习吧',url:APP_SHARE_URL,files:[]};}
export function textShare(kind,title,scope,text){return {kind,title:String(title),scope:String(scope),text:String(text),files:[new File([String(text)],basename(title)+'.txt',{type:'text/plain;charset=utf-8'})]};}
export function selectedFilesShare(files){
 if(!files?.length||files.some(file=>!(file instanceof Blob)))throw Error('请选择可读取的文件');
 const safe=files.map(file=>new File([file],basename(file.name),{type:file.type||'application/octet-stream'}));
 return {kind:'knowledge',title:'知识库文件',scope:`仅选中的 ${safe.length} 个文件`,text:'',files:safe};
}
const nativeTypes=new Set(['image/png','text/plain','application/json','application/pdf','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/markdown','text/html','text/csv','application/epub+zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation','image/jpeg','image/webp','image/gif']);
export function nativeFileAdapter(payload){const storage=globalThis.window?.__mindstellarNativeStorage,file=payload.files?.[0],type=file?.type.split(';')[0];if(payload.files?.length!==1||!nativeTypes.has(type))return null;const native=storage?.shareTimetableFile||(type==='image/png'?storage?.shareTimetableImage:null);return native?value=>native.call(storage,{...value,type}):null;}
export function canSystemShare(payload,nav=globalThis.navigator){try{return !!nav?.share&&(payload.files?.length?!!nav.canShare?.({files:payload.files}):!nav.canShare||nav.canShare({title:payload.title,text:payload.text,url:payload.url}));}catch{return false;}}
export async function systemShare(payload,{navigator:nav=globalThis.navigator,nativeShareFile}={}){
 if(payload.files?.length===1&&nativeShareFile){const result=await shareTimetableFile({file:payload.files[0],title:payload.title,text:payload.text},{nativeShareFile});return result.status==='failed'?{status:'failed',message:'分享未完成，请保存后重试。'}:result;}
 if(!canSystemShare(payload,nav))return {status:'unsupported',message:'此设备不支持系统分享，请复制或保存后发送。'};
 try{await nav.share({title:payload.title,...(payload.text?{text:payload.text}:{}),...(payload.url?{url:payload.url}:{}),...(payload.files?.length?{files:payload.files}:{})});return {status:'shared',message:'已交给系统分享，请在目标应用中确认。'};}
 catch(error){return error?.name==='AbortError'?{status:'cancelled',message:'已取消分享。'}:{status:'failed',message:'分享未完成，请复制或保存后重试。'};}
}
