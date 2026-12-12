(() => {
 if(window!==window.top||location.protocol!=='http:'||location.hostname!=='127.0.0.1'||!location.port||!['/','/知星MindStellar-v1.0.html'].includes(decodeURIComponent(location.pathname)))return;
 let session=null,timer=null;
 const stop=()=>{session=null;if(timer)clearInterval(timer);timer=null;};
 window.addEventListener('message',async event=>{
  const data=event.data;
  if(event.source!==window||event.origin!==location.origin||!data||data.source!=='mindstellar-flow-page')return;
  try{
   if(data.type==='start'){
    if(document.documentElement.dataset.mindstellarBrowser){await chrome.runtime.sendMessage({type:'stop'}).catch(()=>{});stop();return;}
    if(typeof data.token!=='string'||!/^[a-zA-Z0-9_-]{32,100}$/.test(data.token)||typeof data.csrf!=='string'||data.csrf.length>100||!Array.isArray(data.rules))return;
    stop();session={token:data.token,csrf:data.csrf,rules:data.rules};
    const result=await chrome.runtime.sendMessage({type:'start',token:data.token,rules:data.rules});if(!result?.ok){stop();return;}
    timer=setInterval(async()=>{
     const current=session;if(!current)return;if(document.documentElement.dataset.mindstellarBrowser){await chrome.runtime.sendMessage({type:'stop'}).catch(()=>{});stop();return;}
     try{
      const heartbeat=await chrome.runtime.sendMessage({type:'heartbeat'});
      if(session!==current||heartbeat?.ok)return;
      // OS sleep can expire the worker lease. Re-pair only the still-active
      // host session; the server revalidates its token before any observation.
      const restored=await chrome.runtime.sendMessage({type:'start',token:current.token,rules:current.rules});
      if(session===current&&!restored?.ok)stop();
     }catch{if(session===current)stop();}
    },2000);
   }else if(data.type==='rules'&&session&&Array.isArray(data.rules)){session.rules=data.rules;await chrome.runtime.sendMessage({type:'rules',rules:data.rules});}
   else if(data.type==='stop'){await chrome.runtime.sendMessage({type:'stop'});stop();}
  }catch{stop();}
 });
 chrome.runtime.onMessage.addListener((data,sender,respond)=>{
  if(sender.id!==chrome.runtime.id||!session)return;
  if(data.type==='observation'){
   if(data.token!==session.token||(data.url!==null&&(typeof data.url!=='string'||data.url.length>2048))||!['chrome','edge'].includes(data.browser))return;
   fetch('/api/flow/observe',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-mindstellar-csrf':session.csrf},body:JSON.stringify({token:session.token,browser:data.browser,url:data.url})}).then(async response=>{if(!response.ok){stop();respond({ok:false});return;}const result=await response.json();const application=result?.data?.native?.application;respond({ok:result.ok===true,sessionId:result.data?.sessionId,current:result.data?.current,foregroundBrowser:result?.data?.native?.connected===true&&(data.browser==='chrome'?application==='chrome.exe':application==='msedge.exe')});}).catch(()=>{stop();respond({ok:false});});return true;
  }
  if(data.type==='external-choice'){
   if(data.token!==session.token)return;
   fetch('/api/flow/action',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-mindstellar-csrf':session.csrf},body:JSON.stringify({token:session.token,sessionId:data.sessionId,eventId:data.eventId,choice:data.choice})}).then(async response=>{const result=await response.json();respond({ok:response.ok&&result.ok===true});}).catch(()=>respond({ok:false}));return true;
  }
  if(data.type==='rule-choice'){
   const rule=data.rule;if(rule?.kind!=='website'||typeof rule.value!=='string'||rule.value.length>2048||!['allow','block'].includes(rule.classification))return;
   window.postMessage({source:'mindstellar-flow-extension',type:'rule-choice',rule},location.origin);respond({ok:true});
  }
 });
 window.addEventListener('pagehide',()=>{chrome.runtime.sendMessage({type:'stop'}).catch(()=>{});stop();});
})();

