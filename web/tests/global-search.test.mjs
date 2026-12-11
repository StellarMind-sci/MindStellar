import test from 'node:test';
import assert from 'node:assert/strict';
import {createGlobalSearchIndex,createSearchHistory,matchSearchRecord} from '../modules/global-search.mjs';

test('title exact, partial, then fulltext and recent update rank; excerpts include hit',async()=>{
 const index=createGlobalSearchIndex({providers:[{id:'tasks',list:()=>[
 {kind:'task',id:'body',title:'Other',text:'Before quantum after',updatedAt:'2026-11-08'},
 {kind:'task',id:'partial',title:'quantum study',updatedAt:'2026-11-08'},
 {kind:'task',id:'exact-old',title:'quantum',updatedAt:'2025-01-01'},
 {kind:'task',id:'exact-new',title:'QUANTUM',updatedAt:'2026-01-01'}]}]});
 await index.rebuild(); const result=await index.query('quantum');
 assert.deepEqual(result.results.map(x=>x.id),['exact-new','exact-old','partial','body']);
 assert.match(result.results[3].excerpt,/quantum/);
});
test('provider failures and disabled sources are visible, old results purged on rebuild',async()=>{
 let enabled=true; const index=createGlobalSearchIndex({providers:[{id:'private',enabled:()=>enabled,list:()=>[{kind:'message',id:'a',title:'private'}]},{id:'broken',list:()=>{throw Error('read failed');}}]});
 await index.rebuild();assert.equal((await index.query('private')).results.length,1);
 assert.equal(index.status().sources.find(x=>x.id==='broken').status,'error');enabled=false;await index.rebuild();
 assert.equal((await index.query('private')).results.length,0);
});
test('incremental chunks publish progress and can be searched before completion',async()=>{
 let release;const pause=new Promise(r=>release=r),updates=[];
 const index=createGlobalSearchIndex({providers:[{id:'a',async *list(){yield [{kind:'task',id:'1',title:'alpha'}];await pause;yield [{kind:'task',id:'2',title:'alpha'}];}}],onUpdate:s=>updates.push(s.count)});
 const building=index.rebuild();await new Promise(r=>setTimeout(r,15));assert.equal((await index.query('alpha')).results.length,1);release();await building;assert.equal((await index.query('alpha')).results.length,2);assert.ok(updates.includes(1));
});
test('cancelled rebuild cannot publish stale provider batches',async()=>{
 let release;const pause=new Promise(r=>release=r);let first=true;
 const index=createGlobalSearchIndex({providers:[{id:'a',async list(){if(first){first=false;await pause;return [{kind:'task',id:'old',title:'old'}];}return [{kind:'task',id:'new',title:'new'}];}}]});
 const old=index.rebuild();await index.rebuild();release();await old;
 assert.equal((await index.query('old')).results.length,0);assert.equal((await index.query('new')).results.length,1);
});
test('fulltext matches literal hostile input and all tokens, without markup interpretation',()=>{
 const hit=matchSearchRecord({title:'<script>x</script>',text:'alpha beta'},'<script>');assert.equal(hit.rank,1);
 assert.equal(matchSearchRecord({title:'alpha',text:'beta'},'alpha beta').rank,2);
 assert.equal(matchSearchRecord({title:'alpha',text:'beta'},'missing'),null);
});
test('history records committed queries only, deduplicates, caps ten, delete clear disable persisted',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
 const history=createSearchHistory({storage});assert.deepEqual(history.list(),[]);
 for(let i=0;i<12;i++)history.commit('q'+i);history.commit('q8');assert.equal(history.list().length,10);assert.equal(history.list()[0],'q8');
 history.remove('q8');assert.equal(history.list().includes('q8'),false);history.clear();assert.deepEqual(history.list(),[]);
 history.setEnabled(false);history.commit('secret');assert.deepEqual(history.list(),[]);assert.equal(createSearchHistory({storage}).enabled(),false);
});
test('incremental refresh reuses unchanged text and removes deleted records',async()=>{
 let rows=[{kind:'task',id:'a',title:'alpha',text:'body'},{kind:'task',id:'b',title:'beta'}];
 const index=createGlobalSearchIndex({providers:[{id:'a',list:()=>rows}]});await index.rebuild();
 rows=[rows[0],{kind:'task',id:'c',title:'changed'}];await index.rebuild();
 assert.equal((await index.query('beta')).results.length,0);assert.equal(index.status().reused,1);assert.equal((await index.query('changed')).results.length,1);
});
test('newer queries cancel stale scans and authorization invalidation purges records',async()=>{
 let enabled=true;const index=createGlobalSearchIndex({chunkSize:10,providers:[{id:'a',enabled:()=>enabled,list:()=>Array.from({length:80},(_,i)=>({kind:'message',id:String(i),title:'alpha'}))}]});await index.rebuild();
 const old=index.query('alpha'),latest=index.query('no match');assert.equal((await old).cancelled,true);assert.equal((await latest).results.length,0);
 enabled=false;index.invalidate();assert.equal(index.status().count,0);
});

test('background refresh keeps prior results usable until their provider snapshot is ready',async()=>{
 let release,refreshing=false;const gate=new Promise(r=>release=r);
 const index=createGlobalSearchIndex({providers:[{id:'docs',async list(){if(refreshing){await gate;return [];}return [{kind:'knowledge-document',id:'doc',title:'needle'}];}}]});
 await index.rebuild();refreshing=true;const rebuild=index.rebuild();
 assert.equal((await index.query('needle')).results.length,1);
 release();await rebuild;assert.equal((await index.query('needle')).results.length,0);
});
