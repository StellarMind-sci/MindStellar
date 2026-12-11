export function createFontStore(indexedDB){
 let connection;
 async function db(){if(!connection)connection=new Promise((resolve,reject)=>{const r=indexedDB.open('mindstellar-appearance-fonts',1);r.onupgradeneeded=()=>r.result.createObjectStore('fonts',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});return connection;}
 async function run(mode,action){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('fonts',mode);let result;const r=action(tx.objectStore('fonts'));r.onsuccess=()=>result=r.result;tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('字体存储失败'));});}
 return {put:font=>run('readwrite',s=>s.put(font)),get:id=>run('readonly',s=>s.get(id)),remove:id=>run('readwrite',s=>s.delete(id))};
}
