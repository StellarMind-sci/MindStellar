import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorService} from '../modules/ai-advisor-service.mjs';
import {createAdvisorDefaults} from '../modules/ai-advisor-domain.mjs';
import {browserReference} from '../modules/ai-advisor-browser.mjs';

const reference=browserReference({kind:'selection',title:'文档',url:'https://example.test/notes',text:'选区独有文字'});
function setup(t,{action,respond}={}) {
  let state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};
  state.aiAdvisor.config.model='fixture';
  const requests=[],frames=[],queued=[];
  const service=createAdvisorService({getState:()=>state,commit:async mutate=>{
    const next=structuredClone(state);mutate(next);state=next;
  }},{autoSync:false,transport:{chat:async input=>{frames.push(structuredClone({...input,signal:undefined}));return queued.shift()||{text:'已处理'};}}});
  const bridge={request:async(method,args)=>{
    requests.push({method,args});
    if(method==='page.begin')return {url:'https://example.test/notes',title:'文档'};
    if(respond)return respond(method,args);
    if(method==='page.read')return {title:'文档',url:'https://example.test/notes',text:'网页独有文字',controls:[{kind:'click',id:'b1',label:'提交'}]};
    if(method==='page.act')return action || {approvalRequired:true,summary:'在 example.test 点击「提交」',token:'bridge-only-secret'};
    return {ok:true};
  }};
  service.setBrowserBridge(bridge);
  t.after(()=>service.dispose());
  const grant=()=>service.updateConfig(c=>{c.permissions.browserRead=true;c.permissions.browserOperate=true;});
  const call=(name,args)=>queued.push({toolCalls:[{id:'call-'+queued.length,name,arguments:args}]});
  return {service,requests,frames,grant,call,bridge};
}
test('网页引用只随用户发送进入模型，撤权后排除后续历史、附件目录及重试',async t=>{
  const f=setup(t);
  assert.equal(f.frames.length,0);
  await assert.rejects(f.service.send('解释选区',[reference]),/开启/);
  await f.grant();
  await f.service.send('解释选区',[reference]);
  assert.match(JSON.stringify(f.frames[0].messages),/选区独有文字/);
  const user=f.service.getData().messages[0];
  assert.deepEqual(user.contextCategories,['browserRead']);
  await f.service.updateConfig(c=>{c.permissions.browserRead=false;});
  assert.equal(f.service.getData().config.permissions.browserOperate,false);
  assert.equal(f.service.browserConnected(),false);
  await assert.rejects(f.service.retryMessage(user.id),/权限/);
  await f.service.send('你好');
  assert.doesNotMatch(JSON.stringify(f.frames.at(-1).messages),/选区独有文字|解释选区/);
  assert.deepEqual(f.requests.map(r=>r.method),['page.stop']);
});
test('网页读取和普通操作走真实顾问工具轮次，重要操作走一次不可编辑的审批',async t=>{
  const f=setup(t);
  await f.grant();
  f.call('browser_read',{});
  f.call('browser_act',{action:'click',id:'b1'});
  await f.service.send('读取当前网页并提交');
  assert.ok(f.frames[0].tools.some(t=>t.function.name==='browser_read'));
  assert.match(JSON.stringify(f.frames[1].messages),/网页独有文字/);
  const p=f.service.getData().proposals.find(p=>p.tool==='browser_confirm_action');
  assert.equal(p.status,'pending');assert.equal(p.summary,'在 example.test 点击「提交」');
  assert.doesNotMatch(JSON.stringify([f.frames,f.service.getData()]),/bridge-only-secret/);
  assert.deepEqual(f.requests.map(r=>r.method),['page.begin','page.read','page.act','page.end']);
  await assert.rejects(f.service.editProposal(p.id,{title:'不同操作'}));
  const decisions=await Promise.allSettled([f.service.decide(p.id,'approve'),f.service.decide(p.id,'approve')]);
  assert.equal(decisions.filter(d=>d.status==='fulfilled').length,1);
  assert.deepEqual(f.requests.at(-1),{method:'page.confirm',args:{token:'bridge-only-secret'}});
  assert.equal(f.requests.filter(r=>r.method==='page.confirm').length,1);
  await f.service.send('查看结果');
  assert.match(JSON.stringify(f.frames.at(-1).messages),/executed/);
});
test('拒绝策略、未授予的读取与操作、额外参数和停止后批准均不执行',async t=>{
  const f=setup(t);
  await assert.rejects(f.service.send('读网页'),/开启/);
  assert.equal(f.requests.length,0);
  await f.grant();
  f.call('browser_read',{});
  await f.service.send('你好');
  assert.equal(f.frames[0].tools.some(t=>t.function.name==='browser_read'),false);
  assert.equal(f.requests.length,0);
  f.call('browser_act',{action:'click',id:'b1',script:'unavailable'});
  await f.service.send('点击');
  assert.deepEqual(f.requests.map(r=>r.method),['page.begin','page.end']);
  await f.service.updateConfig(c=>{c.browserImportantPolicy='deny';});
  f.service.setBrowserBridge(f.bridge);f.call('browser_act',{action:'click',id:'b1'});
  await f.service.send('提交',[],{browserScope:true});
  assert.equal(f.service.getData().proposals.some(p=>p.tool==='browser_confirm_action'),false);
  await f.service.updateConfig(c=>{c.browserImportantPolicy='ask';});
  f.call('browser_act',{action:'click',id:'b1'});
  await f.service.send('请求单次批准',[],{browserScope:true});
  const p=f.service.getData().proposals.find(p=>p.tool==='browser_confirm_action');
  f.service.stop();
  await assert.rejects(f.service.decide(p.id,'approve'),/失效/);
  assert.equal(f.requests.some(r=>r.method==='page.confirm'),false);
});
test('普通操作只提交受限参数；主动取消重要操作后无法重放',async t=>{
  const f=setup(t,{respond:(method,args)=>method==='page.act'&&args.action==='click'
    ? {approvalRequired:true,summary:'发送消息',token:'private'}
    : {ok:true}});
  await f.grant();
  f.call('browser_act',{action:'fill',id:'field',value:'新的搜索词'});
  f.call('browser_act',{action:'expand',id:'details'});
  f.call('browser_act',{action:'click',id:'submit'});
  await f.service.send('填写并展开');
  assert.deepEqual(f.requests.map(r=>r.method),['page.begin','page.act','page.act','page.act','page.end']);
  assert.deepEqual(f.requests[1].args,{action:'fill',id:'field',value:'新的搜索词'});
  const p=f.service.getData().proposals.find(p=>p.tool==='browser_confirm_action');
  await f.service.decide(p.id,'cancel');
  await assert.rejects(f.service.decide(p.id,'approve'));
  assert.equal(f.requests.some(r=>r.method==='page.confirm'),false);
});
test('扩展撤销立即中止当前轮次，延迟返回的操作结果无法创建审批或触发下一轮',async t=>{
  let entered,release;
  const started=new Promise(resolve=>{entered=resolve;});
  const f=setup(t,{respond:method=>{
    if(method==='page.act'){entered();return new Promise(resolve=>{release=resolve;});}
    return {ok:true};
  }});
  await f.grant();f.call('browser_act',{action:'click',id:'submit'});
  const sending=f.service.send('点击当前网页的提交按钮');
  await started;
  assert.equal(f.service.getProgress().browserSite,'https://example.test');
  f.service.onBrowserNavigation({url:'https://other.test/page',crossOrigin:true});
  assert.equal(f.service.getProgress().browserSite,'https://other.test');
  assert.match(f.service.getProgress().steps.at(-1).label,/等待核对 https:\/\/other.test/);
  f.service.onBrowserStopped();
  release({approvalRequired:true,summary:'过期请求',token:'stale'});
  await assert.rejects(sending,{name:'AbortError'});
  assert.equal(f.service.getProgress(),null);
  assert.equal(f.service.getData().proposals.length,0);
  assert.deepEqual(f.requests.map(r=>r.method),['page.begin','page.act']);
  assert.equal(f.frames.length,1);
});
