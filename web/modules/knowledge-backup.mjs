export const BACKUP_MAX_BYTES=100*1024*1024;
const stores=['documents','media','evidence','turns'];
const invalid=()=>Error('备份内容不完整或已损坏，请重新导出后再试。');
const limit=()=>Error('备份超过 100 MiB 或 10000 条记录，请减少资料后重试。');
const string=(v,max=2000000)=>{if(typeof v!=='string'||v.length>max)throw invalid();return v;};
const id=v=>{if(!string(v,200))throw invalid();return v;};
const number=(v,fallback=0)=>Number.isFinite(v)&&v>=0?v:fallback;
function pick(value,fields){const out={};for(const key of fields)if(value[key]!==undefined)out[key]=portable(key,value[key]);return out;}
const styleFields=['fontFamily','fontSize','align','lineHeight','bold','italic','quote'];
function portable(key,value){
 const array=(fields)=>{if(!Array.isArray(value)||value.length>10000)throw invalid();return value.map(v=>{if(!v||typeof v!=='object')throw invalid();return pick(v,fields);});};
 if(key==='annotations')return array(['id','quote','comment','page','author','createdAt']);
 if(key==='paragraphFormats')return array(styleFields);
 if(key==='history')return array(['text','name','at']).slice(-5);
 if(key==='sources')return array(['docId','name','text','page','location','revision','version','createdAt','explicit']);
 if(key==='actions')return array(['tool','status','error','result']);
 if(key==='formatting')return pick(value||{},styleFields);
 if(key==='usage')return pick(value||{},['inputTokens','outputTokens','totalTokens']);
 if(key==='result')return pick(value||{},['id','name','revision','changed','deleted','restored','annotationCount','originalFileSaved','status']);
 return value;
}
const docFields=['id','name','type','group','text','page','dirty','hasLocalEdits','saved','version','modified','size','file','revision','updatedAt','deleted','deletedAt','sourceUrl','annotations','formatting','paragraphFormats','history'];
const evidenceFields=['id','docId','name','text','location','page','version','createdAt','sources'];
const turnFields=['id','docId','evidenceId','question','answer','status','createdAt','completedAt','error','actions','usage'];
async function hash(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
async function encodeFile(file){
 if(!(file instanceof Blob))throw invalid();if(file.size>BACKUP_MAX_BYTES)throw limit();
 const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
 return {name:file.name||'file',type:file.type,lastModified:number(file.lastModified),size:bytes.length,sha256:await hash(bytes),data:btoa(binary)};
}
async function decodeFile(record){
 if(!record||typeof record!=='object')throw invalid();
 const data=string(record.data,BACKUP_MAX_BYTES),padding=data.endsWith('==')?2:data.endsWith('=')?1:0;
 // Character-class scanning avoids regex recursion proportional to media size.
 if(data.length%4!==0||/[^A-Za-z0-9+/]/.test(data.slice(0,data.length-padding)))throw invalid();
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));if(bytes.length!==record.size||await hash(bytes)!==record.sha256)throw invalid();
 return new File([bytes],string(record.name,1000),{type:string(record.type,200),lastModified:number(record.lastModified)});
}
function validate(records){
 if(!records||typeof records!=='object')throw invalid();let count=0;const maps={};
 for(const name of stores){if(!Array.isArray(records[name]))throw invalid();count+=records[name].length;if(count>10000)throw limit();maps[name]=new Map();for(const row of records[name]){if(!row||typeof row!=='object'||maps[name].has(id(row.id)))throw invalid();maps[name].set(row.id,row);}}
 for(const d of records.documents){string(d.name,1000);string(d.group,1000);if(!['note','pdf','image','audio','video','office','epub'].includes(d.type))throw invalid();if(d.type==='note'){string(d.text);for(const match of d.text.matchAll(/\{\{media:([^}]+)\}\}/g))if(!maps.media.has(match[1]))throw invalid();}else if(!d.file)throw invalid();}
 for(const m of records.media){string(m.name,1000);if(!['image','audio','video'].includes(m.kind)||!m.file)throw invalid();}
 for(const e of records.evidence){if(!maps.documents.has(e.docId))throw invalid();for(const key of ['text','name','location','version','createdAt'])string(e[key]);}
 for(const t of records.turns){if(!maps.documents.has(t.docId)||maps.evidence.get(t.evidenceId)?.docId!==t.docId)throw invalid();for(const key of ['question','answer','createdAt'])string(t[key]);if(!['pending','complete','cancelled','failed'].includes(t.status))throw invalid();if(t.error!==undefined)string(t.error);if(t.completedAt!==undefined)string(t.completedAt);}
 return records;
}
export async function createKnowledgeBackup(snapshot){
 validate(snapshot);let rawSize=0;for(const name of ['documents','media'])for(const row of snapshot[name])if(row.file){rawSize+=row.file.size;if(rawSize>BACKUP_MAX_BYTES*.74)throw limit();}
 const archive={format:'mindstellar-knowledge-backup',version:1,createdAt:new Date().toISOString(),documents:[],media:[],evidence:snapshot.evidence.map(e=>pick(e,evidenceFields)),turns:snapshot.turns.map(t=>pick(t,turnFields))};
 for(const d of snapshot.documents){const row=pick(d,docFields);if(d.file)row.file=await encodeFile(d.file);archive.documents.push(row);}
 for(const m of snapshot.media)archive.media.push({...pick(m,['id','kind','name']),file:await encodeFile(m.file)});
 const result=new Blob([JSON.stringify(archive)],{type:'application/json'});if(result.size>BACKUP_MAX_BYTES)throw limit();return result;
}
export async function readKnowledgeBackup(file){
 if(!file||file.size>BACKUP_MAX_BYTES)throw limit();let archive;
 try{archive=JSON.parse(await file.text());}catch{throw invalid();}
 if(archive?.format!=='mindstellar-knowledge-backup'||archive.version!==1)throw Error('这不是受支持的知识库备份，请选择本工作区导出的 .json 文件。');
 validate(archive);const result={documents:[],media:[],evidence:archive.evidence.map(e=>pick(e,evidenceFields)),turns:archive.turns.map(t=>pick(t,turnFields))};
 for(const d of archive.documents){const row=pick(d,docFields);if(d.file)row.file=await decodeFile(d.file);for(const key of ['dirty','hasLocalEdits','saved'])row[key]=row[key]===true;row.page=Math.max(1,Math.floor(number(row.page,1)));row.version=typeof row.version==='string'?row.version:'';row.modified=number(row.modified);row.size=number(row.size);result.documents.push(row);}
 for(const m of archive.media)result.media.push({...pick(m,['id','kind','name']),file:await decodeFile(m.file)});
 return result;
}
export function prepareKnowledgeRestore(archive){
 validate(archive);const ids=Object.fromEntries(stores.map(name=>[name,new Map(archive[name].map(row=>[row.id,crypto.randomUUID()]))]));
 const remapText=text=>text?.replace(/\{\{media:([^}]+)\}\}/g,(_,id)=>'{{media:'+(ids.media.get(id)||id)+'}}');
 return {
  documents:archive.documents.map(d=>({...pick(d,docFields),id:ids.documents.get(d.id),group:'恢复的资料',...(d.history?{history:d.history.map(h=>({...pick(h,['text','name','at']),text:remapText(h.text)}))}:{}),text:d.type==='note'?d.text.replace(/\{\{media:([^}]+)\}\}/g,(_,id)=>'{{media:'+ids.media.get(id)+'}}'):undefined})),
  media:archive.media.map(m=>({...pick(m,['kind','name','file']),id:ids.media.get(m.id)})),
  evidence:archive.evidence.map(e=>({...pick(e,evidenceFields),id:ids.evidence.get(e.id),docId:ids.documents.get(e.docId),...(e.sources?{sources:portable('sources',e.sources).map(s=>({...s,docId:ids.documents.get(s.docId)||s.docId}))}:{})})),
  turns:archive.turns.map(t=>({...pick(t,turnFields),id:ids.turns.get(t.id),docId:ids.documents.get(t.docId),evidenceId:ids.evidence.get(t.evidenceId),...(t.actions?{actions:portable('actions',t.actions).map(a=>({...a,...(a.result?{result:{...a.result,...(a.result.id?{id:ids.documents.get(a.result.id)||a.result.id}:{})}}:{})}))}:{}),...(t.status==='pending'?{status:'failed',error:'备份时回复尚未完成，已中断；请重新提问。'}:{})}))
 };
}
