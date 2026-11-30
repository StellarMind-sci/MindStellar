// Remember which local packages this account manages so a remote removal can be
// applied after a restart without uninstalling unrelated device-only packages.
export function syncOfficialPlugins({library,catalog,lifecycle,setting,storage,currentOwner,hasPackage=async()=>true,onError}){
 const managedKey=(owner,id)=>'mindstellar.plugins.managed/'+encodeURIComponent(owner)+'/'+id;
 let disposed=false,again=false,running=false;
 const editing=new Map(),controllers=new Map();
 function desired(owner,id){
  const state=library.getSnapshot();
  if(disposed||state.status!=='ready'||state.owner!==owner||currentOwner()!==owner||editing.has(id))return undefined;
  const item=state.items.find(item=>item.id===id);
  return item?.kind==='official'?item.enabled:null;
 }
 async function reconcile(){
  if(running){again=true;return;}
  running=true;
  try{
   do{
    again=false;
    const owner=library.getSnapshot().owner;
    if(!owner)continue;
    for(const {id} of catalog){
     const wanted=desired(owner,id);
     if(wanted===undefined)continue;
     const key=managedKey(owner,id),local=setting(id),installed=local?.status==='installed';
     const controller=new AbortController();
     const guard=()=>desired(owner,id)===wanted&&!controller.signal.aborted;
     controllers.set(id,{controller,guard});
     try{
      if(wanted===null){
       if(!storage.getItem(key))continue;
       if(installed)await lifecycle.uninstall(id,{guard});
       if(guard())storage.removeItem(key);
      }else{
       storage.setItem(key,'1');
       if(!installed||!await hasPackage(id)){
        if(guard())await lifecycle.install(id,{enabled:wanted,signal:controller.signal,guard});
       }
       else if(local.enabled!==wanted)await lifecycle.setEnabled(id,wanted,{guard});
      }
     }catch(error){if(guard()&&error?.name!=='AbortError')onError?.(id,error);}
     finally{controllers.delete(id);}
    }
   }while(again&&!disposed);
  }finally{running=false;}
 }
 function changed(){
  for(const {controller,guard} of controllers.values())if(!guard())controller.abort();
  void reconcile();
 }
 const release=library.subscribe(changed);
 changed();
 return {
  async edit(id,operation){
   const owner=library.getSnapshot().owner,entry=catalog.find(p=>p.id===id);
   if(!entry||!owner||currentOwner()!==owner)return operation();
   editing.set(id,(editing.get(id)||0)+1);
   controllers.get(id)?.controller.abort();
   try{
    const result=await operation();
    if(currentOwner()===owner&&library.getSnapshot().owner===owner){
     const local=setting(id),item=local?.status==='installed'?{id,name:entry.name,kind:'official',enabled:local.enabled===true}:null;
     if(item)storage.setItem(managedKey(owner,id),'1');
     const state=await library.saveOfficial(owner,id,item);
     if(state.status==='error')onError?.(id,Error('更改已保存在本机，联网后将同步插件清单。'));
    }
    return result;
   }finally{
    const count=editing.get(id)-1;
    if(count)editing.set(id,count);else editing.delete(id);
    changed();
   }
  },
  dispose(){disposed=true;release();for(const {controller} of controllers.values())controller.abort();}
 };
}
