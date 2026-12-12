import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';
import {createAcademicBrowser} from '../../desktop/modules/academic-browser.mjs';

const extension=fileURLToPath(new URL('../browser-extension',import.meta.url));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check){
  for(let n=0;n<100;n++){const result=await check();if(result)return result;await wait(70);}
  throw Error('等待扩展响应超时');
}

test('web launch opens one school tab and does not read after school navigation, even with a remembered grant',{timeout:60000},async()=>{
  let schoolVisits=0,reads=0;
  const server=createServer((request,response)=>{
    response.setHeader('Content-Type','text/html; charset=utf-8');
    if(request.url==='/api/health'){response.setHeader('Content-Type','application/json');response.end(JSON.stringify({ok:true,app:'mindstellar-web'}));return;}
    if(request.url==='/'){response.end('<div id="page-timetable"></div><button id="launch">打开教务网站并导入</button>');return;}
    if(request.url==='/school/login'){
      schoolVisits++;response.end('<a id="personal" href="/student/for-std/course-table">进入个人课表</a>');return;
    }
    if(request.url.startsWith('/student/for-std/course-table/get-data'))reads++;
    response.end('<title>个人课表</title><select id="allSemesters"><option value="101">秋</option></select><table><tr><th>星期一</th><td>课程甲</td></tr></table>');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const site='http://127.0.0.1:'+server.address().port;
  let browser;
  try{
    browser=await startChrome({spawn:(exe,args,options)=>spawn(process.env.EXTENSION_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      [...args.slice(0,-1),'--disable-extensions-except='+extension,'--load-extension='+extension,'about:blank'],options)});
    const targets=async()=>(await browser.call('Target.getTargets')).targetInfos;
    const worker=await until(async()=>(await targets()).find(info=>info.url.endsWith('/background.mjs')));
    const attach=async id=>(await browser.call('Target.attachToTarget',{targetId:id,flatten:true})).sessionId;
    const evaluate=async(sessionId,expression)=>{
      const result=await browser.call('Runtime.evaluate',{expression,userGesture:true,awaitPromise:true,returnByValue:true},sessionId);
      if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;
    };
    const workerSession=await attach(worker.targetId);
    await evaluate(workerSession,'chrome.storage.local.set('+JSON.stringify({['sidebar-grant/read/'+site]:true})+')');
    await browser.call('Network.setBlockedURLs',{urls:[]});
    await browser.call('Page.navigate',{url:site+'/'});
    await browser.waitFor('!!document.querySelector("#launch")');
    await browser.run(`window.bridgeReady=false;
      document.addEventListener('mindstellar-academic-ready',()=>window.bridgeReady=true);
      document.dispatchEvent(new CustomEvent('mindstellar-academic-ping'));`);
    await browser.waitFor('window.bridgeReady');

    await browser.run(`document.addEventListener('mindstellar-browser-result',e=>window.launchResult=e.detail);
      document.querySelector('#launch').onclick=()=>document.dispatchEvent(new CustomEvent('mindstellar-browser-request',{detail:{channel:'mindstellar-sidebar/v1',type:'request',method:'academic.launch',params:{url:location.origin+'/school/login'},id:'launch'}}));`);
    const {x,y}=await browser.run('(()=>{const r=document.querySelector("#launch").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
    for(const type of ['mousePressed','mouseReleased'])await browser.call('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
    await browser.waitFor('window.launchResult?.id==="launch"');
    const result=await browser.run('window.launchResult');
    assert.equal(result.ok,true);assert.equal(result.result.opened,true);
    assert.equal(typeof result.result.targetId,'string');
    const school=await until(async()=>(await targets()).find(t=>t.url===site+'/school/login'));
    const schoolSession=await attach(school.targetId);
    await until(()=>evaluate(schoolSession,'!!document.querySelector("#personal")'));
    await evaluate(schoolSession,'document.querySelector("#personal").click()');
    await until(()=>evaluate(schoolSession,'!!document.querySelector("#allSemesters")'));
    await wait(400);
    assert.equal(schoolVisits,1);assert.equal(reads,0);
    const state=await evaluate(workerSession,'chrome.storage.session.get(null)');
    for(const job of Object.entries(state).filter(([k])=>k.startsWith('sidebar-job/')).map(([,v])=>v)){
      assert.equal(job.action,'academic-open');assert.equal(job.capture,undefined);
    }
    assert.equal(Object.keys(state).some(key=>key==='capture'||key==='requestId'),false);
    assert.equal((await targets()).some(t=>t.url.includes('/sidepanel.html')),false);
    await browser.run(`window.responses={};document.addEventListener('mindstellar-browser-result',e=>window.responses[e.detail.id]=e.detail);
      window.command=(id,method,params={})=>document.dispatchEvent(new CustomEvent('mindstellar-browser-request',{detail:{id,channel:'mindstellar-sidebar/v1',type:'request',method,params}}));`);
    const command=(id,method,params={})=>browser.run('window.command('+[id,method,params].map(x=>JSON.stringify(x)).join(',')+')');
    const reply=id=>until(()=>browser.run('responses['+JSON.stringify(id)+']'));
    const controlTarget=()=>until(async()=>(await targets()).find(t=>t.url.includes('/control.html#')));
    const relocated=await evaluate(workerSession,`(async()=>{
      const [tab]=await chrome.tabs.query({url:${JSON.stringify(site+'/student/for-std/course-table')}});
      const second=await chrome.windows.create({tabId:tab.id,type:'normal'});
      return {id:tab.id,original:tab.windowId,second:second.id};
    })()`);
    assert.notEqual(relocated.original,relocated.second);
    await command('capture','academic.read',{targetId:result.result.targetId});
    const academicControl=await attach((await controlTarget()).targetId);
    await until(()=>evaluate(academicControl,'document.querySelector("#picker")?.hidden===false'));
    assert.equal(await evaluate(academicControl,'Number(document.querySelector("#target-tab").value)'),relocated.id);
    assert.equal(await evaluate(academicControl,'document.querySelector("#consent").hidden'),true);
    await evaluate(academicControl,'document.querySelector("#use-target").click()');
    assert.match((await reply('capture')).result.tables[0],/课程甲/);
    await until(async()=>!(await targets()).some(t=>t.url.includes('/control.html#')));
    await command('isolated','page.begin');
    assert.equal((await reply('isolated')).ok,false);
    await until(async()=>!(await targets()).some(t=>t.url.includes('/control.html#')));
    await evaluate(workerSession,`chrome.tabs.move(${relocated.id},{windowId:${relocated.original},index:-1})`);
    await command('begin','page.begin');const picker=await controlTarget(),session=await attach(picker.targetId);
    const ctrl=expr=>evaluate(session,expr);
    await until(()=>ctrl('document.querySelector("#picker")?.hidden===false'));
    await ctrl('document.querySelector("#use-target").click()');
    assert.equal((await reply('begin')).result.url,site+'/student/for-std/course-table');
    await command('read','page.read');assert.match((await reply('read')).result.text,/课程甲/);
    await command('scroll','page.act',{action:'scroll',direction:'down'});
    await until(()=>ctrl('document.querySelector("#consent")?.hidden===false'));
    await ctrl('document.querySelector("#deny").click()');
    assert.equal((await reply('scroll')).ok,false);
    await command('scroll-ok','page.act',{action:'scroll',direction:'down'});
    await until(()=>ctrl('document.querySelector("#consent")?.hidden===false'));
    await ctrl('document.querySelector("#once").click()');
    assert.equal((await reply('scroll-ok')).result.ok,true);
    await browser.call('Target.closeTarget',{targetId:picker.targetId});
    await command('after-close','page.read');assert.equal((await reply('after-close')).ok,false);
    assert.equal((await targets()).some(t=>t.url.includes('/sidepanel.html')),false);
    const desktop=createAcademicBrowser({find:()=>true,launch:(_executable,[url])=>browser.call('Target.createTarget',{url})});
    const pending=desktop.read({browser:'edge'});
    try{
      const entry=await until(async()=>(await targets()).find(t=>t.url.includes('/desktop-academic.html#')));
      const desktopTab=await attach(entry.targetId);
      await until(()=>evaluate(desktopTab,'document.querySelector("#picker")?.hidden===false'));
      assert.equal(await evaluate(desktopTab,`(() => {
        const list=document.querySelector('#target-tab'),option=[...list.options].find(o=>o.text.includes('个人课表'));
        if(!option||!option.text.includes('127.0.0.1'))return false;
        list.value=option.value;document.querySelector('#use-target').click();return true;
      })()`),true);
      const result=await pending;
      assert.equal(result.ok,true,result.message);assert.match(result.payload.tables[0],/课程甲/);
    }finally{desktop.close();}
  }finally{
    try{if(browser)await browser.close();}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  }
});
