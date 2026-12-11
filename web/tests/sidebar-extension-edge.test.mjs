import assert from 'node:assert/strict';
import test from 'node:test';
import {spawn} from 'node:child_process';
import {cp,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,join} from 'node:path';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';
import {menus} from '../browser-extension/sidebar-background.mjs';

const extension=fileURLToPath(new URL('../browser-extension',import.meta.url));
const extensionOrigin='chrome-extension://bbigkcighbgfalmlffmkojlncoachiip';
const channel='mindstellar-sidebar/v1';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn){
  for(let i=0;i<100;i++){const value=await fn();if(value)return value;await delay(50);}
  throw Error('Waiting for browser result timed out: '+fn.toString().slice(0,120));
}
test('unpacked Edge binds the chosen tab, enforces consent and imports the original file bytes',{timeout:100000},async()=>{
  const fixture=await mkdtemp(join(tmpdir(),'mindstellar-transport-'));
  await cp(extension,fixture,{recursive:true,filter:path=>basename(path)!=='workspace'});
  await mkdir(join(fixture,'workspace'));
  await writeFile(join(fixture,'workspace','index.html'),'<!doctype html><title>工作区测试</title><script src="fixture.js" defer></script>');
  await writeFile(join(fixture,'workspace','fixture.js'),`const channel='mindstellar-sidebar/v1',replies=new Map();
window.command=request=>parent.postMessage({channel,...request},location.origin);
window.reply=id=>replies.get(id);
window.addEventListener('message',event=>{
  if(event.source!==parent||event.origin!==location.origin||event.data?.channel!==channel)return;
  const data=event.data;
  if(data.type==='capture'){
    command({type:'capture-received',id:data.id});
    command({type:'capture-result',id:data.id,ok:true});
  }
  replies.set(data.id,data);
});
command({type:'ready',advisorInstalled:true});`);
  const server=createServer(async(req,res)=>{
    if(req.url==='/file.txt'){
      assert.match(req.headers.cookie||'',/session=owned/);res.writeHead(200,{'Content-Type':'text/plain'});res.end('fixture file');return;
    }
    res.setHeader('Content-Type','text/html;charset=utf-8');
      res.setHeader('Set-Cookie','session=owned; Path=/; SameSite=Lax');
      res.end('<title>学习材料</title><main><h1>三角函数</h1><p>测试正文</p><form onsubmit="event.preventDefault()"><label>笔记<input name="note" value="original"></label><button aria-expanded="false" onclick="window.clicks=(window.clicks||0)+1">提交</button></form><details><summary>更多</summary>资料</details><a href="/logout">退出</a><input type="password" value="hidden-secret"><textarea hidden>secret textarea</textarea></main>');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const site='http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser=await startChrome({spawn:(exe,args,opts)=>spawn(process.env.EXTENSION_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',[...args.slice(0,-1),'--disable-extensions-except='+fixture,'--load-extension='+fixture,'about:blank'],opts)});
    const evalAt=async(sessionId,expression)=>{
      const r=await browser.call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true},sessionId);
      if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;
    };
    const attach=async id=>(await browser.call('Target.attachToTarget',{targetId:id,flatten:true})).sessionId;
    const worker=await until(async()=>(await browser.call('Target.getTargets')).targetInfos.find(t=>t.url===extensionOrigin+'/background.mjs'));
    assert.ok(worker.targetId);
    const workerSession=await attach(worker.targetId);
    const w=expression=>evalAt(workerSession,expression);
    await browser.call('Network.setBlockedURLs',{urls:[]});await browser.call('Page.navigate',{url:site+'/source'});
    await browser.waitFor('document.querySelector("h1")?.textContent==="三角函数"');
    const source=(await browser.call('Target.getTargets')).targetInfos.find(t=>t.url===site+'/source');
    const target=(await browser.call('Target.createTarget',{url:extensionOrigin+'/sidepanel.html',background:true})).targetId;
    const session=await attach(target),panel=expression=>evalAt(session,expression);
    await browser.call('Target.activateTarget',{targetId:source.targetId});
    const frame='document.querySelector("#app").contentWindow';
    await until(()=>panel('typeof document.querySelector("#app")?.contentWindow?.command==="function"'));
    const reply=id=>panel(frame+'.reply('+JSON.stringify(id)+')');
    const command=async(method,params={})=>{
      const id=crypto.randomUUID();
      await panel(frame+'.command('+JSON.stringify({id,type:'request',method,params})+')');
      return until(()=>reply(id));
    };
    const consent=async()=>{await until(()=>panel('!document.querySelector("#consent").hidden'));await panel('document.querySelector("#once").click()');};
    assert.equal((await command('page.begin')).result.url,site+'/source');
    const next=command('page.read');await consent();const read=(await next).result;
    assert.match(read.text,/测试正文/);assert.doesNotMatch(read.text,/hidden-secret|secret textarea/);
    await browser.run('(()=>{const nav=document.createElement("nav");nav.setAttribute("aria-label","分页");const next=document.createElement("button");next.textContent="下一页";next.onclick=()=>window.turns=(window.turns||0)+1;nav.append(next);document.body.append(nav)})()');
    const submit=read.controls.find(c=>c.label==='提交');
    assert.equal(submit.important,true);assert.equal(read.links[0].important,true);
    const other=(await browser.call('Target.createTarget',{url:site+'/other'})).targetId;
    await browser.call('Target.activateTarget',{targetId:other});
    assert.equal((await command('page.read')).result.url,site+'/source');
    const available=(await command('page.read')).result.controls,refreshed=available.find(c=>c.label==='提交');
    const paging=command('page.act',{action:'click',id:available.find(c=>c.label==='下一页').id});await consent();
    assert.equal((await paging).result.ok,true);assert.equal(await browser.run('window.turns'),1);
    const act=command('page.act',{action:'click',id:refreshed.id});
    const preview=(await act).result;assert.equal(preview.approvalRequired,true);
    await browser.run('document.querySelector("input[name=note]").value="changed"');
    assert.equal((await command('page.confirm',{token:preview.token})).ok,false);
    assert.equal(await browser.run('window.clicks||0'),0);
    const again=(await command('page.act',{action:'click',id:refreshed.id})).result;
    await command('page.end');
    assert.equal((await command('page.confirm',{token:again.token})).result.ok,true);
    assert.equal(await browser.run('window.clicks'),1);assert.equal((await command('page.confirm',{token:again.token})).ok,false);
    await command('page.stop');
    await browser.call('Target.activateTarget',{targetId:source.targetId});
    const tab=await w('chrome.tabs.query({active:true,lastFocusedWindow:true}).then(t=>({id:t[0].id,windowId:t[0].windowId}))');
    const id=crypto.randomUUID();
    await w('chrome.storage.session.set('+JSON.stringify({['sidebar-job/'+tab.windowId]:{id,time:Date.now(),action:'save-file',tabId:tab.id,title:'文件',url:site+'/source',link:site+'/file.txt'}})+')');
    await consent();const file=(await until(()=>reply(id))).capture;
    assert.equal(file.filename,'file.txt');assert.equal(Buffer.from(file.base64,'base64').toString(),'fixture file');
    await browser.run('(()=>{const a=document.createElement("a");a.download="讲义.txt";a.href=URL.createObjectURL(new Blob(["blob bytes"],{type:"text/plain"}));document.body.append(a);const b=document.createElement("a");b.href="/file.txt";b.download="另一份.txt";document.body.append(b)})()');
    const chooseId=crypto.randomUUID();
    await w('chrome.storage.session.set('+JSON.stringify({['sidebar-job/'+tab.windowId]:{id:chooseId,time:Date.now(),action:'save-file',discover:true,tabId:tab.id,title:'文件',url:site+'/source'}})+')');
    await consent();
    await until(()=>panel('document.querySelector("#files").open'));
    await browser.call('Target.activateTarget',{targetId:target});
    assert.equal(await panel('document.querySelector("#file-list").options.length'),2);
    await panel('document.querySelector("#files button[value=select]").click()');
    const chooseResult=await until(async()=>await reply(chooseId) || (await panel('document.querySelector("#status").textContent')) && {error:await panel('document.querySelector("#status").textContent')});
    assert.ok(chooseResult.capture,chooseResult.error);const chosen=chooseResult.capture;
    assert.equal(chosen.filename,'讲义.txt');assert.equal(Buffer.from(chosen.base64,'base64').toString(),'blob bytes');
    await browser.call('Target.activateTarget',{targetId:source.targetId});
    await command('page.begin');const nextInstruction=command('page.read');await consent();await nextInstruction;
    const newSite=site.replace('127.0.0.1','localhost');
    await browser.call('Page.navigate',{url:newSite+'/new-site'});
    await browser.waitFor('document.readyState==="complete" && location.hostname==="localhost"');
    const crossing=command('page.read');await until(()=>panel('!document.querySelector("#consent").hidden'));
    assert.equal(await panel('document.querySelector("#site").textContent'),newSite);
    await panel('document.querySelector("#deny").click()');assert.equal((await crossing).ok,false);
    await command('page.stop');
    const grants=await command('permissions.list');assert.deepEqual(grants.result.grants,[]);
    assert.ok(menus.some(m=>m.id==='timetable'));assert.ok(menus.some(m=>m.id==='save-document'));
    for(const [width,scheme] of [[320,'dark'],[420,'light']]){
      await browser.call('Emulation.setDeviceMetricsOverride',{width,height:780,mobile:false,deviceScaleFactor:1},session);
      await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:scheme}]},session);
      assert.equal(await panel('document.querySelector("#tools,#tools-toggle,#reconnect")===null'),true);
      assert.equal(await panel('document.documentElement.scrollWidth<=innerWidth'),true);
    }
    await browser.run('document.body.insertAdjacentHTML("beforeend","<table><tr><th>星期一</th><td>课程一</td></tr></table>")');
    const readTool=async selected=>{
      const result=command('academic.read');
      await until(()=>panel('!document.querySelector("#picker").hidden'));
      if(selected!==undefined){
        assert.equal(await panel('document.querySelector("#target-tab").value===String('+selected+')'),false);
        assert.equal(await panel('!!document.querySelector("#target-tab option[value=\\"'+selected+'\\"]")'),true);
        await panel('document.querySelector("#target-tab").value=String('+selected+')');
      }
      await panel('document.querySelector("#use-target").click()');return result;
    };
    const firstCapture=readTool();await until(()=>panel('!document.querySelector("#consent").hidden'));
    await panel('document.querySelector("#always").click()');
    assert.match((await firstCapture).result.tables[0],/课程一/);
    const otherWindow=await w('chrome.windows.create({type:"normal",tabId:'+tab.id+'}).then(win=>win.id)');
    assert.notEqual(otherWindow,tab.windowId);
    assert.match((await readTool(tab.id)).result.tables[0],/课程一/);
    await w('chrome.tabs.move('+tab.id+',{windowId:'+tab.windowId+',index:-1})');
    await browser.call('Target.activateTarget',{targetId:source.targetId});
    const allowed=await command('permissions.list');
    assert.equal(allowed.result.grants.find(g=>g.origin===newSite).read,'always');
    const changeOnce=command('permissions.allow',{origin:newSite,capability:'read',scope:'once'});await consent();
    assert.equal((await changeOnce).ok,true);
    assert.equal((await command('permissions.list')).result.grants.find(g=>g.origin===newSite).read,'once');
    assert.match((await readTool()).result.tables[0],/课程一/);
    assert.ok(!(await command('permissions.list')).result.grants.some(g=>g.origin===newSite&&g.read));
    await command('permissions.revoke',{origin:newSite,capability:'read'});
    const denied=readTool();await until(()=>panel('!document.querySelector("#consent").hidden'));
    await panel('document.querySelector("#deny").click()');
    assert.match((await denied).error,/取消/);
    await browser.run('document.querySelector("p").textContent="资料".repeat(45000)+"文末标记"');
    const longId=crypto.randomUUID();
    await w('chrome.storage.session.set('+JSON.stringify({['sidebar-job/'+tab.windowId]:{id:longId,time:Date.now(),action:'save-page',tabId:tab.id,title:'资料',url:newSite+'/new-site'}})+')');
    await consent();
    const longCapture=(await until(()=>reply(longId))).capture;
    assert.match(longCapture.text,/文末标记/);
    const draftId=crypto.randomUUID();
    await w('chrome.storage.session.set('+JSON.stringify({['sidebar-job/'+tab.windowId]:{id:draftId,time:Date.now(),action:'ask-page',tabId:tab.id,title:'资料',url:newSite+'/new-site'}})+')');
    await consent();
    const draft=(await until(()=>reply(draftId))).capture;
    assert.equal(draft.truncated,true);assert.ok(draft.text.length<=60000);
    const selectionJob={id:crypto.randomUUID(),time:Date.now(),action:'save-selection',tabId:tab.id,title:'资料',url:newSite+'/new-site',selection:'选中的段落'};
    await w('chrome.storage.session.set('+JSON.stringify({['sidebar-job/'+tab.windowId]:selectionJob})+')');
    await consent();
    assert.equal((await until(()=>reply(selectionJob.id))).capture.text,'选中的段落');
    const failure={...selectionJob,id:crypto.randomUUID(),selection:''};
    await w('chrome.storage.session.set('+JSON.stringify({['sidebar-job/'+tab.windowId]:failure})+')');
    await consent();
    await until(()=>panel('document.querySelector("#operation-error").open'));
    assert.match(await panel('document.querySelector("#operation-error-detail").textContent'),/选段为空/);
    await panel('document.querySelector("#operation-error").close()');
    await browser.call('ServiceWorker.enable',{},session);
    await panel('window.statusMessages=[];new MutationObserver(()=>statusMessages.push(document.querySelector("#status").textContent)).observe(document.querySelector("#status"),{childList:true,subtree:true});void 0');
    await browser.call('ServiceWorker.stopAllWorkers',{},session);
    await delay(1000);
    assert.equal((await command('permissions.list')).ok,true);
    assert.deepEqual(await panel('window.statusMessages'),[]);
  }finally{try{if(browser)await browser.close();}finally{server.closeAllConnections();await new Promise(r=>server.close(r));await rm(fixture,{recursive:true,force:true});}}
});
