import {experienceIcon as icon,escapeExperience as escape} from './experience-ui.mjs';
import {normalizeReminders} from './reminders-domain.mjs';
import {browserPermissionsMarkup,renderBrowserPermissions} from './browser-site-permissions.mjs';
import {createComponentTransport,supportsFlowComponent} from './flow-component.mjs';

const owners={'flow-focus':['心流专注'],'ai-advisor':['AI 顾问','advisor','[data-as-tab="permissions"]'],'knowledge-base':['知识库','knowledge','[data-module-permissions="knowledge-base"]'],'skill-tree':['技能树','skills','[data-module-permissions="skill-tree"]'],'theme-appearance':['主题外观扩展']};
const row=(label,body,control)=>`<div class="pc-row"><div><strong>${escape(label)}</strong>${body?`<small>${escape(body)}</small>`:''}</div>${control}</div>`;
const button=(key,name,glyph)=>`<button type="button" class="btn" data-pc="${escape(key)}">${icon(glyph)}${escape(name)}</button>`;
function focusDestination(host,selector,click){
 const focus=()=>{const target=host.querySelector(selector);if(!target)return false;if(click)target.click();target.tabIndex=target.tabIndex<0?-1:target.tabIndex;target.focus({preventScroll:true});target.scrollIntoView({block:'center'});return true;};
 if(focus())return;
 const observer=new MutationObserver(()=>{if(focus())observer.disconnect();});observer.observe(host,{subtree:true,childList:true});setTimeout(()=>observer.disconnect(),3500);
}
export function createPermissionCenter(api,reminders,plugins,win=window){
 let detail='',host;
 const platform=()=>win.__mindstellarPermissions?.platform || (win.Capacitor?.getPlatform?.()==='android'?'android':'web');
 async function render(node){
  host=node;if(!node)return;
  node.__refresh=null;
  const device=platform(),bridge=win.__mindstellarPermissions,installed=api.getState().settings?.plugins||{};
  if(detail&&!installed[detail])detail='';
  const state=normalizeReminders(api.getState().reminders).settings;
  const heading=(text,glyph)=>`<h3>${icon(glyph)}${escape(text)}</h3>`;
  const toggle=(name,label,value)=>row(label,'',`<input type="checkbox" data-pref="${name}" aria-label="${escape(label)}" ${value?'checked':''}>`);
  const packages=await plugins.store.list().catch(()=>[]);if(!node.isConnected||node!==host)return;
  const pkg=id=>packages.find(p=>p.manifest.id===id)?.manifest;
  const pluginName=id=>owners[id]?.[0]||pkg(id)?.name||id;
  const generic=detail&&!owners[detail]?.[1], active=installed[detail]?.status==='installed';
  if(generic&&active){
   const sandbox=pkg(detail)?.kind==='sandbox';
   node.innerHTML=heading(pluginName(detail)+'权限','shield')+button('back','返回权限','arrowLeft')+'<section>'+ (sandbox?toggle('storage','允许读写本插件数据',installed[detail].ownStorage!==false):row('系统权限',detail==='flow-focus'?(supportsFlowComponent(win)?'开始心流时询问监测权限。':'此设备支持普通专注。'):'此外观扩展不单独请求设备权限。',''))+'</section><p role="status"></p>';
  }else{
   detail='';
   const label={android:'Android 通知',windows:'Windows 通知与弹窗',web:'网站通知'}[device];
   node.innerHTML=heading(label,'bell')+'<section>'+row('系统授权','',`<span data-status>正在检查…</span>`)+`<div class="pc-actions" data-device-actions></div></section>`+
    heading('默认提醒方式','settings')+'<section>'+toggle('banner','应用内横幅',state.banner)+toggle('system','系统通知',state.system)+toggle('sound','提醒声音',state.sound)+(device==='android'?toggle('vibration','振动',state.vibration):'')+'</section>'+
    heading('设备与文件','shield')+'<section>'+row('麦克风','仅在使用语音输入时请求',`<span data-mic-status>检查中…</span>`)+(bridge?.microphoneSettings?'<div class="pc-actions">'+button('mic','管理麦克风权限','settings')+'</div>':'')+row('本地数据目录','管理授权的备份目录',button('directory','管理目录','folder'))+'</section>'+
    heading('插件权限','puzzle')+'<section>'+Object.entries(installed).filter(([,p])=>p?.status==='installed').map(([id,p])=>row(pluginName(id),p.enabled===false?'已停用':'',button('plugin:'+id,'查看权限','shield'))).join('')+
    '</section><p role="status"></p>';
   if(!node.querySelector('section:last-of-type').childElementCount)node.querySelector('section:last-of-type').textContent='还没有已安装的插件。';
   if(device!=='android'){
    if(installed['flow-focus']?.status==='installed'&&win.__mindstellarFlow?.request){
     node.insertAdjacentHTML('beforeend','<section><details data-flow-permission><summary>本机心流监测</summary><label class="pc-row"><span>允许心流期间监测前台应用和网站</span><input type="checkbox" role="switch" aria-label="本机心流监测" disabled></label><p role="status"></p></details></section>');
     const detail=node.querySelector('[data-flow-permission]'),toggle=detail.querySelector('input'),status=detail.querySelector('[role=status]');
     const call=createComponentTransport(win);
     const update=async action=>{toggle.disabled=true;try{const result=await call(action);toggle.checked=result.enabled;toggle.disabled=false;status.textContent='';}catch(error){toggle.checked=false;status.textContent=error.message;}};
     detail.ontoggle=()=>{if(detail.open)void update('permission');};
     toggle.onchange=()=>void update(toggle.checked?'enable':'disable');
    }
    node.insertAdjacentHTML('beforeend',browserPermissionsMarkup());
    void renderBrowserPermissions(node.querySelector('.browser-site-permissions'),win);
   }
   const status=node.querySelector('[data-status]'),actions=node.querySelector('[data-device-actions]');
   async function refresh(){
    let result;
    try{result=bridge?await bridge.status():{state:win.Notification?.permission||'unsupported'};}catch{result={state:'unknown'};}
    const mic=node.querySelector('[data-mic-status]');
    if(mic)try{const s=device==='android'&&bridge?.micStatus?await bridge.micStatus():await win.navigator.permissions.query({name:'microphone'});mic.textContent=({granted:'已允许',denied:'未授权',prompt:'使用时询问'})[s.state]||'由系统管理';}catch{mic.textContent=device==='web'?'由浏览器管理':'由系统管理';}
    const key=result?.state;
    status.textContent=({granted:'已允许',denied:'已关闭',default:'尚未授权',managed:'由 Windows 管理',unsupported:'当前环境不支持',unknown:'暂时无法读取'})[key]||'暂时无法读取';
    actions.innerHTML=((key==='default'||(device==='android'&&key==='denied'))&&(bridge?.request||win.Notification?.requestPermission)?button('request','允许通知','bell'):'')+(bridge?.open?button('system','打开系统通知设置','settings'):'')+(!bridge&&key==='denied'?'<small>在地址栏的网站设置中更改通知权限。</small>':'');
   }
   node.__refresh=refresh;await refresh();
  }
  node.onchange=async ev=>{const el=ev.target;if(!el.dataset.pref)return;const name=el.dataset.pref,value=el.checked;el.disabled=true;
   try{if(name==='storage'){const id=detail;const ok=await api.commit(d=>{if(d.settings.plugins[id]?.status!=='installed')throw Error();d.settings.plugins[id].ownStorage=value;});if(ok===false)throw Error();}else await reminders.saveSettings({[name]:value});}
   catch{el.checked=!value;node.querySelector('[role=status]').textContent='设置未保存，请重试。';}finally{el.disabled=false;}
  };
  node.onclick=async ev=>{const el=ev.target.closest('[data-pc]');if(!el)return;const key=el.dataset.pc;el.disabled=true;
   try{if(key==='request'){if(bridge)await bridge.request();else await win.Notification.requestPermission();await node.__refresh();}
   else if(key==='system')await bridge.open();
   else if(key==='mic')await bridge.microphoneSettings();
   else if(key==='directory'){win.selectSettingsSection('data');focusDestination(win.document.getElementById('settings-workspace-content'),'[aria-label="本地数据目录"]',false);}
   else if(key==='back'){detail='';await render(node);}
   else if(key.startsWith('plugin:')){const id=key.slice(7),entry=owners[id];if(entry?.[1]){win.selectSettingsSection(entry[1]);const content=win.document.getElementById('settings-workspace-content');focusDestination(content,entry[2],id==='ai-advisor');}else{detail=id;await render(node);}}}
   catch{const msg=node.querySelector('[role=status]');if(msg)msg.textContent='操作未完成，请重试或在系统设置中更改。';}finally{el.disabled=false;}
  };
 }
 win.addEventListener('focus',()=>{if(host?.isConnected)host.__refresh?.();});
 return {render};
}
