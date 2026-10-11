import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {startChrome} from './helpers/chrome-browser.mjs';
import {modelConnectionConfig} from '../modules/ai-advisor-settings.mjs';

test('provider requests whitelist configuration and never copy advisor data or secrets',()=>{
 const config=modelConnectionConfig({provider:'deepseek',model:'deepseek-chat',maxTokens:1200,advisorName:'小星',systemPrompt:'private',apiKey:'never-copy',voice:{enabled:true}});
 assert.deepEqual(config,{providerId:'deepseek',model:'deepseek-chat',baseUrl:'https://api.deepseek.com',protocol:'openai',region:null,authMode:'apiKey',maxTokens:1200});
});

test('selected connection ID survives the provider-facing whitelist into invocation config',()=>{
 const config=modelConnectionConfig({provider:'deepseek',model:'shared',connectionId:'saved-api',connection:{connectionId:'other'},apiKey:'never-copy'});
 assert.equal(config.connectionId,'saved-api');
 assert.equal(config.connection,undefined);assert.equal(config.apiKey,undefined);
});

test('settings save style and permissions, clear credential input, and label unsupported account usage',{timeout:60000},async()=>{
 const result=await build({stdin:{contents:`import {initializeAdvisorSettings} from './ai-advisor-settings.mjs';
 const data={config:{advisorName:'小星',style:'supportive',customStyles:[],systemPrompt:'帮助我学习',provider:'deepseek',model:'deepseek-chat',permissions:{learning:true,timetable:true,health:true,events:true,plugins:true},capabilities:[],autonomy:{enabled:false,frequency:'interval',intervalMinutes:60,timeWindow:{start:'09:00',end:'22:00'},events:[],conditions:[],capabilities:[],budget:{maxRunsPerDay:null,maxTokensPerDay:null}},voice:{enabled:false,voiceURI:'',rate:1,pitch:1,stt:{mode:'off',consent:false}}},jobs:[],usage:{inputTokens:2,outputTokens:3,totalTokens:5}};
 window.qaData=data;const update=fn=>{if(typeof fn==='function')fn(data.config);else Object.assign(data.config,fn);return Promise.resolve()};
 data.jobs.push({id:'paused-job',title:'暂停的任务',prompt:'复盘',schedule:{type:'daily',time:'18:00'},status:'paused'});
 const api={getData:()=>data,updateConfig:update,configure:async(config,credential)=>{window.qaCredentialPassed=credential==='fixture-not-a-real-key';window.qaConfigured=config;await update({provider:config.providerId,model:config.model});},configureStt:async(voice,credential)=>{window.qaVoiceCalls=(window.qaVoiceCalls||0)+1;window.qaSttKeyPassed=credential==='fixture-speech-key';await update({voice});},status:async()=>({connected:true}),listModels:async()=>[{id:'deepseek-chat',name:'DeepSeek Chat'}],testConnection:async()=>({ok:true}),usage:async()=>{if(window.qaUsageFailure)throw new Error('network');return {status:'unsupported',source:'厂商无可用账户接口'};},disconnect:async()=>{},pair:async()=>{},getTools:()=>[],updateJob:async(id,patch)=>{window.qaJobPatch=patch;},open:()=>{},speak:()=>{},requestNotificationPermission:async()=>{},};
 api.status=async()=>({runtimeAvailable:true,runtime:'desktop',installed:true,configured:true,connected:false,connectionStatus:'configured',error:null,config:{providerId:data.config.provider,model:data.config.model},backgroundRunning:false,supportsSubscription:true});
 api.authBegin=async()=>{window.authStarted=true;return {status:'pending'};};api.authStatus=async()=>({status:'connected',activeAccountId:'fixture-account',accounts:[{id:'fixture-account',label:'Learner · 1',signedIn:true,planEnabled:true}]});api.authCancel=async()=>({status:'cancelled'});api.authSelect=async()=>({});api.authSignOut=async()=>({remoteRevocationConfirmed:false});
 window.settings=initializeAdvisorSettings(api);settings.render(document.querySelector('#host'));`,resolveDir:fileURLToPath(new URL('../modules/',import.meta.url)),sourcefile:'settings-fixture.mjs'},bundle:true,format:'iife',write:false,platform:'browser'});
 const script=result.outputFiles[0].text;const server=createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/app.js'?'text/javascript':'text/html');res.end(req.url==='/app.js'?script:'<!doctype html><meta charset=utf-8><div id=host></div><script src=/app.js></script>');});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const b=await startChrome();try{
 await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await b.waitFor('!!window.settings');
 assert.equal(await b.run('document.querySelectorAll("[data-as-tab]").length'),6);
 await b.fill('[name=advisorName]','未应用的名字');await b.click('[data-as-tab=connection]');await b.click('[data-as-tab=persona]');
 assert.equal(await b.run('document.querySelector("[name=advisorName]").value'),'未应用的名字');assert.equal(await b.run('qaData.config.advisorName'),'小星');
 await b.fill('[name=style]','coach');assert.ok((await b.run('document.querySelector("[name=stylePrompt]").value')).length>5);
 await b.fill('[name=stylePrompt]','先问我最想完成什么');await b.click('[data-as-action=apply]');await b.waitFor('qaData.config.stylePromptOverrides?.coach==="先问我最想完成什么"');
 assert.ok(await b.run('document.querySelector("[data-as-usage]").closest("[data-as-panel=connection]")!==null'));
 await b.fill('[name=style]','analyst');await b.fill('[name=stylePrompt]','分析风格草稿');await b.fill('[name=style]','coach');
 await b.run('settings.render(document.querySelector("#host"))');await b.fill('[name=style]','analyst');assert.equal(await b.run('document.querySelector("[name=stylePrompt]").value'),'分析风格草稿');
 await b.click('[data-as-action=apply]');await b.waitFor('qaData.config.stylePromptOverrides.analyst==="分析风格草稿"');
 await b.fill('[name=advisorName]','我的顾问');await b.fill('[name=systemPrompt]','新的自定义提示词');await b.click('[data-as-action=save-persona]');await b.waitFor('qaData.config.advisorName==="我的顾问"');
 assert.equal(await b.run('qaData.config.systemPrompt'),'新的自定义提示词');
 await b.click('[data-as-permission=health]');await b.click('[data-as-action=save-permissions]');await b.waitFor('qaData.config.permissions.health===false');
 await b.fill('[name=credential]','fixture-not-a-real-key');await b.click('[data-as-action=configure]');await b.waitFor('!!window.qaConfigured');
 assert.ok(await b.run('window.qaCredentialPassed'));assert.equal(await b.run('document.querySelector("[name=credential]").value'),'');
 assert.ok(await b.run('!JSON.stringify(qaData).includes("fixture-not-a-real-key")'));
 await b.click('[data-as-action=test]');await b.waitFor('document.querySelector("[data-as-status]").textContent.includes("连接测试成功")');
 await b.fill('[name=model]','changed');await b.click('[data-as-action=test]');await b.waitFor('document.querySelector("[data-as-status]").textContent.includes("未应用")');
 await b.fill('[name=model]','deepseek-chat');
 assert.equal(await b.run('typeof settings.confirmLeave'),'function');
 await b.run('window.confirm=()=>false');await b.fill('[name=advisorName]','unsaved');assert.equal(await b.run('settings.confirmLeave()'),false);
 await b.run('window.confirm=()=>true');assert.equal(await b.run('settings.confirmLeave()'),true);
 await b.click('[data-as-action=refresh-usage]');await b.waitFor('document.querySelector("[data-as-usage]").textContent.includes("暂不支持自动查询")');
 assert.ok(await b.run('document.querySelector("[data-as-usage]").textContent.includes("本项目")'));
 await b.run('qaData.usage.account={status:"available",freshness:"stale",observedAt:"2026-10-07",entries:[{kind:"balance",value:2,unit:"CNY"}]};window.qaUsageFailure=true;');await b.click('[data-as-action=refresh-usage]');await b.waitFor('document.querySelector("[data-as-usage]").textContent.includes("过期")');
 assert.ok(await b.run('document.querySelector("[data-as-jobs]").textContent.includes("已暂停")'));await b.click('[data-as-job-action=toggle]');await b.waitFor('!!window.qaJobPatch');assert.equal(await b.run('qaJobPatch.enabled'),true);
 await b.fill('[name=sttMode]','model');await b.fill('[name=sttEndpoint]','https://speech.example/audio/transcriptions');await b.fill('[name=sttModel]','speech-1');await b.fill('[name=sttCredential]','fixture-speech-key');await b.click('[data-as-action=save-voice]');await b.waitFor('qaData.config.voice.stt.mode==="model"');assert.ok(await b.run('qaSttKeyPassed'));assert.equal(await b.run('document.querySelector("[name=sttCredential]").value'),'');
 await b.fill('[name=sttMode]','off');await b.click('[data-as-action=save-voice]');await b.waitFor('qaData.config.voice.stt.mode==="off"');assert.equal(await b.run('qaVoiceCalls'),2);assert.ok(await b.run('!JSON.stringify(qaData).includes("fixture-speech-key")'));
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});assert.ok(await b.run('document.documentElement.scrollWidth<=document.documentElement.clientWidth'));
 assert.deepEqual(b.exceptions,[]);
 await b.click('[data-as-provider=openai]');await b.fill('[name=authMode]','chatgpt');await b.click('[data-as-action=auth-begin]');await b.waitFor('!!window.authStarted');
 await b.click('[data-as-action=auth-status]');await b.waitFor('document.querySelector("[name=accountId]").value==="fixture-account"');
 await b.click('[data-as-action=configure]');await b.waitFor('window.qaConfigured.authMode==="chatgpt"');assert.equal(await b.run('qaConfigured.accountId'),'fixture-account');
 await b.click('[data-as-action=auth-signout]');await b.waitFor('document.querySelector("[data-as-status]").textContent.includes("未确认")');
 }finally{await b.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
