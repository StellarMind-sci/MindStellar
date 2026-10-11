export const SHARE_TARGETS = Object.freeze([
  {id:'qq-friend',label:'QQ好友',icon:'qq',help:'保存图片后，在 QQ 好友聊天中选择图片发送；系统分享支持 QQ 时，也可在面板中选择 QQ。'},
  {id:'qq-zone',label:'QQ空间',icon:'star',help:'保存图片后，打开 QQ空间发布说说并添加图片；系统面板未列出 QQ空间时需手动发布。'},
  {id:'wechat-friend',label:'微信好友',icon:'wechat',help:'保存图片后，在微信好友聊天中添加图片发送；系统分享支持微信时，也可在面板中选择微信。'},
  {id:'wechat-moments',label:'微信朋友圈',icon:'moments',help:'保存图片后，打开微信朋友圈并添加图片发布；网页不能代你直接发布朋友圈。'},
]);
export function safeFilename(value) {
  const name=String(value || '时间表').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').replace(/\s+/g,' ').replace(/[. ]+$/g,'').trim().slice(0,80);
  return !name || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name) ? '时间表' : name;
}
export function buildPlanExport(plan) {
  if (!plan || typeof plan !== 'object') throw new Error('没有可导出的时间表');
  return {filename:safeFilename(plan.name)+'.json',data:JSON.stringify(plan,null,2),type:'application/json'};
}
export async function shareTimetableFile(payload,dependencies={}) {
  const nav=dependencies.navigator ?? globalThis.navigator;
  try {
    if (dependencies.nativeShareFile) {
      await dependencies.nativeShareFile(payload.file,payload.title,payload.text);
    } else {
      if (!nav?.share || !nav?.canShare || !nav.canShare({files:[payload.file]})) return {status:'unsupported',message:'当前环境不支持此文件的系统分享，请另存为后在目标应用发送。'};
      await nav.share({files:[payload.file],title:payload.title,text:payload.text});
    }
    return {status:'shared',message:'已交给系统分享；请在目标应用中确认。'};
  } catch(error) {
    if (error?.name === 'AbortError' || /cancel(?:led|ed)?|取消/i.test(String(error?.message || error))) return {status:'cancelled',message:'已取消分享。'};
    return {status:'failed',message:'分享未完成：'+String(error?.message || error)};
  }
}
export function blobAsBase64(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(new Error('无法读取分享图片'));
    reader.readAsDataURL(blob);
  });
}
