import {THEME_STYLES,THEME_PALETTES,THEME_SCENES,resolveThemeBackground,THEME_EXTENSION_STORAGE_KEY,normalizeThemeExtension,createThemeExtensionPreferences} from './theme-extension-model.mjs';
import {createThemeAssetStore,prepareThemeAsset} from './theme-extension-assets.mjs';
import {themeExtensionStyles} from './theme-extension-styles.mjs';
import {natureAssetStyles,startNatureEnvironment} from './theme-nature-environment.mjs';
import {createFontStore} from './appearance-fonts.mjs';
import {validateFontBytes} from './appearance-model.mjs';
import {experienceIcon as icon,escapeExperience as escape} from './experience-ui.mjs';

const button=(action,glyph,label,extra='')=>`<button type="button" data-te-action="${action}" aria-label="${label}" title="${label}" ${extra}>${icon(glyph)}</button>`;
export function activate(api={},context={}){
 const appearance=window.MindStellarAppearance;if(!appearance)throw Error('请重新打开应用后启用主题外观。');
 const preferences=createThemeExtensionPreferences(window.localStorage),assets=createThemeAssetStore(indexedDB),fonts=createFontStore(indexedDB),media=matchMedia('(prefers-reduced-motion: reduce)'),mounts=new Set(),abort=new AbortController();
 let disposed=false,dialog=null,previousFocus=null,previousOverflow='',dialogAnimation=null,dialogGeneration=0,closing=false,busy=false,assetList=[],assetGeneration=0,currentSource='',activeAsset=null,urls=[],notice='',error=false,ready;
 const style=document.createElement('style');style.dataset.themeExtension='true';style.textContent=natureAssetStyles(context.package?.files,document.baseURI)+themeExtensionStyles;document.head.append(style);
 const background=document.createElement('div');background.className='te-background';background.setAttribute('aria-hidden','true');background.hidden=true;document.body.prepend(background);
 const root=document.documentElement;
 let stopNature;
 function syncNature(){
  const enabled=root.dataset.themeStyle==='nature'&&!appearance.get().highContrast;
  if(enabled&&!stopNature)stopNature=startNatureEnvironment(root,background);
  if(!enabled&&stopNature){stopNature();stopNature=null;}
 }
 const dirty=()=>JSON.stringify(preferences.current())!==JSON.stringify(preferences.get());
 const allowed=()=>!disposed&&!document.hidden&&!media.matches&&!appearance.get().highContrast&&appearance.get().motion;
 function status(message='',isError=false){notice=message;error=isError;for(const host of mounts){const node=host.querySelector('.te-status');if(node){node.textContent=message;node.dataset.error=String(isError);}}}
 function disposeUrls(){for(const url of urls)URL.revokeObjectURL(url);urls=[];}
 function updateMotion(){
  const value=preferences.current(),playing=value.background.motion&&!value.background.paused&&allowed()&&resolveThemeBackground(value)!=='none';background.dataset.playing=String(playing);
  const video=background.querySelector('video'),image=background.querySelector('img');
  if(video){if(playing)video.play().catch(()=>{video.pause();video.hidden=true;background.style.backgroundImage=activeAsset?.poster?`url("${activeAsset.poster}")`:'';status('此视频无法自动播放，已使用静态预览。');});else video.pause();video.hidden=!playing;}
  if(image&&activeAsset?.animated){const source=playing?activeAsset.url:activeAsset.poster;if(image.getAttribute('src')!==source)image.src=source;}
  for(const host of mounts){const input=host.querySelector('[data-te-motion]');if(input){input.disabled=!allowed()||resolveThemeBackground(value)==='none';input.checked=value.background.motion&&allowed();input.closest('label')?.classList.toggle('te-disabled',input.disabled);}for(const control of host.querySelectorAll('[data-te-background],[data-te-palette],[data-te-color],[data-te-action=upload],[data-te-range=opacity],[data-te-range=blur],[data-te-range=positionX],[data-te-range=positionY],[data-te-range=mask],[data-te-range=panelOpacity],[data-te-range=border]'))control.disabled=appearance.get().highContrast||busy;const pause=host.querySelector('[data-te-action=pause]');if(pause){pause.disabled=!allowed()||!value.background.motion||resolveThemeBackground(value)==='none';pause.title=pause.getAttribute('aria-label');}const note=host.querySelector('[data-te-motion-note]');if(note)note.textContent=appearance.get().highContrast?'高对比模式使用纯色背景。':media.matches||!appearance.get().motion?'已减少动态，背景保持静止。':'';}
 }
 async function setBackground(value){
  const resolved=resolveThemeBackground(value),source=resolved==='custom'?'custom:'+value.background.assetId:resolved;
  root.style.setProperty('--te-bg-opacity',value.background.opacity);root.style.setProperty('--te-bg-blur',value.background.blur+'px');root.style.setProperty('--te-position-x',value.background.positionX+'%');root.style.setProperty('--te-position-y',value.background.positionY+'%');root.style.setProperty('--te-mask',value.background.mask);root.style.setProperty('--te-speed',value.background.speed+'s');
  if(source===currentSource){updateMotion();return;}currentSource=source;const generation=++assetGeneration;background.replaceChildren();background.style.backgroundImage='';background.hidden=true;activeAsset=null;disposeUrls();
  if(source==='none')return;
  try{
   if(value.background.source==='custom'){
    const record=await assets.get(value.background.assetId);if(disposed||generation!==assetGeneration)return;if(!record?.blob||!record.poster)throw Error('素材未找到，请重新导入背景。');
    const url=URL.createObjectURL(record.blob),poster=URL.createObjectURL(record.poster);urls.push(url,poster);activeAsset={...record,url,poster};
    if(record.kind==='video'){const video=document.createElement('video');video.muted=true;video.loop=true;video.playsInline=true;video.preload='metadata';video.poster=poster;video.src=url;video.addEventListener('error',()=>status('视频无法播放，已使用静态预览。'));background.append(video);background.style.backgroundImage=`url("${poster}")`;}
    else{const image=document.createElement('img');image.alt='';image.src=poster;image.addEventListener('error',()=>{background.hidden=true;status('背景无法显示，请重新导入素材。',true);});background.append(image);}
   }else{
    const scene=THEME_SCENES.find(item=>item.id===source);if(!scene?.file)return;const key='assets/themes/'+scene.file,packed=context.package?.files?.[key],url=typeof packed==='string'&&/^data:image\/(?:png|webp);base64,[A-Za-z\d+/=]+$/.test(packed)?packed:new URL(key,document.baseURI).href;
    await new Promise((resolve,reject)=>{const image=new Image();image.onload=resolve;image.onerror=()=>reject(Error('背景素材未能载入，请重新安装主题外观。'));image.src=url;});if(disposed||generation!==assetGeneration)return;background.style.backgroundImage=`url("${url}")`;
   }
   if(source==='meadow'){const sky=document.createElement('span');sky.className='nature-sky';background.append(sky);}
   background.hidden=false;updateMotion();
  }catch(cause){if(!disposed&&generation===assetGeneration){background.hidden=true;status(cause.message||'背景无法显示，请重新选择素材。',true);}}
 }
 function apply(){const value=preferences.current();root.dataset.themeStyle=value.style;root.style.setProperty('--te-radius',value.geometry.radius+'px');root.style.setProperty('--te-spacing',value.geometry.spacing);root.style.setProperty('--te-shadow',value.geometry.shadow);root.style.setProperty('--te-border',value.geometry.border+'px');root.style.setProperty('--te-panel-opacity',value.geometry.panelOpacity);root.style.setProperty('--te-motion-intensity',value.geometry.motionIntensity);appearance.setExtension(value);syncNature();void setBackground(value);}
 function renderEditor(){
  const value=preferences.current(),mode=root.dataset.appearanceScheme||'light',motionBlocked=!allowed()||resolveThemeBackground(value)==='none';
  return `<div class="te-editor"><div class="te-preview-notice"><span>${dirty()?'正在预览，尚未保存':'当前外观'}</span><span data-te-motion-note>${appearance.get().highContrast?'高对比模式使用纯色背景。':media.matches||!appearance.get().motion?'已减少动态，背景保持静止。':''}</span></div><section><h3>风格</h3><div class="te-styles">${THEME_STYLES.map(item=>`<button type="button" class="te-style" data-te-style="${item.id}" aria-pressed="${value.style===item.id}"><span class="te-sample ${item.id}" aria-hidden="true"></span><span>${item.name}</span></button>`).join('')}</div></section><section data-te-common><h3>配色</h3><div class="te-palettes"><button type="button" data-te-inherit aria-pressed="${value.palette==='inherit'}">跟随基础配色</button>${THEME_PALETTES.map(item=>`<button type="button" class="te-palette" data-te-palette="${item.id}" aria-pressed="${value.palette===item.id}"><i style="--te-swatch:${item[mode].accent}" aria-hidden="true"></i>${item.name}</button>`).join('')}</div></section><section><div class="te-row" data-te-common><label for="te-font">字体</label><div class="te-actions"><select id="te-font" data-te-font aria-label="主题字体">${[['inherit','跟随基础设置'],['system','系统默认'],['serif','内置衬线'],['sans','内置无衬线']].map(([id,label])=>`<option value="${id}" ${value.font.kind===id?'selected':''}>${label}</option>`).join('')}${value.font.kind==='local'?`<option value="local" selected>${escape(value.font.name)}</option>`:''}</select>${button('font','upload','导入主题字体',busy?'disabled':'')}<input type="file" data-te-font-file accept=".ttf,.otf,.woff2" hidden></div></div><div class="te-row" data-te-common><label for="te-font-size">字号</label><select id="te-font-size" data-te-size><option value="inherit" ${value.fontSize==='inherit'?'selected':''}>跟随基础设置</option>${Array.from({length:21},(_,index)=>index+10).map(size=>`<option value="${size}" ${value.fontSize===size?'selected':''}>${size} px</option>`).join('')}</select></div><div class="te-row"><label for="te-background">背景</label><select id="te-background" data-te-background>${THEME_SCENES.map(item=>`<option value="${item.id}" ${value.background.source===item.id?'selected':''}>${item.name}</option>`).join('')}${assetList.map(item=>`<option value="asset:${item.id}" ${value.background.assetId===item.id&&value.background.source==='custom'?'selected':''}>${escape(item.name)}</option>`).join('')}</select></div><div class="te-actions"><button type="button" data-te-action="upload" ${busy?'disabled':''}>${icon('upload')}<span>${busy?'正在读取…':'导入图片或视频'}</span></button><input type="file" data-te-file accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" hidden></div><div class="te-row"><label class="${motionBlocked?'te-disabled':''}"><input type="checkbox" data-te-motion ${value.background.motion&&!motionBlocked?'checked':''} ${motionBlocked?'disabled':''}><span>动态背景</span></label>${button('pause',value.background.paused?'play':'pause',value.background.paused?'继续背景':'暂停背景')}</div></section><details class="te-advanced"><summary>微调${icon('chevronDown')}</summary><div class="te-row"><span>${mode==='dark'?'深色':'浅色'}背景色</span><input type="color" data-te-color="background" value="${value.colors[mode].background}" aria-label="主题背景色"></div><div class="te-row"><span>强调色</span><input type="color" data-te-color="accent" value="${value.colors[mode].accent}" aria-label="主题强调色"></div>${[['opacity','背景浓度',0,100,1,Math.round(value.background.opacity*100)],['blur','背景模糊',0,16,1,value.background.blur],['positionX','背景水平位置',0,100,5,value.background.positionX],['positionY','背景垂直位置',0,100,5,value.background.positionY],['mask','背景遮罩',0,80,5,Math.round(value.background.mask*100)],['speed','动态周期（秒）',20,180,10,value.background.speed],['motionIntensity','动效强度',0,100,5,Math.round(value.geometry.motionIntensity*100)],['radius','圆角',0,28,1,value.geometry.radius],['spacing','留白',85,120,5,Math.round(value.geometry.spacing*100)],['border','边框宽度',0,4,1,value.geometry.border],['shadow','阴影',0,100,5,Math.round(value.geometry.shadow*100)],['panelOpacity','面板不透明度',75,100,5,Math.round(value.geometry.panelOpacity*100)]].map(([id,label,min,max,step,current])=>`<label class="te-row"><span>${label}</span><input type="range" data-te-range="${id}" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${current}"></label>`).join('')}</details><div class="te-actions"><button type="button" data-te-action="reset">${icon('refresh')}<span>重置预览</span></button>${button('cancel','close','取消预览',busy?'disabled':'')}<button type="button" class="te-primary" data-te-action="save" ${busy?'disabled':''}>${icon('save')}<span>保存</span></button></div><p class="te-status" role="status" aria-live="polite" data-error="${error}">${escape(notice)}</p></div>`;
 }
 function refresh(){for(const host of mounts){if(!host.isConnected){mounts.delete(host);continue;}const open=host.querySelector('.te-advanced')?.open;host.innerHTML=renderEditor();if(open)host.querySelector('.te-advanced').open=true;}updateMotion();}
 function preview(patch,{rerender=true}={}){preferences.preview(patch);status();apply();if(rerender)refresh();}
 function animateDialog(entering){
  if(!dialog)return Promise.resolve();const node=dialog.querySelector('.te-panel'),computed=getComputedStyle(node),from={opacity:computed.opacity,transform:computed.transform},intensity=preferences.current().geometry.motionIntensity;dialogAnimation?.cancel();
  if(media.matches||!appearance.get().motion||intensity===0){node.style.opacity=entering?'1':'0';node.style.transform='none';return Promise.resolve();}
  const end=entering?{opacity:'1',transform:'scale(1)'}:{opacity:'0',transform:`scale(${1-.025*intensity})`};
  dialogAnimation=node.animate([from,end],{duration:entering?180:140,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});return dialogAnimation.finished;
 }
 function close(){
  if(!dialog||closing)return;closing=true;const generation=++dialogGeneration;preferences.reload();apply();
  void animateDialog(false).then(()=>{if(disposed||generation!==dialogGeneration||!closing)return;mounts.delete(dialog.querySelector('[data-te-host]'));dialog.remove();dialog=null;closing=false;document.body.style.overflow=previousOverflow;previousFocus?.focus?.();}).catch(()=>{});
 }
 function renderSettings(host){if(!host||disposed)return;mounts.add(host);host.innerHTML=renderEditor();updateMotion();}
 function open(){if(disposed)return false;if(api.workspace?.settings)return api.workspace.settings('appearance');if(dialog){if(closing){closing=false;dialogGeneration++;void animateDialog(true).catch(()=>{});}dialog.querySelector('button')?.focus();return true;}previousFocus=document.activeElement;previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';dialog=document.createElement('div');dialog.className='te-dialog';dialog.innerHTML=`<section class="te-panel" role="dialog" aria-modal="true" aria-labelledby="te-dialog-title"><header class="te-header"><h2 id="te-dialog-title">主题外观</h2>${button('close','close','关闭主题外观')}</header><div data-te-host style="display:contents"></div></section>`;document.body.append(dialog);renderSettings(dialog.querySelector('[data-te-host]'));const panel=dialog.querySelector('.te-panel');panel.style.opacity='0';panel.style.transform=`scale(${1-.025*preferences.current().geometry.motionIntensity})`;void animateDialog(true).catch(()=>{});dialog.querySelector('button').focus();return true;}
 document.addEventListener('click',event=>{
  const target=event.target.closest?.('button');if(!target||!target.closest('.te-editor,.te-dialog'))return;
  if(target.dataset.teStyle){const current=preferences.current(),preset=THEME_STYLES.find(item=>item.id===target.dataset.teStyle);if(current.style!==preset.id)preview({style:preset.id,geometry:{...current.geometry,...preset.geometry}});return;}
  if(target.hasAttribute('data-te-inherit')){preview({palette:'inherit'});return;}
  if(target.dataset.tePalette){const palette=THEME_PALETTES.find(item=>item.id===target.dataset.tePalette);preview({palette:palette.id,colors:{light:palette.light,dark:palette.dark}});return;}
  const host=target.closest('.te-editor')||dialog;
  switch(target.dataset.teAction){
   case 'close':if(!busy)close();break;
   case 'upload':host.querySelector('[data-te-file]').click();break;
   case 'font':host.querySelector('[data-te-font-file]').click();break;
   case 'reset':preview(normalizeThemeExtension());break;
   case 'pause':preview({background:{...preferences.current().background,paused:!preferences.current().background.paused}});break;
   case 'cancel':preferences.reload();status();apply();refresh();break;
   case 'save':try{preferences.save();status('已保存');apply();refresh();}catch(cause){status(/另一窗口/.test(cause.message)?cause.message:'无法保存，请检查设备存储后重试。',true);}break;
  }
 },{signal:abort.signal});
 async function changed(event){
  const input=event.target;if(!input.closest?.('.te-editor'))return;const value=preferences.current();
  if(input.matches('[data-te-size]'))preview({fontSize:input.value==='inherit'?'inherit':Number(input.value)});
  else if(input.matches('[data-te-font]')&&input.value!=='local')preview({font:{kind:input.value}});
  else if(input.matches('[data-te-background]')){const custom=input.value.startsWith('asset:');preview({background:{...value.background,source:custom?'custom':input.value,...(value.style==='nature'&&['meadow','auto'].includes(input.value)&&!value.background.exposureAdjusted?{opacity:1,mask:0}:{}),assetId:custom?input.value.slice(6):value.background.assetId,motion:input.value==='none'?false:value.background.motion}});}
  else if(input.matches('[data-te-motion]'))preview({background:{...value.background,motion:input.checked&&allowed()}});
  else if(input.matches('[data-te-color]')){const mode=root.dataset.appearanceScheme||'light';preview({palette:'custom',colors:{...value.colors,[mode]:{...value.colors[mode],[input.dataset.teColor]:input.value}}},{rerender:false});}
  else if(input.matches('[data-te-range]')){const key=input.dataset.teRange,number=Number(input.value),backgroundKey=['opacity','blur','speed','positionX','positionY','mask'].includes(key),normalized=['opacity','spacing','shadow','mask','panelOpacity','motionIntensity'].includes(key)?number/100:number;preview({[backgroundKey?'background':'geometry']:{...value[backgroundKey?'background':'geometry'],...(['opacity','mask'].includes(key)?{exposureAdjusted:true}:{}),[key]:normalized}},{rerender:false});}
  else if(input.matches('[data-te-file],[data-te-font-file]')&&input.files?.[0]){
   const file=input.files[0],isFont=input.hasAttribute('data-te-font-file');busy=true;status();refresh();
   try{
    if(isFont){if(file.size>25*1024*1024)throw Error('字体不能超过 25 MB');const bytes=await file.arrayBuffer();validateFontBytes(bytes,file.name);const id=crypto.randomUUID(),face=await new FontFace('MindStellarLocal_'+id,bytes).load();if(disposed)return;await fonts.put({id,name:file.name,bytes});document.fonts.add(face);preview({font:{kind:'local',id,name:file.name}});}
    else{const record=await prepareThemeAsset(file);if(disposed)return;await assets.put(record);assetList=await assets.list();preview({background:{...preferences.current().background,source:'custom',assetId:record.id,motion:false}});}
   }catch(cause){status(cause.message?.match(/请选择|背景|字体|读取|像素|50 MB|25 MB/)?cause.message:'无法保存素材，请检查设备存储后重试。',true);}finally{busy=false;if(!disposed)refresh();}
  }
 }
 document.addEventListener('change',changed,{signal:abort.signal});document.addEventListener('input',event=>{if(event.target.matches?.('[data-te-range],[data-te-color]'))changed(event);},{signal:abort.signal});
 document.addEventListener('keydown',event=>{if(!dialog)return;if(event.key==='Escape'){event.preventDefault();if(!busy)close();}if(event.key==='Tab'){const controls=[...dialog.querySelectorAll('button,input,select,summary')].filter(node=>!node.disabled&&node.getClientRects().length),first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}},{signal:abort.signal});

 function permanentPatch(patch){
  const draft=preferences.current(),saved=preferences.get();
  try{preferences.preview({...saved,...patch});preferences.save();preferences.preview({...draft,...patch});apply();refresh();}
  catch(error){preferences.preview(draft);throw error;}
 }
 window.addEventListener('mindstellar:appearance-base-change',event=>{
  const input=event.detail.patch,patch={};
  if(input.theme){patch.palette='inherit';patch.font={kind:'inherit'};}
  if(input.style!==undefined){patch.style='inherit';patch.geometry={...preferences.current().geometry,...THEME_STYLES.find(s=>s.id===input.style)?.geometry};}
  if(input.fontSize!==undefined)patch.fontSize='inherit';
  if(!Object.keys(patch).length)return;
  try{permanentPatch(patch);}catch(error){event.detail.error=error;}
 },{signal:abort.signal});
 window.addEventListener('mindstellar:appearance-palette',event=>{
  const palette=THEME_PALETTES.find(item=>item.id===event.detail.palette);if(!palette)return;
  try{permanentPatch({palette:palette.id,colors:{light:palette.light,dark:palette.dark}});}catch(error){event.detail.error=error;}
 },{signal:abort.signal});
 function accessibilityChanged(){syncNature();updateMotion();if(media.matches||!appearance.get().motion)dialogAnimation?.finish();}
 document.addEventListener('visibilitychange',updateMotion,{signal:abort.signal});media.addEventListener('change',accessibilityChanged,{signal:abort.signal});window.addEventListener('mindstellar:appearance-applied',accessibilityChanged,{signal:abort.signal});
 window.addEventListener('mindstellar-page-changed',event=>{if(event.detail?.pageId!=='settings'&&dirty()&&document.querySelector('#settings-theme-extension .te-editor')){preferences.reload();apply();refresh();}},{signal:abort.signal});
 window.addEventListener('storage',event=>{if(event.key!==THEME_EXTENSION_STORAGE_KEY)return;if(dirty()){status('外观已在另一窗口更新，请取消预览后重新打开编辑器。',true);return;}preferences.reload();apply();refresh();},{signal:abort.signal});
 ready=assets.list().then(list=>{if(disposed)return;assetList=list;apply();refresh();}).catch(()=>{if(!disposed){apply();status('无法读取本地素材。您仍可选择内置背景。',true);}});
 apply();
 return {ready,open,renderSettings,update:permanentPatch,cancelPreview(){preferences.reload();apply();refresh();},get:()=>preferences.get(),current:()=>preferences.current(),hasDraft:dirty,dispose(){if(disposed)return;disposed=true;stopNature?.();assetGeneration++;dialogGeneration++;dialogAnimation?.cancel();abort.abort();if(dialog){dialog.remove();document.body.style.overflow=previousOverflow;}for(const host of mounts)if(host.isConnected)host.replaceChildren();mounts.clear();background.querySelector('video')?.pause();background.remove();style.remove();disposeUrls();delete root.dataset.themeStyle;for(const name of ['radius','spacing','shadow','border','panel-opacity','motion-intensity','bg-opacity','bg-blur','position-x','position-y','mask','speed'])root.style.removeProperty('--te-'+name);appearance.clearExtension();previousFocus?.focus?.();}};
}
