chrome.runtime.onMessage.addListener((message,sender,respond)=>{
 (async()=>{
  if(message.type==='register-app'){
   if(!sender.tab?.id||!sender.url||!(/^(file:|http:\/\/(localhost|127\.0\.0\.1)(:|\/))/.test(sender.url)))throw new Error('无效的知星页面');
   await chrome.storage.session.set({destination:sender.tab.id});return {ok:true};
  }
  if(message.type==='deliver-timetable'){
   if(sender.tab||sender.url!==chrome.runtime.getURL('popup.html'))throw new Error('只接受助手弹窗提交的课表');
   const {destination}=await chrome.storage.session.get('destination');if(!destination)throw new Error('请先在知星打开“教务导入”，并允许助手访问文件网址。');
   const response=await chrome.tabs.sendMessage(destination,{type:'timetable',payload:message.payload});
   if(!response?.ok)throw new Error(response?.error||'知星没有接收数据，请重新打开教务导入。');
   await chrome.tabs.update(destination,{active:true});return {ok:true};
  }
  throw new Error('未知请求');
 })().then(respond,error=>respond({ok:false,error:error.message}));return true;
});
