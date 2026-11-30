// The browser's account and study bridge is installed only in the official top-level site.
if(window===top&&location.origin==='https://mindstellar.pages.dev'){
 document.addEventListener('mindstellar-study-request',async event=>{
  const {method,params,id}=event.detail||{};
  if(!['select','merge','identity','oauth-intent','oauth-finish'].includes(method)||typeof id!=='string')return;
  try{
   const result=await chrome.runtime.sendMessage({channel:'study-account',method,params});
   document.dispatchEvent(new CustomEvent('mindstellar-study-response',{detail:{id,...result}}));
  }catch{document.dispatchEvent(new CustomEvent('mindstellar-study-response',{detail:{id,ok:false}}));}
 });
 const ready=()=>{document.documentElement.dataset.mindstellarStudyLink='1';document.dispatchEvent(new Event('mindstellar-study-link-ready'));};
 if(document.documentElement)ready();else document.addEventListener('DOMContentLoaded',ready,{once:true});
}
