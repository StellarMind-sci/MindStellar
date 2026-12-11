const pending=new Map();
/** One load per capability, including concurrent clicks. Failed loads can retry. */
export function loadClassicRuntime(id,url,read){
 const ready=read();if(ready)return Promise.resolve(ready);
 if(pending.has(id))return pending.get(id);
 const promise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=url;script.dataset.lazyRuntime=id;
  const timer=setTimeout(()=>{script.remove();reject(Error('组件加载超时，请重试'));},30000);
  script.onload=()=>{clearTimeout(timer);const value=read();if(value)resolve(value);else{script.remove();reject(Error('组件未能启动，请重试'));}};
  script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('组件载入失败，请检查网络后重试'));};document.head.append(script);
 }).catch(error=>{pending.delete(id);throw error;});pending.set(id,promise);return promise;
}
