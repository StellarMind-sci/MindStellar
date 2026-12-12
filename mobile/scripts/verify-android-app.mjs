import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Run only on an explicitly selected emulator. This writes QA data to that app.
const serial=process.argv[2];
if(!/^emulator-\d+$/.test(serial||''))throw Error('Pass the dedicated QA emulator serial.');
const mobile=fileURLToPath(new URL('../',import.meta.url));
const adb=path.join(mobile,'.toolchain/android-sdk/platform-tools/adb.exe');
const output=path.resolve(mobile,process.argv[3]||'../docs/qa/android-port-2026-11-13');mkdirSync(output,{recursive:true});
const app='com.mindstellar.study',checks=[];
const pass=message=>{checks.push(message);console.log('PASS '+message);};
const command=(...args)=>execFileSync(adb,['-s',serial,...args],{encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:4*1024*1024}).trim();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitAndroid(args,pattern){const until=Date.now()+30000;while(Date.now()<until){const text=command(...args);if(pattern.test(text))return text;await sleep(300);}throw Error('Android state timed out: '+pattern);}
const screenshot=name=>writeFileSync(path.join(output,name+'.png'),execFileSync(adb,['-s',serial,'exec-out','screencap','-p'],{windowsHide:true,timeout:60000,maxBuffer:16*1024*1024}));
async function connect(){
 await sleep(700);
 let target,port;const deadline=Date.now()+60000;
 while(Date.now()<deadline){try{const pid=command('shell','pidof','-s',app);port=command('forward','tcp:0','localabstract:webview_devtools_remote_'+pid);target=(await(await fetch('http://127.0.0.1:'+port+'/json')).json()).find(t=>t.type==='page'&&t.url.startsWith('https://localhost'));if(target)break;}catch{}if(port){command('forward','--remove','tcp:'+port);port=null;}await sleep(500);}
 assert.ok(target,'APK WebView debugging target');
 const socket=new WebSocket(target.webSocketDebuggerUrl),pending=new Map();let id=0;
 socket.onmessage=({data})=>{const m=JSON.parse(data),p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}};
 socket.onclose=()=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('WebView disconnected'));}pending.clear();};
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('WebView connection timed out')),15000);socket.onopen=()=>{clearTimeout(timer);resolve();};socket.onerror=e=>{clearTimeout(timer);reject(e);};});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error('CDP timeout: '+method));},45000);pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));});
 const run=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const wait=async expression=>{const end=Date.now()+45000;while(Date.now()<end){if(await run(expression))return;await sleep(150);}throw Error('Timed out: '+expression);};
 const click=selector=>run(`document.querySelector(${JSON.stringify(selector)}).click()`);
 const tap=async selector=>{await run(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center',behavior:'instant'})`);await sleep(150);const p=await run(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
 try{await call('Runtime.enable');await wait('!!window.MindStellarExperience?.navigation && !!window.__mindstellarNativeStorage');}catch(error){socket.close();command('forward','--remove','tcp:'+port);throw error;}
 return {run,wait,click,tap,call,close(){socket.close();command('forward','--remove','tcp:'+port);}};
}

let b;
try{
 command('shell','am','force-stop',app);command('shell','am','start','-n',app+'/.MainActivity');
 b=await connect();assert.equal(await b.run('__mindstellarNativeStorage.mode'),'sqlite');pass('APK launched offline with SQLite');
 await b.run('MindStellarExperience.ready');
 await b.run('MindStellarExperience.plugins.install("knowledge-base")');
 await b.tap('[data-mobile-tab="mobile-functions"]');await b.wait('document.querySelector(".page.active").id==="page-mobile-functions"');await sleep(300);await b.tap('[data-mobile-page="knowledge-base"]');
 await b.wait('document.querySelector(".page.active").id==="page-knowledge-base"');
 await b.wait('!!document.querySelector("#knowledge-workspace-frame").contentWindow?.knowledgeWorkspace');
 await b.run('document.querySelector("#knowledge-workspace-frame").contentWindow.knowledgeWorkspace.ready');
 await sleep(800);
 screenshot('native-knowledge');pass('Bundled knowledge plugin installs offline and renders in APK');
 const environment=await b.run('({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,top:getComputedStyle(document.documentElement).getPropertyValue("--safe-area-inset-top"),bottom:getComputedStyle(document.documentElement).getPropertyValue("--safe-area-inset-bottom"),userAgent:navigator.userAgent})');
 await b.tap('[data-mobile-tab="learning-clock"]');await b.wait('document.querySelector(".page.active").id==="page-learning-clock"');screenshot('native-learning');
 await b.tap('#task-input');await b.wait('document.body.classList.contains("mobile-keyboard-open")');
 assert.equal(await b.run('document.querySelector(".mobile-bottom-nav").checkVisibility()'),false);await waitAndroid(['shell','dumpsys','input_method'],/mInputShown=true/);await sleep(1500);screenshot('native-keyboard');pass('Real Android IME resizes content and hides bottom navigation');
 const title='Android APK 验收 '+Date.now();await b.call('Input.insertText',{text:title});
 command('shell','input','keyevent','4');await b.wait('!document.body.classList.contains("mobile-keyboard-open")');assert.equal(await b.run('document.querySelector(".page.active").id'),'page-learning-clock');checks.push('IME back closes keyboard before changing page');
 await b.tap('.task-add>button');await b.wait('document.querySelector("#task-edit-modal").classList.contains("open")');await b.click('#task-edit-modal [onclick="confirmAddTask()"]');
 await b.wait(`__mindstellarPageBridge.getState().tasks.some(t=>t.title===${JSON.stringify(title)})`);
 await b.run('__mindstellarNativeStorage.flush()');b.close();b=null;command('shell','am','force-stop',app);command('shell','am','start','-n',app+'/.MainActivity');b=await connect();
 assert.equal(await b.run(`__mindstellarPageBridge.getState().tasks.some(t=>t.title===${JSON.stringify(title)})`),true);checks.push('Task survives force-stop and cold restart in SQLite');
 await b.tap('[data-mobile-tab="mobile-functions"]');await b.click('[data-mobile-page="report"]');command('shell','input','keyevent','4');await b.wait('document.querySelector(".page.active").id==="page-mobile-functions"');checks.push('Android back returns from report to functions');
 await b.tap('[data-mobile-tab="mobile-settings"]');await b.click('[data-mobile-setting="data"]');command('shell','input','keyevent','4');await b.wait('document.querySelector(".page.active").id==="page-mobile-settings"');screenshot('native-settings');checks.push('Android back returns from settings detail to settings list');
 await b.click('[data-mobile-product="search"]');await b.run(`(()=>{const input=document.querySelector('.settings-search-dialog input');input.value='心流';input.dispatchEvent(new Event('input',{bubbles:true}));})()`);await b.click('[data-settings-results] button');await b.wait('!!document.querySelector("#product-flow")');assert.equal(await b.run('document.querySelector(".page.active").id'),'page-settings');
 await b.click('[data-flow-settings-entry]');await b.wait('!!document.querySelector("dialog[open] [data-new-value]")');command('shell','input','keyevent','4');await b.wait('!document.querySelector("dialog[open]")');command('shell','input','keyevent','4');await b.wait('document.querySelector(".page.active").id==="page-mobile-settings"');
 for(const id of ['help','feedback','about']){await b.click('[data-mobile-product="'+id+'"]');await b.wait('document.querySelector("#product-'+id+'").open');screenshot('native-parity-'+id);command('shell','input','keyevent','4');await b.wait('document.querySelector(".page.active").id==="page-mobile-settings"');}
 await b.click('[data-mobile-product="about"]');assert.ok((await b.run('document.querySelector("#product-about .about-version").textContent')).includes('1.1.1'));await b.click('[data-share]');await waitAndroid(['shell','dumpsys','activity','activities'],/(?:mResumedActivity|topResumedActivity)[^\n]*(?:ChooserActivity|ResolverActivity)/);screenshot('native-product-share');command('shell','input','keyevent','4');pass('New Android settings search, flow list, help, feedback, about and native product sharing work');
 await b.tap('[data-mobile-tab="timetable"]');await b.click('[data-v2-action="open-timetable-settings"]');assert.equal(await b.run('document.querySelector("#timetable-v2-drawer").open'),true);command('shell','input','keyevent','4');await b.wait('!document.querySelector("#timetable-v2-drawer").open');checks.push('Android back closes timetable editor before navigating');
 await b.run(`window.nativeShareResult='pending';__mindstellarNativeStorage.shareTimetableFile({name:'android-acceptance.json',type:'application/json',data:btoa(JSON.stringify({test:true}))}).then(()=>nativeShareResult='returned',()=>nativeShareResult='cancelled');void 0`);
 await waitAndroid(['shell','dumpsys','activity','activities'],/(?:mResumedActivity|topResumedActivity)[^\n]*(?:ChooserActivity|ResolverActivity)/);await sleep(1500);screenshot('native-share-sheet');assert.equal(command('shell','run-as',app,'cat','cache/timetables/android-acceptance.json'),'{"test":true}');command('shell','input','keyevent','4');pass('Native JSON export opens Android share chooser with the exact cache bytes');
 await b.run('MindStellarAppearance.update({mode:"dark"})');await b.wait('document.documentElement.dataset.appearanceScheme==="dark"');await sleep(1000);screenshot('native-dark');checks.push('Dark appearance propagates to native system bars');await b.run('MindStellarAppearance.update({mode:"light"})');
 await b.run('__mindstellarNativeStorage.flush()');b.close();b=null;command('install','-r',path.join(mobile,'android/app/build/outputs/apk/debug/app-debug.apk'));command('shell','am','start','-n',app+'/.MainActivity');b=await connect();assert.equal(await b.run(`__mindstellarPageBridge.getState().tasks.some(t=>t.title===${JSON.stringify(title)})`),true);checks.push('APK reinstall with -r preserves SQLite task');
 writeFileSync(path.join(output,'native-results.json'),JSON.stringify({time:new Date().toISOString(),serial,android:command('shell','getprop','ro.build.version.release'),environment,checks},null,2));console.log(JSON.stringify({passed:checks.length,checks}));
}catch(error){try{screenshot('native-failure');}catch{}writeFileSync(path.join(output,'native-failure.txt'),String(error.stack));throw error;}
finally{b?.close();}
