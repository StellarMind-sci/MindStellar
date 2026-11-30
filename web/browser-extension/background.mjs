import './study-background.mjs';
import {createSidebarBackground} from './sidebar-background.mjs';
import {createWebControl} from './web-control.mjs';

let publicConfig;
const sidebar=createSidebarBackground(chrome);
const control=createWebControl(chrome);
chrome.runtime.onMessage.addListener((data,sender,respond)=>{
  if(!['browser-status','control-execute','sidebar-settings','verify-local-build'].includes(data?.type))return;
  async function run(){
    if(data?.type==='verify-local-build'){
      if(sender.frameId!==0||!['127.0.0.1','localhost'].includes(new URL(sender.url).hostname)||typeof data.config!=='string'||data.config.length>8000)return {ok:false};
      publicConfig??=fetch(chrome.runtime.getURL('workspace/scripts/account-config.js')).then(r=>r.ok?r.text():'');
      const config=await publicConfig;
      return {ok:!!config&&config.replaceAll('\r\n','\n')===data.config.replaceAll('\r\n','\n')};
    }
    if(data?.type==='browser-status')return {ok:true,browser:true,version:chrome.runtime.getManifest().version};
    if(data?.type==='control-execute')return {ok:true,result:await control.execute(data,sender)};
    if(data?.type==='sidebar-settings'){
      if(data.channel==='mindstellar-sidebar/v1'&&data.method==='academic.launch')return {ok:true,result:await control.openSchool(sender,data.params?.url)};
      return {ok:true,result:await sidebar.handle(data,sender)};
    }
    return {ok:false,error:'请更新知星 Browser 后重试。'};
  }
  run().then(respond,error=>respond({ok:false,error:/^[一-鿿]/.test(error.message)?error.message:'浏览器无法访问目标网页，请检查该网站权限后重试。'}));return true;
});
