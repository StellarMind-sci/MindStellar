// Only portable learning records enter the account service. Device settings,
// timer handles, API configuration and native file handles stay on the device.
const collections=['tasks','sessions','events','sleepRecords','exerciseRecords','keyDates','spHistory','flowLedger'];
const timetableLists=['plans','semesters','courses'];
const values=['goals','streak','sp','skillProgress','dayRecords','weeklyExtensionCount','lastSettledDate'];
const safeKey=key=>key!=='__proto__'&&key!=='constructor'&&key!=='prototype';
const listKey=(value)=>value?.id??value?.sourceId;
function indexList(target,path,list){
 if(!Array.isArray(list))return;
 // Old entries missing a stable ID are kept as one versioned list.
 const legacy=list.filter(item=>listKey(item)==null);
 if(legacy.length)target.set(path+'/@legacy',legacy);
 for(const row of list){
  const id=listKey(row);
  if(id!=null)target.set(path+'/i'+encodeURIComponent(String(id)),row);
 }
}
export function studyProjection(state){
 const rows=new Map();
 for(const key of collections)indexList(rows,key,state[key]);
 for(const key of timetableLists)indexList(rows,'timetable.'+key,state.timetable?.[key]);
 for(const key of values)if(state[key]!==undefined)rows.set(key,state[key]);
 for(const key of ['selectedSemesterId','activePlanId','selectedPlanId'])if(state.timetable?.[key]!=null)rows.set('timetable.'+key,state.timetable[key]);
 return rows;
}
export function applyStudyRow(state,{key,value}){
 const [path,member]=key.split('/');
 if(!path||!safeKey(path))return;
 const isTimetable=path.startsWith('timetable.'),name=isTimetable?path.slice(10):path;
 if(isTimetable&&!state.timetable)state.timetable={};
 const dest=isTimetable?state.timetable:state;
 if(member===undefined){
  if(values.includes(path)||isTimetable&&['selectedSemesterId','activePlanId','selectedPlanId'].includes(name)){
   if(value===null)delete dest[name];else dest[name]=value;
  }
  return;
 }
 if(!(isTimetable?timetableLists:collections).includes(name))return;
 const list=Array.isArray(dest[name])?dest[name]:[];
 if(member==='@legacy'){dest[name]=[...list.filter(item=>listKey(item)!=null),...(Array.isArray(value)?value:[])];return;}
 if(!member.startsWith('i'))return;
 const id=decodeURIComponent(member.slice(1)),at=list.findIndex(item=>String(listKey(item))===id);
 if(value===null){if(at>=0)list.splice(at,1);}
 else if(value&&String(listKey(value))===id){if(at>=0)list[at]=value;else list.push(value);}
 dest[name]=list;
}
export function changesBetween(before,after){
 const result=[];
 for(const key of new Set([...before.keys(),...after.keys()])){
  const value=after.get(key)??null;
  if(JSON.stringify(before.get(key)??null)!==JSON.stringify(value))result.push({key,value});
 }
 return result;
}
export function nextStamp(previous=''){
 return String(Math.max(Date.now(),(Number(previous.slice(0,13))||0)+1)).padStart(13,'0')+'-'+crypto.randomUUID();
}
// Limit UTF-8 request sizes as well as row counts when transferring file parts.
export function recordBatches(rows){
 const batches=[];let batch=[],size=0;
 for(const row of rows){
  const bytes=new TextEncoder().encode(JSON.stringify(row)).length;
  if(batch.length&&(batch.length>=100||size+bytes>1024*1024)){batches.push(batch);batch=[];size=0;}
  batch.push(row);size+=bytes;
 }
 if(batch.length)batches.push(batch);return batches;
}
export async function exchangeStudyRecords(client,owner,entries,checkOwner,seen={}){
 checkOwner();
 for(const batch of recordBatches(entries)){
  checkOwner();const {error}=await client.rpc('merge_study_records',{entries:batch});if(error)throw error;
 }
 const result=[];
 for(let offset=0;;offset+=100){
  checkOwner();
  const table=()=>client.from('study_sync_records').select('record_key,stamp,payload').eq('owner_id',owner);
  const {data,error}=await client.from('study_sync_records').select('record_key,stamp').eq('owner_id',owner).order('record_key').range(offset,offset+99);
  if(error)throw error;
  const missing=data.filter(row=>seen[row.record_key]!==row.stamp).map(row=>row.record_key);
  for(let i=0;i<missing.length;i+=8){
   checkOwner();const keys=missing.slice(i,i+8);
   const response=await table().in('record_key',keys);
   if(response.error)throw response.error;
   for(const row of response.data)if(keys.includes(row.record_key))result.push({key:row.record_key,stamp:row.stamp,value:row.payload});
  }
  if(data.length<100)break;
 }
 checkOwner();return result;
}
