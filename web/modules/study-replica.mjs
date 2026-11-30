let database;
function open(){
 if(!database)database=new Promise((resolve,reject)=>{
  const req=indexedDB.open('mindstellar-study-replica',1);
  req.onupgradeneeded=()=>{
   const rows=req.result.createObjectStore('rows',{keyPath:['owner','key']});
   rows.createIndex('owner','owner');req.result.createObjectStore('identity');
  };
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>{database=null;reject(req.error);};
 });
 return database;
}
// Identity and records are checked inside the same transaction in the extension.
// Public callers can only read and update the currently selected account.
export async function replica(method,params={},enforceOwner=false){
 const db=await open();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['rows','identity'],method==='identity'?'readonly':'readwrite');
  const identity=tx.objectStore('identity'),rows=tx.objectStore('rows');
  let result,problem;
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(problem||tx.error||Error('本地账号已切换。'));
  const read=identity.get('current');
  read.onsuccess=()=>{
   try{
    const user=read.result??null;
    if(method==='identity'){result=user;return;}
    if(method==='select'){identity.put(params.user??null,'current');result=true;return;}
    if(method!=='merge'||!params.owner||enforceOwner&&params.owner!==user?.id)throw Error('请先切换到同一账号。');
    const req=rows.index('owner').getAll(params.owner);
    req.onsuccess=()=>{
     const all=new Map(req.result.map(({owner,...row})=>[row.key,row]));
     for(const row of params.entries||[]){
      if(typeof row?.key!=='string'||row.key.length>350||!/^\d{13}-[a-f0-9-]{36}$/.test(row.stamp))continue;
      if((all.get(row.key)?.stamp||'')>=row.stamp)continue;
      const record={key:row.key,stamp:row.stamp,value:row.value??null};
      all.set(row.key,record);rows.put({owner:params.owner,...record});
     }
     // Browser messages carry only missing records. Bound each reply; the
     // next poll has the delivered stamps and continues where this one ended.
     if(enforceOwner){
      result=[];let bytes=0;
      for(const row of all.values()){
       if(params.seen?.[row.key]===row.stamp)continue;
       const size=JSON.stringify(row).length;
       if(result.length&&bytes+size>1024*1024)break;
       result.push(row);bytes+=size;
      }
     }else result=[...all.values()];
    };
   }catch(error){problem=error;tx.abort();}
  };
 });
}
