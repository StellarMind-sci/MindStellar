import {experienceIcon as icon} from './experience-ui.mjs';
import {stripAvatarMetadata} from './account-avatar-format.mjs';
import {avatarEditorStyles} from './account-avatar-styles.mjs';
export async function decodeAvatar(file){
 if(!file||file.size>5*1024*1024)throw new Error('图片超过 5 MB，请选择较小图片。');
 const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer),text=(start,end)=>String.fromCharCode(...bytes.slice(start,end));
 let valid=false;
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)valid=true;
 if(text(1,4)==='PNG'&&bytes[0]===137){valid=true;for(let p=8;p+12<=bytes.length;){const n=v.getUint32(p),tag=text(p+4,p+8);if(tag==='acTL')throw new Error('请选择静态 JPG、PNG 或 WebP 图片。');p+=n+12;if(n>bytes.length)break;}}
 if(text(0,4)==='RIFF'&&text(8,12)==='WEBP'){valid=true;for(let p=12;p+8<=bytes.length;){const tag=text(p,p+4),n=v.getUint32(p+4,true);if(tag==='ANIM'||tag==='ANMF'||(tag==='VP8X'&&(bytes[p+8]&2)))throw new Error('请选择静态 JPG、PNG 或 WebP 图片。');p+=8+n+(n%2);if(n>bytes.length)break;}}
 if(!valid)throw new Error('请选择静态 JPG、PNG 或 WebP 图片。');
 let image;try{image=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{throw new Error('图片无法读取，请重新选择。');}
 if(image.width*image.height>16000000){image.close();throw new Error('图片像素超过 1600 万，请缩小后重试。');}return image;
}
export function createAvatarEditor(host,{save,onError=()=>{}}){
 let image=null,generation=0,scale=1,cx=0,cy=0,disposed=false,loading=false,saving=false;
 const pointers=new Map();
 host.classList.add('avatar-editor');
 host.innerHTML=`<style>${avatarEditorStyles}</style><input type="file" accept="image/jpeg,image/png,image/webp" aria-label="选择头像" hidden><button type="button" data-crop-pick>${icon('image')}<span>选择图片</span></button><canvas class="account-crop" width="512" height="512" tabindex="0" role="img" aria-label="圆形头像裁剪区，可拖动或用方向键移动，按加减键缩放" title="拖动调整位置，双指或滚轮缩放"></canvas><p class="avatar-hint">拖动调整 · 双指或滚轮缩放</p><div class="avatar-tools"><button type="button" data-crop-zoom="out" aria-label="缩小头像" title="缩小头像" disabled><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10" cy="10" r="7"/><path d="M6 10h8m1 5 6 6"/></svg></button><output aria-live="polite" aria-label="头像缩放比例">100%</output><button type="button" data-crop-zoom="in" aria-label="放大头像" title="放大头像" disabled><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10" cy="10" r="7"/><path d="M6 10h8m-4-4v8m5 1 6 6"/></svg></button></div><button type="button" data-crop-save disabled>${icon('save')}保存头像</button>`;
 const canvas=host.querySelector('canvas'),ctx=canvas.getContext('2d'),input=host.querySelector('input'),button=host.querySelector('[data-crop-save]'),zoomIn=host.querySelector('[data-crop-zoom=in]'),zoomOut=host.querySelector('[data-crop-zoom=out]'),output=host.querySelector('output');
 const pick=host.querySelector('[data-crop-pick]');pick.onclick=()=>{if(!saving&&!disposed)input.click();};
 const ready=()=>!!image&&!loading&&!saving&&!disposed;
 const cropSize=()=>Math.min(image.width,image.height)/scale;
 function sync(){button.disabled=!ready();input.disabled=saving;pick.disabled=saving;pick.querySelector('span').textContent=image?'更换图片':'选择图片';zoomIn.disabled=!ready()||scale>=3;zoomOut.disabled=!ready()||scale<=1;canvas.setAttribute('aria-disabled',String(!ready()));host.setAttribute('aria-busy',String(loading||saving));output.value=Math.round(scale*100)+'%';}
 function draw(){
  if(!image)return;
  const size=cropSize();cx=Math.max(size/2,Math.min(image.width-size/2,cx));cy=Math.max(size/2,Math.min(image.height-size/2,cy));
  ctx.clearRect(0,0,512,512);ctx.drawImage(image,cx-size/2,cy-size/2,size,size,0,0,512,512);sync();
 }
 function move(dx,dy){if(!ready())return;const unit=cropSize()/canvas.getBoundingClientRect().width;cx-=dx*unit;cy-=dy*unit;draw();}
 function zoom(value,px=0.5,py=0.5){if(!ready())return;const old=cropSize();scale=Math.max(1,Math.min(3,value));const next=cropSize();cx+=(px-.5)*(old-next);cy+=(py-.5)*(old-next);draw();}
 input.onchange=async()=>{
  const file=input.files?.[0];if(!file||saving||disposed)return;
  const ticket=++generation;loading=true;pointers.clear();sync();onError('');input.value='';
  try{const next=await decodeAvatar(file);if(disposed||ticket!==generation){next.close();return;}image?.close();image=next;scale=1;cx=image.width/2;cy=image.height/2;draw();}
  catch(error){if(ticket===generation&&!disposed)onError(error.message);}
  finally{if(ticket===generation&&!disposed){loading=false;sync();if(image)canvas.focus();}}
 };
 zoomIn.onclick=()=>zoom(scale*1.15);zoomOut.onclick=()=>zoom(scale/1.15);
 canvas.onkeydown=ev=>{if(!ready())return;const step=ev.shiftKey?24:6,keys={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};if(keys[ev.key]){ev.preventDefault();move(...keys[ev.key]);}else if(['+','=','-','_'].includes(ev.key)){ev.preventDefault();zoom(scale*(ev.key==='-'||ev.key==='_'?1/1.15:1.15));}};
 canvas.onpointerdown=ev=>{if(!ready()||(ev.pointerType==='mouse'&&ev.button!==0))return;ev.preventDefault();canvas.focus();pointers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});canvas.setPointerCapture(ev.pointerId);};
 canvas.onpointermove=ev=>{
  if(!ready()||!pointers.has(ev.pointerId))return;
  const before=[...pointers.values()];pointers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});const after=[...pointers.values()];
  if(before.length===1){move(after[0].x-before[0].x,after[0].y-before[0].y);return;}
  const midpoint=p=>({x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2}),distance=p=>Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),a=midpoint(before),b=midpoint(after),rect=canvas.getBoundingClientRect();
  if(distance(before)>0)zoom(scale*distance(after)/distance(before),(a.x-rect.left)/rect.width,(a.y-rect.top)/rect.height);move(b.x-a.x,b.y-a.y);
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=ev=>pointers.delete(ev.pointerId);
 canvas.addEventListener('wheel',ev=>{if(!ready())return;ev.preventDefault();const rect=canvas.getBoundingClientRect(),delta=ev.deltaY*(ev.deltaMode===1?16:ev.deltaMode===2?rect.height:1);zoom(scale*Math.exp(-delta*.002),(ev.clientX-rect.left)/rect.width,(ev.clientY-rect.top)/rect.height);},{passive:false});
 button.onclick=async()=>{
  if(!ready())return;const ticket=generation;saving=true;pointers.clear();sync();onError('');
  // Freeze pixels before encoding so input events cannot alter the pending save.
  const snapshot=document.createElement('canvas');snapshot.width=snapshot.height=512;snapshot.getContext('2d').drawImage(canvas,0,0);
  try{
   let blob;for(const quality of [.9,.75,.55]){
    blob=await new Promise(resolve=>snapshot.toBlob(resolve,'image/webp',quality));
    if(disposed||ticket!==generation)return;
    if(blob?.type==='image/webp')blob=new Blob([stripAvatarMetadata(new Uint8Array(await blob.arrayBuffer()))],{type:'image/webp'});
    if(disposed||ticket!==generation)return;
    if(blob?.type==='image/webp'&&blob.size<=512*1024)break;
   }
   if(!blob||blob.type!=='image/webp'||blob.size>512*1024)throw new Error('图片处理失败，请选择其他图片。');
   await save(blob);
  }catch{if(!disposed&&ticket===generation)onError('头像保存失败，请重试或选择其他图片。');}
  finally{if(!disposed&&ticket===generation){saving=false;sync();}}
 };
 sync();
 return{dispose(){disposed=true;++generation;pointers.clear();image?.close();image=null;host.replaceChildren();host.classList.remove('avatar-editor');host.removeAttribute('aria-busy');}};
}
