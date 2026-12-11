import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorDefaults,normalizeAdvisorData,getAdvisorTools,proposeAdvisorTool,applyAdvisorProposal,readAdvisorContext,projectAdvisorToolPreview} from '../modules/ai-advisor-domain.mjs';
const now='2026-10-12T12:00:00Z';
function fixture(){const state={settings:{defaultPage:'timetable',plugins:{'ai-advisor':{status:'installed',enabled:true}},privateValue:'keep'},goals:{dailyHours:4,dailyTasks:3,other:7},aiAdvisor:createAdvisorDefaults()};state.aiAdvisor.config.permissions.settings=true;return state;}
const propose=(state,section,changes)=>proposeAdvisorTool(state,{name:'settings_update',arguments:{section,changes}},{now,id:'settings-1'});
const read=(state,section)=>proposeAdvisorTool(state,{name:'settings_read',arguments:{section}},{now});
test('settings permission defaults off and saved capabilities are never silently expanded',()=>{
 const config=createAdvisorDefaults().config;assert.equal(config.permissions.settings,false);
 assert.ok(!getAdvisorTools(config).some(t=>t.function.name==='settings_update'));
 const old=normalizeAdvisorData({config:{capabilities:['information_read'],permissions:{learning:true}}});
 assert.equal(old.config.permissions.settings,false);assert.deepEqual(old.config.capabilities,['information_read']);
 assert.throws(()=>read({ ...fixture(),aiAdvisor:old },'pages'),/Capability denied/);
});
test('settings reads expose only whitelisted preferences and goals require learning permission',()=>{
 const s=fixture();Object.assign(s.aiAdvisor.config,{provider:'secret-provider',apiKey:'secret',systemPrompt:'You are {name}'});
 s.aiAdvisor.config.voice.stt={consent:true,apiKey:'secret'};
 const result=read(s,'advisor');assert.equal(result.advisor.systemPrompt,'You are {name}');
 assert.doesNotMatch(JSON.stringify(result),/secret|stt|capabilities|permissions|connection/);
 const context=readAdvisorContext(s);assert.ok(context.settings.pages);assert.ok(context.settings.goals);
 s.aiAdvisor.config.permissions.learning=false;
 assert.throws(()=>read(s,'goals'),/learning/);assert.equal(readAdvisorContext(s).settings.goals,undefined);
 s.aiAdvisor.config.permissions.settings=false;assert.throws(()=>read(s,'advisor'),/settings/);
});
test('settings proposal previews without mutation, approves narrowly and records cancellation',()=>{
 const s=fixture(),p=propose(s,'goals',{dailyHours:5,dailyTasks:8});
 assert.equal(s.goals.dailyHours,4);assert.equal(p.before.goals.dailyHours,4);assert.equal(p.after.goals.dailyHours,5);
 const approved=applyAdvisorProposal(s,p,{now});assert.deepEqual(approved.goals,{dailyHours:5,dailyTasks:8,other:7});
 assert.equal(approved.aiAdvisor.proposals[0].status,'approved');
 const cancelled=applyAdvisorProposal(s,p,{decision:'cancel',now});assert.equal(cancelled.goals.dailyHours,4);assert.equal(cancelled.aiAdvisor.proposals[0].status,'cancelled');
});
test('settings approval rechecks permissions and snapshot conflicts',()=>{
 const s=fixture(),p=propose(s,'goals',{dailyHours:5});
 s.aiAdvisor.config.permissions.learning=false;assert.throws(()=>applyAdvisorProposal(s,p,{now}),/learning/);
 s.aiAdvisor.config.permissions.learning=true;s.goals.dailyHours=6;assert.throws(()=>applyAdvisorProposal(s,p,{now}),/Snapshot conflict/);
 s.goals.dailyHours=4;s.aiAdvisor.config.permissions.settings=false;assert.throws(()=>applyAdvisorProposal(s,p,{now}),/settings/);
 assert.deepEqual(projectAdvisorToolPreview(p,s.aiAdvisor.config).before,{});
});
test('page settings normalize navigation but reject invalid or unavailable destinations',()=>{
 const s=fixture(),p=propose(s,'pages',{enabledModules:['health'],visibleTabs:['timetable','learning-clock','report','settings','health'],defaultPage:'health'});
 const a=applyAdvisorProposal(s,p,{now});assert.equal(a.settings.defaultPage,'health');assert.equal(a.settings.privateValue,'keep');assert.deepEqual(a.settings.plugins,s.settings.plugins);
 for(const changes of [{defaultPage:'bad'},{defaultPage:'health'},{enabledModules:['bad']},{visibleTabs:['health']},{tabOrder:['health']},{visibleTabs:['knowledge-base']}])assert.throws(()=>propose(s,'pages',changes));
});
test('advisor preferences preserve sensitive config and accept existing custom styles and name templates',()=>{
 const s=fixture();s.aiAdvisor.config.customStyles=[{id:'my-style',name:'Mine',prompt:'hello {name}'}];
 const p=propose(s,'advisor',{advisorName:'星星',style:'my-style',systemPrompt:'You are {name}',voice:{rate:1.5},notifications:{enabled:true}});
 const a=applyAdvisorProposal(s,p,{now});assert.equal(a.aiAdvisor.config.advisorName,'星星');assert.equal(a.aiAdvisor.config.voice.rate,1.5);assert.equal(a.aiAdvisor.config.voice.pitch,1);assert.deepEqual(a.aiAdvisor.config.voice.stt,s.aiAdvisor.config.voice.stt);
 for(const changes of [{style:'missing'},{advisorName:''},{voice:{rate:0}},{voice:{stt:{consent:true}}},{permissions:{settings:true}},{provider:'openai'},{connectionId:'x'},{autonomy:{enabled:true}}])assert.throws(()=>propose(s,'advisor',changes));
});
test('settings updates reject empty, mixed-section, unknown and invalid numeric fields',()=>{
 const s=fixture();
 for(const [section,changes] of [['goals',{}],['goals',{dailyHours:25}],['goals',{dailyTasks:1.5}],['goals',{dailyTasks:1001}],['goals',{defaultPage:'report'}],['pages',{dailyHours:4}],['advisor',{unknown:true}]])assert.throws(()=>propose(s,section,changes));
});
