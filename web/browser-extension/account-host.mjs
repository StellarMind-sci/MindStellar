const site='https://mindstellar.pages.dev';
const pending=new Map();
const portal=document.createElement('iframe');
portal.src=site+'/account-portal.html';
document.body.append(portal);
let ready=false;
function forward(task){
  if(task.sent)return;
  task.sent=true;
  portal.contentWindow.postMessage(task.message,site);
}
window.addEventListener('message',event=>{
  if(event.source!==portal.contentWindow||event.origin!==site||event.data?.channel!=='study-portal')return;
  const message=event.data;
  if(message.event==='ready'){
    ready=true;
    for(const task of pending.values())forward(task);
    return;
  }
  if(message.event==='identity'){
    void chrome.runtime.sendMessage({channel:'study-account',method:'select',params:{user:message.user}});
    return;
  }
  if(message.event==='plugin-library-changed'){
    void chrome.runtime.sendMessage({channel:'study-account',method:'plugin-library-changed'});
    return;
  }
  const task=pending.get(message.id);
  if(!task)return;
  clearTimeout(task.timer);pending.delete(message.id);
  task.respond({ok:message.ok===true,result:message.rows});
});
window.addEventListener('online',()=>{ready=false;portal.src=site+'/account-portal.html';});
chrome.runtime.onMessage.addListener((request,sender,respond)=>{
  if(request?.channel!=='account-host'||sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('background.mjs'))return;
  const id=crypto.randomUUID();
  const task={message:{...request.params,channel:'study-portal',method:request.method,id},respond};
  task.timer=setTimeout(()=>{pending.delete(id);respond({ok:false});if(!ready&&navigator.onLine)portal.src=site+'/account-portal.html';},request.method==='account-ui'&&ready?30000:7000);
  pending.set(id,task);
  if(ready)forward(task);
  return true;
});
