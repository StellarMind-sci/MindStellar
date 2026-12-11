import {experienceIcon,escapeExperience} from './experience-ui.mjs';

const policy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none';";
const encode=value=>JSON.stringify(value).replace(/</g,'\\u003c');
export function sandboxDocument(html,channel){
 const sdk=`(()=>{const channel=${encode(channel)},waiting=new Map();let sequence=0;window.addEventListener('message',e=>{const m=e.data;if(e.source!==parent||!m||m.channel!==channel)return;if(m.type==='mindstellar-plugin-theme'){for(const [k,v]of Object.entries(m.tokens))document.documentElement.style.setProperty(k,v);return;}if(m.type!=='mindstellar-plugin-result')return;const p=waiting.get(m.requestId);if(!p)return;waiting.delete(m.requestId);clearTimeout(p.timer);m.ok?p.resolve(m.value):p.reject(Error(m.error||'操作未完成'));});const request=(action,key,value)=>new Promise((resolve,reject)=>{const requestId=String(++sequence),timer=setTimeout(()=>{waiting.delete(requestId);reject(Error('操作超时，请重试'));},10000);waiting.set(requestId,{resolve,reject,timer});parent.postMessage({type:'mindstellar-plugin',channel,requestId,action,key,value},'*');});Object.defineProperty(window,'mindstellar',{value:Object.freeze({storage:Object.freeze({get:key=>request('storage.get',key),set:(key,value)=>request('storage.set',key,value)})})});parent.postMessage({type:'mindstellar-plugin',channel,requestId:'ready',action:'ready'},'*');})();`;
 // The CSP is the first parsed policy and can only be tightened by package HTML.
 return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${policy}"><style>:root{color-scheme:light dark}body{font:16px system-ui;color:var(--text,#242424);background:var(--bg-card,#fff);margin:20px}button,input,textarea{font:inherit}button:focus-visible,input:focus-visible{outline:2px solid var(--accent,#687c5c);outline-offset:3px}</style><script>${sdk}<\/script></head><body>${html}</body></html>`;
}

export function activateSandboxPlugin(api,pkg){
 const {id,name}=pkg.manifest,channel=crypto.randomUUID();let disposed=false;
 const page=document.createElement('main');page.className='page plugin-sandbox-page';page.id='page-plugin-'+id;
 const header=document.createElement('header');header.className='plugin-sandbox-heading';header.innerHTML=`<h2>${escapeExperience(name)}</h2><button type="button" title="插件市场" aria-label="插件市场">${experienceIcon('puzzle')}</button>`;
 header.querySelector('button').onclick=()=>api.workspace.settings('plugins');
 const frame=document.createElement('iframe');frame.title=name;frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('referrerpolicy','no-referrer');frame.srcdoc=sandboxDocument(pkg.files[pkg.manifest.entry],channel);page.append(header,frame);document.body.append(page);
 let pending=0;const allowedKey=key=>typeof key==='string'&&/^[a-zA-Z0-9_.-]{1,80}$/.test(key)&&!['__proto__','constructor','prototype'].includes(key);
 function theme(){if(disposed)return;const css=getComputedStyle(document.body);const tokens=Object.fromEntries(['--text','--text-muted','--bg-card','--bg','--accent','--border'].map(k=>[k,css.getPropertyValue(k)]));frame.contentWindow?.postMessage({type:'mindstellar-plugin-theme',channel,tokens},'*');}
 const receive=async event=>{
  const message=event.data;
  if(disposed||event.source!==frame.contentWindow||event.origin!=='null'||!message||message.type!=='mindstellar-plugin'||message.channel!==channel||typeof message.requestId!=='string'||message.requestId.length>80)return;
  if(message.action==='ready'){frame.dataset.runtimeReady='true';theme();return;}
  const reply=(ok,value,error)=>{if(!disposed)frame.contentWindow?.postMessage({type:'mindstellar-plugin-result',channel,requestId:message.requestId,ok,value,error},'*');};
  if(pending>=4||!allowedKey(message.key)||!['storage.get','storage.set'].includes(message.action)){reply(false,undefined,'不支持此操作');return;}
  if(api.getState().settings?.plugins?.[id]?.ownStorage===false){reply(false,undefined,'此插件的存储权限已关闭');return;}
  pending++;
  try{
   if(message.action==='storage.get'){reply(true,structuredClone(api.getState().pluginData?.[id]?.[message.key]??null));return;}
   const encoded=JSON.stringify(message.value);if(encoded===undefined||encoded.length>256*1024)throw Error('插件数据过大');
   const value=JSON.parse(encoded);
   await api.commit(draft=>{if(disposed||draft.settings?.plugins?.[id]?.ownStorage===false)throw Error('插件已关闭或权限已撤销');draft.pluginData||={};const next={...(draft.pluginData[id]||{}),[message.key]:value};if(JSON.stringify(next).length>1024*1024)throw Error('插件数据空间已满');draft.pluginData[id]=next;},{guard:()=>{if(disposed)throw Error('插件已关闭');}});
   reply(true,true);
  }catch{reply(false,undefined,'插件数据未保存，请检查存储空间后重试');}finally{pending--;}
 };
 window.addEventListener('message',receive);window.addEventListener('mindstellar-appearance-changed',theme);
 return {open:()=>api.workspace.navigate('plugin-'+id),dispose(){disposed=true;window.removeEventListener('message',receive);window.removeEventListener('mindstellar-appearance-changed',theme);frame.srcdoc='';page.remove();}};
}
