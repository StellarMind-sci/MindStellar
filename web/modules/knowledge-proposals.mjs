import {scopedKnowledgeKey} from './knowledge-account.mjs';
import {getRecord,withDocumentLock} from './knowledge-workspace-store.mjs';
const clone=value=>structuredClone(value);
export const proposalSnapshot=d=>({text:d.text||'',name:d.name,formatting:clone(d.formatting||{}),paragraphFormats:clone(d.paragraphFormats||[])});
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
export const proposalMatches=(doc,snapshot)=>JSON.stringify(canonical(proposalSnapshot(doc)))===JSON.stringify(canonical(snapshot));
let database;
function open(){return database??=new Promise((resolve,reject)=>{const r=indexedDB.open(scopedKnowledgeKey('mindstellar-knowledge-proposals-v1'),1);r.onupgradeneeded=()=>r.result.createObjectStore('proposals',{keyPath:'id'});r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();database=null;};resolve(r.result);};r.onerror=()=>{database=null;reject(r.error);};});}
const persistentStore={async list(){const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('proposals').objectStore('proposals').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});},async get(id){const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('proposals').objectStore('proposals').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});},async put(p,guard=()=>{}){const db=await open();guard();return new Promise((resolve,reject)=>{const tx=db.transaction('proposals','readwrite');tx.objectStore('proposals').put(p);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}};
function notify(docId){try{globalThis.localStorage?.setItem(scopedKnowledgeKey('knowledge-proposals-changed'),JSON.stringify({docId,nonce:Math.random()}));globalThis.dispatchEvent?.(new CustomEvent('knowledge-proposals-changed',{detail:{docId}}));}catch{}}
export function createProposalRepository({store=persistentStore,getDocument=id=>getRecord('documents',id)}={}){
 async function create({doc,before=proposalSnapshot(doc),after,kind='update'},{guard=()=>{}}={}){guard();const p={id:crypto.randomUUID(),docId:doc.id,name:doc.name,baseRevision:doc.revision||0,before:clone(before),after:clone(after),kind,status:'pending',createdAt:new Date().toISOString()};await store.put(p,guard);notify(p.docId);return {id:doc.id,name:doc.name,proposalId:p.id,status:'awaiting_review',revision:p.baseRevision,changed:false,originalFileSaved:false,view:{type:'knowledge-proposal',docId:doc.id,proposalId:p.id}};}
 const get=async id=>clone(await store.get(id));
 const list=async docId=>(await store.list()).filter(p=>!docId||p.docId===docId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(clone);
 async function pending(id){const p=await get(id);if(!p||p.status!=='pending')throw Error('此建议已经处理，请查看其他建议。');return p;}
 async function apply(id,onApply){return withDocumentLock('proposal:'+id,async()=>{const p=await pending(id),doc=await getDocument(p.docId);if(!doc||doc.deleted||!proposalMatches(doc,p.before))throw Error('文件内容已变化，请让 AI 重新生成建议。');if(typeof onApply!=='function')throw Error('请先打开文件再应用建议。');const accepted=await onApply(clone(p));if(accepted===false)throw Error('建议未应用，当前草稿保持不变。');await store.put({...p,status:'applied',resolvedAt:new Date().toISOString()});notify(p.docId);return {...p,status:'applied'};});}
 async function reject(id){return withDocumentLock('proposal:'+id,async()=>{const p=await pending(id);await store.put({...p,status:'rejected',resolvedAt:new Date().toISOString()});notify(p.docId);return {...p,status:'rejected'};});}
 return {create,get,list,apply,reject};
}
export const knowledgeProposals=createProposalRepository();
export const listKnowledgeProposals=docId=>knowledgeProposals.list(docId);
export const applyKnowledgeProposal=(id,onApply)=>knowledgeProposals.apply(id,onApply);
export const rejectKnowledgeProposal=id=>knowledgeProposals.reject(id);
