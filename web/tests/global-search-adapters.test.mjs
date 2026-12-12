import test from 'node:test';import assert from 'node:assert/strict';
import {createGlobalSearchProviders,locateGlobalSearchResult} from '../modules/global-search-adapters.mjs';
const state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true},'knowledge-base':{status:'installed',enabled:true},'skill-tree':{status:'installed',enabled:true}}},tasks:[{id:'t',title:'Real task',description:'details'}],sessions:[{id:'l',startAt:'2026-11-08T09:00:00',taskId:'t',log:'Real log'}],timetable:{plans:[{id:'p',name:'Real plan',cards:[{id:'c',title:'Real card',description:'card notes'}]}]},dayRecords:{'2026-11-08':{aiScoreNote:'Real report'}},aiAdvisor:{conversations:[{id:'chat',title:'Real chat'}],messages:[{id:'m',conversationId:'chat',text:'Real message',attachments:[{name:'notes.txt',text:'attachment content'}]}],annotations:[]},skillTree:{nodes:[{id:'n',title:'Real node',notes:'node text'}]}};
async function rows(providers){const all=[];for(const p of providers){if(p.enabled&&!p.enabled())continue;const values=await p.list({});if(values?.[Symbol.asyncIterator])for await(const batch of values)all.push(...batch);else all.push(...values);}return all;}
test('real host state, local knowledge pages, attachments, skill nodes indexed with stable refs',async()=>{
 const values=await rows(createGlobalSearchProviders({getState:()=>state},{knowledgeRecords:async()=>[{id:'doc',name:'Real document',type:'note',text:'Real document body'}],extractPages:async d=>[{page:1,text:d.text}]}));
 for(const kind of ['task','log','plan','time-card','report','conversation','message','knowledge-document','skill-node','plugin','function','setting'])assert.ok(values.some(r=>r.kind===kind),kind);
 assert.match(values.find(r=>r.kind==='message').text,/attachment content/);assert.match(values.find(r=>r.kind==='knowledge-document').text,/Real document body/);
});
test('disabled/locally denied plugins never read business sources; management still searchable',async()=>{
 const s=structuredClone(state);for(const p of Object.values(s.settings.plugins))p.enabled=false;let reads=0;
 const values=await rows(createGlobalSearchProviders({getState:()=>s},{knowledgeRecords:()=>{reads++;return[];}}));assert.equal(reads,0);assert.ok(values.some(r=>r.kind==='plugin'));assert.ok(!values.some(r=>['conversation','message','knowledge-document','skill-node'].includes(r.kind)));
});
test('destination revalidated before navigation including deleted and disabled targets',async()=>{
 const s=structuredClone(state),calls=[];const api={getState:()=>s,workspace:{revealTask:id=>{calls.push(id);return true;}}};
 assert.equal(await locateGlobalSearchResult(api,{kind:'task',id:'t'}),true);s.tasks=[];
 await assert.rejects(()=>locateGlobalSearchResult(api,{kind:'task',id:'t'}),/不存在|删除/);assert.deepEqual(calls,['t']);
 s.settings.plugins['ai-advisor'].enabled=false;await assert.rejects(()=>locateGlobalSearchResult(api,{kind:'message',id:'m',parentId:'chat',pluginId:'ai-advisor'}),/停用|启用/);
});
test('no exact destination API means explicit failure and no homepage fallback',async()=>{
 const calls=[];await assert.rejects(()=>locateGlobalSearchResult({getState:()=>state,workspace:{navigate:p=>calls.push(p)}},{kind:'task',id:'t'}),/定位|就绪/);assert.deepEqual(calls,[]);
});
test('time card note and participant fields and local access revocation are respected',async()=>{
 const s=structuredClone(state);Object.assign(s.timetable.plans[0].cards[0],{note:'hidden card note',participants:'study group',className:'class three'});
 s.settings.plugins['knowledge-base'].localAccess=false;let reads=0;
 const values=await rows(createGlobalSearchProviders({getState:()=>s},{knowledgeRecords:()=>{reads++;return [];}}));
 assert.match(values.find(r=>r.kind==='time-card').text,/hidden card note/);assert.match(values.find(r=>r.kind==='time-card').text,/study group/);assert.equal(reads,0);
});
test('unreadable local document advertises title-only coverage on every cached rebuild',async()=>{
 const progress=[],providers=createGlobalSearchProviders({getState:()=>state},{knowledgeRecords:async()=>[{id:'offline',name:'Offline.pdf',type:'pdf',revision:1}],extractPages:async()=>{throw Error('file absent');}}),provider=providers.find(p=>p.id==='knowledge-document');
 for(let i=0;i<2;i++){const result=[];for await(const batch of provider.list({onProgress:p=>progress.push(p)}))result.push(...batch);assert.match(result[0].indexWarning,/仅文件名/);}
 assert.equal(progress.at(-1).unavailable,1);
});
test('workspace destination methods keep host receiver',async()=>{
 const workspace={navigate:()=>true,revealTask(){return this.navigate();}};
 assert.equal(await locateGlobalSearchResult({getState:()=>state,workspace},{kind:'task',id:'t'}),true);
});

test('archived skill trees and topics hide their nodes from search and reject stale destinations',async()=>{
 const s=structuredClone(state);s.skillTree={trees:[{id:'live'},{id:'old',archived:true}],domains:[{id:'hidden',archived:true}],nodes:[{id:'visible',title:'Visible',treeId:'live'},{id:'old-node',title:'Archived tree node',treeId:'old'},{id:'hidden-node',title:'Archived topic node',treeId:'live',domainId:'hidden'}]};
 const values=await rows(createGlobalSearchProviders({getState:()=>s},{knowledgeRecords:async()=>[]}));assert.deepEqual(values.filter(r=>r.kind==='skill-node').map(r=>r.id),['visible']);
 let called=false;await assert.rejects(locateGlobalSearchResult({getState:()=>s,workspace:{revealSkillNode:()=>{called=true;}}},{kind:'skill-node',id:'old-node',pluginId:'skill-tree'}),/不存在|删除|归档/);assert.equal(called,false);
});
