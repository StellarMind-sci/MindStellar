const normalize=value=>String(value??'').normalize('NFKC').toLocaleLowerCase().trim();
const yieldFrame=()=>new Promise(resolve=>setTimeout(resolve,0));
const aborted=signal=>signal?.aborted;
export function matchSearchRecord(record,query){
 const term=normalize(query),title=record._searchTitle??normalize(record.title),text=record._searchText??normalize(record.text),tokens=term.split(/\s+/).filter(Boolean);
 if(!term||!tokens.every(token=>(title+' '+text).includes(token)))return null;
 const rank=title===term?0:title.includes(term)?1:2,original=String(record.text||record.title||''),position=Math.max(0,normalize(original).indexOf(tokens.find(token=>normalize(original).includes(token))||term)),start=Math.max(0,position-45);
 return {rank,excerpt:(start?'…':'')+original.slice(start,start+170)+(original.length>start+170?'…':'')};
}
export function createGlobalSearchIndex({providers=[],onUpdate=()=>{},chunkSize=150}={}){
 let records=new Map(),sources=[],controller,generation=0,queryGeneration=0,disposed=false,building=false,reused=0;
 const status=()=>({count:records.size,building,reused,sources:sources.map(s=>({...s}))});
 const publish=()=>{try{onUpdate(status());}catch{}};
 const cancel=()=>{controller?.abort();generation++;queryGeneration++;building=false;};
 async function rebuild(){
  cancel();if(disposed)return status();const ticket=generation;controller=new AbortController();const signal=controller.signal,previous=records;records=new Map(previous);building=true;reused=0;
  for(const [key,row]of records){const p=providers.find(p=>p.id===row.providerId);if(!p||(p.enabled&&!p.enabled()))records.delete(key);}
  sources=providers.map(p=>({id:p.id,label:p.label||p.id,status:'pending',count:0}));publish();
  for(let i=0;i<providers.length;i++){
   if(aborted(signal)||ticket!==generation)break;const provider=providers[i],source=sources[i];
   if(provider.enabled&&!provider.enabled()){source.status='disabled';publish();continue;}
   source.status='indexing';publish();const seen=new Set();
   try{
    const value=await provider.list({signal,onProgress:progress=>{if(ticket===generation){source.progress=progress;publish();}}});
    const batches=value?.[Symbol.asyncIterator]?value:(async function*(){const rows=Array.isArray(value)?value:[];for(let at=0;at<rows.length;at+=chunkSize)yield rows.slice(at,at+chunkSize);})();
    for await(const batch of batches){
     if(aborted(signal)||ticket!==generation)break;
     if(provider.enabled&&!provider.enabled()){for(const [key,row]of records)if(row.providerId===provider.id)records.delete(key);source.status='disabled';break;}
     for(const row of Array.isArray(batch)?batch:[batch])if(row&&row.id!=null&&row.kind){const key=row.kind+':'+row.id,prior=previous.get(key),same=prior&&prior.providerId===provider.id&&prior.title===row.title&&prior.text===row.text;const record={...row,id:String(row.id),providerId:provider.id,group:row.group||provider.label||provider.id,_searchTitle:same?prior._searchTitle:normalize(row.title),_searchText:same?prior._searchText:normalize(row.text)};if(same)reused++;seen.add(key);records.set(key,record);}
     source.count=[...records.values()].filter(row=>row.providerId===provider.id).length;publish();await yieldFrame();
    }
    if(ticket===generation&&source.status!=='disabled'){
     for(const [key,row]of records)if(row.providerId===provider.id&&!seen.has(key))records.delete(key);
     source.count=seen.size;source.status='ready';
    }
   }catch(error){if(ticket===generation&&!aborted(signal)){for(const [key,row]of records)if(row.providerId===provider.id)records.delete(key);source.count=0;source.status='error';source.error='暂时无法读取，请刷新重试';}}
   if(ticket===generation)publish();
  }
  if(ticket===generation){building=false;publish();}return status();
 }
 async function query(value,{kind='all',signal}={}){
  const ticket=++queryGeneration,result=[];let count=0;
  for(const record of records.values()){
   if(disposed||aborted(signal)||ticket!==queryGeneration)return {results:[],cancelled:true,...status()};
   const provider=providers.find(p=>p.id===record.providerId);if(provider?.enabled&&!provider.enabled())continue;
   if(kind==='all'||record.kind===kind||record.group===kind){const match=matchSearchRecord(record,value);if(match)result.push({...record,...match});}
   if(++count%chunkSize===0)await yieldFrame();
  }
  result.sort((a,b)=>a.rank-b.rank||(Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0)||a.title.localeCompare(b.title));
  return {results:result,cancelled:false,...status()};
 }
 function invalidate(){for(const [key,row]of records){const provider=providers.find(p=>p.id===row.providerId);if(provider?.enabled&&!provider.enabled())records.delete(key);}publish();}
 return {rebuild,query,cancel,status,invalidate,dispose(){cancel();disposed=true;records.clear();}};
}
export function createSearchHistory({storage=globalThis.localStorage,key='mindstellar.global-search.history.v1'}={}){
 let data={enabled:true,queries:[]};try{const saved=JSON.parse(storage?.getItem(key)||'null');if(saved&&typeof saved==='object')data={enabled:saved.enabled!==false,queries:Array.isArray(saved.queries)?[...new Set(saved.queries.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.slice(0,300)))].slice(0,10):[]};}catch{}
 const save=()=>{try{storage?.setItem(key,JSON.stringify(data));}catch{}};
 return {enabled:()=>data.enabled,list:()=>[...data.queries],commit(value){const query=String(value||'').trim().slice(0,300);if(!query||!data.enabled)return;data.queries=[query,...data.queries.filter(q=>q!==query)].slice(0,10);save();},remove(value){data.queries=data.queries.filter(q=>q!==value);save();},clear(){data.queries=[];save();},setEnabled(value){data.enabled=!!value;if(!value)data.queries=[];save();}};
}
