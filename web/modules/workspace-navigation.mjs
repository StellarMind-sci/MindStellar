import {supportsWebAccount} from './web-account-domain.mjs';
import {experienceIcon as icon,escapeExperience as e} from './experience-ui.mjs';
import {isStudyMode} from './study-timer-domain.mjs';
import {workspaceNavigationStyles} from './workspace-navigation-styles.mjs';
import {setDisclosureOpen} from './interaction-motion.mjs';

const core=[{id:'learning-clock',label:'学习钟',icon:'timer'},{id:'timetable',label:'时间表',icon:'calendar'},{id:'report',label:'报告',icon:'chart'}];
const extensions=[{id:'health',label:'作息',icon:'moon'},{id:'events',label:'事务',icon:'check'},{id:'reminders',label:'提醒',icon:'bell'},
 {id:'ai-advisor',label:'AI 顾问',icon:'sparkles',plugin:true},{id:'knowledge-base',label:'知识库',icon:'book',plugin:true},{id:'skill-tree',label:'技能树',icon:'tree',plugin:true}];
export function navigationItems(state,pluginDescriptors=[]){
 const sandbox=pluginDescriptors.filter(item=>item.kind==='sandbox').map(item=>({id:'plugin-'+item.id,pluginId:item.id,label:item.name,icon:'puzzle',plugin:true}));
 const available=[...extensions,...sandbox],requested=state.settings?.workspaceNavigation?.order||[],order=[...new Set([...requested,...available.map(x=>x.id)])];
 const coreOrder=[...new Set([...(state.settings?.workspaceNavigation?.coreOrder||[]),...core.map(x=>x.id)])];
 return {core:coreOrder.map(id=>core.find(x=>x.id===id)).filter(Boolean),extensions:order.map(id=>available.find(x=>x.id===id)).filter(item=>item&&(!item.plugin||(state.settings?.plugins?.[item.pluginId||item.id]?.status==='installed'&&state.settings.plugins[item.pluginId||item.id].enabled===true)))};
}
export function reorderNavigation(order,source,target){const rows=[...new Set(order)];if(!rows.includes(source)||!rows.includes(target)||source===target)return rows;const targetIndex=rows.indexOf(target);rows.splice(rows.indexOf(source),1);rows.splice(targetIndex,0,source);return rows;}
function dateOf(value){const d=new Date(value);return Number.isFinite(d.getTime())?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:'';}
export function workspaceStats(state,today,dateFor=dateOf){
 let todaySeconds=0,totalSeconds=0;
 for(const row of state.sessions||[]){if(!row||!isStudyMode(row.mode)||!Number.isFinite(row.durationSec)||row.durationSec<0)continue;totalSeconds+=row.durationSec;if(dateFor(row.startAt,row)===today)todaySeconds+=row.durationSec;}
 return {todaySeconds,totalSeconds,streak:Number(state.streak?.count)||0,sp:Number(state.sp)||0};
}
export function goalMessage(state,today,hour,stats=workspaceStats(state,today)){
 const hours=Number(state.goals?.dailyHours)||0,targetTasks=Number(state.goals?.dailyTasks)||0;
 const done=(state.tasks||[]).filter(t=>t.completed&&dateOf(t.completedAt)===today).length;
 if(hours<=0&&targetTasks<=0)return '给今天设一个小目标。';
 if((hours<=0||stats.todaySeconds>=hours*3600)&&(targetTasks<=0||done>=targetTasks))return '今日目标已达成，给自己一点休息。';
 if(!stats.todaySeconds&&!done)return '从一小段学习开始。';
 if(hour>=20&&hours>0&&stats.todaySeconds<hours*1800)return '夜深了，按精力安排下一步。';
 if(hour>=15&&hours>0&&stats.todaySeconds<hours*900)return '选一件眼前的小事，慢慢推进。';
 if(stats.streak>=3)return `已坚持 ${stats.streak} 天，保持自己的节奏。`;
 const yesterday=new Date(today+'T12:00:00');yesterday.setDate(yesterday.getDate()-1);
 if((state.sessions||[]).some(s=>dateOf(s.startAt)===dateOf(yesterday)&&/卡|不会|不懂/.test(s.log||'')))return '再看一眼昨天卡住的地方，也许已有新思路。';
 return '每一段认真投入，都在积累。';
}

export function accountNavigationProjection(state={}){
 const verified=state.status==='signed-in'&&state.user?.id;
 return {label:'设置',description:verified?(String(state.user.name||'').trim()||'未设置昵称'):state.status==='loading'?'正在确认账号':'未登录',avatarUrl:verified&&String(state.user.avatarUrl||'').startsWith('blob:')?state.user.avatarUrl:''};
}

export function initializeWorkspaceNavigation(api,{openSearch=()=>{},navigate=api.workspace?.navigate,account}={}){
 const style=document.createElement('style');style.id='workspace-navigation-styles';style.textContent=workspaceNavigationStyles;document.head.append(style);
 document.body.classList.add('has-workspace-navigation');
 const sidebar=document.getElementById('workspace-sidebar')||document.createElement('aside');sidebar.id='workspace-sidebar';sidebar.removeAttribute('aria-busy');sidebar.setAttribute('aria-label','主导航');
 sidebar.innerHTML=`<div class="workspace-nav-heading"><span class="workspace-nav-name">知星</span><button type="button" data-nav-action="collapse" aria-label="折叠导航" title="折叠导航">${icon('panel')}</button><button type="button" data-nav-action="close" aria-label="关闭导航" title="关闭导航">${icon('close')}</button></div><button type="button" class="workspace-search-button" data-nav-action="search" title="搜索（Ctrl+K）" aria-label="跨板块搜索">${icon('search')}<span>搜索</span><kbd>Ctrl K</kbd></button><nav class="workspace-nav-main" aria-label="功能导航"><div data-nav-core></div><button type="button" class="workspace-nav-group" data-nav-action="expand" aria-controls="workspace-extension-items"><span>拓展功能</span>${icon('chevronDown')}</button><div id="workspace-extension-items"></div></nav><div class="workspace-nav-footer"><div data-sidebar-stat-card></div><button type="button" class="workspace-stat-trigger" data-nav-action="stats" title="学习统计" aria-label="学习统计">${icon('chart')}</button><button type="button" class="workspace-nav-link" data-nav-page="settings" title="设置" aria-label="设置"><span class="workspace-account-symbol" aria-hidden="true">${icon(supportsWebAccount()?'user':'settings')}</span><span>设置</span></button></div>`;
 const veil=document.createElement('button');veil.className='workspace-nav-veil';veil.type='button';veil.setAttribute('aria-label','关闭导航');veil.tabIndex=-1;veil.hidden=true;
 document.body.prepend(veil,sidebar);
 const accountButton=sidebar.querySelector('[data-nav-page=settings]'),accountSymbol=accountButton.querySelector('.workspace-account-symbol');
 const accountTooltip=document.createElement('div');accountTooltip.id='workspace-account-tooltip';accountTooltip.className='workspace-account-tooltip';accountTooltip.role='tooltip';accountTooltip.hidden=true;document.body.append(accountTooltip);
 let avatarSource='';
 function positionAccountTooltip(){if(accountTooltip.hidden)return;const rect=accountButton.getBoundingClientRect();accountTooltip.style.left=Math.max(8,Math.min(rect.left,innerWidth-accountTooltip.offsetWidth-8))+'px';accountTooltip.style.top=Math.max(8,rect.top-accountTooltip.offsetHeight-8)+'px';}
 function showAccountTooltip(){if(!supportsWebAccount()||!accountButton.getClientRects().length)return;accountTooltip.hidden=false;positionAccountTooltip();}
 function hideAccountTooltip(){accountTooltip.hidden=true;}
 function paintAccount(state){
  if(!supportsWebAccount())return;
  const projection=accountNavigationProjection(state);accountButton.removeAttribute('title');accountButton.setAttribute('aria-describedby',accountTooltip.id);accountTooltip.textContent=projection.description;
  if(avatarSource!==projection.avatarUrl){avatarSource=projection.avatarUrl;if(avatarSource){const img=document.createElement('img');img.alt='';img.src=avatarSource;img.addEventListener('error',()=>{if(accountSymbol.firstElementChild===img)accountSymbol.innerHTML=icon('user');},{once:true});accountSymbol.replaceChildren(img);}else accountSymbol.innerHTML=icon('user');}
  positionAccountTooltip();
 }
 accountButton.addEventListener('mouseenter',showAccountTooltip);accountButton.addEventListener('mouseleave',hideAccountTooltip);accountButton.addEventListener('focus',()=>{if(accountButton.matches(':focus-visible'))showAccountTooltip();});accountButton.addEventListener('blur',hideAccountTooltip);accountButton.addEventListener('click',hideAccountTooltip);accountButton.addEventListener('keydown',event=>{if(event.key==='Escape')hideAccountTooltip();});
 window.addEventListener('resize',hideAccountTooltip);window.addEventListener('blur',hideAccountTooltip);sidebar.addEventListener('scroll',hideAccountTooltip);
 const unsubscribeAccount=account?.subscribe?.(paintAccount);paintAccount(account?.getState?.()||{status:'signed-out'});
 const menu=document.createElement('button');menu.type='button';menu.className='workspace-mobile-menu';menu.setAttribute('aria-label','打开导航');menu.setAttribute('title','打开导航');menu.setAttribute('aria-controls',sidebar.id);menu.setAttribute('aria-expanded','false');menu.innerHTML=icon('menu');const mobileBar=document.createElement('div');mobileBar.className='workspace-mobile-bar';mobileBar.append(menu);document.body.prepend(mobileBar);
 document.getElementById('workspace-startup')?.remove();
 const settingsPanel=document.querySelector('#page-settings .settings-sidebar'),settingsHome=settingsPanel?.parentElement;
 if(settingsPanel){settingsPanel.hidden=true;sidebar.append(settingsPanel);const closeSettingsMenu=document.createElement('button');closeSettingsMenu.type='button';closeSettingsMenu.dataset.navAction='close';closeSettingsMenu.className='workspace-settings-close';closeSettingsMenu.title='关闭导航';closeSettingsMenu.setAttribute('aria-label','关闭导航');closeSettingsMenu.innerHTML=icon('close');settingsPanel.prepend(closeSettingsMenu);for(const button of settingsPanel.querySelectorAll('[data-settings-section]')){button.title=button.textContent.trim();button.setAttribute('aria-label',button.textContent.trim());}}
 const statsDialog=document.createElement('dialog');statsDialog.className='workspace-stats-dialog';statsDialog.setAttribute('aria-label','学习统计');statsDialog.innerHTML=`<button type="button" data-close-stats class="experience-icon-button" aria-label="关闭统计" title="关闭">${icon('close')}</button><div data-sidebar-stat-card></div>`;document.body.append(statsDialog);
 statsDialog.querySelector('[data-close-stats]').onclick=()=>statsDialog.close();statsDialog.addEventListener('click',ev=>{if(ev.target===statsDialog)statsDialog.close();});
 const media=matchMedia('(max-width: 820px)');let drawer=false,signature='',saving=Promise.resolve(),priorFocus=null;
 let lastAppPage=activePage()==='settings'?'learning-clock':activePage()||'learning-clock';
 let lastMainPage=['settings','knowledge-base'].includes(activePage())?'learning-clock':activePage()||'learning-clock',knowledgeVisible=false;
 const knowledgeFrame=document.querySelector('#knowledge-workspace-frame');
 const knowledgeHost={
  async back(){const moved=await navigate?.(lastMainPage);refresh();if(moved!==false)(media.matches?menu:sidebar.querySelector('[data-nav-page="knowledge-base"]'))?.focus();return moved;},
  async settings(){const moved=await api.workspace?.settings?.('knowledge');refresh();if(moved!==false)(media.matches?menu:settingsPanel?.querySelector('.settings-back-button'))?.focus();return moved;}
 };
 if(knowledgeFrame)knowledgeFrame.mindstellarKnowledgeHost=knowledgeHost;
 const settingsBack=settingsPanel?.querySelector('.settings-back-button'),originalSettingsBack=settingsBack?.onclick;
 if(settingsBack)settingsBack.onclick=async()=>{const moved=await navigate?.(lastAppPage);refresh();if(moved!==false){const focus=lastAppPage==='knowledge-base'?knowledgeFrame?.contentDocument?.querySelector('[data-action="knowledge-settings"]'):media.matches?menu:sidebar.querySelector('[data-nav-page="settings"]');focus?.focus();}};
 const dates=new WeakMap(),renderedCards=new WeakMap();
 function cachedDate(value,row){const previous=dates.get(row);if(previous?.value===value)return previous.date;const date=dateOf(value);dates.set(row,{value,date});return date;}
 const preferences=()=>api.getState().settings?.workspaceNavigation||{};
 function persist(patch){saving=saving.then(()=>api.commit(draft=>{draft.settings||={};draft.settings.workspaceNavigation={...draft.settings.workspaceNavigation,...patch};})).then(()=>refresh()).catch(()=>api.toast('导航设置未保存，请重试'));return saving;}
 function closeDrawer(){hideAccountTooltip();drawer=false;sidebar.classList.remove('is-open');veil.hidden=true;sidebar.removeAttribute('role');sidebar.removeAttribute('aria-modal');menu.setAttribute('aria-expanded','false');document.body.classList.remove('workspace-drawer-open');setInert(false);if(media.matches)sidebar.inert=true;priorFocus?.focus?.();}
 function setInert(on){for(const node of document.querySelectorAll('body > .page,body > .workspace-mobile-bar,body > #countdown-bar'))node.inert=on;}
 function openDrawer(){drawer=true;priorFocus=document.activeElement;sidebar.inert=false;sidebar.classList.add('is-open');sidebar.setAttribute('role','dialog');sidebar.setAttribute('aria-modal','true');veil.hidden=false;menu.setAttribute('aria-expanded','true');document.body.classList.add('workspace-drawer-open');setInert(true);sidebar.querySelector(settingsPanel&&!settingsPanel.hidden?'.settings-back-button':'[data-nav-action="close"]').focus();}
 menu.onclick=openDrawer;veil.onclick=closeDrawer;
 function activePage(){const page=document.querySelector('.page.active')?.id.replace('page-','');return page==='tree'?'skill-tree':page;}
 const settingsSections={'reminders':'reminders','ai-advisor':'advisor','knowledge-base':'knowledge','skill-tree':'skills'};
 function link(item){return `<div class="workspace-nav-row" draggable="true" data-sort-page="${e(item.id)}"><button type="button" class="workspace-nav-link" data-nav-page="${e(item.id)}" title="${e(item.label)}（拖拽排序；Alt+方向键移动）" aria-label="${e(item.label)}" ${activePage()===item.id?'aria-current="page"':''}>${icon(item.icon)}<span>${e(item.label)}</span></button>${settingsSections[item.id]?`<button type="button" class="workspace-nav-settings" aria-label="${e(item.label)}设置" title="${e(item.label)}设置" data-nav-settings="${e(settingsSections[item.id])}">${icon('more')}</button>`:''}</div>`;}
 function refresh(){
  if(activePage()&&!['settings','knowledge-base'].includes(activePage()))lastMainPage=activePage();
  const inKnowledge=activePage()==='knowledge-base';
  if(inKnowledge&&drawer)closeDrawer();
  document.body.classList.toggle('workspace-knowledge-open',inKnowledge);
  sidebar.hidden=inKnowledge;mobileBar.hidden=inKnowledge;
  if(inKnowledge!==knowledgeVisible){knowledgeVisible=inKnowledge;const target=knowledgeFrame?.contentWindow;target?.dispatchEvent(new target.CustomEvent('knowledge-host-visibility',{detail:{visible:inKnowledge}}));}
  if(activePage()&&activePage()!=='settings')lastAppPage=activePage();
  const prefs=preferences(),items=navigationItems(api.getState(),window.MindStellarExperience?.plugins?.descriptors?.()||[]),key=JSON.stringify([items,activePage(),prefs]);
  if(key!==signature){signature=key;sidebar.querySelector('[data-nav-core]').innerHTML=items.core.map(link).join('');sidebar.querySelector('#workspace-extension-items').innerHTML=items.extensions.map(link).join('');setDisclosureOpen(sidebar.querySelector('#workspace-extension-items'),prefs.expanded!==false,{animate:Boolean(sidebar.dataset.ready)});sidebar.dataset.ready='true';sidebar.querySelector('[data-nav-action="expand"]').setAttribute('aria-expanded',String(prefs.expanded!==false));sidebar.classList.toggle('is-collapsed',prefs.collapsed===true);document.body.classList.toggle('workspace-nav-collapsed',prefs.collapsed===true);sidebar.querySelector('[data-nav-action="collapse"]').setAttribute('aria-label',prefs.collapsed?'展开导航':'折叠导航');sidebar.querySelector('[data-nav-action="collapse"]').title=prefs.collapsed?'展开导航':'折叠导航';sidebar.querySelector('[data-nav-page="settings"]').toggleAttribute('aria-current',activePage()==='settings');}
  const inSettings=activePage()==='settings'&&Boolean(settingsPanel);sidebar.classList.toggle('is-settings',inSettings);document.body.classList.toggle('workspace-settings-open',inSettings);sidebar.setAttribute('aria-label',inSettings?'设置导航':'主导航');if(settingsPanel){settingsPanel.hidden=!inSettings;for(const button of settingsPanel.querySelectorAll('[data-settings-section]')){if(button.classList.contains('active'))button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}}
  const stats=workspaceStats(api.getState(),api.today(),cachedDate);updateStats(stats);updateGoal(stats);sidebar.inert=media.matches&&!drawer;
 }
 function cardHTML(s){return `<section class="workspace-stat-card" aria-label="学习统计"><div class="workspace-stat-today"><span>${icon('timer')}今日学习</span><strong>${(s.todaySeconds/3600).toFixed(1)}<small> 小时</small></strong></div><div class="workspace-stat-secondary"><div><span>累计学习</span><strong>${(s.totalSeconds/3600).toFixed(1)}<small> h</small></strong></div><button type="button" data-nav-action="streak" title="查看打卡日历" aria-label="连续学习${s.streak}天，查看打卡日历"><span>${icon('flame')}连续学习</span><strong>${s.streak}<small> 天</small></strong></button><div><span>${icon('sparkles')}SP余额</span><strong>${s.sp}</strong></div></div></section>`;}
 function updateStats(stats){const html=cardHTML(stats);for(const node of document.querySelectorAll('[data-sidebar-stat-card]'))if(renderedCards.get(node)!==html){node.innerHTML=html;renderedCards.set(node,html);}}
 function updateGoal(stats){
  const card=document.querySelector('#page-learning-clock .goals-row')?.closest('.card');if(!card)return;
  let line=card.querySelector('[data-goal-atmosphere]');if(!line){line=document.createElement('p');line.dataset.goalAtmosphere='';line.className='workspace-goal-atmosphere';card.append(line);}
  const text=goalMessage(api.getState(),api.today(),new Date().getHours(),stats);if(line.textContent!==text)line.textContent=text;
 }
 sidebar.addEventListener('click',async ev=>{const button=ev.target.closest('button');if(!button)return;
  if(button.dataset.settingsSection&&drawer){closeDrawer();return;}
  if(button.dataset.navSettings){const section=button.dataset.navSettings;const moved=section==='reminders'?await navigate?.('reminders'):await api.workspace?.settings?.(section);if(section==='reminders'&&moved!==false)document.querySelector('[data-reminder-tab=settings]')?.click();if(moved!==false&&drawer)closeDrawer();refresh();return;}
  if(button.dataset.navPage){const moved=button.dataset.navPage==='settings'&&supportsWebAccount()?await api.workspace?.settings?.('account'):await navigate?.(button.dataset.navPage);if(moved!==false&&drawer)closeDrawer();refresh();return;}
  switch(button.dataset.navAction){case 'collapse':persist({collapsed:!preferences().collapsed});break;case 'close':closeDrawer();break;case 'expand':persist({expanded:preferences().expanded===false});break;case 'search':if(drawer)closeDrawer();openSearch();break;case 'stats':statsDialog.showModal();break;case 'streak':api.workspace?.openStreak?.();break;}
 });
 let dragging='';
 function move(source,target){const group=core.some(x=>x.id===source)?'coreOrder':'order';if(core.some(x=>x.id===target)!==(group==='coreOrder')){api.toast('请在同一分组内调整顺序');return;}const items=navigationItems(api.getState(),window.MindStellarExperience?.plugins?.descriptors?.()||[]);const order=group==='coreOrder'?items.core.map(x=>x.id):[...new Set([...(preferences().order||[]),...items.extensions.map(x=>x.id)])];return persist({[group]:reorderNavigation(order,source,target)});}
 sidebar.addEventListener('dragstart',ev=>{const row=ev.target.closest('[data-sort-page]');if(!row)return;dragging=row.dataset.sortPage;ev.dataTransfer.setData('text/plain',dragging);ev.dataTransfer.effectAllowed='move';row.classList.add('is-dragging');});
 sidebar.addEventListener('dragover',ev=>{const row=ev.target.closest('[data-sort-page]');if(row&&dragging){ev.preventDefault();ev.dataTransfer.dropEffect='move';sidebar.querySelectorAll('.sort-target').forEach(x=>x.classList.remove('sort-target'));row.classList.add('sort-target');}});
 const clearDrag=()=>{dragging='';sidebar.querySelectorAll('.is-dragging,.sort-target').forEach(x=>x.classList.remove('is-dragging','sort-target'));};
 sidebar.addEventListener('drop',ev=>{const row=ev.target.closest('[data-sort-page]');if(!row||!dragging)return;ev.preventDefault();void move(dragging,row.dataset.sortPage);clearDrag();});sidebar.addEventListener('dragend',clearDrag);
 sidebar.addEventListener('keydown',ev=>{if(!ev.altKey||!['ArrowUp','ArrowDown'].includes(ev.key))return;const row=ev.target.closest('[data-sort-page]');if(!row)return;ev.preventDefault();const rows=[...row.parentElement.querySelectorAll('[data-sort-page]')],target=rows[rows.indexOf(row)+(ev.key==='ArrowUp'?-1:1)];if(target){const id=row.dataset.sortPage;Promise.resolve(move(id,target.dataset.sortPage)).then(()=>sidebar.querySelector('[data-nav-page="'+id+'"]')?.focus());}});
 statsDialog.addEventListener('click',ev=>{if(ev.target.closest('[data-nav-action="streak"]')){statsDialog.close();api.workspace?.openStreak?.();}});
 sidebar.addEventListener('keydown',ev=>{
  if(drawer&&ev.key==='Escape'){ev.preventDefault();closeDrawer();}if(drawer&&ev.key==='Tab'){const focusable=[...sidebar.querySelectorAll('button:not([disabled])')].filter(x=>x.getClientRects().length),first=focusable[0],last=focusable.at(-1);if(ev.shiftKey&&document.activeElement===first){ev.preventDefault();last.focus();}else if(!ev.shiftKey&&document.activeElement===last){ev.preventDefault();first.focus();}}
 });
 const changed=()=>{hideAccountTooltip();refresh();};window.addEventListener('mindstellar-state-changed',changed);window.addEventListener('mindstellar-page-changed',changed);
 media.addEventListener('change',()=>{closeDrawer();refresh();});refresh();
 return {refresh,openDrawer,closeDrawer,dispose(){unsubscribeAccount?.();window.removeEventListener('resize',hideAccountTooltip);window.removeEventListener('blur',hideAccountTooltip);accountTooltip.remove();window.removeEventListener('mindstellar-state-changed',changed);window.removeEventListener('mindstellar-page-changed',changed);if(knowledgeFrame?.mindstellarKnowledgeHost===knowledgeHost)delete knowledgeFrame.mindstellarKnowledgeHost;document.body.classList.remove('workspace-knowledge-open');if(settingsBack)settingsBack.onclick=originalSettingsBack;if(settingsPanel){settingsHome?.prepend(settingsPanel);settingsPanel.hidden=false;settingsPanel.querySelector('.workspace-settings-close')?.remove();}sidebar.remove();veil.remove();statsDialog.remove();mobileBar.remove();style.remove();}};
}
