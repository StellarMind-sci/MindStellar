const PREFIX='mindstellar-account-v2';
export const ACCOUNT_INDEX=PREFIX+'-index';
export const ACCOUNT_CURRENT=PREFIX+'-current';
export const ACCOUNT_LAST=PREFIX+'-last';
export const ACCOUNT_DELETION=PREFIX+'-deletion';
export const sessionKey=id=>PREFIX+'-session-'+id;
const queues=new Map();
export async function accountLock(name,work,locks=globalThis.navigator?.locks){
 if(locks)return locks.request(PREFIX+':'+name,{mode:'exclusive'},work);
 // Node tests share a process. Browsers without Web Locks must not mutate shared sessions.
 if(typeof window!=='undefined')throw {code:'storage_unavailable'};
 const previous=queues.get(name)||Promise.resolve();let release;const next=new Promise(r=>release=r);queues.set(name,next);await previous;
 try{return await work();}finally{release();if(queues.get(name)===next)queues.delete(name);}
}
export function createSessionStore(storage,tabStorage){
 const read=()=>{try{const value=JSON.parse(storage.getItem(ACCOUNT_INDEX)||'[]');return Array.isArray(value)?value.filter(x=>typeof x.id==='string').map(x=>({id:x.id,email:String(x.email||''),name:String(x.name||''),needsLogin:!!x.needsLogin,epoch:Number(x.epoch)||0})):[];}catch{throw {code:'storage_unavailable'};}};
 const update=work=>accountLock('index',()=>{const next=work(read());storage.setItem(ACCOUNT_INDEX,JSON.stringify(next));return next;});
 const select=(id,{remember=false}={})=>{const previous=tabStorage.getItem(ACCOUNT_CURRENT);tabStorage.setItem(ACCOUNT_CURRENT,id||'');try{if(remember&&id)storage.setItem(ACCOUNT_LAST,id);}catch(error){if(previous===null)tabStorage.removeItem(ACCOUNT_CURRENT);else tabStorage.setItem(ACCOUNT_CURRENT,previous);throw error;}};
 const forget=id=>{if(storage.getItem(ACCOUNT_LAST)===id)storage.setItem(ACCOUNT_LAST,'');};
 return {read,update,transaction:work=>accountLock('index',()=>work(read(),rows=>storage.setItem(ACCOUNT_INDEX,JSON.stringify(rows)))),current:()=>tabStorage.getItem(ACCOUNT_CURRENT),select,forget,
 clearDefault:()=>storage.setItem(ACCOUNT_LAST,''),
 rememberInitialSelection(id){if(storage.getItem(ACCOUNT_LAST)===null)storage.setItem(ACCOUNT_LAST,id);},
 resume({fallback=true}={}){const current=tabStorage.getItem(ACCOUNT_CURRENT);if(current!==null||!fallback)return current;const rows=read(),last=storage.getItem(ACCOUNT_LAST),id=last===null&&rows.length===1?rows[0].id:last;if(id&&rows.some(row=>row.id===id&&!row.needsLogin)&&storage.getItem(sessionKey(id))){select(id);return id;}select(null);return null;},
 async upsert(profile,needsLogin=false){return update(rows=>{if(!rows.some(x=>x.id===profile.id)&&rows.length>=5)throw {code:'account_limit'};return [...rows.filter(x=>x.id!==profile.id),{id:profile.id,email:profile.email||'',name:profile.display_name??profile.name??'',needsLogin,epoch:rows.find(x=>x.id===profile.id)?.epoch||0}];});},
 invalidate:id=>update(rows=>rows.map(x=>x.id===id?{...x,needsLogin:true}:x)),remove:id=>update(rows=>rows.filter(x=>x.id!==id)),
 clearSession(id){storage.removeItem(sessionKey(id));storage.removeItem(sessionKey(id)+'-code-verifier');storage.removeItem(sessionKey(id)+'-user');forget(id);},
 async migrate(revoke=async()=>false){return accountLock('legacy-migration',async()=>{const key='mindstellar-web-account-session',raw=storage.getItem(key);if(!raw)return null;let old;try{old=JSON.parse(raw);}catch{}
 if(old?.user?.id&&!read().some(row=>row.id===old.user.id))await this.upsert({id:old.user.id,email:old.user.email,name:old.user.user_metadata?.display_name||''},true);
 let revoked=false;try{revoked=await revoke(old);}catch{}
 storage.removeItem(key);storage.removeItem(key+'-code-verifier');return {migrated:true,revoked};});},
 receipt:()=>{try{return JSON.parse(tabStorage.getItem(ACCOUNT_DELETION)||'null');}catch{return null;}},saveReceipt:value=>tabStorage.setItem(ACCOUNT_DELETION,JSON.stringify(value)),clearReceipt:()=>tabStorage.removeItem(ACCOUNT_DELETION)};
}
