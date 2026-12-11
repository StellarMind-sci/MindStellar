import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startCommunityMarketFixture} from './helpers/community-market-fixture.mjs';

const plugin={manifest:{schemaVersion:1,apiVersion:1,id:'community-review',name:'共享复习卡片',version:'2.3.4',description:'跨设备复习练习',tags:['学习'],kind:'sandbox',entry:'index.html'},files:{'index.html':`<h1>共享复习卡片</h1><button id="save">保存进度</button><output id="status"></output><script>try{parent.document.body.dataset.sandboxEscaped='yes'}catch{document.body.dataset.isolated='yes'}document.querySelector('#save').onclick=async()=>{try{await mindstellar.storage.set('count',7);document.querySelector('#status').textContent='已保存'}catch(error){document.querySelector('#status').textContent=error.message}};mindstellar.storage.get('count').then(value=>document.querySelector('#status').textContent=String(value),error=>document.querySelector('#status').textContent=error.message);<\/script>`}};
async function load(browser,url){await browser.call('Network.setBlockedURLs',{urls:['https://*']});await browser.call('Page.navigate',{url});await browser.waitFor('window.ready && !!document.querySelector("[data-directory-load]")');}
async function scope(browser,value){await browser.click('[data-market-scope='+value+']');await browser.waitFor('!document.querySelector("[data-market-directory]").textContent.includes("正在读取")');}
async function refresh(browser){await browser.click('[data-directory-load]');await browser.waitFor('!!document.querySelector("[data-directory-load]")');}
async function confirm(browser){await browser.waitFor('!!document.querySelector("dialog[open]")');await browser.click('[data-dialog-confirm]');await browser.waitFor('!document.querySelector("dialog[open]")');}
async function frameRun(browser){const {targetInfos}=await browser.call('Target.getTargets');const target=targetInfos.find(t=>t.type==='iframe'&&t.url==='about:srcdoc');assert.ok(target);const {sessionId}=await browser.call('Target.attachToTarget',{targetId:target.targetId,flatten:true});return async expression=>{const result=await browser.call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};}

test('two clean profiles publish, discover, install, enforce owner actions and retain withdrawn sandbox locally',{timeout:180000},async()=>{
 const fixture=await startCommunityMarketFixture();let a,b;
 try{
  a=await startChrome();await load(a,fixture.url+'/?actor=alice');
  assert.equal(await a.run('document.querySelector("[data-market-create]").getAttribute("aria-disabled")'),'true');
  await a.click('[data-market-create]');assert.match(await a.run('document.querySelector("[data-market-message]").textContent'),/安装 AI 顾问.*其他 Agent/);
  await a.run(`(()=>{const transfer=new DataTransfer();transfer.items.add(new File([${JSON.stringify(JSON.stringify(plugin))}],'community-review.mindplugin',{type:'application/json'}));const input=document.querySelector('[data-market-file]');input.files=transfer.files;input.dispatchEvent(new Event('change'))})()`);
  await a.waitFor('!!document.querySelector("dialog[open]")');assert.equal(await a.run('host.store.get("community-review")'),null);
  await confirm(a);await a.waitFor('!!document.querySelector("[data-action=community-publish][data-id=community-review]")');
  assert.equal(await a.run('document.querySelector("[data-market-scope=personal]").getAttribute("aria-pressed")'),'true');
  assert.equal(fixture.rows.size,0,'import is private until explicit publish');
  assert.equal(fixture.requests.filter(r=>r.name==='community_plugin_publish').length,0);
  await scope(a,'public');assert.equal(await a.run('!!document.querySelector("[data-plugin-id=community-review]")'),false);
  await scope(a,'personal');await a.click('[data-action=community-publish][data-id=community-review]');
  assert.match(await a.run('document.querySelector("dialog").textContent'),/所有人.*源代码/);assert.equal(fixture.rows.size,0);
  await confirm(a);await a.waitFor('!!document.querySelector("[data-action=community-withdraw]")');
  assert.equal(fixture.rows.get('community-review').owner,'alice');
  assert.equal(fixture.rows.get('community-review').published,true);

  b=await startChrome();assert.notEqual(a.profile,b.profile);await load(b,fixture.url+'/?actor=bob');
  assert.equal(await b.run('host.store.get("community-review")'),null);
  await b.waitFor('!!document.querySelector("[data-action=community-install][data-id=community-review]")');
  assert.equal(await b.run('!!document.querySelector("[data-action=community-withdraw][data-id=community-review]")'),false);
  const hash=fixture.rows.get('community-review').sha256;
  assert.equal(await b.run(`MindStellarExperience.account.communityPlugins.withdraw('community-review',{expectedSha256:${JSON.stringify(hash)}}).then(()=>false,error=>error.code)`),'community_not_owner');
  await b.click('[data-action=community-install][data-id=community-review]');await confirm(b);
  await b.waitFor('host.store.get("community-review").then(Boolean)');
  assert.deepEqual(await b.run('host.store.get("community-review")'),plugin);
  assert.equal(await b.run('state.settings.plugins["community-review"].version'),'2.3.4');
  await scope(b,'personal');await b.click('[data-action=open][data-id=community-review]');
  await b.waitFor('document.querySelector("#page-plugin-community-review iframe")?.dataset.runtimeReady === "true"');
  let run=await frameRun(b);assert.equal(await run('document.body.dataset.isolated'),'yes');
  assert.equal(await b.run('document.body.dataset.sandboxEscaped'),undefined);
  assert.equal(await b.run('document.querySelector("#page-plugin-community-review iframe").getAttribute("sandbox")'),'allow-scripts');
  await run('document.querySelector("#save").click()');await b.waitFor('state.pluginData?.["community-review"]?.count === 7');
  await b.run('api.commit(d=>{d.settings.plugins["community-review"].ownStorage=false})');
  assert.match(await run('mindstellar.storage.set("count",99).then(()=>"unexpected",error=>error.message)'),/权限/);
  assert.equal(await b.run('state.pluginData["community-review"].count'),7);
  await b.run('api.workspace.settings("plugins")');await b.screenshot(new URL('../test-results/community-b-installed.png',import.meta.url));

  await a.click('[data-action=community-withdraw][data-id=community-review]');await confirm(a);
  assert.equal(fixture.rows.get('community-review').published,false);
  await b.run('setActor(null)');await scope(b,'public');await refresh(b);
  assert.equal(await b.run('!!document.querySelector("[data-plugin-id=community-review]")'),false,'anonymous public market excludes withdrawal');
  assert.equal(await b.run(`MindStellarExperience.account.communityPlugins.download('community-review',{expectedSha256:${JSON.stringify(hash)}}).then(()=>false,error=>error.code)`),'community_not_found');
  await scope(b,'personal');await b.click('[data-action=open][data-id=community-review]');
  assert.equal(await b.run('host.store.get("community-review").then(p=>p.manifest.version)'),'2.3.4');
  assert.equal(await b.run('state.settings.plugins["community-review"].ownStorage'),false);
  await b.call('Page.reload');await b.waitFor('window.ready');await scope(b,'personal');await b.click('[data-action=open][data-id=community-review]');
  await b.waitFor('document.querySelector("#page-plugin-community-review iframe")?.dataset.runtimeReady === "true"');run=await frameRun(b);
  assert.equal(await run('document.querySelector("h1").textContent'),'共享复习卡片');
  assert.match(await run('mindstellar.storage.get("count").then(()=>"unexpected",error=>error.message)'),/权限/);
  assert.equal(await b.run('state.pluginData["community-review"].count'),7);
  assert.equal(await b.run('state.settings.plugins["community-review"].ownStorage'),false);

  await scope(a,'public');await a.click('[data-action=install][data-id=ai-advisor]');
  await a.waitFor('host.hasRuntime("ai-advisor")');await a.waitFor('document.querySelector("[data-market-create]").getAttribute("aria-disabled") === "false"');
  const before=await a.run('host.advisor.getData().activeConversationId');await a.click('[data-market-create]');
  await a.waitFor('!!document.querySelector("[data-plugin-creation-task]") && document.querySelector("#ai-advisor-input").value.includes("插件名称")');
  assert.notEqual(await a.run('state.aiAdvisor.activeConversationId'),before);
  assert.equal(await a.run('state.aiAdvisor.conversations.find(c=>c.id===state.aiAdvisor.activeConversationId).task'),'plugin-create');
  assert.equal(await a.run('state.aiAdvisor.messages.length'),0,'AI button prefills without sending');
  const generated={...plugin,manifest:{...plugin.manifest,id:'ai-generated-review',name:'AI 自定义复习',version:'1.0.0'}};
  const publicWritesBefore=fixture.requests.filter(request=>request.name==='community_plugin_publish').length;
  fixture.modelReplies.push(JSON.stringify(generated));
  await a.run('host.advisor.updateConfig({model:"fixture-generation-model"})');
  await a.fill('#ai-advisor-input','制作一个自定义复习插件');await a.click('#ai-advisor-send');
  await a.waitFor('host.store.get("ai-generated-review").then(pkg=>!!pkg && state.aiAdvisor.messages.at(-1)?.role === "assistant")');
  assert.deepEqual(await a.run('host.store.get("ai-generated-review")'),generated);
  assert.match(await a.run('state.aiAdvisor.messages.at(-1).text'),/AI 自定义复习.*个人区/);
  assert.equal(fixture.modelRequests.at(-1).config.model,'fixture-generation-model');
  assert.equal(fixture.rows.has('ai-generated-review'),false);
  assert.equal(fixture.requests.filter(request=>request.name==='community_plugin_publish').length,publicWritesBefore);
  const original=await a.run('host.store.get("ai-generated-review").then(JSON.stringify)');
  const collision={...generated,manifest:{...generated.manifest,id:'another-generated-id',version:'2.0.0'},files:{'index.html':'<h1>不能覆盖原包</h1>'}};
  fixture.modelReplies.push(JSON.stringify(collision));
  await a.fill('#ai-advisor-input','继续制作同名插件');await a.click('#ai-advisor-send');
  await a.waitFor('state.aiAdvisor.messages.at(-1)?.status === "failed" && !document.querySelector("#ai-advisor-send").disabled');
  assert.match(await a.run('document.querySelector("#ai-advisor-status").textContent'),/同名|同标识/);
  assert.equal(await a.run('host.store.get("ai-generated-review").then(JSON.stringify)'),original);
  assert.equal(await a.run('host.store.get("another-generated-id")'),null);
  await a.click('[data-advisor-action=close]');await scope(a,'personal');
  assert.ok(await a.run('!!document.querySelector("[data-plugin-id=ai-generated-review]")'));
  await scope(a,'public');assert.equal(await a.run('!!document.querySelector("[data-plugin-id=ai-generated-review]")'),false);
  const originalTask=await a.run('state.aiAdvisor.activeConversationId'),messagesBefore=await a.run('state.aiAdvisor.messages.length');
  await a.run('(async()=>{await host.advisor.selectConversation("default");host.advisor.open()})()');
  await a.fill('#ai-advisor-input','原会话的待发送草稿');await a.click('#ai-advisor-mode');
  await a.waitFor('!!document.querySelector("[data-advisor-plugin-task]")');await a.click('[data-advisor-plugin-task]');
  await a.waitFor('document.querySelector("#ai-advisor-input").value.includes("插件名称")');
  assert.notEqual(await a.run('state.aiAdvisor.activeConversationId'),originalTask);
  assert.equal(await a.run('state.aiAdvisor.messages.length'),messagesBefore);
  assert.equal(fixture.modelRequests.length,2,'mode entry creates a draft without another model call');
  await a.screenshot(new URL('../test-results/community-ai-entry.png',import.meta.url));
  await a.run('host.advisor.open({text:""});document.querySelector("[data-advisor-action=close]").click()');
  await a.run('host.setEnabled("ai-advisor",false)');await a.waitFor('document.querySelector("[data-market-create]").getAttribute("aria-disabled") === "true"');await a.click('[data-market-create]');
  assert.match(await a.run('document.querySelector("[data-market-message]").textContent'),/启用/);
  await a.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  await a.run("document.documentElement.style.cssText='font-size:24px;--bg:#141b29;--bg-card:#1d2738;--bg-elev:#2a3549;--text:#edf1fa;--text-muted:#bbc6d9;--border:#43506a;--accent:#5879d4;--accent-ink:#afc4ff'");
  assert.ok(await a.run('document.documentElement.scrollWidth<=innerWidth'));
  await a.screenshot(new URL('../test-results/community-market-dark-390.png',import.meta.url));
  assert.deepEqual(a.exceptions,[]);assert.deepEqual(b.exceptions,[]);
 }finally{await a?.close();await b?.close();await fixture.close();}
});
