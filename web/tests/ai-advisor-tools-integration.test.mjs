import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorDefaults} from '../modules/ai-advisor-domain.mjs';
import {createAdvisorService} from '../modules/ai-advisor-service.mjs';
import {configureAttachmentStore,saveAdvisorFile,getAttachmentBlob} from '../modules/ai-advisor-attachments.mjs';
import JSZip from 'jszip';
function fixture(respond){
 let state={settings:{defaultPage:'timetable',plugins:{'ai-advisor':{status:'installed',enabled:true}}},goals:{dailyHours:4,dailyTasks:3},aiAdvisor:createAdvisorDefaults()};state.aiAdvisor.config.model='fixture';const calls=[];
 const service=createAdvisorService({getState:()=>state,commit:async fn=>{const next=structuredClone(state);fn(next);state=next;},refresh(){}},{getAttachmentPreview:async()=>null,transport:{chat:async p=>{calls.push(p);return respond(p,calls.length)},syncBackground:async()=>({})}});
 return {service,calls,state:()=>state};
}
test('settings tools are discoverable in permission UI but absent from requests before explicit permission',async()=>{
 const f=fixture(()=>({text:'收到'}));try{assert.ok(f.service.getTools().some(t=>t.function.name==='settings_update'));await f.service.send('你好');assert.equal(f.calls[0].tools.some(t=>t.function.name.startsWith('settings_')),false);}finally{f.service.dispose();}
});
test('settings change stays a proposal until approved, then persists and returns actual feedback',async()=>{
 const f=fixture((p,n)=>n===1?{toolCalls:[{id:'update',name:'settings_update',arguments:{section:'goals',changes:{dailyHours:2}}}]}:{text:'已收到操作结果'});
 try{await f.service.updateConfig({permissions:{...f.state().aiAdvisor.config.permissions,settings:true}});await f.service.send('把每日学习目标改为2小时');assert.equal(f.state().goals.dailyHours,4);const proposal=f.state().aiAdvisor.proposals.find(p=>p.tool==='settings_update');assert.ok(proposal);await f.service.decide(proposal.id,'approve');assert.equal(f.state().goals.dailyHours,2);assert.equal(f.state().goals.dailyTasks,3);assert.equal(f.state().aiAdvisor.proposals.find(p=>p.id===proposal.id).status,'approved');assert.ok(f.calls.slice(2).some(c=>c.messages.some(m=>typeof m.content==='string'&&m.content.includes('"executed":true'))));}finally{f.service.dispose();}
});
test('settings reads label history and revocation removes that history from later model requests',async()=>{
 const f=fixture((p,n)=>n===1?{toolCalls:[{id:'read',name:'settings_read',arguments:{section:'goals'}}]}:{text:'已读取'});
 try{await f.service.updateConfig({permissions:{...f.state().aiAdvisor.config.permissions,settings:true}});await f.service.send('读取设置甲');const first=f.state().aiAdvisor.messages[0];assert.ok(first.contextCategories.includes('settings'));assert.ok(first.contextCategories.includes('learning'));await f.service.updateConfig({permissions:{...f.state().aiAdvisor.config.permissions,settings:false}});await f.service.send('你好');assert.equal(f.calls.at(-1).messages.some(m=>typeof m.content==='string'&&m.content.includes('读取设置甲')),false);}finally{f.service.dispose();}
});
test('service file tool can embed an authorised current attachment into a real downloadable PPT',async()=>{
 const blobs=new Map();configureAttachmentStore({get:async id=>blobs.get(id),put:async(id,blob)=>blobs.set(id,blob),delete:async id=>blobs.delete(id)});
 const png=new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64')],{type:'image/png'});const reference={...await saveAdvisorFile(png,{name:'素材.png',mimeType:'image/png'}),mediaType:'image',text:''};
 const f=fixture((p,n)=>n===1?{toolCalls:[{id:'file',name:'create_file',arguments:{filename:'含素材.pptx',format:'pptx',slides:[{title:'数据',body:'',images:[{attachmentId:reference.localId,x:1,y:2,w:1,h:1}],charts:[{type:'bar',x:3,y:2,w:5,h:3,series:[{name:'成绩',labels:['甲','乙'],values:[60,90]}]}]}]}}]}:{text:'文件已生成'});
 try{await f.service.send('制作PPT',[reference]);const artifact=f.state().aiAdvisor.messages.find(m=>m.role==='assistant').artifacts[0];assert.ok(artifact);const zip=await JSZip.loadAsync(await(await getAttachmentBlob(artifact.localId)).arrayBuffer());assert.ok(Object.keys(zip.files).some(n=>n.startsWith('ppt/media/')&&!zip.files[n].dir));assert.ok(zip.file('ppt/charts/chart1.xml'));}finally{f.service.dispose();configureAttachmentStore(undefined);}
});

for(const mode of ['summary','information_read'])test(`${mode} settings goals retain learning provenance after permission revocation`,async()=>{
 const marker='旧回复中的学习目标：每天4小时3项';
 const f=fixture((p,n)=>mode==='information_read'&&n===1?{toolCalls:[{id:'read-settings',name:'information_read',arguments:{categories:['settings']}}]}:{text:marker});
 try{
  await f.service.updateConfig(c=>{c.permissions.settings=true;});
  // The health-only question deliberately keeps learning out of the initial context.
  await f.service.send(mode==='summary'?'查看软件设置':'看看睡眠');
  const initial=f.calls[0].messages.at(-1).content;
  if(mode==='summary')assert.match(initial,/"goals":\{"dailyHours":4,"dailyTasks":3\}/);
  else assert.match(f.calls[1].messages.find(m=>m.role==='tool').content,/"goals":\{"dailyHours":4,"dailyTasks":3\}/);
  for(const message of f.state().aiAdvisor.messages){assert.ok(message.contextCategories.includes('settings'));assert.ok(message.contextCategories.includes('learning'));}
  await f.service.updateConfig(c=>{c.permissions.learning=false;});
  await f.service.send('你好');
  assert.equal(f.calls.at(-1).messages.some(m=>typeof m.content==='string'&&m.content.includes(marker)),false);
 }finally{f.service.dispose();}
});

test('settings summaries without goals do not acquire learning provenance',async()=>{
 const f=fixture(()=>({text:'页面设置已读取'}));
 try{
  await f.service.updateConfig(c=>{c.permissions.settings=true;c.permissions.learning=false;});
  await f.service.send('查看软件设置');
  assert.doesNotMatch(f.calls[0].messages.at(-1).content,/"dailyHours"/);
  for(const message of f.state().aiAdvisor.messages){assert.ok(message.contextCategories.includes('settings'));assert.equal(message.contextCategories.includes('learning'),false);}
 }finally{f.service.dispose();}
});
