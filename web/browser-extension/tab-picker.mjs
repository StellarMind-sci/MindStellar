import {publicUrl} from './sidebar-state.mjs';
import {systemForUrl} from './academic/systems.mjs';

function rank(tab,{active,suggested,origin,academic}){
  if(tab.id===active)return 0;
  if(tab.id===suggested)return 1;
  if(academic&&systemForUrl(tab.url))return 2;
  if(origin&&publicUrl(tab.url)?.origin===origin)return 3;
  return 4;
}
export function rankTabs(tabs,options={}){
  const {source}=options;
  return tabs.filter(tab=>tab.id!==source&&Number.isInteger(tab.id)&&publicUrl(tab.url))
    .sort((a,b)=>rank(a,options)-rank(b,options));
}

// Only metadata is used until the user confirms one of the displayed snapshots.
export function createTabPicker(api,doc){
  let cancel;
  async function choose({windowId,allNormalWindows=false,incognito=false,source,active,suggested,origin,academic=false,focus}={}){
    const query=allNormalWindows?{windowType:'normal'}:Number.isInteger(windowId)?{windowId}:{};
    const available=await api.tabs.query(query);
    const preferences={source,active,suggested,origin,academic};
    const tabs=rankTabs(allNormalWindows?available.filter(tab=>Boolean(tab.incognito)===incognito):available,preferences);
    if(!tabs.length)throw Error('请先在浏览器打开个人课表页面，再点击读取。');
    const panel=doc.getElementById('picker'),list=doc.getElementById('target-tab');
    const accept=doc.getElementById('use-target'),dismiss=doc.getElementById('cancel-target');
    list.replaceChildren(...tabs.map(tab=>{
      const option=new Option((tab.title||'网页')+' · '+new URL(tab.url).host,String(tab.id));
      option.title=option.text;return option;
    }));
    list.size=Math.min(5,Math.max(2,tabs.length));
    list.selectedIndex=academic&&rank(tabs[0],preferences)===4?-1:0;
    const detail=doc.getElementById('target-detail');
    list.onchange=()=>{
      const tab=tabs.find(item=>String(item.id)===list.value);
      accept.disabled=!tab;
      if(detail)detail.textContent=tab?(tab.title||'网页')+' · '+new URL(tab.url).host:'请选择个人课表所在的页面。';
    };
    list.onchange();
    panel.hidden=false;focus?.();list.focus();
    try{
      const selected=await new Promise((resolve,reject)=>{
        cancel=()=>reject(Error('已取消选择。需要导入时，请重新读取课表页面。'));
        accept.onclick=()=>resolve(tabs.find(tab=>String(tab.id)===list.value));
        dismiss.onclick=cancel;
      });
      const current=selected&&await api.tabs.get(selected.id).catch(()=>null);
      if(!current||current.url!==selected.url||current.windowId!==selected.windowId)
        throw Error('所选页面已关闭或跳转，请重新选择课表页面。');
      return selected;
    }finally{cancel=null;accept.onclick=null;dismiss.onclick=null;list.onchange=null;panel.hidden=true;}
  }
  return {choose,cancel:()=>cancel?.()};
}
