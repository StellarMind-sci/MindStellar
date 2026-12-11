import {experienceIcon as icon,escapeExperience as esc} from './experience-ui.mjs';
import {canSystemShare,systemShare,nativeFileAdapter,basename} from './share-service.mjs';
import {saveTimetableFile} from './timetable-file-save.mjs';
import {blobAsBase64} from './timetable-share.mjs';
import {appQrSvg} from './share-qr.mjs';
let active;
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);}
export function openShareDialog(request){
 if(active){active.close();active.remove();}const opener=document.activeElement,d=document.createElement('dialog');active=d;d.className='global-share';d.setAttribute('aria-labelledby','global-share-title');
 if(!document.getElementById('global-share-style')){const style=document.createElement('style');style.id='global-share-style';style.textContent=`.global-share{position:fixed;inset:0;margin:auto;width:min(560px,calc(100vw - 24px));max-width:calc(100vw - 24px);max-height:calc(100dvh - 24px);box-sizing:border-box;overflow:auto;padding:20px;border:1px solid var(--border,#d6ded7);border-radius:18px;background:var(--bg-card,#fff);color:var(--text,#253c2c);font:inherit}.global-share::backdrop{background:#0007}.global-share header{display:flex;align-items:center;justify-content:space-between;gap:12px}.global-share h2{font-size:1.15em;margin:0}.global-share .experience-icon{width:20px;height:20px;flex:none}.global-share button,.global-share select{font:inherit;min-height:42px;max-width:100%}.global-share button{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--border,#ccd8ce);border-radius:9px;background:var(--bg-card,#fff);color:inherit;padding:8px 12px;cursor:pointer}.global-share button:disabled{opacity:.45;cursor:default}.global-share .share-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.global-share pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto;padding:12px;background:var(--bg-elev,var(--bg-card,#f4f7f3));border-radius:10px;font:inherit}.global-share ul{padding-left:22px;overflow-wrap:anywhere}.global-share img{display:block;max-width:100%;max-height:300px;margin:12px auto;object-fit:contain}.global-share .share-qr svg{display:block;width:180px;height:180px;margin:12px auto}.global-share p{overflow-wrap:anywhere}.global-share .share-note{font-size:.85em;opacity:.8}@media(prefers-reduced-motion:reduce){.global-share{animation:none!important;transition:none!important}}`;document.head.append(style);}
 const action=(id,label,shape)=>`<button type="button" data-share-action="${id}" title="${label}" aria-label="${label}">${icon(shape)}${id==='close'?'':label}</button>`;
 d.innerHTML=`<header><h2 id="global-share-title">分享预览</h2>${action('close','关闭分享','close')}</header><p data-share-scope></p>${request.formats?'<label>格式 <select data-share-format>'+request.formats.map(f=>`<option value="${esc(f.id)}">${esc(f.label)}</option>`).join('')+'</select></label>':''}<div data-share-preview></div><p class="share-note">内容在本机准备。可保存后手动发送到微信 / QQ。</p><div class="share-actions"></div><p role="status" aria-live="polite">正在准备…</p>`;
 document.body.append(d);let revision=0,payload=null,urls=[];
 const status=d.querySelector('[role=status]'),preview=d.querySelector('[data-share-preview]'),actions=d.querySelector('.share-actions');
 const release=()=>{urls.forEach(url=>URL.revokeObjectURL(url));urls=[];};
 d.addEventListener('close',()=>{revision++;release();d.remove();if(active===d){active=null;opener?.isConnected&&opener.focus({preventScroll:true});}},{once:true});
 d.querySelector('[data-share-action=close]').onclick=()=>d.close();
 async function prepare(){const serial=++revision;payload=null;release();actions.replaceChildren();preview.replaceChildren();status.textContent='正在准备…';
  try{const next=request.prepare?await request.prepare(d.querySelector('select')?.value):request;if(serial!==revision||!d.open)return;payload=next;
   d.querySelector('[data-share-scope]').textContent=next.title+' · '+next.scope;
   if(next.text){const pre=document.createElement('pre');pre.textContent=next.text;preview.append(pre);}
   if(next.url){const link=document.createElement('p');link.textContent=next.url;preview.append(link);const qr=document.createElement('div');qr.className='share-qr';qr.innerHTML=appQrSvg();preview.append(qr);}
   if(next.files?.length){const ul=document.createElement('ul');for(const file of next.files){const li=document.createElement('li');li.textContent=file.name+' · '+Math.ceil(file.size/1024)+' KB';ul.append(li);}preview.append(ul);}
   const image=next.previewBlob||next.files?.find(file=>file.type.startsWith('image/'));if(image){const img=document.createElement('img');img.alt=next.title+'预览';img.src=URL.createObjectURL(image);urls.push(img.src);preview.append(img);}
   actions.innerHTML=(next.text||next.url?action('copy',next.url?'复制链接':'复制文字','copy'):'')+(next.files?.length?action('save','保存文件','download'):'')+(next.url?action('qr','保存二维码','download'):'')+action('system','系统分享','share');
   actions.querySelector('[data-share-action=system]').disabled=!canSystemShare(next)&&!nativeFileAdapter(next);status.textContent='请核对预览后分享。';
  }catch{if(serial===revision&&d.open){status.textContent='内容准备失败，请关闭后重新选择。';}}
 }
 d.querySelector('select')?.addEventListener('change',prepare);
 actions.onclick=async event=>{const button=event.target.closest('button');if(!button||!payload)return;const serial=revision,current=payload;button.disabled=true;
  try{let message='';switch(button.dataset.shareAction){case 'copy':await navigator.clipboard.writeText(current.url||current.text);message='已复制，可以粘贴发送。';break;
   case 'qr':download(new Blob([appQrSvg()],{type:'image/svg+xml'}),'知星二维码.svg');message='已请求下载二维码。';break;
   case 'save':for(const file of current.files){if(serial!==revision||!d.open)break;const result=await saveTimetableFile({blob:file,filename:basename(file.name)},{picker:current.files.length===1?window.showSaveFilePicker?.bind(window):undefined,download});message=result.status==='failed'?'保存未完成，请重试。':result.message;if(['cancelled','failed'].includes(result.status))break;}break;
   case 'system':{const native=nativeFileAdapter(current);message=(await systemShare(current,{nativeShareFile:native?async file=>{const data=await blobAsBase64(file);if(serial!==revision||!d.open)throw new DOMException('Cancelled','AbortError');return native({name:file.name,data,type:file.type});}:undefined})).message;break;}}
   if(serial===revision&&d.open)status.textContent=message;
  }catch{if(serial===revision&&d.open)status.textContent='操作未完成，请重试或保存文件后发送。';}finally{if(serial===revision&&d.open)button.disabled=false;}
 };
 d.showModal();void prepare();return d;
}
