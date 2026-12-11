import {experienceIcon as icon,escapeExperience as escape} from './experience-ui.mjs';
import {navigationItems,workspaceStats} from './workspace-navigation.mjs';
import {mobileShellStyles} from './mobile-shell-styles.mjs';

const roots=['learning-clock','timetable','mobile-functions','mobile-settings'];
const titles={'learning-clock':'学习','timetable':'课表','mobile-functions':'功能','mobile-settings':'设置',settings:'设置',report:'报告',health:'作息',events:'事务',reminders:'提醒','ai-advisor':'AI 顾问','knowledge-base':'知识库',tree:'技能树'};
const backIcon='<svg class="experience-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6M8 12h12"/></svg>';
const settings=[['pages','页面','panel'],['permissions','权限','shield'],['data','数据管理','database'],['plugins','插件','puzzle'],['appearance','主题外观','palette'],['other','其他','more']];

export function initializeMobileShell(api,{navigate=api.workspace.navigate,openSearch=()=>{}}={}){
 document.body.classList.add('mobile-app');
 const style=document.createElement('style');style.textContent=mobileShellStyles;document.head.append(style);
 document.querySelector('.topbar')?.remove();
 const timer=document.querySelector('#page-learning-clock .pomodoro');if(timer)timer.parentElement.prepend(timer);
 const header=document.createElement('header');header.className='mobile-app-header';
 header.innerHTML=`<button type="button" data-mobile-back aria-label="返回" title="返回">${backIcon}</button><h1></h1><button type="button" data-mobile-search aria-label="搜索" title="搜索">${icon('search')}</button>`;
 const nav=document.createElement('nav');nav.className='mobile-bottom-nav';nav.setAttribute('aria-label','主导航');
 nav.innerHTML=roots.map((id,i)=>`<button type="button" data-mobile-tab="${id}" title="${titles[id]}" aria-label="${titles[id]}">${icon(['timer','calendar','puzzle','settings'][i])}<span>${titles[id]}</span></button>`).join('');
 const functions=document.createElement('main');functions.id='page-mobile-functions';functions.className='page mobile-hub';
 const preferences=document.createElement('main');preferences.id='page-mobile-settings';preferences.className='page mobile-hub';
 document.body.prepend(header);document.body.append(functions,preferences,nav);
 let history=[],lastPage=current(),restoring=false,busy=false,signature='',frameHeight=innerHeight,frameWidth=innerWidth,frameId;
 const scrolls=new Map();let previousScroll=scrollY;
 const knowledgeFrame=document.querySelector('#knowledge-workspace-frame');
 const knowledgeHost={back:()=>go('mobile-functions'),settings:()=>openSetting('knowledge')};
 if(knowledgeFrame)knowledgeFrame.mindstellarKnowledgeHost=knowledgeHost;
 function current(){return document.querySelector('.page.active')?.id.replace('page-','')||'timetable';}
 function selectedTab(page){return roots.includes(page)?page:page==='settings'?'mobile-settings':'mobile-functions';}
 function refresh(){
  const page=current();
  document.body.dataset.mobilePage=page;
  if(page!==lastPage){
   scrolls.set(lastPage,previousScroll);
   if(!restoring&&!roots.includes(page))history.push(lastPage);
   if(roots.includes(page))history=[];
   lastPage=page;
   requestAnimationFrame(()=>window.scrollTo({top:scrolls.get(page)||0,behavior:'instant'}));
  }
  const section=document.querySelector('.settings-section-nav [data-settings-section].active');
  header.querySelector('h1').textContent=page==='settings'?(section?.textContent.trim()||'设置'):titles[page]||'拓展功能';
  header.querySelector('[data-mobile-back]').hidden=roots.includes(page);
  for(const button of nav.querySelectorAll('button')){const active=button.dataset.mobileTab===selectedTab(page);button.toggleAttribute('aria-current',active);if(active)button.setAttribute('aria-current','page');}
  document.body.classList.toggle('mobile-immersive',page==='ai-advisor'||page==='knowledge-base');
  const state=api.getState(),items=navigationItems(state,window.MindStellarExperience?.plugins?.descriptors?.()||[]),stats=workspaceStats(state,api.today());
  const key=JSON.stringify([items,stats,state.settings?.plugins]);
  if(key!==signature){
   signature=key;
   functions.innerHTML=`<section class="mobile-study-summary" aria-label="学习统计"><div><span>今日学习</span><strong>${(stats.todaySeconds/3600).toFixed(1)}<small> 小时</small></strong></div><div><span>连续学习</span><strong>${stats.streak}<small> 天</small></strong></div></section><div class="mobile-function-grid">${[items.core[2],...items.extensions].map(item=>`<button type="button" data-mobile-page="${escape(item.id)}">${icon(item.icon)}<span>${escape(item.label)}</span></button>`).join('')}</div><button type="button" class="mobile-list-row" data-mobile-setting="plugins">${icon('puzzle')}<span>管理插件</span>${icon('chevronDown')}</button>`;
   const pluginSettings=[['advisor','AI 顾问','sparkles','ai-advisor'],['knowledge','知识库','book','knowledge-base'],['skills','技能树','tree','skill-tree']].filter(row=>state.settings?.plugins?.[row[3]]?.status==='installed');
   preferences.innerHTML=`<div class="mobile-brand"><img src="./assets/brand/mindstellar-logo-transparent.png" alt=""><div><strong>知星 MindStellar</strong><span>学习与成长，随时继续</span></div></div><button type="button" class="mobile-list-row" data-mobile-product="search">${icon('search')}<span>搜索设置</span></button><div class="mobile-settings-list">${[...settings,...pluginSettings].map(([id,label,shape])=>`<button type="button" class="mobile-list-row" data-mobile-setting="${id}">${icon(shape)}<span>${label}</span>${icon('chevronDown')}</button>`).join('')}</div><div class="mobile-settings-list">${[['flow','心流名单','shield'],['help','帮助','book'],['feedback','反馈','message'],['about','关于知星','info'],['notices','公告通知','megaphone']].map(([id,label,shape])=>`<button type="button" class="mobile-list-row" data-mobile-product="${id}">${icon(shape)}<span>${label}</span>${icon('chevronDown')}</button>`).join('')}</div>`;
  }
  viewport();
 }
 async function go(page){
  if(busy)return false;busy=true;
  try{const moved=await navigate(page);if(moved===false)return false;refresh();return true;}
  catch{api.toast('页面暂时无法打开，请重试');return false;}finally{busy=false;}
 }
 async function openSetting(section){
  const moved=await api.workspace.settings(section);if(moved===false)return false;refresh();return true;
 }
 async function handleBack(){
  if(roots.includes(current()))return false;
  const target=current()==='settings'?'mobile-settings':history.at(-1)||'mobile-functions';
  restoring=true;try{const moved=await go(target);if(moved)history.pop();return true;}finally{restoring=false;}
 }
 async function dismissTransient(){
  const inner=current()==='knowledge-base'?knowledgeFrame?.contentDocument:null;
  if(document.body.classList.contains('mobile-keyboard-open')){inner?.activeElement?.blur();document.activeElement?.blur();return true;}
  const innerDialog=inner?.querySelector('dialog[open]');
  if(innerDialog){if(innerDialog.dispatchEvent(new knowledgeFrame.contentWindow.Event('cancel',{cancelable:true})))innerDialog.close();return true;}
  if(inner?.querySelector('#app.mobile-side')){knowledgeFrame.contentWindow.knowledgeWorkspace?.hostSidebar?.close();return true;}
  const ai=document.querySelector('#ai-advisor-window:not([data-advisor-page])');
  if(ai&&ai.getClientRects().length){window.MindStellarExperience?.advisor?.close?.();return true;}
  return false;
 }
 function viewport(){
  const height=window.visualViewport?.height||innerHeight;
  if(Math.abs(innerWidth-frameWidth)>80){frameHeight=innerHeight;frameWidth=innerWidth;}
  const focused=document.activeElement===knowledgeFrame?knowledgeFrame?.contentDocument?.activeElement:document.activeElement;
  const editing=focused?.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]),textarea,[contenteditable=true]');
  if(!editing)frameHeight=Math.max(frameHeight,innerHeight);
  const keyboard=Boolean(editing&&frameHeight-height>140);
  document.body.classList.toggle('mobile-keyboard-open',keyboard);
  document.documentElement.style.setProperty('--mobile-viewport-height',height+'px');
  document.documentElement.style.setProperty('--mobile-keyboard-gap',Math.max(0,innerHeight-height-(visualViewport?.offsetTop||0))+'px');
 }
 function scheduleViewport(){cancelAnimationFrame(frameId);frameId=requestAnimationFrame(viewport);}
 async function click(event){const product=event.target.closest('[data-mobile-product]');if(product){const id=product.dataset.mobileProduct,center=window.MindStellarExperience?.productCenter;if(id==='search')return center?.openSettingsSearch();if(id==='notices')return center?.openNotices();await openSetting('other');const target=document.getElementById('product-'+id);if(target){if(target.tagName==='DETAILS')target.open=true;requestAnimationFrame(()=>requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'instant'})));}return;}const tab=event.target.closest('button[data-mobile-tab]'),page=event.target.closest('button[data-mobile-page]'),setting=event.target.closest('button[data-mobile-setting]');if(tab)void go(tab.dataset.mobileTab);else if(page)void go(page.dataset.mobilePage);else if(setting)void openSetting(setting.dataset.mobileSetting);}
 nav.addEventListener('click',click);functions.addEventListener('click',click);preferences.addEventListener('click',click);
 header.querySelector('[data-mobile-back]').onclick=async()=>{if(!await dismissTransient())await handleBack();};header.querySelector('[data-mobile-search]').onclick=openSearch;
 const frameLoaded=()=>{knowledgeFrame.contentDocument?.addEventListener('focusin',scheduleViewport);knowledgeFrame.contentDocument?.addEventListener('focusout',scheduleViewport);};knowledgeFrame?.addEventListener('load',frameLoaded);
 const changed=()=>refresh();window.addEventListener('mindstellar-page-changed',changed);window.addEventListener('mindstellar-state-changed',changed);
 const scrolled=()=>{previousScroll=scrollY;};window.addEventListener('scroll',scrolled,{passive:true});
 window.addEventListener('resize',scheduleViewport);visualViewport?.addEventListener('resize',scheduleViewport);
 document.addEventListener('focusin',scheduleViewport);document.addEventListener('focusout',scheduleViewport);
 refresh();
 return {refresh,handleBack,dismissTransient,openDrawer:()=>go('mobile-functions'),closeDrawer:()=>{},dispose(){
  knowledgeFrame?.removeEventListener('load',frameLoaded);knowledgeFrame?.contentDocument?.removeEventListener('focusin',scheduleViewport);knowledgeFrame?.contentDocument?.removeEventListener('focusout',scheduleViewport);
  window.removeEventListener('mindstellar-page-changed',changed);window.removeEventListener('mindstellar-state-changed',changed);window.removeEventListener('scroll',scrolled);window.removeEventListener('resize',scheduleViewport);visualViewport?.removeEventListener('resize',scheduleViewport);document.removeEventListener('focusin',scheduleViewport);document.removeEventListener('focusout',scheduleViewport);cancelAnimationFrame(frameId);for(const node of [header,nav,functions,preferences,style])node.remove();document.body.classList.remove('mobile-app');if(knowledgeFrame?.mindstellarKnowledgeHost===knowledgeHost)delete knowledgeFrame.mindstellarKnowledgeHost;
 }};
}
