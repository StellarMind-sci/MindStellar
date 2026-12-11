import {validateThemeAsset} from './theme-extension-model.mjs';

export function createThemeAssetStore(indexedDB){
 let connection;
 const db=()=>connection??=new Promise((resolve,reject)=>{const request=indexedDB.open('mindstellar-theme-assets',1);request.onupgradeneeded=()=>request.result.createObjectStore('assets',{keyPath:'id'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
 async function run(mode,action){const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction('assets',mode),request=action(tx.objectStore('assets'));let result;request.onsuccess=()=>result=request.result;tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('素材保存失败'));});}
 async function list(){const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction('assets','readonly'),request=tx.objectStore('assets').openCursor(),items=[];request.onsuccess=()=>{const cursor=request.result;if(!cursor)return;const {id,name,type,kind,animated}=cursor.value;items.push({id,name,type,kind,animated});cursor.continue();};tx.oncomplete=()=>resolve(items);tx.onerror=()=>reject(tx.error);});}
 return {put:value=>run('readwrite',store=>store.put(value)),get:id=>run('readonly',store=>store.get(id)),list,remove:id=>run('readwrite',store=>store.delete(id))};
}

// Keep a still frame beside the original. Animated images cannot otherwise be
// paused reliably when reduced motion, high contrast, or visibility changes.
export async function prepareThemeAsset(file,doc=document){
 const metadata=validateThemeAsset(file),url=URL.createObjectURL(file),element=doc.createElement(metadata.kind==='video'?'video':'img');
 try{
  if(metadata.kind==='video'){element.muted=true;element.preload='auto';element.playsInline=true;}
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{cleanup();reject(Error('读取背景超时，请换一个较小的文件。'));},12000),event=metadata.kind==='video'?'loadeddata':'load';const cleanup=()=>{clearTimeout(timer);element.removeEventListener(event,loaded);element.removeEventListener('error',failed);};const loaded=()=>{cleanup();resolve();};const failed=()=>{cleanup();reject(Error('无法读取此背景，请选择可正常播放的图片或视频。'));};element.addEventListener(event,loaded);element.addEventListener('error',failed);element.src=url;});
  const width=element.videoWidth||element.naturalWidth,height=element.videoHeight||element.naturalHeight;
  if(!width||!height||width*height>80_000_000)throw Error('背景尺寸过大，请使用小于 8000 万像素的文件。');
  const scale=Math.min(1,1920/width,1200/height),canvas=doc.createElement('canvas');canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);canvas.getContext('2d').drawImage(element,0,0,canvas.width,canvas.height);
  const poster=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.85));if(!poster)throw Error('无法生成背景预览，请换一个文件。');
  return {id:crypto.randomUUID(),name:String(file.name).slice(0,120),type:file.type,blob:file,poster,...metadata};
 }finally{if(metadata.kind==='video'){element.pause();element.removeAttribute('src');element.load();}URL.revokeObjectURL(url);}
}
