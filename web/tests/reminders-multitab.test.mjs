import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';
async function secondTab(b,url){
 const port=(await readFile(join(b.profile,'DevToolsActivePort'),'utf8')).split('\n')[0];
 const {targetId}=await b.call('Target.createTarget',{url:'about:blank'});
 const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const socket=new WebSocket(tabs.find(t=>t.id===targetId).webSocketDebuggerUrl),pending=new Map();let id=0;
 await new Promise((res,rej)=>{socket.onopen=res;socket.onerror=rej;});
 socket.onmessage=({data})=>{const message=JSON.parse(data),p=pending.get(message.id);if(p){pending.delete(message.id);message.error?p.reject(Error(JSON.stringify(message.error))):p.resolve(message.result);}};
 const call=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await call('Network.enable');await call('Network.setBlockedURLs',{urls:['https://*']});await call('Page.navigate',{url});
 for(let i=0;i<120;i++){if(await run('!!window.MindStellarExperience'))break;if(i===119)throw Error('second tab timeout');await new Promise(r=>setTimeout(r,50));}
 return {run,close:()=>socket.close()};
}
test('native Web Locks deliver once across tabs, source completion merges latest state, and appearance sync keeps page alive',{timeout:90000},async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 const server=createServer(async(req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!path.startsWith(root.endsWith(sep)?root:root+sep))throw Error('invalid path');const body=await readFile(path);res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2'})[extname(path)]||'application/octet-stream'});res.end(body);}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port+'/'+encodeURIComponent('知星MindStellar-v1.0.html');let b,two;
 try{
  b=await startChrome();await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url});await b.waitFor('!!window.MindStellarExperience');
  two=await secondTab(b,url);
  const setup=`window.__notifications=0;window.Notification=class{static permission='granted';constructor(){window.__notifications++;}close(){}};window.__aliveMarker='preserved';`;
  await b.run(setup);await two.run(setup);
  const due=Math.ceil(Date.now()/60000)*60000+60000;
  await b.run(`window.__mindstellarExperienceApi.commit(s=>{const d=new Date(${due}),pad=n=>String(n).padStart(2,'0');s.tasks=[{id:'cross-task',title:'原任务',priority:'medium',completed:false}];s.reminders={version:1,settings:{banner:false,system:true,sound:false},conditionState:{},lastTick:${due-60000},history:[],rules:[{id:'cross-rule',title:'只投递一次',source:{type:'custom'},kind:'time',date:d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),time:pad(d.getHours())+':'+pad(d.getMinutes()),triggers:[{anchor:'start',offsetMinutes:0}],repeat:{frequency:'once'},createdAt:${due-60000}}]};})`);
  await Promise.all([b.run(`window.MindStellarExperience.reminders.tick(${due+1})`),two.run(`window.MindStellarExperience.reminders.tick(${due+1})`)]);
  assert.equal((await b.run('window.__notifications'))+(await two.run('window.__notifications')),1);
  assert.equal(await b.run('JSON.parse(localStorage.getItem("studyCockpitData_v2")).reminders.history.length'),1);
  await b.run(`window.__mindstellarExperienceApi.commit(s=>{s.reminders.history.push({id:'cross-complete',ruleId:'cross-rule',title:'完成原任务',at:${due},source:{type:'task',id:'cross-task'},status:'delivered'});}).then(()=>window.__stale=structuredClone(window.__mindstellarExperienceApi.getState()))`);
  await two.run(`window.MindStellarExperience.reminders.tick(${due+2}).then(()=>window.__mindstellarExperienceApi.commit(s=>s.tasks.push({id:'new-other-tab',title:'其他标签新任务',completed:false})))`);
  await b.run('window.__mindstellarPageBridge.replaceState(window.__stale);window.MindStellarExperience.reminders.action("cross-complete","complete")');
  const saved=await b.run('JSON.parse(localStorage.getItem("studyCockpitData_v2"))');
  assert.ok(saved.tasks.some(t=>t.id==='new-other-tab'),'completion preserves a new task absent in stale in-memory state');
  assert.equal(saved.tasks.find(t=>t.id==='cross-task').completed,true);assert.equal(saved.spHistory.filter(x=>x.reason.includes('原任务')).length,1);
  await b.run('window.MindStellarExperience.reminders.action("cross-complete","complete")');
  assert.equal(await b.run('window.__mindstellarExperienceApi.getState().spHistory.filter(x=>x.reason.includes("原任务")).length'),1);
  await two.run('openSettings();selectSettingsSection("other");document.querySelector(".settings-appearance-card details").open=true;document.querySelector("[data-appearance-mode=dark]").click()');
  await b.waitFor('document.documentElement.dataset.appearanceScheme==="dark"');assert.equal(await b.run('window.__aliveMarker'),'preserved');
  await b.run('openSettings();selectSettingsSection("reminders");document.querySelector("[data-reminder-tab=settings]").click();window.Notification=class{static permission="denied";static requestPermission(){window.__requested=true;return Promise.resolve("denied");}}');
  await b.click('[data-permission]');await b.waitFor('window.__requested===true');
  assert.equal(await b.run('typeof window.MindStellarExperience.reminders.openEditor'),'function');
  assert.deepEqual(b.exceptions,[]);
 }finally{two?.close();await b?.close();await new Promise(r=>server.close(r));}
});
