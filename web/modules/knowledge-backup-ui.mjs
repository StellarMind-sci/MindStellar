import {createKnowledgeBackup,readKnowledgeBackup} from './knowledge-backup.mjs';

export function initializeKnowledgeBackup({snapshot,restore,enabled,toast}){
 const dialog=document.createElement('dialog');dialog.id='backup-dialog';dialog.className='backup-dialog';
 dialog.innerHTML=`<div class="dialog-head"><h2>备份与恢复</h2><button class="icon-btn" id="backup-close" title="关闭" aria-label="关闭备份弹窗"><svg class="icon"><use href="#i-close"/></svg></button></div><p class="dialog-note">包含本工作区文件、未保存笔记、媒体、顾问对话与引用。旧版复习、主应用设置及未发送问题不在其中。</p><button class="dialog-button" id="backup-export"><svg class="icon"><use href="#i-download"/></svg>导出备份</button><hr><button class="dialog-button" id="backup-choose"><svg class="icon"><use href="#i-upload"/></svg>选择备份</button><input id="backup-picker" type="file" hidden accept=".json,application/json"><p class="dialog-note">最多 100 MiB。恢复为独立副本，保留现有资料；不关联原文件。</p><p id="backup-preview" hidden></p><button class="dialog-button" id="backup-restore" disabled><svg class="icon"><use href="#i-copy"/></svg>导入副本</button><p id="backup-status" role="status"></p>`;
 document.body.append(dialog);
 const $=s=>dialog.querySelector(s);let busy=false,archive=null;
 function status(text){$('#backup-status').textContent=text;}
 function sync(){ $('#backup-export').disabled=busy;$('#backup-picker').disabled=busy;$('#backup-choose').disabled=busy;$('#backup-restore').disabled=busy||!archive||!enabled();$('#backup-close').disabled=busy;}
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 $('#backup-close').onclick=()=>dialog.close();
 $('#backup-choose').onclick=()=>$('#backup-picker').click();
 $('#backup-export').onclick=async()=>{
  if(busy)return;busy=true;sync();status('正在整理备份…');
  try{const captured=await snapshot(),blob=await createKnowledgeBackup(captured),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='知星知识库-'+new Date().toISOString().slice(0,10)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);status('已请求下载备份，请确认文件已保存。');}
  catch(error){status(error.message?.startsWith('备份')?error.message:'备份失败，请检查存储空间与资料完整性后重试。');}
  finally{busy=false;sync();}
 };
 $('#backup-picker').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';archive=null;$('#backup-preview').hidden=true;if(!file)return;
  busy=true;sync();status('正在检查备份…');
  try{archive=await readKnowledgeBackup(file);const counts=`${archive.documents.length} 份资料 · ${archive.media.length} 个媒体 · ${archive.turns.length} 条对话`;$('#backup-preview').textContent=counts;$('#backup-preview').hidden=false;status(enabled()?'检查通过，可以导入副本。':'知识库已停用，请启用后恢复。');}
  catch(error){status(error.message?.includes('备份')?error.message:'备份内容已损坏，请重新导出后再试。');}
  finally{busy=false;sync();}
 };
 $('#backup-restore').onclick=async()=>{
  if(busy||!archive)return;if(!enabled()){status('知识库已停用，请启用后恢复。');sync();return;}
  busy=true;sync();status('正在导入…');
  try{const count=await restore(archive);archive=null;$('#backup-preview').hidden=true;status(`已恢复 ${count} 份资料，可在“恢复的资料”中查看。`);toast('备份已恢复为独立副本。');}
  catch{status('恢复失败，现有资料已保留。请检查浏览器存储空间或重新选择完整备份。');}
  finally{busy=false;sync();}
 };
 return {open(){sync();if(!dialog.open)dialog.showModal();},sync};
}
