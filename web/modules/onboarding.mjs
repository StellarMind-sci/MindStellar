import {experienceIcon as icon,escapeExperience as e} from './experience-ui.mjs';
import {createOnboardingProgress,ONBOARDING_STEPS,ONBOARDING_KEY} from './onboarding-state.mjs';
import {THEME_PRESETS} from './appearance-model.mjs';
import {THEME_PALETTES,THEME_STYLES,THEME_SCENES} from './theme-extension-model.mjs';
import {supportsWebAccount} from './web-account-domain.mjs';
import {onboardingStyles} from './onboarding-styles.mjs';

const labels=['认识知星','登录','插件','主题'];
const titles=['给学习，留一点专注。','带上你的知星账号','让知星，更合你意','选一个舒服的开始'];
const leads=['安排学习、专注当下，让每一次进步都有迹可循。','登录后使用昵称与头像。也可以保持未登录，直接开始。','按需安装，之后也能在设置中调整。','选择会即时保存；不作选择，保持当前外观。'];
const action=(id,label,glyph,classes='',extra='')=>`<button type="button" data-onboarding-action="${id}" class="${classes}" ${extra}>${glyph?icon(glyph):''}<span>${label}</span></button>`;

export function initializeOnboarding(api,{account,plugins,appearance=window.MindStellarAppearance,storage=window.localStorage,autoOpen=true}={}){
 // The account/settings surface in native releases is intentionally unchanged.
 if(api.isNative?.()||!supportsWebAccount())return {open:()=>false,dispose(){}};
 const progress=createOnboardingProgress(storage,{fresh:api.getDirectoryStartupState?.()!=null});
 const abort=new AbortController(),pending=new Map(),failures=new Map();
 let dialog,content,notice,previewDialog,livePreview,step=progress.get().step,focusBefore,accountSignature='',disposed=false,previousOverflow='',isMoving=false;
 const style=document.createElement('style');style.textContent=onboardingStyles;document.head.append(style);
 const entry=document.createElement('button');entry.type='button';entry.className='product-settings-search';entry.dataset.onboardingEntry='';entry.innerHTML=`${icon('sparkles')}<span>新手引导</span>`;
 document.querySelector('.settings-sidebar')?.append(entry);
 entry.addEventListener('click',()=>open(true),{signal:abort.signal});
 const say=message=>{if(notice)notice.textContent=message;};
 function saved(ok){if(!ok)api.toast?.('引导进度未保存。请检查浏览器存储设置，仍可继续使用知星。');return ok;}
 function themeRuntime(){const p=api.getState().settings?.plugins?.['theme-appearance'];return p?.status==='installed'&&p.enabled?plugins.getRuntime('theme-appearance'):null;}
 function pluginState(id){return api.getState().settings?.plugins?.[id]||{};}
 function pluginRows(){return plugins.catalog.map(p=>{
  const state=pluginState(p.id),work=pending.get(p.id),installed=state.status==='installed',enabled=installed&&state.enabled;
  return `<article class="ob-plugin" data-onboarding-plugin="${e(p.id)}"><span class="ob-plugin-symbol">${icon(p.icon)}</span><div><h2 tabindex="-1">${e(p.name)}</h2><p>${e(p.description)}</p>${work?`<progress aria-label="${e(p.name)}安装进度" max="100" ${work.percent==null?'':`value="${work.percent}"`}></progress>`:''}${failures.has(p.id)?'<p role="status">安装未完成，请检查网络后重试。</p>':''}</div>${action('install',work?'安装中':enabled?'已安装':installed?'启用':failures.has(p.id)?'重试':'安装',enabled?'check':installed?'play':'download','',`data-plugin="${e(p.id)}" ${work||enabled?'disabled':''}`)}</article>`;
 }).join('');}
 function paintPlugins(){if(!dialog?.open||step!=='plugins')return;const active=document.activeElement?.closest('[data-onboarding-plugin]')?.dataset.onboardingPlugin;content.querySelector('.ob-plugins').innerHTML=pluginRows();if(active){const row=content.querySelector(`[data-onboarding-plugin="${CSS.escape(active)}"]`);(row?.querySelector('button:not(:disabled)')||row?.querySelector('h2'))?.focus({preventScroll:true});}}
 function themeChoices(){
  const base=appearance.get(),extension=themeRuntime()?.get(),scheme=document.documentElement.dataset.appearanceScheme||'light';
  const themes=[...THEME_PRESETS,...base.customThemes],swatch=(theme,id,selected)=>{
   const screenshot=themePreview(id,scheme),label=`${theme.name} · ${scheme==='dark'?'深色':'浅色'}学习钟界面`;
   return `<div class="ob-theme-option"><button type="button" class="ob-theme" data-onboarding-theme="${e(id)}" aria-pressed="${selected}" ${base.highContrast?'disabled title="高对比模式下使用系统配色"':''}><span class="ob-theme-caption"><span>${e(theme.name)}</span>${selected?icon('check'):''}</span>${screenshot?`<img class="ob-theme-preview" src="${e(screenshot)}" alt="${e(label)}" width="1440" height="1040" loading="lazy" decoding="async">`:`<span class="ob-theme-custom">${icon('settings')}<span>选择后查看主界面</span></span>`}</button>${screenshot?`<button type="button" class="ob-theme-enlarge" data-onboarding-preview="${e(id)}" title="放大查看${e(theme.name)}" aria-label="放大查看${e(theme.name)}学习钟界面">${icon('search')}</button>`:''}</div>`;
  };
  const select=(kind,label,items,current)=>`<label>${label}<select data-onboarding-extension="${kind}" ${kind==='background'&&base.highContrast?'disabled title="高对比模式下使用纯色背景"':''}>${items.map(item=>`<option value="${item.id}" ${current===item.id?'selected':''}>${e(item.name)}</option>`).join('')}</select></label>`;
  return `<div class="ob-theme-toolbar"><div class="ob-modes" aria-label="显示模式">${[['system','跟随系统','settings'],['light','浅色','sun'],['dark','深色','moon']].map(([id,label,glyph])=>action('mode',label,glyph,'',`data-mode="${id}" aria-pressed="${base.mode===id}"`)).join('')}</div>${action('preview-current','查看当前主界面','timer','ob-live-view')}</div><div class="ob-themes" aria-label="基础主题">${themes.map(t=>swatch(t,t.id,(!extension||extension.palette==='inherit')&&base.theme.id===t.id)).join('')}</div>${extension?`<section class="ob-extension"><h2>更多配色</h2><div class="ob-themes">${THEME_PALETTES.map(t=>swatch(t,'extension:'+t.id,extension.palette===t.id)).join('')}</div>${select('style','风格',THEME_STYLES,extension.style)}${select('background','背景',extension.background.source==='custom'?[{id:'custom',name:'已保存的自定义背景'},...THEME_SCENES]:THEME_SCENES,extension.background.source)}</section>`:''}`;
 }
 function themePreview(id,scheme){
  const known=id.startsWith('extension:')?THEME_PALETTES.some(t=>t.id===id.slice(10)):THEME_PRESETS.some(t=>t.id===id);
  return known?new URL(`assets/onboarding/learning-clock/${id.replace(':','-')}-${scheme==='dark'?'dark':'light'}.webp`,document.baseURI).href:null;
 }
 function closePreview(){if(!previewDialog)return;previewDialog.close();previewDialog.remove();previewDialog=null;}
 function returnFromLivePreview(){
  if(!livePreview||!dialog)return;livePreview.remove();livePreview=null;document.body.style.overflow='hidden';dialog.showModal();paintThemes();content.querySelector('[data-onboarding-action=preview-current]')?.focus({preventScroll:true});
 }
 async function viewCurrentTheme(){
  if(livePreview||isMoving)return;isMoving=true;
  try{if(await api.workspace.navigate('learning-clock')===false){say('请先保存当前编辑，再查看学习钟。');return;}if(disposed||!dialog?.open)return;
   closePreview();dialog.close();document.body.style.overflow=previousOverflow;
   livePreview=document.createElement('aside');livePreview.className='ob-live-preview';livePreview.setAttribute('aria-label','当前主题预览');livePreview.innerHTML=`<button type="button" data-onboarding-return>${icon('arrowLeft')}<span>返回主题选择</span></button>`;document.body.append(livePreview);livePreview.querySelector('button').onclick=returnFromLivePreview;livePreview.querySelector('button').focus();
  }catch{say('暂时无法打开学习钟，请重试。');}finally{isMoving=false;}
 }
 function previewTheme(id,button){
  const scheme=document.documentElement.dataset.appearanceScheme||'light',src=themePreview(id,scheme),theme=id.startsWith('extension:')?THEME_PALETTES.find(t=>t.id===id.slice(10)):THEME_PRESETS.find(t=>t.id===id);
  if(!src||!theme)return;closePreview();const node=document.createElement('dialog');previewDialog=node;node.className='ob-theme-detail';node.setAttribute('aria-labelledby','ob-preview-title');
  node.innerHTML=`<header><h2 id="ob-preview-title">${e(theme.name)} · ${scheme==='dark'?'深色':'浅色'}</h2><button type="button" aria-label="关闭预览" title="关闭预览">${icon('close')}</button></header><img src="${e(src)}" alt="${e(theme.name)}学习钟主界面" width="1440" height="1040">`;
  node.querySelector('button').onclick=()=>node.close();node.addEventListener('close',()=>{node.remove();if(previewDialog===node)previewDialog=null;button.isConnected&&button.focus({preventScroll:true});},{once:true});document.body.append(node);node.showModal();node.querySelector('button').focus();
 }
 function paintAccount(){
  if(!dialog?.open||step!=='account')return;
  const state=account.getState(),signature=JSON.stringify([state.status,state.user?.id,state.user?.name]);if(signature===accountSignature)return;accountSignature=signature;
  const host=content.querySelector('[data-onboarding-account]');
  if(state.user){host.innerHTML=`<div class="ob-account-success">${icon('user')}<div><p>${e(state.user.name||'未设置昵称')}</p><small>已登录，可以继续</small></div></div>`;}
  else account.render(host);
 }
 function returnAccount(){const host=document.querySelector('[data-account-panel]');if(host)account.render(host);}
 function render({focus=true}={}){
  if(!dialog)return;
  closePreview();
  returnAccount();accountSignature='';const index=ONBOARDING_STEPS.indexOf(step);dialog.dataset.step=step;
  dialog.querySelector('[data-onboarding-count]').textContent=`${index+1} / 4`;
  dialog.querySelectorAll('[data-onboarding-step]').forEach((button,i)=>{if(i===index)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');});
  content.innerHTML=`<section class="ob-content ${step==='welcome'?'ob-welcome':''}">${step==='welcome'?'<div class="ob-welcome-mark">MindStellar · 知星</div>':''}<h1 id="onboarding-title" tabindex="-1">${titles[index]}</h1><p class="ob-lead">${leads[index]}</p>${step==='welcome'?`<div class="ob-value"><div>${icon('calendar')}<p>把计划放在一起<small>时间表与任务，清楚安排每一天。</small></p></div><div>${icon('timer')}<p>从一段专注开始<small>用学习钟，给眼前的事留出时间。</small></p></div><div>${icon('chart')}<p>看见一点点积累<small>回看记录，让成长有迹可循。</small></p></div></div>`:step==='account'?'<div data-onboarding-account></div>':step==='plugins'?'<div class="ob-plugins">'+pluginRows()+'</div>':'<div data-onboarding-themes>'+themeChoices()+'</div>'}</section>`;
  dialog.querySelector('.ob-footer').innerHTML=`${action('back','返回','arrowLeft','ob-quiet',index===0?'hidden':'')}${action('next',step==='theme'?'进入学习钟':step==='welcome'?'开始设置':'下一步',step==='theme'?'timer':'arrowRight','ob-primary ob-next')}`;
  say('');content.scrollTop=0;paintAccount();if(focus)content.querySelector('h1').focus({preventScroll:true});
 }
 function open(restart=false){
  if(disposed)return false;if(livePreview){returnFromLivePreview();return true;}if(dialog?.open)return true;
  if(api.workspace.confirmLeave?.()===false)return false;
  if(restart)saved(progress.begin());else saved(progress.move(progress.get().step));step=progress.get().step;focusBefore=document.activeElement;
  dialog=document.createElement('dialog');dialog.className='onboarding';dialog.setAttribute('aria-labelledby','onboarding-title');
  dialog.innerHTML=`<aside class="ob-rail"><div class="ob-brand"><span class="brand-mark" aria-hidden="true"></span><span>知星<small>MINDSTELLAR</small></span></div><ol aria-label="引导步骤">${labels.map((label,i)=>`<li><button type="button" data-onboarding-step="${ONBOARDING_STEPS[i]}" aria-label="${label}"><span class="ob-step-number" aria-hidden="true">${i+1}</span><span>${label}</span></button></li>`).join('')}</ol></aside><div class="ob-main"><header class="ob-top"><span data-onboarding-count></span>${action('exit','SKIP','skipForward','ob-quiet','aria-label="跳过引导" title="跳过引导"')}</header><div class="ob-scroll"></div><p class="ob-status" role="status" aria-live="polite"></p><footer class="ob-footer"></footer></div>`;
  document.body.append(dialog);content=dialog.querySelector('.ob-scroll');notice=dialog.querySelector('.ob-status');
  dialog.addEventListener('click',click);dialog.addEventListener('change',change);dialog.addEventListener('cancel',event=>{event.preventDefault();exit();});
  previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';render({focus:false});dialog.showModal();paintAccount();content.querySelector('h1').focus();return true;
 }
 function close(){if(!dialog)return;closePreview();livePreview?.remove();livePreview=null;returnAccount();dialog.close();dialog.remove();dialog=null;content=null;notice=null;document.body.style.overflow=previousOverflow;focusBefore?.isConnected&&focusBefore.focus();}
 function exit(){saved(progress.dismiss());close();}
 async function advance(direction=1){
  if(isMoving)return;isMoving=true;
  try{const index=ONBOARDING_STEPS.indexOf(step),next=index+direction;
   if(next>=ONBOARDING_STEPS.length){if(await api.workspace.navigate('learning-clock')===false){say('请先保存当前编辑，再进入学习钟。');return;}saved(progress.finish());close();document.getElementById('pomo-start')?.focus();}
   else{step=ONBOARDING_STEPS[Math.max(0,next)];saved(progress.move(step));render();}
  }finally{isMoving=false;}
 }
 async function install(id){
  if(pending.has(id))return;const state=pluginState(id);if(state.status==='installed'&&state.enabled)return;
  const controller=new AbortController();pending.set(id,{controller,percent:null});failures.delete(id);paintPlugins();
  try{if(state.status==='installed')await plugins.setEnabled(id,true);else await plugins.install(id,{signal:controller.signal,onProgress:({percent})=>{const work=pending.get(id);if(work){work.percent=percent;const bar=dialog?.querySelector(`[data-onboarding-plugin="${id}"] progress`);if(bar&&percent!=null)bar.value=percent;}}});}
  catch{if(!disposed)failures.set(id,true);}
  finally{pending.delete(id);if(!disposed){paintPlugins();if(dialog?.open&&step==='plugins')say(failures.has(id)?'安装未完成，可重试或跳过。':'插件已安装');if(dialog?.open&&step==='theme')paintThemes();}}
 }
 function paintThemes(focusSelector){if(!dialog?.open||step!=='theme')return;content.querySelector('[data-onboarding-themes]').innerHTML=themeChoices();if(focusSelector)content.querySelector(focusSelector)?.focus({preventScroll:true});}
 function updateTheme(button){
  const id=button.dataset.onboardingTheme;try{
   if(id.startsWith('extension:')){const runtime=themeRuntime(),palette=THEME_PALETTES.find(t=>t.id===id.slice(10));if(!runtime||!palette)throw Error();runtime.update({palette:palette.id,colors:{light:palette.light,dark:palette.dark}});}
   else{const theme=[...THEME_PRESETS,...appearance.get().customThemes].find(t=>t.id===id);if(!theme||!appearance.update({theme}))throw Error();}
   paintThemes(`[data-onboarding-theme="${CSS.escape(id)}"]`);say('主题已保存');
  }catch{say('主题未保存，请检查浏览器存储设置后重试。');}
 }
 function click(event){
  const button=event.target.closest('button');if(!button||button.disabled)return;
  if(button.hasAttribute('data-onboarding-preview')){previewTheme(button.dataset.onboardingPreview,button);return;}
  if(button.hasAttribute('data-onboarding-step')){const target=button.dataset.onboardingStep;if(!isMoving&&ONBOARDING_STEPS.includes(target)&&target!==step){step=target;saved(progress.move(step));render();}return;}
  if(button.hasAttribute('data-onboarding-theme')){updateTheme(button);return;}
  const key=button.dataset.onboardingAction;
  if(key==='preview-current'){void viewCurrentTheme();return;}
  if(key==='exit')exit();if(key==='back')void advance(-1);if(key==='next')void advance();if(key==='install')void install(button.dataset.plugin);
  if(key==='mode'){if(appearance.update({mode:button.dataset.mode})){paintThemes(`[data-mode="${button.dataset.mode}"]`);say('显示模式已保存');}else say('显示模式未保存，请检查浏览器存储设置后重试。');}
 }
 function change(event){
  const input=event.target,key=input.dataset.onboardingExtension;if(!key)return;
  try{const runtime=themeRuntime();if(!runtime)throw Error();
   if(key==='style'){const style=THEME_STYLES.find(s=>s.id===input.value);if(!style)throw Error();runtime.update({style:style.id,geometry:{...runtime.get().geometry,...style.geometry}});}
   else if(key==='background'){if(!THEME_SCENES.some(s=>s.id===input.value))throw Error();runtime.update({background:{...runtime.get().background,source:input.value,motion:false}});}
   say('外观已保存');
  }catch{paintThemes(`[data-onboarding-extension="${key}"]`);say('外观未保存，请检查浏览器存储设置后重试。');}
 }
 const unsubscribe=account.subscribe(paintAccount);
 window.addEventListener('mindstellar-plugins-changed',()=>{paintPlugins();paintThemes();},{signal:abort.signal});
 window.addEventListener('mindstellar:appearance-applied',()=>{if(dialog?.open&&step==='theme'){const active=document.activeElement,selector=active?.dataset.onboardingTheme?`[data-onboarding-theme="${CSS.escape(active.dataset.onboardingTheme)}"]`:active?.dataset.mode?`.ob-modes [data-mode="${active.dataset.mode}"]`:active?.dataset.onboardingExtension?`[data-onboarding-extension="${active.dataset.onboardingExtension}"]`:null;queueMicrotask(()=>paintThemes(selector));}},{signal:abort.signal});
 window.addEventListener('storage',event=>{if(event.key!==ONBOARDING_KEY)return;progress.reload();if(!progress.shouldOpen())close();},{signal:abort.signal});
 window.addEventListener('keydown',event=>{if(livePreview&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();returnFromLivePreview();}},{capture:true,signal:abort.signal});
 if(autoOpen&&progress.shouldOpen())open();
 return {open:()=>open(true),getState:()=>progress.get(),dispose(){disposed=true;for(const work of pending.values())work.controller.abort();close();unsubscribe();abort.abort();entry.remove();style.remove();}};
}
