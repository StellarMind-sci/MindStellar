import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';

async function mount(t,extra=''){
 const b=await startChrome();t.after(()=>b.close());
 await b.call('Page.setDocumentContent',{frameId:(await b.call('Page.getFrameTree')).frameTree.frame.id,html:'<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;--accent-soft:#E8F3E6"><div id="host"></div><div data-ai-advisor-root><button id="ai-advisor-launcher" style="right:18px;bottom:18px">★</button></div></body></html>'});
 const result=await build({stdin:{contents:`import {initializeAdvisorSettings} from './ai-advisor-settings.mjs';
 import {createAdvisorJob} from './ai-advisor-domain.mjs';
 import {advisorWindowStyles} from './ai-advisor-window-styles.mjs';
 const style=document.createElement('style');style.textContent=advisorWindowStyles;document.head.append(style);
 window.data={config:{advisorName:'星',systemPrompt:'帮助学习',style:'supportive',customStyles:[],provider:'deepseek',model:'deepseek-chat',permissions:{learning:true,timetable:true,health:true,events:true,plugins:true},capabilities:[],autonomy:{enabled:false,frequency:'interval',intervalMinutes:60,timeWindow:{start:'09:00',end:'22:00'},events:[],conditions:[],capabilities:[],budget:{}},voice:{rate:1,pitch:1,stt:{mode:'off'}},connection:{configured:true,status:'configured'}},jobs:[]};
 window.calls=[];window.serviceStatus={runtimeAvailable:true,runtime:'browser',installed:true,configured:true,connected:false,config:{providerId:'deepseek',model:'deepseek-chat'},backgroundRunning:false,connectionStatus:'configured',error:null,supportsSubscription:false};
 window.testResult={ok:true};window.authResult={status:'pending',accounts:[]};
 window.api={getData:()=>data,getTools:()=>[],updateConfig:async patch=>{calls.push({kind:'update',patch});if(typeof patch==='function')patch(data.config);else Object.assign(data.config,patch);},configure:async(config,credential)=>{calls.push({kind:'configure',config,credential});Object.assign(data.config,{provider:config.providerId,model:config.model,authMode:config.authMode,accountId:config.accountId,connection:{configured:true,status:'configured'}});},configureStt:async voice=>{calls.push({kind:'voice',voice});data.config.voice=voice;},status:async()=>serviceStatus,listModels:async config=>{calls.push({kind:'models',config});return {models:[{id:'auth-model',name:'Allowed model'}]};},testConnection:async config=>{calls.push({kind:'test',config});if(window.testException)throw Object.assign(new Error(testException.message),{code:testException.code});return testResult;},disconnect:async()=>{data.config.connection={configured:false,status:'disconnected'};},authBegin:async input=>{calls.push({kind:'authBegin',input});return {status:'pending'};},authStatus:async()=>{calls.push({kind:'authStatus'});return authResult;},authCancel:async()=>{calls.push({kind:'authCancel'});return {status:'cancelled'};},authSelect:async input=>{calls.push({kind:'authSelect',input});return {};},authSignOut:async()=>({remoteRevocationConfirmed:true}),saveJob:async()=>{},usage:async()=>({status:'unsupported'})};
 api.saveJob=async input=>{calls.push({kind:'job',input});const job=createAdvisorJob(input,{id:'fixture-job-'+calls.filter(c=>c.kind==='job').length,now:'2026-10-08T09:00:00Z'});data.jobs.push({...job,enabled:job.status==='active'});return job;};
 ${extra}
 window.settings=initializeAdvisorSettings(api);settings.render(document.querySelector('#host'));
 `,resolveDir:fileURLToPath(new URL('../modules/',import.meta.url))},bundle:true,write:false,format:'iife',platform:'browser'});
 await b.run(result.outputFiles[0].text);return b;
}
const idle=b=>b.waitFor('!document.querySelector("[data-as-action=apply]").disabled');
const chip=b=>b.run('document.querySelector("[data-as-connection-status]")?.dataset.state');

test('settings removes helper pairing while keeping autonomy and job controls',async t=>{
 const b=await mount(t);
 assert.equal(await b.run('!!document.querySelector("[name=pairingCode],[data-as-action=pair]")'),false);
 assert.equal(await b.run('document.querySelector("#host").textContent.includes("网页本机助手与后台运行")'),false);
 assert.equal(await b.run('!!document.querySelector("[name=autonomyEnabled]")'),true);
 assert.equal(await b.run('!!document.querySelector("[data-as-action=create-job]")'),true);
});

test('embedded apply icon stays outside all panels and saves drafts from every settings category',async t=>{
 const b=await mount(t);
 assert.equal(await b.run('document.querySelector("[data-as-action=apply]").textContent.trim()'),'应用');
 assert.equal(await b.run('document.querySelector("[data-as-action=apply]").getAttribute("aria-label")'),'应用设置');
 assert.equal(await b.run('document.querySelector("[data-as-action=apply]").title'),'应用设置');
 for(const tab of ['persona','connection','permissions','autonomy','jobs','voice']){
  await b.click('[data-as-tab='+tab+']');
  assert.equal(await b.run('document.querySelector("[data-as-action=apply]").getBoundingClientRect().height>=44'),true);
 }
 await b.fill('[name=advisorName]','全部页签草稿');await b.fill('[name=model]','next-model');
 await b.run('document.querySelector("[name=permission-health]").checked=false;document.querySelector("[name=autonomyEnabled]").checked=true');
 await b.fill('[name=autonomyInterval]','30');await b.fill('[name=voiceRate]','1.2');
 await b.fill('[name=jobTitle]','全部页签的任务');await b.fill('[name=jobPrompt]','提醒复盘');await b.fill('[name=jobType]','daily');await b.fill('[name=jobTime]','20:30');
 await b.click('[data-as-action=apply]');await idle(b);
 assert.deepEqual(await b.run('({name:data.config.advisorName,model:data.config.model,health:data.config.permissions.health,enabled:data.config.autonomy.enabled,interval:data.config.autonomy.intervalMinutes,rate:data.config.voice.rate,dirty:settings.hasUnsavedChanges()})'),{name:'全部页签草稿',model:'next-model',health:false,enabled:true,interval:30,rate:1.2,dirty:false});
 assert.deepEqual(await b.run('data.jobs.map(j=>({title:j.title,prompt:j.prompt,schedule:j.schedule,status:j.status,enabled:j.enabled}))'),[{title:'全部页签的任务',prompt:'提醒复盘',schedule:{type:'daily',time:'20:30'},status:'paused',enabled:false}]);
 await b.click('[data-as-action=apply]');await idle(b);assert.equal(await b.run('data.jobs.length'),1);
});

test('page embedded icon stays hit-testable at desktop mobile and zoom without viewport anchoring',async t=>{
 const b=await mount(t);
 for(const [width,height,zoom]of [[907,676,1],[390,844,1],[280,360,1],[907,676,1.5],[390,844,1.5]]){
  await b.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await b.run('document.body.style.zoom='+zoom+';settings.selectTab("connection");window.scrollTo(0,document.documentElement.scrollHeight)');
  const layout=await b.run(`(()=>{const button=document.querySelector('[data-as-action=apply]'),r=button.getBoundingClientRect(),launcher=document.querySelector('#ai-advisor-launcher').getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {text:button.textContent.trim(),fixed:getComputedStyle(button.parentElement).position,inside:r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,clear:r.right<=launcher.x||r.x>=launcher.right||r.bottom<=launcher.y||r.y>=launcher.bottom,hit:button.contains(hit),width:r.width,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth}})()`);
  assert.equal(layout.text,'应用');assert.equal(layout.fixed,'static');assert.equal(layout.inside,true,JSON.stringify({width,height,zoom,layout}));assert.equal(layout.hit,true,JSON.stringify({width,height,zoom,layout}));assert.equal(layout.overflow,false);assert.ok(layout.width>=44*zoom);
 }
});

test('provider chips collapse extras accessibly and always expose the selected hidden provider',async t=>{
 const b=await mount(t);await b.click('[data-as-tab=connection]');
 const visible=()=>b.run('Array.from(document.querySelectorAll("[data-as-provider]")).filter(e=>!e.hidden).map(e=>e.dataset.asProvider)');
 assert.deepEqual(await visible(),['openai','anthropic','deepseek','zai','google']);
 assert.equal(await b.run('document.querySelector("[data-as-provider-toggle]")?.getAttribute("aria-expanded")'),'false');
 await b.click('[data-as-provider-toggle]');assert.equal((await visible()).includes('ollama'),true);
 await b.click('[data-as-provider=ollama]');await b.click('[data-as-provider-toggle]');
 assert.deepEqual(await visible(),['openai','anthropic','deepseek','zai','google','ollama']);
 assert.equal(await b.run('document.querySelector("[data-as-provider=ollama]").getAttribute("aria-pressed")'),'true');
 assert.equal(await b.run('document.querySelector("[data-as-provider-toggle]").getAttribute("aria-expanded")'),'false');
 await b.run('settings.render(document.querySelector("#host"))');assert.equal(await b.run('document.querySelector("[data-as-provider=ollama]").hidden'),false);
});

test('apply scrolls with settings and never moves a persisted launcher',async t=>{
 const b=await mount(t);await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 await b.run(`(()=>{settings.selectTab('connection');const r=document.querySelector('[data-as-action=apply]').getBoundingClientRect(),launcher=document.querySelector('#ai-advisor-launcher');Object.assign(launcher.style,{left:'342px',top:r.top+'px',right:'auto',bottom:'auto'});window.originalLauncherTop=launcher.style.top;})()`);
 await b.run('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
 const layout=await b.run(`(()=>{const button=document.querySelector('[data-as-action=apply]'),r=button.getBoundingClientRect(),launcher=document.querySelector('#ai-advisor-launcher'),l=launcher.getBoundingClientRect();return {clear:r.right<=l.x||r.x>=l.right||r.bottom<=l.y||r.y>=l.bottom,hit:button.contains(document.elementFromPoint(r.right-8,r.y+r.height/2)),fixed:getComputedStyle(button.parentElement).position,inside:r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,launcherUnchanged:launcher.style.top===originalLauncherTop};})()`);
 assert.equal(layout.fixed,'static');assert.equal(layout.launcherUnchanged,true);
 const movement=await b.run(`(()=>{window.scrollTo(0,0);const button=document.querySelector('[data-as-action=apply]'),before=button.getBoundingClientRect().top;window.scrollTo(0,100);return {before,after:button.getBoundingClientRect().top,scroll:scrollY};})()`);
 assert.equal(movement.before-movement.after,movement.scroll);assert.ok(movement.scroll>0);
});

test('configured pending and unsuccessful test responses never claim verified connection',async t=>{
 const b=await mount(t);assert.equal(await chip(b),'configured');
 await b.run('serviceStatus.connectionStatus="pending";settings.render(document.querySelector("#host"))');await b.waitFor('document.querySelector("[data-as-connection-status]")?.dataset.state==="pending"');
 await b.run('testResult={};');await b.click('[data-as-action=test]');await idle(b);assert.notEqual(await chip(b),'verified');
 await b.run('testResult={ok:true};');await b.click('[data-as-action=test]');await idle(b);assert.equal(await chip(b),'verified');
 await b.fill('[name=model]','draft-model');assert.equal(await chip(b),'draft');
 await b.run('settings.render(document.querySelector("#host"))');assert.equal(await chip(b),'draft');
 await b.fill('[name=model]','deepseek-chat');assert.equal(await chip(b),'verified');
});

test('failed tests show only sanitized hover and expanded diagnostics and survive rerender with drafts',async t=>{
 const b=await mount(t);
 await b.run('testResult={ok:false,error:{code:"provider_credentials_rejected",message:"sk-secret-private <img src=x>"}}');
 await b.click('[data-as-action=test]');await idle(b);
 assert.equal(await chip(b),'failed');
 assert.match(await b.run('document.querySelector("[data-as-connection-status]").title'),/凭据无效/);
 await b.click('[data-as-connection-status]');
 assert.equal(await b.run('document.querySelector("[data-as-connection-details]").hidden'),false);
 assert.match(await b.run('document.querySelector("[data-as-connection-details]").textContent'),/凭据无效/);
 assert.equal(await b.run('document.querySelector("#host").textContent.includes("sk-secret-private")'),false);
 await b.fill('[name=advisorName]','保留草稿');await b.run('settings.render(document.querySelector("#host"))');
 assert.equal(await chip(b),'failed');assert.equal(await b.run('document.querySelector("[name=advisorName]").value'),'保留草稿');
});

test('saved service failures restore diagnostics without reusing unsafe message text',async t=>{
 const b=await mount(t,`data.config.connection={configured:true,status:'failed',error:'provider_unreachable'};serviceStatus.connectionStatus='failed';serviceStatus.error={code:'provider_unreachable',message:'secret request body'};`);
 await b.waitFor('document.querySelector("[data-as-connection-status]")?.dataset.state==="failed"');
 assert.match(await b.run('document.querySelector("[data-as-connection-status]").title'),/模型服务请求失败/);
 assert.equal(await b.run('document.querySelector("#host").textContent.includes("secret request body")'),false);
});

test('thrown connection errors retain a sanitized failure rather than stale verified state',async t=>{
 const b=await mount(t);await b.click('[data-as-action=test]');await idle(b);assert.equal(await chip(b),'verified');
 await b.run('testException={code:"provider_unreachable",message:"secret private payload"}');await b.click('[data-as-action=test]');await idle(b);
 assert.equal(await chip(b),'failed');assert.match(await b.run('document.querySelector("[data-as-connection-status]").title'),/无法连接模型供应商/);
 assert.equal(await b.run('document.querySelector("#host").textContent.includes("secret private payload")'),false);
});

test('Windows native OAuth polls automatic callback then selects available model configures and tests',async t=>{
 const b=await mount(t,'window.__mindstellarAdvisorNative={request:async()=>({})};serviceStatus.runtime="desktop";serviceStatus.supportsSubscription=true;');
 await b.click('[data-as-provider=openai]');await b.fill('[name=authMode]','chatgpt');
 assert.equal(await b.run('document.querySelector("[name=authMode] option[value=chatgpt]").disabled'),false);
 assert.equal(await b.run('document.querySelector("[data-as-auth]").hidden'),false);
 assert.equal(await b.run('document.querySelector("[data-as-auth]").textContent.includes("本机助手")'),false);
 await b.click('[data-as-action=auth-begin]');await idle(b);
 await b.run('authResult={status:"connected",activeAccountId:"account-1",accounts:[{id:"account-1",label:"Learner",signedIn:true,planEnabled:true}]}');
 await b.waitFor('calls.some(c=>c.kind==="test"&&c.config.authMode==="chatgpt")');await idle(b);
 assert.equal(await chip(b),'verified');
 assert.deepEqual(await b.run('calls.filter(c=>["models","configure","test"].includes(c.kind)).map(c=>c.kind)'),['configure','models','configure','test']);
 assert.equal(await b.run('calls.find(c=>c.kind==="configure").config.model'),'');
 assert.equal(await b.run('data.config.model'),'auth-model');assert.equal(await b.run('data.config.accountId'),'account-1');
 assert.equal(await b.run('settings.hasUnsavedChanges()'),false);
});

test('cancelled automatic OAuth ignores late callback and never configures a model',async t=>{
 const b=await mount(t,'window.__mindstellarAdvisorNative={request:async()=>({})};serviceStatus.runtime="desktop";serviceStatus.supportsSubscription=true;');
 await b.click('[data-as-provider=openai]');await b.fill('[name=authMode]','chatgpt');await b.click('[data-as-action=auth-begin]');await idle(b);
 await b.waitFor('calls.some(c=>c.kind==="authStatus")');await b.click('[data-as-action=auth-cancel]');await idle(b);
 await b.run('authResult={status:"connected",activeAccountId:"account-1",accounts:[{id:"account-1",label:"Learner",signedIn:true,planEnabled:true}]};new Promise(resolve=>setTimeout(resolve,1200))');
 assert.equal(await b.run('calls.some(c=>c.kind==="configure")'),false);
});

test('browser runtime disables subscription login without opening an authorization URL',async t=>{
 const b=await mount(t);await b.click('[data-as-provider=openai]');
 assert.equal(await b.run('document.querySelector("[name=authMode] option[value=chatgpt]").disabled'),true);
 await b.fill('[name=authMode]','chatgpt');await b.click('[data-as-action=auth-begin]');await idle(b);
 assert.equal(await b.run('calls.some(c=>c.kind==="authBegin")'),false);
});

test('provider selected from dropdown stays exposed after unrelated edits consume change events',async t=>{
 const b=await mount(t);await b.fill('[name=advisorName]','草稿');await b.fill('[name=voiceRate]','1.1');
 await b.fill('[name=provider]','ollama');
 assert.equal(await b.run('document.querySelector("[data-as-provider=ollama]").hidden'),false);
 assert.equal(await chip(b),'draft');
});

test('OAuth model discovery failure exposes finite diagnostics without leaking service payloads',async t=>{
 const b=await mount(t,'serviceStatus.runtime="desktop";serviceStatus.supportsSubscription=true;api.listModels=async()=>{throw Object.assign(new Error("private secret payload"),{code:"provider_permission_denied"})};');
 await b.click('[data-as-provider=openai]');await b.fill('[name=authMode]','chatgpt');await b.click('[data-as-action=auth-begin]');await idle(b);
 await b.run('authResult={status:"connected",activeAccountId:"account-1",accounts:[{id:"account-1",label:"Learner",signedIn:true,planEnabled:true}]}');
 await b.waitFor('calls.some(c=>c.kind==="configure")');await idle(b);
 await b.waitFor('document.querySelector("[data-as-status]").dataset.error==="true"');
 assert.equal(await chip(b),'failed');assert.equal(await b.run('document.querySelector("#host").textContent.includes("private secret payload")'),false);
 assert.match(await b.run('document.querySelector("[data-as-connection-status]").title'),/没有访问权限/);
});

test('persisted service failure supersedes old verified chip on subsequent rerender',async t=>{
 const b=await mount(t);await b.click('[data-as-action=test]');await idle(b);assert.equal(await chip(b),'verified');
 await b.run('data.config.connection={configured:true,status:"failed",error:"provider_rate_limited",checkedAt:"2026-10-08T10:00:00Z"};serviceStatus.connectionStatus="failed";serviceStatus.error="provider_rate_limited";settings.render(document.querySelector("#host"))');
 await b.waitFor('document.querySelector("[data-as-connection-status]")?.dataset.state==="failed"');
 assert.match(await b.run('document.querySelector("[data-as-connection-status]").title'),/限流/);
});

test('manual model and account refresh failures never print raw gateway payloads',async t=>{
 const b=await mount(t,'serviceStatus.runtime="desktop";serviceStatus.supportsSubscription=true;api.listModels=async()=>{throw Object.assign(new Error("private-gateway-payload"),{code:"provider_unreachable"})};api.authStatus=async()=>{throw Object.assign(new Error("private-gateway-payload"),{code:"chatgpt_network_failed"})};');
 await b.click('[data-as-action=models]');await idle(b);
 assert.equal(await b.run('document.querySelector("#host").textContent.includes("private-gateway-payload")'),false);
 assert.match(await b.run('document.querySelector("[data-as-status]").textContent'),/无法连接模型供应商/);
 await b.click('[data-as-provider=openai]');await b.fill('[name=authMode]','chatgpt');await b.click('[data-as-action=auth-status]');await idle(b);
 assert.equal(await b.run('document.querySelector("#host").textContent.includes("private-gateway-payload")'),false);
 assert.match(await b.run('document.querySelector("[data-as-status]").textContent'),/授权服务不可达/);
});

test('Windows login uses the relocated provider mark rather than a helper asset URL',async t=>{
 const b=await mount(t,'serviceStatus.runtime="desktop";serviceStatus.supportsSubscription=true;');
 await b.click('[data-as-provider=openai]');await b.fill('[name=authMode]','chatgpt');
 assert.equal(await b.run('document.querySelector("[data-as-action=auth-begin] img").getAttribute("src")'),'assets/vendor/openai.svg');
 assert.deepEqual(await b.run('Array.from(document.querySelectorAll("[data-as-provider]")).filter(e=>!e.hidden).map(e=>e.textContent.trim())'),['OpenAI','Anthropic','DeepSeek','GLM','Google Gemini']);
});

test('late browser runtime status disables subscription option without adding explanatory panels',async t=>{
 const b=await mount(t,'data.config.provider="openai";api.status=()=>new Promise(resolve=>window.finishRuntimeStatus=resolve);');
 await b.run('finishRuntimeStatus({...serviceStatus,runtime:"browser",supportsSubscription:false});new Promise(resolve=>setTimeout(resolve,0))');
 assert.equal(await b.run('document.querySelector("[name=authMode] option[value=chatgpt]").disabled'),true);
 assert.match(await b.run('document.querySelector("[name=authMode] option[value=chatgpt]").textContent'),/不可用/);
 assert.equal(await b.run('settings.hasUnsavedChanges()'),false);
});
test('late native runtime status enables supported ChatGPT authentication in the dropdown',async t=>{
 const b=await mount(t,'data.config.provider="openai";api.status=()=>new Promise(resolve=>window.finishRuntimeStatus=resolve);');
 await b.run('finishRuntimeStatus({...serviceStatus,runtime:"desktop",supportsSubscription:true});new Promise(resolve=>setTimeout(resolve,0))');
 assert.equal(await b.run('document.querySelector("[name=authMode] option[value=chatgpt]").disabled'),false);
 assert.match(await b.run('document.querySelector("[name=authMode] option[value=chatgpt]").textContent'),/（可用）/);
 assert.equal(await b.run('settings.hasUnsavedChanges()'),false);
});
test('unconfirmed runtime keeps unsupported subscription disabled',async t=>{
 const b=await mount(t,'data.config.provider="openai";api.status=()=>new Promise(resolve=>window.finishRuntimeStatus=resolve);');
 assert.equal(await b.run('document.querySelector("[name=authMode] option[value=chatgpt]").disabled'),true);
});

for(const [type,fields,schedule]of [
 ['once',[['jobAt','2030-01-02T09:15']],{type:'once',at:'2030-01-02T09:15:00.000Z'}],
 ['daily',[['jobTime','19:30']],{type:'daily',time:'19:30'}],
 ['weekly',[['jobTime','20:45']],{type:'weekly',time:'20:45',weekdays:[1,5]}],
])test('global apply saves a '+type+' job draft paused without duplicates',async t=>{
 const b=await mount(t,'data.jobs.push({...createAdvisorJob({title:"已有任务",prompt:"保留状态",schedule:{type:"daily",time:"18:00"},enabled:true},{id:"existing-job",now:"2026-10-08T09:00:00Z"}),enabled:true});');
 if(type==='once')await b.call('Emulation.setTimezoneOverride',{timezoneId:'UTC'});
 await b.fill('[name=jobTitle]','暂停草稿');await b.fill('[name=jobPrompt]','提醒复盘');await b.fill('[name=jobType]',type);
 for(const [name,value]of fields)await b.fill('[name='+name+']',value);
 if(type==='weekly')await b.run('for(const day of [1,5]){const el=document.querySelector("[name=jobDay"+day+"]");el.checked=true;el.dispatchEvent(new Event("change",{bubbles:true}));}');
 await b.click('[data-as-tab=persona]');await b.click('[data-as-action=apply]');await idle(b);
 assert.deepEqual(await b.run('data.jobs.filter(j=>j.id!=="existing-job").map(j=>({title:j.title,prompt:j.prompt,schedule:j.schedule,status:j.status,enabled:j.enabled}))'),[{title:'暂停草稿',prompt:'提醒复盘',schedule,status:'paused',enabled:false}]);
 assert.equal(await b.run('data.jobs[0].status'),'active');assert.equal(await b.run('data.jobs[0].enabled'),true);
 assert.equal(await b.run('settings.hasUnsavedChanges()'),false);assert.equal(await b.run('document.querySelector("[name=jobTitle]").value'),'');assert.equal(await b.run('document.querySelector("[name=jobPrompt]").value'),'');
 assert.match(await b.run('document.querySelector("[data-as-jobs]").textContent'),/暂停草稿.*已暂停/);
 await b.click('[data-as-tab=jobs]');await b.click('[data-as-action=apply]');await idle(b);
 await b.fill('[name=advisorName]','下一次设置');await b.click('[data-as-action=apply]');await idle(b);
 await b.run('settings.render(document.querySelector("#host"))');await b.click('[data-as-action=apply]');await idle(b);
 assert.equal(await b.run('data.jobs.length'),2);assert.equal(await b.run('calls.filter(c=>c.kind==="job").length'),1);
});

test('blank new-task defaults never create jobs and unused schedule edits clear on apply',async t=>{
 const b=await mount(t);await b.fill('[name=advisorName]','只改名称');await b.click('[data-as-action=apply]');await idle(b);
 assert.equal(await b.run('data.jobs.length'),0);
 await b.fill('[name=jobType]','daily');await b.fill('[name=jobTime]','21:00');await b.click('[data-as-action=apply]');await idle(b);
 assert.equal(await b.run('data.jobs.length'),0);assert.equal(await b.run('settings.hasUnsavedChanges()'),false);
});

test('explicit task creation enables once and does not duplicate on later global apply',async t=>{
 const b=await mount(t);await b.fill('[name=advisorName]','未保存名称');await b.fill('[name=jobTitle]','明确启用');await b.fill('[name=jobPrompt]','提醒学习');await b.fill('[name=jobType]','daily');
 await b.click('[data-as-action=create-job]');await idle(b);
 assert.deepEqual(await b.run('data.jobs.map(j=>({status:j.status,enabled:j.enabled}))'),[{status:'active',enabled:true}]);
 assert.equal(await b.run('document.querySelector("[name=jobTitle]").value'),'');assert.equal(await b.run('document.querySelector("[name=advisorName]").value'),'未保存名称');
 await b.click('[data-as-action=apply]');await idle(b);
 assert.equal(await b.run('data.jobs.length'),1);assert.equal(await b.run('settings.hasUnsavedChanges()'),false);
});

test('failed job draft save retains fields and dirty state until a successful paused retry',async t=>{
 const b=await mount(t,'const saveJob=api.saveJob;api.saveJob=input=>window.jobSaveFailure?Promise.reject(new Error("fixture job save failed")):saveJob(input);window.jobSaveFailure=true;');
 await b.fill('[name=jobTitle]','失败后重试');await b.fill('[name=jobPrompt]','任务内容');await b.fill('[name=jobType]','daily');
 await b.click('[data-as-action=apply]');await idle(b);
 assert.match(await b.run('document.querySelector("[data-as-status]").textContent'),/操作未完成，请重试/);
 assert.equal(await b.run('data.jobs.length'),0);assert.equal(await b.run('settings.hasUnsavedChanges()'),true);assert.equal(await b.run('document.querySelector("[name=jobTitle]").value'),'失败后重试');
 await b.run('jobSaveFailure=false');await b.click('[data-as-action=apply]');await idle(b);
 assert.deepEqual(await b.run('data.jobs.map(j=>({status:j.status,enabled:j.enabled}))'),[{status:'paused',enabled:false}]);assert.equal(await b.run('settings.hasUnsavedChanges()'),false);
});

test('job draft save acknowledges only its submitted snapshot and keeps the full newer draft',async t=>{
 const b=await mount(t,'const saveJob=api.saveJob;api.saveJob=input=>new Promise(resolve=>window.pendingJob={input,resolve:async()=>resolve(await saveJob(input))});');
 await b.fill('[name=jobTitle]','提交的任务');await b.fill('[name=jobPrompt]','完整任务内容');await b.fill('[name=jobType]','daily');await b.fill('[name=jobTime]','19:15');
 await b.click('[data-as-action=apply]');await b.waitFor('!!window.pendingJob');await b.fill('[name=jobTitle]','较新的草稿');await b.run('pendingJob.resolve()');await idle(b);
 assert.deepEqual(await b.run('data.jobs.map(j=>({title:j.title,status:j.status,enabled:j.enabled}))'),[{title:'提交的任务',status:'paused',enabled:false}]);
 assert.deepEqual(await b.run('({title:document.querySelector("[name=jobTitle]").value,prompt:document.querySelector("[name=jobPrompt]").value,type:document.querySelector("[name=jobType]").value,time:document.querySelector("[name=jobTime]").value,dirty:settings.hasUnsavedChanges()})'),{title:'较新的草稿',prompt:'完整任务内容',type:'daily',time:'19:15',dirty:true});
});

test('remembered voice consent survives unrelated saving and clears when model destination changes',async t=>{
 const b=await mount(t,`data.config.voice.stt={mode:'model',consent:true,browserConsent:true,rememberedModelConsent:'remembered',provider:'deepseek',baseUrl:'https://voice.example/audio/transcriptions',model:'voice-a',protocol:'openai',region:'global'};`);
 await b.fill('[name=voiceRate]','1.2');await b.click('[data-as-action=save-voice]');await idle(b);
 assert.deepEqual(await b.run('({browser:data.config.voice.stt.browserConsent,model:data.config.voice.stt.rememberedModelConsent})'),{browser:true,model:'remembered'});
 for(const [field,next]of [['sttEndpoint','https://new.example/audio/transcriptions'],['sttModel','voice-b'],['sttProvider','openai']]){
  await b.run('data.config.voice.stt.rememberedModelConsent="remembered"');await b.fill('[name='+field+']',next);await b.click('[data-as-action=save-voice]');await idle(b);assert.equal(await b.run('data.config.voice.stt.rememberedModelConsent'),'');assert.equal(await b.run('data.config.voice.stt.browserConsent'),true);
 }
});
test('voice settings revoke remembered consent without saving unrelated voice drafts',async t=>{
 const b=await mount(t,`data.config.voice.stt={mode:'browser',browserConsent:true,rememberedModelConsent:'remembered'};`);
 await b.click('[data-as-tab=voice]');await b.fill('[name=voiceRate]','1.8');await b.click('[data-as-action=clear-voice-consent]');await idle(b);
 assert.deepEqual(await b.run('({browser:data.config.voice.stt.browserConsent,model:data.config.voice.stt.rememberedModelConsent,rate:data.config.voice.rate})'),{browser:false,model:'',rate:1});
 assert.equal(await b.run('document.querySelector("[name=voiceRate]").value'),'1.8');assert.match(await b.run('document.querySelector("[data-as-voice-consent-status]").textContent'),/未记住/);
});
test('embedded voice settings also revoke remembered consent',async t=>{
 const b=await mount(t,`data.config.voice.stt={mode:'browser',browserConsent:true,rememberedModelConsent:'remembered'};`);
 await b.run('const target=document.createElement("div");target.id="voice-embedded";document.body.append(target);settings.renderVoiceSettings(target)');
 await b.click('#voice-embedded [data-as-action=clear-voice-consent]');await b.waitFor('data.config.voice.stt.browserConsent===false');assert.equal(await b.run('data.config.voice.stt.rememberedModelConsent'),'');
});
test('voice saving preserves destination protocol and region with remembered consent',async t=>{
 const b=await mount(t,`data.config.voice.stt={mode:'model',consent:true,browserConsent:true,rememberedModelConsent:'remembered',provider:'deepseek',baseUrl:'https://voice.example/audio/transcriptions',model:'voice-a',protocol:'custom-protocol',region:'cn'};`);
 await b.fill('[name=voiceRate]','1.2');await b.click('[data-as-action=save-voice]');await idle(b);
 assert.deepEqual(await b.run('({protocol:data.config.voice.stt.protocol,region:data.config.voice.stt.region,remembered:data.config.voice.stt.rememberedModelConsent})'),{protocol:'custom-protocol',region:'cn',remembered:'remembered'});
});

test('requested preferences support style rename/delete, preset restore and a soft rectangular apply control',async t=>{
 const b=await mount(t,`data.config.customStyles=[{id:'custom-critic',name:'批评家',prompt:'自定义风格'}];data.config.style='custom-critic';`);
 await b.click('[data-as-style-manager] summary');await b.fill('[aria-label="风格名称：批评家"]','审慎评论');await b.click('[aria-label="保存风格名称：批评家"]');await idle(b);assert.equal(await b.run('data.config.customStyles[0].name'),'审慎评论');
 await b.click('[data-as-style-manager] summary');await b.click('[aria-label="删除风格：审慎评论"]');await b.click('[aria-label="取消删除风格"]');assert.equal(await b.run('data.config.customStyles.length'),1);
 await b.click('[aria-label="删除风格：审慎评论"]');await b.click('[aria-label="确认删除风格"]');await idle(b);assert.equal(await b.run('data.config.customStyles.length'),0);assert.equal(await b.run('document.querySelector("[name=style]").value'),'supportive');
 await b.click('[data-as-style-manager] summary');await b.click('[aria-label="移除预设风格：温和陪伴"]');await b.click('[aria-label="确认删除风格"]');await idle(b);assert.equal(await b.run('document.querySelector("[name=style]").value'),'coach');
 await b.click('[data-as-style-manager] summary');await b.click('[data-style-restore]');await idle(b);assert.equal(await b.run('document.querySelector("[name=style]").options.length'),3);
 assert.equal(await b.run('document.querySelector("[data-as-action=apply]").textContent.trim()'),'应用');assert.ok(await b.run('!!document.querySelector("[data-as-action=apply] svg")'));assert.equal(await b.run('getComputedStyle(document.querySelector("[data-as-action=apply]")).backgroundColor'),'rgb(232, 243, 230)');assert.deepEqual(b.exceptions,[]);
});

test('subscription availability is shown in auth dropdown for Claude and GLM',async t=>{
 const b=await mount(t);await b.click('[data-as-tab=connection]');
 for(const id of ['anthropic','zai']){
  await b.click('[data-as-provider='+id+']');assert.equal(await b.run('document.querySelector("[name=authMode]").value'),'apiKey');assert.equal(await b.run('document.querySelector("[name=authMode] option[value=chatgpt]").disabled'),true);
  assert.match(await b.run('document.querySelector("[name=authMode] option[value=chatgpt]").textContent'),/暂不支持/);
 }
 assert.equal(await b.run('!!document.querySelector("[data-as-subscription-choices]")'),false);assert.deepEqual(b.exceptions,[]);
});

test('style management preserves unapplied selected style and prompt drafts',async t=>{
 const b=await mount(t,`data.config.customStyles=[{id:'custom-critic',name:'批评家',prompt:'自定义'}];data.config.hiddenStyles=['analytical'];`);
 await b.fill('[name=style]','coach');await b.fill('[name=stylePrompt]','还未应用的教练提示词');
 await b.click('[data-as-style-manager] summary');await b.fill('[aria-label="风格名称：批评家"]','评论');await b.click('[aria-label="保存风格名称：批评家"]');await idle(b);
 assert.equal(await b.run('document.querySelector("[name=style]").value'),'coach');assert.equal(await b.run('document.querySelector("[name=stylePrompt]").value'),'还未应用的教练提示词');
 await b.click('[data-as-style-manager] summary');await b.click('[data-style-restore]');await idle(b);
 assert.equal(await b.run('document.querySelector("[name=stylePrompt]").value'),'还未应用的教练提示词');
 await b.click('[data-as-style-manager] summary');await b.click('[aria-label="删除风格：评论"]');await b.click('[aria-label="确认删除风格"]');await idle(b);
 assert.equal(await b.run('document.querySelector("[name=style]").value'),'coach');assert.equal(await b.run('document.querySelector("[name=stylePrompt]").value'),'还未应用的教练提示词');
 await b.click('[data-as-action=apply]');await idle(b);assert.equal(await b.run('data.config.style'),'coach');assert.equal(await b.run('data.config.stylePromptOverrides.coach'),'还未应用的教练提示词');
});

test('October settings corrections consolidate styles align restore and use rectangular save action',async t=>{
 const b=await mount(t);const layout=await b.run(`(()=>{const field=document.querySelector('[name=stylePrompt]').closest('label').getBoundingClientRect(),reset=document.querySelector('[data-as-action=restore-style]').getBoundingClientRect(),apply=document.querySelector('[data-as-action=apply]');return {fieldLeft:field.left,resetLeft:reset.left,details:document.querySelectorAll('[data-as-panel=persona] details').length,radius:parseFloat(getComputedStyle(apply).borderRadius),height:apply.getBoundingClientRect().height};})()`);
 assert.ok(Math.abs(layout.fieldLeft-layout.resetLeft)<2);assert.equal(layout.details,1);assert.ok(layout.radius<layout.height/2);
 assert.equal(await b.run('document.querySelector("[data-as-style-manager] summary").textContent'),'自定义&管理风格');
 assert.equal(await b.run('document.querySelector("[name=customStyleName]").closest("details").hasAttribute("data-as-style-manager")'),true);
});
test('October connection surface removes explanatory panels and reports availability in auth selector',async t=>{
 const b=await mount(t);await b.click('[data-as-tab=connection]');
 assert.equal(await b.run('!!document.querySelector("[data-as-subscription-choices],[data-as-subscription],[data-as-credential-note]")'),false);
 assert.equal(await b.run('document.querySelector("[data-as-catalog-status]").textContent'),'');
 assert.match(await b.run('document.querySelector("[name=authMode] option[value=chatgpt]").textContent'),/暂不支持/);
 await b.fill('[name=provider]','openai');assert.match(await b.run('document.querySelector("[name=authMode] option[value=chatgpt]").textContent'),/不可用/);
 assert.equal(await b.run('document.querySelector("[data-as-auth] > p:not([data-as-auth-status])")'),null);
 assert.match(await b.run('document.querySelector("[data-as-subscription-warning]").textContent'),/读取模型.*测试.*消耗少量额度/);
 assert.equal(await b.run('!!document.querySelector("[data-as-subscription-warning] svg")'),true);
});
test('October output limit starts empty persists custom values and can return to unlimited',async t=>{
 const b=await mount(t);await b.click('[data-as-tab=connection]');assert.equal(await b.run('document.querySelector("[name=maxTokens]").value'),'');
 await b.fill('[name=maxTokens]','32768');await b.click('[data-as-action=configure]');await idle(b);assert.equal(await b.run('calls.filter(c=>c.kind==="configure").at(-1).config.maxTokens'),32768);
 await b.fill('[name=maxTokens]','');await b.click('[data-as-action=configure]');await idle(b);assert.equal(await b.run('calls.filter(c=>c.kind==="configure").at(-1).config.maxTokens'),null);
});
test('October interactive card toggle defaults checked and saves an explicit opt out',async t=>{
 const b=await mount(t,`api.getTools=()=>[{type:'function',function:{name:'present_card',description:'long tool description'}}];`);await b.click('[data-as-tab=permissions]');
 assert.equal(await b.run('document.querySelector("[data-as-tool=present_card]").checked'),true);
 assert.equal(await b.run('document.querySelector("[data-as-tool=present_card]").closest("label").textContent'),'预览可交互与编辑的建议、选项或结果卡片UI');
 await b.run('document.querySelector("[data-as-tool=present_card]").checked=false');await b.click('[data-as-action=apply]');await idle(b);assert.equal(await b.run('data.config.interactiveCards'),false);
});
test('October other voice controls follow voice row collapsed and remain saveable',async t=>{
 const b=await mount(t);await b.run(`const target=document.createElement('div');target.id='other-fixture';target.innerHTML='<div class="settings-other-grid"><article class="settings-other-card" data-settings-voice></article><article id="appearance-fixture"></article></div>';document.body.append(target);settings.renderVoiceSettings(target);`);
 assert.equal(await b.run('document.querySelector("[data-advisor-voice-details]").open'),false);
 assert.equal(await b.run('document.querySelector("[data-advisor-voice-details]").previousElementSibling.hasAttribute("data-settings-voice")'),true);
 await b.click('[data-advisor-voice-details] summary');await b.run('document.querySelector("[data-advisor-voice-details] [name=voiceEnabled]").checked=true');await b.click('[data-advisor-voice-save]');await b.waitFor('calls.some(c=>c.kind==="voice")');assert.equal(await b.run('calls.find(c=>c.kind==="voice").voice.enabled'),true);
});
