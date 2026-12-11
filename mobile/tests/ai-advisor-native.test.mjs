import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {spawn,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createBackgroundWorker} from '../../web/modules/ai-advisor-background.mjs';
import {createAdvisorDefaults} from '../../web/modules/ai-advisor-domain.mjs';
import {createAdvisorTransport} from '../../web/modules/ai-advisor-transport.mjs';
const JAVA_COMMAND='java';
const JAVA_ARGS=['-Dfile.encoding=UTF-8','-Dstdout.encoding=UTF-8','-Dstderr.encoding=UTF-8',
  fileURLToPath(new URL('./helpers/isolated-jshell.java',import.meta.url)),'--feedback','silent'];
// JShell's Windows stdin can keep the console code page despite JVM UTF-8 flags.
// Java Unicode escapes preserve the actual source while keeping stdin ASCII-only.
const javaInput=source=>source.replace(/[^\x00-\x7f]/g,char=>'\\u'+char.charCodeAt(0).toString(16).padStart(4,'0'));

// Fail deterministically if the tool tries to load the global Preferences store.
// This nonexistent factory never edits or deletes the user's real preferences.
const noGlobalPreferences={...process.env,JAVA_TOOL_OPTIONS:[process.env.JAVA_TOOL_OPTIONS,
  '-Djava.util.prefs.PreferencesFactory=mindstellar.tests.NoGlobalPreferencesFactory'
].filter(Boolean).join(' ')};

test('Java harness runs real snippets without loading shared user preferences',()=>{
  const result=spawnSync(JAVA_COMMAND,JAVA_ARGS,{
    input:javaInput('System.out.println("PREFERENCES_ISOLATED_知星");\n/exit\n'),
    encoding:'utf8',timeout:45000,env:noGlobalPreferences
  });
  assert.equal(result.status,0,result.stderr||String(result.error));
  assert.match(result.stdout,/(?:^|\n)(?:jshell>|->)?\s*PREFERENCES_ISOLATED_知星\s*(?:\n|$)/);
});

test('Java harness concurrent invocations keep retained settings invocation-local',async()=>{
  function invoke(input){
    return new Promise((resolve,reject)=>{
      const child=spawn(JAVA_COMMAND,JAVA_ARGS,{env:noGlobalPreferences,timeout:45000});
      let stdout='',stderr='';
      child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');
      child.stdout.on('data',chunk=>{stdout+=chunk;});child.stderr.on('data',chunk=>{stderr+=chunk;});
      child.on('error',reject);child.on('close',(status,signal)=>resolve({status,signal,stdout,stderr}));
      child.stdin.on('error',reject);child.stdin.end(javaInput(input));
    });
  }
  const outcomes=await Promise.all([
    invoke('/set editor -retain MINDSTELLAR_FIRST_INVOCATION\nSystem.out.println("FIRST_ISOLATED_OK");\n/exit\n'),
    invoke('/set editor -retain MINDSTELLAR_SECOND_INVOCATION\nSystem.out.println("SECOND_ISOLATED_OK");\n/exit\n')
  ]);
  for(const [index,result] of outcomes.entries()){
    assert.equal(result.status,0,result.stderr||String(result.signal));
    assert.match(result.stdout,index===0?/(?:^|\n)(?:jshell>|->)?\s*FIRST_ISOLATED_OK\s*(?:\n|$)/:/(?:^|\n)(?:jshell>|->)?\s*SECOND_ISOLATED_OK\s*(?:\n|$)/);
  }
  const fresh=await invoke('/set editor\nSystem.out.println("FRESH_ISOLATED_OK");\n/exit\n');
  assert.equal(fresh.status,0,fresh.stderr||String(fresh.signal));
  assert.match(fresh.stdout,/(?:^|\n)(?:jshell>|->)?\s*FRESH_ISOLATED_OK\s*(?:\n|$)/);
  assert.doesNotMatch(fresh.stdout,/MINDSTELLAR_(FIRST|SECOND)_INVOCATION/);
});

let native;
try { native = await import('../src/ai-advisor-native.mjs'); }
catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; }
const implementation = () => {
  assert.equal(typeof native?.createNativeAdvisorBridge,'function','native advisor bridge has not been implemented');
  return native;
};
test('native model test normalizes connected into the canonical verified ok result',async()=>{
 const bridge=implementation().createNativeAdvisorBridge({plugin:{request:async()=>({connected:true,modelCount:2,source:'models'})}});
 assert.equal((await bridge.request({action:'testConnection',payload:{}})).ok,true);
 const denied=implementation().createNativeAdvisorBridge({plugin:{request:async()=>({connected:false})}});
 assert.equal((await denied.request({action:'testConnection',payload:{}})).ok,false);
});

test('all transport actions keep their serializable payload and request identity',async()=>{
  const {createNativeAdvisorBridge}=implementation();const seen=[];
  const bridge=createNativeAdvisorBridge({plugin:{request:async envelope=>{seen.push(envelope);return {ok:true};}}});
  for(const action of ['status','configure','listModels','testConnection','chat','usage','disconnect','syncBackground','pollBackground','transcribe','uninstall']){
    const payload=action==='configure'?{config:{providerId:'openai'},credential:'fixture-key'}:action==='transcribe'?{config:{},audio:{data:'AQID',mimeType:'audio/webm',filename:'voice.webm'}}:{};
    assert.deepEqual(await bridge.request(action,payload),{ok:true});
    assert.equal(seen.at(-1).action,action);assert.equal(typeof seen.at(-1).payload.requestId,'string');
    assert.equal(JSON.parse(JSON.stringify(seen.at(-1))).action,action);
  }
});

test('unknown actions and embedded credentials never reach the native transport',async()=>{
  const {createNativeAdvisorBridge}=implementation();let calls=0;
  const bridge=createNativeAdvisorBridge({plugin:{request:async()=>{calls++;return {};}}});
  await assert.rejects(bridge.request('executeScript',{script:'unsafe'}),/unsupported/i);
  await assert.rejects(bridge.request('chat',{config:{apiKey:'secret'}}),/credential/i);
  await assert.rejects(bridge.request('syncBackground',{snapshot:{data:{headers:{Authorization:'secret'}}}}),/credential/i);
  await assert.rejects(bridge.request('configure',{config:{stt:{token:'secret'}},credential:'fixture-key'}),/credential/i);
  assert.equal(calls,0);
});

test('configure sends a transient credential, not a secret inside persistent config',async()=>{
  const {createNativeAdvisorBridge}=implementation();let sent;
  const input={config:{providerId:'anthropic',model:'manual-id'},credential:{apiKey:'fixture-key',sttApiKey:'fixture-stt'}};
  const bridge=createNativeAdvisorBridge({plugin:{request:async envelope=>{sent=envelope;return {configured:true,credential:'fixture-key',config:{apiKey:'fixture-key',model:'manual-id'}};}}});
  assert.deepEqual(await bridge.request('configure',input),{configured:true,config:{model:'manual-id'}});
  assert.deepEqual(sent.payload.credential,{apiKey:'fixture-key',sttApiKey:'fixture-stt'});
  assert.deepEqual(input.config,{providerId:'anthropic',model:'manual-id'});
});

test('audioBlob is converted into base64 bytes with audio metadata only',async()=>{
  const {createNativeAdvisorBridge}=implementation();let sent;
  const bridge=createNativeAdvisorBridge({plugin:{request:async envelope=>{sent=envelope;return {text:'hello'};}}});
  assert.deepEqual(await bridge.request('transcribe',{audioBlob:new Blob([new Uint8Array([0,1,254,255])],{type:'audio/webm'}),model:'manual-stt'}),{text:'hello'});
  assert.deepEqual(sent.payload.audio,{data:'AAH+/w==',mimeType:'audio/webm',filename:'voice.webm'});
  assert.equal(sent.payload.audioBase64,undefined);assert.equal(sent.payload.audioBlob,undefined);
});

test('malformed, oversized or header-injecting audio is rejected before transport',async()=>{
  const {createNativeAdvisorBridge}=implementation();let calls=0;
  const bridge=createNativeAdvisorBridge({plugin:{request:async()=>{calls++;return {};}}});
  await assert.rejects(bridge.request('transcribe',{audioBase64:'not base64!',filename:'voice.webm',mimeType:'audio/webm'}),/audio/i);
  await assert.rejects(bridge.request('transcribe',{audioBlob:new Blob([new Uint8Array(20*1024*1024+1)])}),/audio/i);
  await assert.rejects(bridge.request('transcribe',{audioBase64:'AQID',filename:'x"\r\nAuthorization: secret',mimeType:'audio/webm'}),/audio/i);
  assert.equal(calls,0);
});

test('aborted signals send no request or cancel precisely the pending native request',async()=>{
  const {createNativeAdvisorBridge}=implementation();const seen=[];
  const bridge=createNativeAdvisorBridge({plugin:{request:async envelope=>{seen.push(envelope);if(envelope.action==='chat')return new Promise(()=>{});return {};}}});
  const prior=new AbortController();prior.abort();await assert.rejects(bridge.request('chat',{signal:prior.signal}),{name:'AbortError'});assert.equal(seen.length,0);
  const pending=new AbortController();const promise=bridge.request('chat',{signal:pending.signal,messages:[{role:'user',content:'hello'}]});
  await new Promise(resolve=>setImmediate(resolve));pending.abort();await assert.rejects(promise,{name:'AbortError'});
  assert.equal(seen[1].action,'status');assert.equal(seen[1].payload.cancelRequestId,seen[0].payload.requestId);
  assert.equal('signal' in seen[0].payload,false);
});

test('native error messages and causes cannot disclose credentials',async()=>{
  const {createNativeAdvisorBridge}=implementation();
  const bridge=createNativeAdvisorBridge({plugin:{request:async()=>{throw Object.assign(new Error('Authorization: Bearer fixture-secret'),{code:'HTTP_401',cause:'fixture-secret'});}}});
  await assert.rejects(bridge.request('chat',{}),error=>error.code==='HTTP_401'&&!JSON.stringify(error).includes('fixture-secret')&&!error.message.includes('fixture-secret')&&error.cause===undefined);
});

test('jobs stay independent from disabled autonomy and proposals remain pending',async()=>{
  const {createNativeAdvisorBridge}=implementation();let sent;
  const bridge=createNativeAdvisorBridge({plugin:{request:async envelope=>{sent=envelope;return {queue:[{id:'q1',analysis:'review',proposals:[{tool:'task.add',args:{title:'preview'},status:'pending'}]}]};}}});
  const payload={state:{tasks:[]},config:{autonomy:{enabled:false}},jobs:[{id:'daily',enabled:true,schedule:{type:'daily',time:'09:00'}}],enabled:true,events:[]};
  const result=await bridge.request('syncBackground',payload);
  assert.equal(sent.payload.config.autonomy.enabled,false);assert.equal(sent.payload.jobs[0].enabled,true);
  assert.equal(result.queue[0].proposals[0].status,'pending');assert.deepEqual(payload.state.tasks,[]);
});

test('bridge also accepts the exact request({action,payload}) transport envelope',async()=>{
  const {createNativeAdvisorBridge}=implementation();let sent;
  const bridge=createNativeAdvisorBridge({plugin:{request:async envelope=>{sent=envelope;return [{id:'manual',name:'Manual'}];}}});
  assert.deepEqual(await bridge.request({action:'listModels',payload:{config:{providerId:'custom'}}}),[{id:'manual',name:'Manual'}]);
  assert.deepEqual(sent.payload.config,{providerId:'custom'});
});

test('native replies are JSON-only and nested secret-bearing fields are omitted',()=>{
  const {sanitizeNativeAdvisorResponse}=implementation();
  assert.deepEqual(sanitizeNativeAdvisorResponse({text:'ok',usage:{inputTokens:3},nested:{authorization:'secret',refresh_token:'secret',safe:1},credentialStored:true}),{text:'ok',usage:{inputTokens:3},nested:{safe:1},credentialStored:true});
  assert.throws(()=>sanitizeNativeAdvisorResponse({oops:()=>{}}),/serializable/i);
});

function runJavaPolicy(checks){
  const sourcePath=fileURLToPath(new URL('../android/app/src/main/java/com/mindstellar/study/AdvisorPolicy.java',import.meta.url));
  assert.ok(existsSync(sourcePath),'native Java security/scheduling policy has not been implemented');
  // JShell executes the real dependency-free Java policy in memory, without generating fixtures.
  const source=readFileSync(sourcePath,'utf8').replace(/^package [^;]+;\s*/,'');
  const result=spawnSync(JAVA_COMMAND,JAVA_ARGS,{input:javaInput(source+'\n{ '+checks+' System.out.println("\\nADVISOR_POLICY_OK"); }\n/exit\n'),encoding:'utf8',timeout:45000});
  assert.equal(result.status,0,result.stderr||String(result.error));
  assert.ok(/(?:^|\n)(?:jshell>|->)?\s*ADVISOR_POLICY_OK\s*(?:\n|$)/.test(result.stdout.replace(/\x08/g,'')),result.stdout);
}

test('native background policy never invents unsupported library grants',()=>{
 runJavaPolicy('var names=java.util.List.of("library_list","library_read","library_create","library_delete");for(String name:names){if(AdvisorPolicy.allowTool(name,names,names,true,java.util.Map.of("plugins",true))||AdvisorPolicy.allowTool(name,java.util.List.of("information_read"),names,false,java.util.Map.of("plugins",true)))throw new AssertionError("unsupported native library grant");}');
});

test('Capacitor model object is unwrapped into the shared id/name array contract',async()=>{
  const {createNativeAdvisorBridge}=implementation();
  const bridge=createNativeAdvisorBridge({plugin:{request:async()=>({models:[{id:'manual',name:'Manual'}]})}});
  assert.deepEqual(await bridge.request({action:'listModels',payload:{config:{}}}),[{id:'manual',name:'Manual'}]);
});

test('real Java vault cipher randomizes IVs and rejects tampered ciphertext',()=>{
  const sourcePath=fileURLToPath(new URL('../android/app/src/main/java/com/mindstellar/study/AdvisorCrypto.java',import.meta.url));
  assert.ok(existsSync(sourcePath),'native AES-GCM envelope has not been implemented');
  const source=readFileSync(sourcePath,'utf8').replace(/^package [^;]+;\s*/,'');
  const checks='{ javax.crypto.KeyGenerator generator=javax.crypto.KeyGenerator.getInstance("AES"); generator.init(256); javax.crypto.SecretKey key=generator.generateKey(); byte[] plain="fixture-only-secret".getBytes(java.nio.charset.StandardCharsets.UTF_8); byte[] first=AdvisorCrypto.encrypt(key,plain),second=AdvisorCrypto.encrypt(key,plain); if(java.util.Arrays.equals(first,second)||!java.util.Arrays.equals(plain,AdvisorCrypto.decrypt(key,first)))throw new AssertionError("round trip/random IV");first[first.length-1]^=1;boolean rejected=false;try{AdvisorCrypto.decrypt(key,first);}catch(java.security.GeneralSecurityException expected){rejected=true;}if(!rejected)throw new AssertionError("GCM tampering");System.out.println("\\nADVISOR_CRYPTO_OK");}';
  const result=spawnSync(JAVA_COMMAND,JAVA_ARGS,{input:javaInput(source+'\n'+checks+'\n/exit\n'),encoding:'utf8',timeout:45000});
  assert.equal(result.status,0,result.stderr||String(result.error));assert.ok(/(?:^|\n)(?:jshell>|->)?\s*ADVISOR_CRYPTO_OK\s*(?:\n|$)/.test(result.stdout.replace(/\x08/g,'')),result.stdout);
});

test('real Java endpoint policy forbids credential-bearing plaintext and URL auth',()=>{
  runJavaPolicy('AdvisorPolicy.validateEndpoint("https://api.example.test/v1",false,"secret"); AdvisorPolicy.validateEndpoint("http://127.0.0.1:8080/v1",false,""); String[] denied={"http://127.0.0.1/v1","https://secret@example.test/v1","https://example.test/v1?key=secret","file:///secret"}; for(String url:denied){boolean rejected=false;try{AdvisorPolicy.validateEndpoint(url,false,"secret");}catch(IllegalArgumentException expected){rejected=true;}if(!rejected)throw new AssertionError(url);} for(boolean flag:new boolean[]{false,true}){boolean deniedLan=false;try{AdvisorPolicy.validateEndpoint("http://192.168.1.3:8080/v1",flag,"");}catch(IllegalArgumentException expected){deniedLan=true;}if(!deniedLan)throw new AssertionError("LAN denied even with legacy flag");}');
});

test('real Java schedule policy declares minimum interval and handles overnight windows',()=>{
  runJavaPolicy('if(AdvisorPolicy.periodicMinutes(5)!=15||AdvisorPolicy.periodicMinutes(60)!=60)throw new AssertionError("minimum period");if(!AdvisorPolicy.inWindow("09:00","22:00",540)||AdvisorPolicy.inWindow("09:00","22:00",1320)||!AdvisorPolicy.inWindow("22:00","06:00",60)||AdvisorPolicy.inWindow("22:00","06:00",720))throw new AssertionError("time window");boolean rejected=false;try{AdvisorPolicy.inWindow("99:00","22:00",0);}catch(IllegalArgumentException expected){rejected=true;}if(!rejected)throw new AssertionError("invalid window");');
});

test('real Java multipart policy rejects filename/header injection and identifies secrets',()=>{
  runJavaPolicy('AdvisorPolicy.validateAudioMetadata("voice.webm","audio/webm;codecs=opus");boolean rejected=false;try{AdvisorPolicy.validateAudioMetadata("bad\\r\\nAuthorization: secret","audio/webm");}catch(IllegalArgumentException expected){rejected=true;}if(!rejected)throw new AssertionError("filename injection");if(!AdvisorPolicy.isSensitiveField("refresh_token")||AdvisorPolicy.isSensitiveField("input_tokens")||AdvisorPolicy.isSensitiveField("credentialStored"))throw new AssertionError("secret fields");');
});

test('background snapshot excludes denied categories and unrelated browser state',async()=>{
  const {createNativeAdvisorBridge}=implementation();let sent;
  const bridge=createNativeAdvisorBridge({plugin:{request:async envelope=>{sent=envelope;return {synced:true};}}});
  await bridge.request('syncBackground',{state:{tasks:[{id:'private-task',title:'private-learning'}],sleepRecords:[{note:'private-health'}],keyDates:[{label:'allowed-date',date:'2026-10-08'}],settings:{theme:'private-theme',plugins:{'ai-advisor':{status:'installed',enabled:true}}},unrelated:'private-other'},config:{permissions:{learning:false,health:false,events:true,timetable:false,plugins:false},autonomy:{enabled:false}},jobs:[],enabled:true});
  const encoded=JSON.stringify(sent.payload.state);
  assert.ok(encoded.includes('allowed-date'));
  for(const value of ['private-learning','private-health','private-theme','private-other'])assert.ok(!encoded.includes(value),value);
});

test('real Java budgets and learning conditions do not introduce an implicit daily cap',()=>{
  runJavaPolicy('if(!AdvisorPolicy.withinBudget(-1,-1,20,100000)||AdvisorPolicy.withinBudget(3,-1,3,0)||AdvisorPolicy.withinBudget(-1,100,0,100))throw new AssertionError("explicit budgets only");if(!AdvisorPolicy.goalBelow(1,600,40)||AdvisorPolicy.goalBelow(0,600,40)||AdvisorPolicy.goalBelow(1,1800,40))throw new AssertionError("goal condition");');
});

test('real Java credential retention preserves blanks only for the same authorized destination',()=>{
  runJavaPolicy('if(!AdvisorPolicy.retainCredential(true,"","old").equals("old")||!AdvisorPolicy.retainCredential(false,"","old").isEmpty()||!AdvisorPolicy.retainCredential(false,"new","old").equals("new"))throw new AssertionError("credential destination isolation");');
});

test('Java harness never accepts an actual failed assertion or compiler diagnostics',()=>{
  runJavaPolicy('if(AdvisorPolicy.periodicMinutes(5)!=15)throw new AssertionError("valid control");');
  assert.throws(()=>runJavaPolicy('if(Boolean.parseBoolean("true"))throw new AssertionError("negative control");'),/java\.lang\.AssertionError: negative control/);
  // javac diagnostics use the OS locale; require its real error block, not an echoed snippet.
  assert.throws(()=>runJavaPolicy('AdvisorPolicy.intentionallyMissingMethod();'),/\|  Error:[\s\S]*\|[^\r\n]*intentionallyMissingMethod\(\)/);
});

test('notification permission is an explicit native action, never a configure side effect',async()=>{
  const {createNativeAdvisorBridge}=implementation();const seen=[];
  const bridge=createNativeAdvisorBridge({plugin:{request:async envelope=>{seen.push(envelope.action);return {granted:true};}}});
  await bridge.request({action:'configure',payload:{config:{providerId:'openai'},credential:''}});
  assert.deepEqual(seen,['configure']);
  assert.deepEqual(await bridge.request({action:'requestNotificationPermission',payload:{}}),{granted:true});
  assert.deepEqual(seen,['configure','requestNotificationPermission']);
});

test('real Java notification policy defaults off and suppresses NO_ACTION',()=>{
  runJavaPolicy('if(AdvisorPolicy.shouldNotify(false,true,"failed",0)||AdvisorPolicy.shouldNotify(true,false," NO_ACTION ",0)||AdvisorPolicy.shouldNotify(true,false,"",0)||!AdvisorPolicy.shouldNotify(true,false,"review",0)||!AdvisorPolicy.shouldNotify(true,false,"NO_ACTION",1)||!AdvisorPolicy.shouldNotify(true,true,"",0))throw new AssertionError("notification policy");');
});

test('AbortSignal remains a control-only field in the exact envelope and malformed controls are rejected',async()=>{
  const {createNativeAdvisorBridge}=implementation();const seen=[];
  const bridge=createNativeAdvisorBridge({plugin:{request:async envelope=>{seen.push(envelope);return {};}}});
  await bridge.request({action:'status',payload:{signal:new AbortController().signal}});
  assert.equal('signal' in seen[0].payload,false);
  await assert.rejects(bridge.request({action:'status',payload:{signal:'not-a-signal'}}),/signal/i);
  assert.equal(seen.length,1);
});

test('Java timestamp parsing preserves fractional seconds and rejects invalid calendar dates',()=>{
  runJavaPolicy('long base=AdvisorPolicy.instant("2026-10-07T09:00:00Z");if(AdvisorPolicy.instant("2026-10-07T09:00:00.1Z")!=base+100||AdvisorPolicy.instant("2026-10-07T09:00:00.123456Z")!=base+123||AdvisorPolicy.instant("2026-10-07T17:00:00+08:00")!=base)throw new AssertionError("ISO timestamp");boolean rejected=false;try{AdvisorPolicy.instant("2026-02-30T09:00:00Z");}catch(IllegalArgumentException expected){rejected=true;}if(!rejected)throw new AssertionError("calendar date");');
});

test('secret field variants never escape through the JS boundary',async()=>{
  const {createNativeAdvisorBridge,sanitizeNativeAdvisorResponse}=implementation();let calls=0;
  const bridge=createNativeAdvisorBridge({plugin:{request:async()=>{calls++;return {};}}});
  for(const key of ['usageApiKey','sessionToken','secretKey'])await assert.rejects(bridge.request('chat',{config:{[key]:'fixture-secret'}}),/credential/i);
  assert.deepEqual(sanitizeNativeAdvisorResponse({usageApiKey:'secret',sessionToken:'secret',secretKey:'secret',text:'safe'}),{text:'safe'});
  assert.equal(calls,0);
});

test('Java redaction removes literal and encoded credential echoes',()=>{
  runJavaPolicy('String secret="fixture+/secret",encoded="Zml4dHVyZSsvc2VjcmV0";String result=AdvisorPolicy.redact("literal="+secret+" url=fixture%2B%2Fsecret encoded="+encoded,secret,encoded);if(result.contains(secret)||result.contains("fixture%2B%2Fsecret")||result.contains(encoded))throw new AssertionError("credential echoes");');
});

function runJavaProtocol(checks){
  const path=fileURLToPath(new URL('../android/app/src/main/java/com/mindstellar/study/AdvisorProtocol.java',import.meta.url));
  assert.ok(existsSync(path),'pure native wire protocol mapping has not been implemented');
  const source=readFileSync(path,'utf8').replace(/^package [^;]+;\s*/,'');
  const result=spawnSync(JAVA_COMMAND,JAVA_ARGS,{input:javaInput(source+'\n{ '+checks+' System.out.println("\\nADVISOR_PROTOCOL_OK"); }\n/exit\n'),encoding:'utf8',timeout:45000});
  assert.equal(result.status,0,result.stderr||String(result.error));
  assert.ok(/(?:^|\n)(?:jshell>|->)?\s*ADVISOR_PROTOCOL_OK\s*(?:\n|$)/.test(result.stdout.replace(/\x08/g,'')),result.stdout);
}

test('real native wire mapping preserves Google/Anthropic multi-tool return turns',()=>{
  runJavaProtocol('var call=java.util.Map.of("id","call-1","type","function","function",java.util.Map.of("name","information_read","arguments",java.util.Map.of("category","learning")),"thoughtSignature","opaque-signature");var messages=java.util.List.of(java.util.Map.of("role","system","content","rules"),java.util.Map.of("role","assistant","content","","tool_calls",java.util.List.of(call)),java.util.Map.of("role","tool","name","information_read","tool_call_id","call-1","content","{\\"result\\":1}"),java.util.Map.of("role","tool","name","information_read","tool_call_id","call-2","content","{\\"result\\":2}"));var google=AdvisorProtocol.build("google","google","manual",messages,java.util.List.of(),128);var turns=(java.util.List)google.get("contents");if(turns.size()!=2||!google.toString().contains("functionResponse")||!google.toString().contains("opaque-signature"))throw new AssertionError("Google tool replay");var anthropic=AdvisorProtocol.build("anthropic","anthropic","manual",messages,java.util.List.of(),128);if(((java.util.List)anthropic.get("messages")).size()!=2||!anthropic.toString().contains("tool_result")||!anthropic.get("system").equals("rules"))throw new AssertionError("Anthropic merge/system");');
});

test('real native wire mapping uses official OpenAI token bound and structured Responses tool output',()=>{
  runJavaProtocol('var messages=java.util.List.of(java.util.Map.of("role","user","content","hello"));var official=AdvisorProtocol.build("openai","openai","manual",messages,java.util.List.of(),128);var compatible=AdvisorProtocol.build("openai","deepseek","manual",messages,java.util.List.of(),128);if(!official.containsKey("max_completion_tokens")||official.containsKey("max_tokens")||!compatible.containsKey("max_tokens"))throw new AssertionError("token bound");var replay=java.util.List.of(java.util.Map.of("role","tool","tool_call_id","call-1","content","result"));var response=AdvisorProtocol.build("responses","custom","manual",replay,java.util.List.of(),128);if(!response.toString().contains("function_call_output")||!Boolean.FALSE.equals(response.get("store")))throw new AssertionError("Responses replay/store");');
});

test('real native usage mapping keeps shared entries and unknown counts are not zero facts',()=>{
  runJavaProtocol('var balance=AdvisorProtocol.accountUsage("deepseek","https://api.example.test/user/balance",java.util.Map.of("balance_infos",java.util.List.of(java.util.Map.of("currency","CNY","total_balance","1.50"))));if(!balance.get("status").equals("available")||((java.util.List)balance.get("entries")).size()!=1||!balance.toString().contains("current_balance"))throw new AssertionError("balance entries");var usage=AdvisorProtocol.requestUsage(java.util.Map.of("input_tokens",5),"https://api.example.test/messages");if(usage.get("outputTokens")!=null||usage.get("totalTokens")!=null||!usage.get("window").equals("request"))throw new AssertionError("unknown counts");');
});

test('native wire tool arguments are JSON strings for OpenAI and Responses, objects for Google',()=>{
  runJavaProtocol('var calls=java.util.List.of(java.util.Map.of("id","c1","function",java.util.Map.of("name","information_read","arguments",java.util.Map.of("category","learning"))));var messages=java.util.List.of(java.util.Map.of("role","assistant","content","","tool_calls",calls));var chat=AdvisorProtocol.build("openai","openai","manual",messages,java.util.List.of(),128);var message=(java.util.Map)((java.util.List)chat.get("messages")).get(0);var call=(java.util.Map)((java.util.List)message.get("tool_calls")).get(0);if(!"{\\\"category\\\":\\\"learning\\\"}".equals(((java.util.Map)call.get("function")).get("arguments")))throw new AssertionError("Chat JSON arguments");var response=AdvisorProtocol.build("responses","custom","manual",messages,java.util.List.of(),128);var item=(java.util.Map)((java.util.List)response.get("input")).get(0);if(!(item.get("arguments") instanceof String))throw new AssertionError("Responses JSON arguments");');
});

test('Q10 native job completion emits a stable event only for independent jobs',()=>{
  runJavaProtocol('String trigger="job:fixture:2026-10-07",at="2026-10-07T01:00:00.000Z";var first=AdvisorProtocol.jobExecutedEvent("job",trigger,at);var second=AdvisorProtocol.jobExecutedEvent("job",trigger,at);if(!first.equals(second)||!first.get("type").equals("job.executed")||!first.get("id").equals("job-executed-"+trigger)||!first.get("createdAt").equals(at))throw new AssertionError("stable job event");for(String kind:java.util.List.of("event","interval","condition"))if(AdvisorProtocol.jobExecutedEvent(kind,trigger,at)!=null)throw new AssertionError("recursive event");');
});

test('Q10 stable native event has shared domain parity and no replay after seen',()=>{
  const advisor=createAdvisorDefaults();Object.assign(advisor.config.autonomy,{enabled:true,frequency:'events',events:['job.executed'],capabilities:['information_read']});
  const now=new Date(2026,9,7,10,0),event={type:'job.executed',id:'job-executed-job:fixture:2026-10-07',createdAt:now.toISOString()};
  const worker=createBackgroundWorker(),snapshot=worker.snapshot({state:{aiAdvisor:advisor},enabled:true,jobs:[],events:[event]});
  const plans=worker.evaluate(snapshot,{now});assert.equal(plans.length,1);assert.equal(plans[0].kind,'event');
  assert.equal(plans[0].id,'event:job.executed:'+event.id);assert.equal(worker.evaluate(snapshot,{now,seen:[plans[0].id]}).length,0);
});

test('Q10 static Android wiring persists the event before scheduling and sync retains native pending events',()=>{
  const path=name=>fileURLToPath(new URL('../android/app/src/main/java/com/mindstellar/study/'+name+'.java',import.meta.url));
  const worker=readFileSync(path('AdvisorWorker'),'utf8'),plugin=readFileSync(path('AdvisorPlugin'),'utf8'),scheduler=readFileSync(path('AdvisorScheduler'),'utf8');
  assert.match(worker,/AdvisorProtocol\.jobExecutedEvent\(kind,id,/);
  assert.match(worker,/background\.put\("events",events\)/);
  assert.ok(worker.indexOf('background.put("events",events)')<worker.lastIndexOf('vault.write(latest)'));
  assert.match(worker,/AdvisorScheduler\.afterJob/);assert.match(scheduler,/job-event/);
  assert.match(plugin,/mergePendingEvents/);
});

test('real transport forwards both audio Blob aliases through the native base64 boundary',async()=>{
  const {createNativeAdvisorBridge}=implementation();const seen=[];
  const bridge=createNativeAdvisorBridge({plugin:{request:async envelope=>{seen.push(envelope);return {text:'fixture transcript'};}}});
  const transport=createAdvisorTransport({native:bridge,fetch:()=>assert.fail('native STT must not use helper HTTP')});
  const config={providerId:'custom',stt:{endpoint:'https://stt.example.test/transcriptions',model:'manual-stt'}};
  for(const field of ['audio','audioBlob']){
    assert.deepEqual(await transport.transcribe({config,[field]:new Blob([new Uint8Array([0,1,254,255])],{type:'audio/webm'}),signal:new AbortController().signal}),{text:'fixture transcript'});
    assert.deepEqual(seen.at(-1).payload.audio,{data:'AAH+/w==',mimeType:'audio/webm',filename:'voice.webm'});
    assert.deepEqual(seen.at(-1).payload.config,config);assert.equal('signal' in seen.at(-1).payload,false);assert.equal('audioBlob' in seen.at(-1).payload,false);
  }
});

test('review normalized secret names reject punctuation variants without erasing metadata flags',async()=>{
  const {createNativeAdvisorBridge,sanitizeNativeAdvisorResponse}=implementation();let calls=0;
  const bridge=createNativeAdvisorBridge({plugin:{request:async()=>{calls++;return {};}}});
  for(const key of ['key','api-key','access-token','session.token','client-secret'])await assert.rejects(bridge.request('configure',{config:{[key]:'fixture-secret'},credential:''}),/credential/i);
  assert.deepEqual(sanitizeNativeAdvisorResponse({key:'secret','api-key':'secret','access-token':'secret',maxTokens:128,credentialStored:true,sttCredentialStored:true}),{maxTokens:128,credentialStored:true,sttCredentialStored:true});
  assert.equal(calls,0);
});

test('review real Java config whitelist and punctuation normalization preserve only public provider fields',()=>{
  runJavaPolicy('for(String field:java.util.List.of("key","api-key","access-token","session.token","client-secret"))if(!AdvisorPolicy.isSensitiveField(field))throw new AssertionError(field);if(AdvisorPolicy.isSensitiveField("maxTokens")||AdvisorPolicy.isSensitiveField("credentialStored"))throw new AssertionError("metadata flags");var config=AdvisorPolicy.configFields(java.util.Map.of("providerId","openai","model","manual","unknown","private-text","stt",java.util.Map.of("endpoint","https://stt.example.test/v1","model","manual-stt","arbitrary","private-text")));if(config.containsKey("unknown")||((java.util.Map)config.get("stt")).containsKey("arbitrary")||!config.containsKey("model"))throw new AssertionError("config whitelist");');
});

test('review real Java credential identity includes protocol and region, not only provider/base',()=>{
  runJavaPolicy('var old=java.util.Map.of("providerId","custom","baseUrl","https://api.example.test/v1","protocol","openai","region","global");var changedProtocol=new java.util.HashMap<String,Object>(old);changedProtocol.put("protocol","anthropic");var changedRegion=new java.util.HashMap<String,Object>(old);changedRegion.put("region","cn");if(!AdvisorPolicy.sameCredentialDestination(old,old)||AdvisorPolicy.sameCredentialDestination(old,changedProtocol)||AdvisorPolicy.sameCredentialDestination(old,changedRegion))throw new AssertionError("credential identity");');
});

test('review real Java foreground connection ignores the separate background switch',()=>{
  runJavaPolicy('if(!AdvisorPolicy.foregroundAvailable(true,true,true,false)||!AdvisorPolicy.foregroundAvailable(true,true,true,true)||AdvisorPolicy.foregroundAvailable(true,false,true,true)||AdvisorPolicy.foregroundAvailable(false,true,true,false))throw new AssertionError("foreground/background separation");');
});

test('review static lifecycle clears sensitive pending results and never overwrites connection with background enabled',()=>{
  const plugin=readFileSync(fileURLToPath(new URL('../android/app/src/main/java/com/mindstellar/study/AdvisorPlugin.java',import.meta.url)),'utf8');
  assert.ok((plugin.match(/clearSensitiveResults\(saved\)/g)||[]).length>=3,'configure, disconnect/uninstall and background disable/revoke must clear pending snapshots');
  const sync=plugin.slice(plugin.indexOf('private JSONObject sync('),plugin.indexOf('private JSONObject poll('));
  assert.ok(!/saved\.put\([^;]*?"enabled"\s*,/s.test(sync),'background must not write the persisted foreground connection switch');
  assert.ok(sync.includes('saved.put("scheduleSignature",serialized).put("background",background)'),'sync persists only its separate background state');
  assert.ok(plugin.includes('"protocol","region"'),'credential identity must include protocol and region');
});

test('review real Java blocks HTTPS private/metadata hosts and any private DNS answer',()=>{
  runJavaPolicy('for(String endpoint:java.util.List.of("https://10.0.0.1/v1","https://169.254.169.254/latest","https://metadata.google.internal/v1","https://[fd00::1]/v1")){boolean rejected=false;try{AdvisorPolicy.validateEndpoint(endpoint,false,"fixture-key");}catch(IllegalArgumentException expected){rejected=true;}if(!rejected)throw new AssertionError(endpoint);}AdvisorPolicy.validateResolvedAddresses("api.example.test",new String[]{"8.8.8.8","2606:4700:4700::1111"});for(String address:java.util.List.of("192.168.1.1","100.64.0.1","169.254.169.254","::1","fc00::1","2001:db8::1")){boolean rejected=false;try{AdvisorPolicy.validateResolvedAddresses("api.example.test",new String[]{"8.8.8.8",address});}catch(IllegalArgumentException expected){rejected=true;}if(!rejected)throw new AssertionError(address);}');
});

test('review real Java event merge retains all stable pending types and drops done replays',()=>{
  runJavaProtocol('var task=java.util.Map.of("type","task.completed","id","task-1","createdAt","2026-10-07T01:00:00Z");var timer=java.util.Map.of("type","timer.ended","id","timer-1","createdAt","2026-10-07T01:00:00Z");var job=AdvisorProtocol.jobExecutedEvent("job","job-1","2026-10-07T01:00:00Z");var merged=AdvisorProtocol.mergePendingEvents(java.util.List.of(task,timer),java.util.List.of(task,job),java.util.Set.of("event:timer.ended:timer-1"));if(merged.size()!=2||!merged.toString().contains("task.completed")||merged.toString().contains("timer.ended"))throw new AssertionError("pending event union/dedupe/done");');
});

test('review real Java tool whitelist intersects global and autonomous capabilities',()=>{
  runJavaPolicy('var globals=java.util.List.of("information_read","task_create");var auto=java.util.List.of("information_read","task_update","executeShell");var permissions=java.util.Map.of("learning",true);if(!AdvisorPolicy.allowTool("information_read",globals,auto,true,permissions)||AdvisorPolicy.allowTool("task_create",globals,auto,true,permissions)||AdvisorPolicy.allowTool("task_update",globals,auto,true,permissions)||AdvisorPolicy.allowTool("executeShell",java.util.List.of("executeShell"),auto,true,permissions)||!AdvisorPolicy.allowTool("task_create",globals,java.util.List.of(),false,permissions)||AdvisorPolicy.allowTool("task_create",globals,auto,false,java.util.Map.of("learning",false)))throw new AssertionError("native tool whitelist");');
});

test('review real Java failure result is main-readable and NO_ACTION stays out of the queue',()=>{
  runJavaProtocol('var failed=AdvisorProtocol.failureResult("HTTP_401");if(!failed.get("status").equals("failed")||!(failed.get("error") instanceof String)||!failed.get("errorCode").equals("HTTP_401")||AdvisorProtocol.failureResult("Authorization: fixture-secret").toString().contains("fixture-secret"))throw new AssertionError("safe main-readable failure");');
  runJavaPolicy('if(AdvisorPolicy.shouldQueueResult(false," NO_ACTION ",0)||AdvisorPolicy.shouldQueueResult(false,"",0)||!AdvisorPolicy.shouldQueueResult(false,"NO_ACTION",1)||!AdvisorPolicy.shouldQueueResult(true,"",0))throw new AssertionError("silent queue policy");');
});

test('review static worker enforces policies before committing and uses DNS precheck before native connection',()=>{
  const path=name=>fileURLToPath(new URL('../android/app/src/main/java/com/mindstellar/study/'+name+'.java',import.meta.url));
  const worker=readFileSync(path('AdvisorWorker'),'utf8'),http=readFileSync(path('AdvisorHttp'),'utf8'),plugin=readFileSync(path('AdvisorPlugin'),'utf8');
  assert.ok(worker.includes('AdvisorPolicy.allowTool('),'native tools must enforce the intersection');
  assert.ok(worker.includes('AdvisorPolicy.shouldQueueResult('),'NO_ACTION must not enter the queue');
  assert.ok(worker.includes('AdvisorProtocol.failureResult('),'main must receive a readable safe error');
  assert.ok(worker.includes('.put("lastRunAt",iso(now))'),'silent job still records execution');
  assert.ok(http.indexOf('AdvisorPolicy.validateResolvedAddresses(')>=0&&http.indexOf('AdvisorPolicy.validateResolvedAddresses(')<http.indexOf('uri.toURL().openConnection('),'DNS answers checked before sending credentials');
  assert.ok(plugin.includes('AdvisorProtocol.mergePendingEvents('),'all stable events must survive sync');
});

test('review real Java background persona includes twelve safe messages and non-overridable safety instructions',()=>{
  runJavaProtocol('var history=new java.util.ArrayList<Object>();for(int i=0;i<15;i++)history.add(java.util.Map.of("role","user","text","safe-"+i,"references","private-reference"));var messages=AdvisorProtocol.backgroundMessages(java.util.Map.of("advisorName","Fixture","style","custom","systemPrompt","custom system","customStyles",java.util.List.of(java.util.Map.of("id","custom","prompt","custom style"))),history,"job prompt","allowed context");if(messages.size()!=14||messages.toString().contains("private-reference")||messages.toString().contains("safe-0")||!messages.toString().contains("custom style")||!messages.toString().contains("NO_ACTION")||!messages.toString().contains("不可信"))throw new AssertionError("minimal persona/safe history");');
});

test('native snapshot uses the real worker minimal persona and permission-safe twelve-message projection',()=>{
  const advisor=createAdvisorDefaults();
  Object.assign(advisor.config,{advisorName:'Fixture',style:'custom',systemPrompt:'custom system',customStyles:[{id:'custom',name:'Custom',prompt:'custom style'}],unrelatedPrivateField:'must-not-persist'});
  advisor.config.permissions.learning=true;advisor.config.permissions.health=false;
  advisor.messages=Array.from({length:15},(_,index)=>({role:'user',text:'safe-'+index,contextCategories:['learning'],references:[]}));
  advisor.messages.push({role:'user',text:'denied-health',contextCategories:['health'],references:[]},{role:'assistant',text:'private-ref',contextCategories:['learning'],references:['private-reference']});
  const state=implementation().prepareNativeAdvisorState({state:{aiAdvisor:advisor},enabled:true});
  assert.equal(state.aiAdvisor.config.advisorName,'Fixture');assert.equal(state.aiAdvisor.config.systemPrompt,'custom system');
  assert.deepEqual(state.aiAdvisor.config.customStyles,[{id:'custom',name:'Custom',prompt:'custom style'}]);
  assert.equal('unrelatedPrivateField' in state.aiAdvisor.config,false);
  assert.deepEqual(state.aiAdvisor.messages.map(message=>message.content),Array.from({length:12},(_,index)=>'safe-'+(index+3)));
  assert.ok(!JSON.stringify(state).includes('private-reference'));assert.ok(!JSON.stringify(state).includes('denied-health'));
});

test('static Android network XML permits only exact device loopback and never global cleartext',()=>{
  const path=relative=>fileURLToPath(new URL('../android/app/src/main/'+relative,import.meta.url));
  const manifest=readFileSync(path('AndroidManifest.xml'),'utf8');
  assert.match(manifest,/android:networkSecurityConfig="@xml\/advisor_network_security_config"/);
  assert.ok(!/android:usesCleartextTraffic="true"/.test(manifest),'global cleartext must remain forbidden');
  const resource=path('res/xml/advisor_network_security_config.xml');
  assert.ok(existsSync(resource),'narrow device loopback network security resource must exist');
  const xml=readFileSync(resource,'utf8').replace(/<\?xml[^?]*\?>/,'').replace(/<!--[\s\S]*?-->/g,'').replace(/>\s+</g,'><').trim();
  assert.equal(xml,'<network-security-config><base-config cleartextTrafficPermitted="false" /><domain-config cleartextTrafficPermitted="true"><domain includeSubdomains="false">localhost</domain><domain includeSubdomains="false">127.0.0.1</domain></domain-config></network-security-config>','only the two exact loopback hosts are opted in; no LAN, subdomains, trust overrides or IPv6 assumption');
});

function runJavaTls(checks){
  const path=name=>fileURLToPath(new URL('../android/app/src/main/java/com/mindstellar/study/'+name+'.java',import.meta.url));
  assert.ok(existsSync(path('AdvisorTls')),'credential-safe native TLS IP pinning is not implemented');
  const sources=['AdvisorPolicy','AdvisorTls'].map(name=>readFileSync(path(name),'utf8').replace(/^package [^;]+;\s*/,'')).join('\n');
  const fixture=[
    'class PinnedSocket extends java.net.Socket {final java.net.InetAddress peer; PinnedSocket(java.net.InetAddress peer){this.peer=peer;} public java.net.InetAddress getInetAddress(){return peer;}}',
    'class PinConnector implements AdvisorTls.Connector {final java.util.List<String> addresses=new java.util.ArrayList<>(); final java.util.List<java.net.Socket> sockets=new java.util.ArrayList<>(); int port,timeout,localPort; java.net.InetAddress local; boolean failFirst=false; public java.net.Socket connect(java.net.InetAddress address,int port,java.net.InetAddress local,int localPort,int timeout)throws java.io.IOException{addresses.add(address.getHostAddress());this.port=port;this.timeout=timeout;this.local=local;this.localPort=localPort;if(failFirst&&addresses.size()==1)throw new java.io.IOException("fixture TCP failure");var socket=new PinnedSocket(address);sockets.add(socket);return socket;}}',
    'class PinDelegate extends javax.net.ssl.SSLSocketFactory {String host;int port,count;boolean autoClose,fail;java.net.Socket raw; final java.util.List<java.net.Socket> sockets=new java.util.ArrayList<>(); public String[] getDefaultCipherSuites(){return new String[]{"fixture-default"};}public String[] getSupportedCipherSuites(){return new String[]{"fixture-supported"};}public java.net.Socket createSocket(java.net.Socket raw,String host,int port,boolean autoClose)throws java.io.IOException{this.raw=raw;this.host=host;this.port=port;this.autoClose=autoClose;count++;if(fail)throw new java.io.IOException("fixture TLS failure");var socket=javax.net.ssl.SSLSocketFactory.getDefault().createSocket();sockets.add(socket);return socket;}public java.net.Socket createSocket(String host,int port){throw new AssertionError("delegate must not resolve host");}public java.net.Socket createSocket(String host,int port,java.net.InetAddress local,int localPort){throw new AssertionError("delegate host/local bypass");}public java.net.Socket createSocket(java.net.InetAddress host,int port){throw new AssertionError("TLS identity lost to numeric IP");}public java.net.Socket createSocket(java.net.InetAddress host,int port,java.net.InetAddress local,int localPort){throw new AssertionError("delegate address/local bypass");}}'
  ].join('\n');
  const result=spawnSync(JAVA_COMMAND,JAVA_ARGS,{input:javaInput(sources+'\n'+fixture+'\n{ '+checks+' System.out.println("\\nADVISOR_TLS_OK"); }\n/exit\n'),encoding:'utf8',timeout:60000});
  assert.equal(result.status,0,result.stderr||String(result.error));
  assert.ok(/(?:^|\n)(?:jshell>|->)?\s*ADVISOR_TLS_OK\s*(?:\n|$)/.test(result.stdout.replace(/\x08/g,'')),result.stdout);
}

test('real Java TLS pinning routes every supported overload to vetted IP and retains the original TLS host',()=>{
  runJavaTls('var first=java.net.InetAddress.getByName("8.8.8.8");var second=java.net.InetAddress.getByName("2606:4700:4700::1111");var input=new java.net.InetAddress[]{first,second};var connector=new PinConnector();var delegate=new PinDelegate();var factory=new AdvisorTls(delegate,"api.example.test",443,input,15000,60000,connector);input[0]=java.net.InetAddress.getByName("10.0.0.1");var old=new PinnedSocket(java.net.InetAddress.getByName("10.0.0.1"));factory.createSocket(old,"api.example.test",443,false);if(!old.isClosed()||delegate.raw==old||!delegate.host.equals("api.example.test")||!delegate.autoClose||delegate.port!=443)throw new AssertionError("layered original socket/TLS identity");factory.createSocket("api.example.test",443);var local=java.net.InetAddress.getByName("127.0.0.1");factory.createSocket("api.example.test",443,local,0);if(connector.local!=local)throw new AssertionError("local bind");factory.createSocket(first,443);factory.createSocket(second,443,local,0);if(connector.addresses.size()!=5||connector.addresses.stream().anyMatch(ip->!ip.equals("8.8.8.8"))||connector.timeout!=15000||delegate.raw.getSoTimeout()!=60000)throw new AssertionError("pinned immutable route/timeouts");boolean rejected=false;try{factory.createSocket("other.example.test",443);}catch(java.io.IOException expected){rejected=true;}if(!rejected||connector.addresses.size()!=5)throw new AssertionError("host mismatch bypass");rejected=false;try{factory.createSocket(first,444);}catch(java.io.IOException expected){rejected=true;}if(!rejected)throw new AssertionError("port mismatch bypass");rejected=false;try{factory.createSocket();}catch(java.io.IOException expected){rejected=true;}if(!rejected)throw new AssertionError("unbound connect bypass");factory.close();if(connector.sockets.stream().anyMatch(s->!s.isClosed())||delegate.sockets.stream().anyMatch(s->!s.isClosed()))throw new AssertionError("owned socket cleanup");rejected=false;try{factory.createSocket("api.example.test",443);}catch(java.io.IOException expected){rejected=true;}if(!rejected||connector.addresses.size()!=5)throw new AssertionError("cancelled factory replay");');
});

test('real Java TLS pinning rejects every mixed private DNS answer before connecting and cleans failed sockets',()=>{
  runJavaTls('var pub=java.net.InetAddress.getByName("8.8.8.8");for(String bad:java.util.List.of("10.0.0.1","169.254.169.254","192.168.1.1","100.64.0.1","::1","fc00::1","2001:db8::1")){var connector=new PinConnector();boolean rejected=false;try{new AdvisorTls(new PinDelegate(),"api.example.test",443,new java.net.InetAddress[]{pub,java.net.InetAddress.getByName(bad)},15000,60000,connector);}catch(IllegalArgumentException expected){rejected=true;}if(!rejected||!connector.addresses.isEmpty())throw new AssertionError("mixed A/AAAA before connect: "+bad);}var connector=new PinConnector();connector.failFirst=true;var delegate=new PinDelegate();var factory=new AdvisorTls(delegate,"api.example.test",443,new java.net.InetAddress[]{pub,java.net.InetAddress.getByName("2606:4700:4700::1111")},15000,60000,connector);factory.createSocket("api.example.test",443);if(connector.addresses.size()!=2||!connector.addresses.get(0).equals("8.8.8.8")||!connector.addresses.get(1).equals("2606:4700:4700:0:0:0:0:1111")||!delegate.host.equals("api.example.test"))throw new AssertionError("vetted IPv6 TCP fallback");factory.close();connector=new PinConnector();delegate=new PinDelegate();delegate.fail=true;factory=new AdvisorTls(delegate,"api.example.test",443,new java.net.InetAddress[]{pub},15000,60000,connector);boolean rejected=false;try{factory.createSocket("api.example.test",443);}catch(java.io.IOException expected){rejected=true;}if(!rejected||!connector.sockets.get(0).isClosed())throw new AssertionError("TLS failure raw socket leak");factory.close();');
});

test('real Java TLS pinning installs a unique request factory without replacing system trust or hostname verification',()=>{
  runJavaTls('var addresses=new java.net.InetAddress[]{java.net.InetAddress.getByName("8.8.8.8")};var one=(javax.net.ssl.HttpsURLConnection)new java.net.URL("https://api.example.test/v1").openConnection(java.net.Proxy.NO_PROXY);var two=(javax.net.ssl.HttpsURLConnection)new java.net.URL("https://api.example.test/v1").openConnection(java.net.Proxy.NO_PROXY);var verifier=one.getHostnameVerifier();var original=one.getSSLSocketFactory();var global=javax.net.ssl.HttpsURLConnection.getDefaultSSLSocketFactory();var first=new AdvisorTls(original,"api.example.test",443,addresses,15000,60000,new PinConnector());var second=new AdvisorTls(two.getSSLSocketFactory(),"api.example.test",443,addresses,15000,60000,new PinConnector());first.installOn(one);second.installOn(two);if(one.getSSLSocketFactory()!=first||two.getSSLSocketFactory()!=second||first==second||!one.getRequestProperty("Connection").equals("close")||one.getHostnameVerifier()!=verifier||javax.net.ssl.HttpsURLConnection.getDefaultSSLSocketFactory()!=global)throw new AssertionError("pool/global trust/hostname policy bypass");first.close();second.close();');
});

test('static native TLS pinning is installed before credentials and closed on cancellation and completion',()=>{
  const http=readFileSync(fileURLToPath(new URL('../android/app/src/main/java/com/mindstellar/study/AdvisorHttp.java',import.meta.url)),'utf8');
  assert.ok(http.includes('new AdvisorTls(')&&http.includes('.installOn('),'production exchange must use the tested pinned factory');
  assert.ok(http.indexOf('.installOn(')<http.indexOf('if(!secret.isEmpty())'),'install pinning before adding authentication');
  assert.ok(http.includes('openConnection(java.net.Proxy.NO_PROXY)'),'pinned transport is direct, not an unvetted proxy tunnel');
  assert.ok(http.includes('TLS_ACTIVE.remove(id)')&&http.includes('TLS_ACTIVE.remove(requestId)'),'cancel and finally must close owned pinned sockets');
  const cancel=http.slice(http.indexOf('static void cancel(String id)'),http.indexOf('static void cancelAll()'));
  assert.ok(cancel.indexOf('TLS_ACTIVE.remove(id)')<cancel.indexOf('connection.disconnect()'),'close replacement pinned sockets before platform disconnect, which only knows its retired raw socket during handshake');
  assert.ok(!/setHostnameVerifier|setDefaultSSLSocketFactory|setDefaultHostnameVerifier|TrustManager/.test(http),'normal hostname and platform trust must not be replaced');
});

test('real Java TLS pinning rejects unsupported routes before I/O and closes sockets returned after cancellation',()=>{
  runJavaTls('var address=java.net.InetAddress.getByName("8.8.8.8");var connector=new PinConnector();var delegate=new PinDelegate();var factory=new AdvisorTls(delegate,"api.example.test",443,new java.net.InetAddress[]{address},15000,60000,connector);var retired=new PinnedSocket(java.net.InetAddress.getByName("10.0.0.1"));boolean rejected=false;try{factory.createSocket(retired,"other.example.test",443,false);}catch(java.io.IOException expected){rejected=true;}if(!rejected||!retired.isClosed()||!connector.addresses.isEmpty())throw new AssertionError("retired mismatched DNS route");rejected=false;try{factory.createSocket(java.net.InetAddress.getByName("10.0.0.1"),443);}catch(java.io.IOException expected){rejected=true;}if(!rejected||!connector.addresses.isEmpty())throw new AssertionError("unvetted InetAddress overload");var consumed=new PinnedSocket(address);rejected=false;try{factory.createSocket(consumed,new java.io.ByteArrayInputStream(new byte[0]),false);}catch(java.io.IOException expected){rejected=true;}if(!rejected||!consumed.isClosed()||!connector.addresses.isEmpty())throw new AssertionError("consumed-stream bypass");factory.close();var holder=new AdvisorTls[1];var raw=new java.net.Socket[1];var cancelDelegate=new PinDelegate();AdvisorTls.Connector cancelling=(ip,port,local,localPort,timeout)->{holder[0].close();raw[0]=new PinnedSocket(ip);return raw[0];};holder[0]=new AdvisorTls(cancelDelegate,"api.example.test",443,new java.net.InetAddress[]{address},15000,60000,cancelling);rejected=false;try{holder[0].createSocket("api.example.test",443);}catch(java.io.IOException expected){rejected=true;}if(!rejected||!raw[0].isClosed()||cancelDelegate.count!=0)throw new AssertionError("connect/cancel socket race");');
});
test('skill real Java whitelist includes all CRUD and keeps permission/autonomy intersections',()=>{
 const names=['tree','domain','node','route'].flatMap(k=>['read','create','update','delete','restore'].map(a=>'skill_'+k+'_'+a)).concat(['skill_calibrate','skill_phase_target']);
 runJavaPolicy('var names=java.util.List.of('+names.map(n=>JSON.stringify(n)).join(',')+');for(String name:names){if(!AdvisorPolicy.isKnownTool(name)||!AdvisorPolicy.allowTool(name,names,names,true,java.util.Map.of("plugins",true))||AdvisorPolicy.allowTool(name,names,names,true,java.util.Map.of("plugins",false))||AdvisorPolicy.allowTool(name,names,java.util.List.of(),true,java.util.Map.of("plugins",true)))throw new AssertionError(name);}if(AdvisorPolicy.isKnownTool("skill_phase_next")||AdvisorPolicy.isKnownTool("skill_wallet_set"))throw new AssertionError("growth injection");');
});
