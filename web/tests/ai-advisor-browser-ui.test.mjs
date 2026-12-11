import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {startChrome} from './helpers/chrome-browser.mjs';

test('官方顾问入口支持网页草稿、持久权限、可见目标、停止和单次批准',{timeout:90000},async t=>{
  const entry=await build({stdin:{resolveDir:fileURLToPath(new URL('../modules/',import.meta.url)),contents:`
    import {activate} from './plugin-ai-entry.mjs';
    import {createAdvisorDefaults} from './ai-advisor-domain.mjs';
    let state=JSON.parse(localStorage.getItem('state')||'null')||{aiAdvisor:createAdvisorDefaults(),settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}}};
    state.aiAdvisor.config.model='fixture';
    window.events=[];window.chats=0;
    window.__mindstellarAdvisorNative={request:async({action})=>{
      if(action!=='chat')return {};
      if(++chats===1){await new Promise(r=>window.resume=r);return {toolCalls:[{id:'c',name:'browser_act',arguments:{action:'click',id:'target'}}]};}
      return {text:'请核对网页操作。'};
    }};
    window.advisor=activate({getState:()=>state,commit:async fn=>{const next=structuredClone(state);fn(next);state=next;localStorage.setItem('state',JSON.stringify(next));}});
    advisor.setBrowserBridge({request:async(method,args)=>{
      events.push(method);
      if(method==='page.begin')return {title:'原网页',url:'https://origin.example/lesson'};
      if(method==='page.act')return {approvalRequired:true,token:'one-time',summary:'提交复习结果'};
      if(method==='page.confirm'&&args.token!=='one-time')throw Error('错误凭据');
      return {ok:true};
    }});
    window.showSettings=()=>{advisor.renderSettings(document.querySelector('main'));document.querySelector('[data-as-tab=permissions]').click();};
  `},bundle:true,write:false,format:'iife',logLevel:'silent'});
  const server=createServer((req,res)=>{
    if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(entry.outputFiles[0].text);return;}
    res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><meta name="viewport" content="width=device-width"><style>*{box-sizing:border-box}body{margin:0}</style><main></main><script src="/app.js"></script>');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const b=await startChrome();t.after(()=>b.close());
  await b.call('Network.setBlockedURLs',{urls:['https://*']});
  await b.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
  await b.waitFor('!!window.advisor');
  await b.run('showSettings()');
  assert.equal(await b.run('document.querySelector("[name=browserOperate]").disabled'),true);
  await b.click('[name=browserRead]');await b.click('[name=browserOperate]');
  await b.fill('[name=browserImportantPolicy]','deny');
  await b.click('[data-as-action=apply]');
  await b.waitFor('advisor.getData().config.browserImportantPolicy==="deny"&&advisor.getData().config.permissions.browserOperate');
  const time=await b.run('performance.timeOrigin');await b.call('Page.reload');
  await b.waitFor('performance.timeOrigin!=='+time+'&&!!window.advisor');
  await b.run('showSettings()');
  assert.equal(await b.run('document.querySelector("[name=browserImportantPolicy]").value'),'deny');
  await b.fill('[name=browserImportantPolicy]','ask');await b.click('[data-as-action=apply]');
  await b.waitFor('advisor.getData().config.browserImportantPolicy==="ask"');
  await b.run('document.querySelector("main").hidden=true;advisor.openPage();document.querySelector("#page-ai-advisor").classList.add("active")');
  await b.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  for(const width of [1240,390]){
    await b.call('Emulation.setDeviceMetricsOverride',{width,height:840,deviceScaleFactor:1,mobile:false});
    await b.run("advisor.openBrowserDraft({kind:'selection',title:'课程网页',url:'https://origin.example/lesson',text:'选中正文'})");
    await b.waitFor('!!document.querySelector("[data-reference-remove]")');
    assert.equal(await b.run('document.querySelector("#ai-advisor-references").textContent'),'网页选区 · 课程网页');
    await b.waitFor('document.querySelector("[data-reference-remove]").getBoundingClientRect().right<=innerWidth','网页草稿的移除按钮位于 '+width+' 像素视口内');
    await b.click('[data-reference-remove]');
    assert.equal(await b.run('chats'),0);
  }
  await b.fill('#ai-advisor-input','点击当前网页的提交按钮');
  await b.click('#ai-advisor-send');
  await b.waitFor('!!window.resume');
  assert.equal(await b.run('document.querySelector("[data-browser-target]").textContent'),'目标网站 · https://origin.example');
  assert.equal(await b.run('document.querySelector("#ai-advisor-stop").hidden'),false);
  await b.run('resume()');
  await b.waitFor('events.includes("page.end")&&!document.querySelector("#ai-advisor-send").disabled');
  assert.equal(await b.run('document.querySelector(".ai-advisor-proposal").textContent.includes("提交复习结果")'),true);
  assert.equal(await b.run('!!document.querySelector("[data-proposal-action=edit]")'),false);
  assert.equal(await b.run('events.includes("page.confirm")'),false);
  await b.click('[data-proposal-action=approve]');
  await b.waitFor('advisor.getData().proposals[0].status==="approved"');
  assert.equal(await b.run('events.filter(e=>e==="page.confirm").length'),1);
  await b.click('#ai-advisor-stop');
  await b.waitFor('!advisor.browserConnected()&&events.includes("page.stop")');
});
