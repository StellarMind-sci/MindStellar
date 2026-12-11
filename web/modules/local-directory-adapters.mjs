import {CURRENT,DIRECTORY_FILE,directoryError,isRollingFile} from './local-directory-service.mjs';

async function handleStore(operation,value) {
  return new Promise((resolve,reject)=>{
    const opening=indexedDB.open('mindstellar-local-directory',1);
    opening.onupgradeneeded=()=>opening.result.createObjectStore('settings');
    opening.onerror=()=>reject(opening.error);
    opening.onsuccess=()=>{const db=opening.result,tx=db.transaction('settings',operation==='get'?'readonly':'readwrite'),store=tx.objectStore('settings');const request=operation==='get'?store.get('directory'):store.put(value,'directory');let result;request.onsuccess=()=>{result=request.result;};tx.oncomplete=()=>{db.close();resolve(result);};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error);};};
  });
}
export function browserDirectory(handle) {
  const permission=async()=>{if(handle.queryPermission&&await handle.queryPermission({mode:'readwrite'})!=='granted')throw Object.assign(Error(),{name:'NotAllowedError'});};
  const check=name=>{if(!DIRECTORY_FILE.test(name))throw Error('invalid filename');};
  return {label:handle.name,handle,
    async authorize(){if(handle.requestPermission&&await handle.requestPermission({mode:'readwrite'})!=='granted')throw Object.assign(Error(),{name:'NotAllowedError'});},
    async list(){await permission();const names=[];for await(const [name,entry] of handle.entries())if(entry.kind==='file'&&DIRECTORY_FILE.test(name))names.push(name);return names;},
    async read(name){check(name);await permission();const file=await (await handle.getFileHandle(name)).getFile();if(file.size>32*1024*1024)throw Error('too large');return file.text();},
    async write(name,text){check(name);await permission();if(!isRollingFile(name))try{await handle.getFileHandle(name);throw Error('file exists');}catch(error){if(error.name!=='NotFoundError')throw error;}const file=await handle.getFileHandle(name,{create:true}),writer=await file.createWritable();try{await writer.write(text);await writer.close();}catch(error){await writer.abort().catch(()=>{});throw error;}},
    async remove(name){check(name);await permission();await handle.removeEntry(name);}
  };
}
export function remoteDirectory(reference,request) {
  const call=(action,payload={})=>request({action,payload:{id:reference.id,...payload}});
  return {...reference,request,...(reference.atomicPromotion?{promote:text=>call('write',{name:CURRENT,text,promote:true})}:{}),authorize:()=>call('list'),list:()=>call('list'),read:name=>call('read',{name}),write:(name,text)=>call('write',{name,text}),remove:name=>call('remove',{name})};
}
export function createLocalDirectoryRequest(fetcher=globalThis.fetch) {
  let cached;
  const session=(refresh=false)=>{
    if(refresh)cached=null;
    return cached??=(async()=>{const response=await fetcher('/api/local-directory/session',{credentials:'same-origin'});if(!response.ok)throw Error('directory unavailable');return response.json();})().catch(error=>{cached=null;throw error;});
  };
  const request=async message=>{
    for(let attempt=0;attempt<2;attempt++) {
      const current=await session(attempt>0);if(!current.available)throw Error('directory unavailable');
      const response=await fetcher('/api/local-directory/'+message.action,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-MindStellar-CSRF':current.csrfToken},body:JSON.stringify(message.payload||{})});
      if(response.status===403&&attempt===0)continue;
      if(response.status===401)throw Object.assign(Error('本机会话已过期，请重新打开知星页面后重试。'),{directoryMessage:true});
      const result=await response.json();if(!response.ok||!result.ok)throw Object.assign(Error('directory operation failed'),{code:result.code});return result.data;
    }
  };
  request.session=session;return request;
}
export function createDirectoryManager() {
  let request=null,available=false;
  return {
    async load(){
      if(globalThis.__mindstellarDirectory?.request)request=message=>globalThis.__mindstellarDirectory.request(message);
      else if(globalThis.location?.protocol==='http:'&&['127.0.0.1','localhost'].includes(location.hostname)) {
        try{const transport=createLocalDirectoryRequest();if((await transport.session()).available)request=transport;}catch{}
      }
      if(request){available=true;const active=await request({action:'status',payload:{}});return active?.id?remoteDirectory(active,request):null;}
      available=typeof globalThis.showDirectoryPicker==='function';
      if(!available)return null;
      const saved=await handleStore('get');return saved?browserDirectory(saved):null;
    },
    available:()=>available,
    async pick(){
      if(request){const selected=await request({action:'choose',payload:{}});return selected?.id?remoteDirectory(selected,request):null;}
      if(typeof globalThis.showDirectoryPicker!=='function')throw Object.assign(Error('当前浏览器不支持目录授权，请使用桌面版、Android 版或支持目录选择的浏览器。'),{directoryMessage:true});
      try{return browserDirectory(await showDirectoryPicker({id:'mindstellar-data',mode:'readwrite'}));}catch(error){if(error.name==='AbortError')return null;throw directoryError(error);}
    },
    async persist(adapter){if(adapter.request)await adapter.request({action:'use',payload:{id:adapter.id}});else await handleStore('put',adapter.handle);}
  };
}
