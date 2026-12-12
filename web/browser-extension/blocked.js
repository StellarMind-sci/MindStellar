const feedback=document.getElementById('feedback');let notice=null;
async function refresh(){try{const info=await chrome.runtime.sendMessage({type:'blocked-info'});notice=info?.notice??null;if(info?.host)document.getElementById('site').textContent=info.host+' 已被心流规则拦截。';if(!notice)feedback.textContent='心流连接已结束，请返回知星。';}catch{notice=null;}}
void refresh();setInterval(refresh,2000);
setInterval(()=>{if(notice){const seconds=Math.max(0,Math.ceil((notice.deadline-Date.now())/1000));feedback.textContent=seconds?`请在 ${seconds} 秒内返回学习`:'纠正时间已结束，请返回学习';}},250);
for(const choice of ['return','allow','block'])document.getElementById(choice).addEventListener('click',async()=>{try{if(!notice)throw Error();const result=await chrome.runtime.sendMessage({type:'choice',choice,eventId:notice.eventId,sessionId:notice.sessionId});if(!result?.ok)throw Error();}catch{feedback.textContent='提示已失效，请返回知星重新连接。';}});
