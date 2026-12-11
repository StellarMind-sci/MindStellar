import {failure} from './handler.mjs';
export function storageUploadFailure(error){
 // Only explicit terminal rejections prove this request never accepted a write.
 return Object.assign(failure('unavailable'),{uploadTerminated:[400,401,403,413,415,422].includes(Number(error?.statusCode))});
}
export async function verifyMaintenance(token,hash,rpc){
 if(typeof token!=='string'||!token)return false;
 return (await rpc('maintenance.verify',{hash:await hash(token)}))===true;
}
export function createMaintenanceWorker(d){return async()=>{
 const items=await d.rpc('maintenance.list');
 for(const item of items.recover){try{await d.rpc('avatar.recover',{path:item.path});}catch{/* durable retry */}}
 for(const item of items.cleanup){try{await d.remove([item.path]);await d.rpc('cleanup.done',{path:item.path});}catch{/* durable retry */}}
 for(const job of items.jobs){try{await d.runDeletion(job);}catch{/* continue other owners */}}
 return {status:'processed'};
};}
// A durable lease limits duplicate workers; all external operations are idempotent.
export function createDeletionWorker(d){
 return async job=>{
  if(job.status==='completed')return {status:'completed'};
  const lease=await d.rpc('delete.claim',{hash:job.hash});
  if(!lease)return {status:'pending'};
  const key={hash:job.hash,lease:lease.lease_id};
  try{
   await d.rpc('avatar.recover-owner',{uid:lease.uid});
   const state=await d.rpc('delete.inspect',key);
   // Do not erase a late object's committed metadata: it is recovery evidence.
   if(state.pending_upload)return {status:'pending'};
   for(let page=0;page<20;page++){
    const paths=await d.list(lease.uid);
    if(!paths.length)break;
    await d.remove(paths);
    if(page===19)return {status:'pending'};
   }
   // Recheck after cleanup. New uploads cannot be registered on deleting profiles.
   if((await d.rpc('delete.inspect',key)).pending_upload)return {status:'pending'};
   await d.deleteUser(lease.uid);
   return await d.rpc('delete.complete',key);
  }catch{return {status:'pending'};}
  finally{await d.rpc('delete.release',key).catch(()=>{});}
 };
}
