import {experienceIcon as icon} from './experience-ui.mjs';

export async function renderBrowserPermissions(host,win){
 const browser=win.MindStellarExperience?.browser, doc=host.ownerDocument;
 if(!browser)return;
 const feedback=host.querySelector('[role="status"]');
 const list=host.querySelector('[data-sites]');
 const names={read:'读取网页',operate:'操作网页'};
 let ticket=0;
 const controller=new AbortController();
 host._browserPermissions?.abort();host._browserPermissions=controller;
 async function render(){
  const version=++ticket;
  let state;
  try{state=await browser.request('permissions.list');}
  catch{if(version===ticket&&host.isConnected){feedback.textContent='请在「设置 → 插件」安装知星 Browser，再查看授权。';list.replaceChildren();}return;}
  if(!host.isConnected||version!==ticket)return;
  const grants=new Map((state?.grants||[]).map(g=>[g.origin,g]));
  if(browser.panel&&state?.currentOrigin&&!grants.has(state.currentOrigin))grants.set(state.currentOrigin,{origin:state.currentOrigin});
  feedback.textContent=grants.size?'':'尚未授权网站。首次使用网页功能时可以授权。';
  list.replaceChildren();
  for(const grant of grants.values()){
   const group=doc.createElement('fieldset'),legend=doc.createElement('legend');
   legend.textContent=grant.origin;group.append(legend);
   for(const [capability,label] of Object.entries(names)){
    const scope=grant[capability],canAllow=browser.panel&&grant.origin===state.currentOrigin;
    const row=doc.createElement('label');row.className='pc-row';
    const name=doc.createElement('span');name.textContent=label;row.append(name);
    const select=doc.createElement('select');select.setAttribute('aria-label',label+' · '+grant.origin);
    for(const [value,title] of [['','使用时询问'],['once','仅这次'],['always','始终允许此网站']]){
     if(value&&!canAllow&&scope!==value)continue;
     const option=doc.createElement('option');option.value=value;option.textContent=title;select.append(option);
    }
    select.value=scope||'';select.disabled=!scope&&!canAllow;
    select.onchange=async()=>{
     select.disabled=true;
     try{
      await browser.request(select.value?'permissions.allow':'permissions.revoke',{origin:grant.origin,capability,scope:select.value});
      await render();
     }catch(error){feedback.textContent=error.message;select.value=scope||'';select.disabled=false;}
    };
    row.append(select);group.append(row);
   }
   list.append(group);
  }
 }
 win.addEventListener('mindstellar-browser-permissions-changed',()=>{
  if(host.isConnected)void render();else controller.abort();
 },{signal:controller.signal});
 await render();
}

export function browserPermissionsMarkup(){
 return '<section class="browser-site-permissions"><header><h3>'+icon('shield')+'知星 Browser</h3></header><div data-sites></div><p role="status">正在读取网站授权…</p></section>';
}
