(()=>{
 if(window!==window.top||globalThis.__mindstellarAcademicBridge)return;
 globalThis.__mindstellarAcademicBridge=true;
 const channel='mindstellar-sidebar/v1',app=()=>!!document.querySelector('#page-timetable');
 let verified;
 function knownWorkspace(){
   if(!app())return false;
   if(location.origin==='https://mindstellar.pages.dev')return true;
   if(verified)return verified;
   if(!['localhost','127.0.0.1'].includes(location.hostname)||!['/','/index.html','/知星MindStellar-v1.0.html'].includes(decodeURIComponent(location.pathname)))return false;
   verified=(async()=>{
     const options={signal:AbortSignal.timeout(2500),credentials:'omit',redirect:'error'};
     try{const health=await fetch('/api/health',options);if(health.ok&&(await health.json()).app==='mindstellar-web')return true;}catch{}
     // A static local build has no health route. Compare its public configuration
     // with the one packaged for this release before enabling its web bridge.
     if(!document.querySelector('#page-settings')||!document.querySelector('script[src$="/scripts/account-config.js"]'))return false;
     try{
       const response=await fetch('./scripts/account-config.js',{...options,signal:AbortSignal.timeout(2500)});
       if(!response.ok)return false;const config=await response.text();if(config.length>8000)return false;
       const result=await chrome.runtime.sendMessage({type:'verify-local-build',config});
       return result?.ok===true;
     }catch{return false;}
   })();
   return verified;
 }
 const controls=['academic.read','page.begin','page.read','page.act','page.confirm','page.cancel','page.end','page.stop'];
 const simple=['academic.launch','permissions.list','permissions.revoke'];
 let port=null;
 const pending=new Map();
 function webRequest(method,params){
   if(!port){
     const next=port=chrome.runtime.connect({name:'web-control'});
     next.onMessage.addListener(data=>{
       if(next!==port)return;
       if(data.type==='event'){document.dispatchEvent(new CustomEvent('mindstellar-browser-event',{detail:data.data}));return;}
       const task=pending.get(data.id);if(!task)return;
       pending.delete(data.id);task(data);
     });
     next.onDisconnect.addListener(()=>{
       if(port!==next)return;
       port=null;for(const task of pending.values())task({ok:false,error:'网页连接已中断，请重新发起。'});pending.clear();
     });
   }
   return new Promise(resolve=>{
     const id=crypto.randomUUID();pending.set(id,resolve);port.postMessage({id,method,params});
   });
 }
 document.addEventListener('mindstellar-browser-request',async event=>{
   const data=event.detail;
   if(!app()||data?.channel!==channel||data.type!=='request'||!controls.includes(data.method)&&!simple.includes(data.method))return;
   let response;
   try{
     if(['academic.launch','academic.read','permissions.revoke','page.confirm'].includes(data.method)&&!navigator.userActivation.isActive)
       throw Error('请再次点击该操作。');
     if(!await knownWorkspace())throw Error('请从知星正式网页或本机知星工作区发起操作。');
     response=controls.includes(data.method)?await webRequest(data.method,data.params):await chrome.runtime.sendMessage({type:'sidebar-settings',channel,method:data.method,params:data.params});
   }catch(error){response={ok:false,error:/^[一-鿿]/.test(error.message)?error.message:'扩展连接中断，请重新打开知星。'};}
   document.dispatchEvent(new CustomEvent('mindstellar-browser-result',{detail:{channel,type:'result',id:data.id,ok:response?.ok===true,result:response?.result,error:response?.error}}));
 });
 const ready=async()=>{
   if(!app())return;
   try{const state=await chrome.runtime.sendMessage({type:'browser-status'});if(state?.ok)document.dispatchEvent(new CustomEvent('mindstellar-academic-ready',{detail:state}));}catch{}
 };
 document.addEventListener('mindstellar-academic-ping',ready);
 window.addEventListener('pagehide',()=>{port?.disconnect();port=null;pending.clear();});
 void ready();
})();
