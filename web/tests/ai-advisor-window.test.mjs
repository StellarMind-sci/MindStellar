import {fileURLToPath} from 'node:url';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { startChrome } from './helpers/chrome-browser.mjs';

// Real DOM/layout/pointer tests; only the external advisor and microphone are fixtures.
let browser, server, origin;
before(async () => {
  const formalHTML = await readFile(new URL('../知星MindStellar-v1.0.html', import.meta.url), 'utf8');
  const formalStyles = Array.from(formalHTML.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi), match => match[1]).join('\n');
  assert.ok(formalStyles.includes('--bg-card'), 'formal layout fixture must include the real main CSS');
  server = createServer(async (req, res) => {
    if (req.url === '/' || req.url === '/formal-layout') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      const formal = req.url === '/formal-layout';
      res.end('<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Advisor isolated fixture</title>' + (formal ? '<style>' + formalStyles + '</style>' : '') + '<body style="margin:0' + (formal ? ';min-height:1600px' : '') + '"><button id="outside">工作区</button></body></html>');
      return;
    }
    const name = req.url?.slice(1);
    const modules = ['skill-tree-curriculum-csdiy.mjs','skill-tree-curriculum-ossu.mjs','skill-tree-projections.mjs','skill-tree-layout.mjs','github-advisor-tools.mjs','skill-tree-advisor.mjs','skill-tree-domain.mjs','skill-tree-templates.mjs','knowledge-native.mjs','knowledge-proposals.mjs','knowledge-formats.mjs','knowledge-picker.mjs','knowledge-library.mjs','knowledge-library-tools.mjs','knowledge-retrieval.mjs','knowledge-workspace-store.mjs','knowledge-extract.mjs','knowledge-text.mjs','ai-advisor-usage-view.mjs','settings-state.mjs','ai-advisor-prompts.mjs','ai-advisor-file-tools.mjs','ai-advisor-cards.mjs','ai-advisor-attachments.mjs','ai-advisor-interaction-contract.mjs','ai-advisor-markdown.mjs', 'ai-provider-diagnostics.mjs', 'report-experience.mjs', 'ai-advisor-errors.mjs', 'ai-advisor-ui.mjs', 'ai-advisor-window.mjs', 'ai-advisor-window-styles.mjs', 'ai-advisor-service.mjs', 'ai-advisor-domain.mjs', 'ai-advisor-transport.mjs', 'ai-advisor-connection.mjs', 'ai-connection-registry.mjs', 'ai-provider-client.mjs', 'ai-advisor-background.mjs', 'ai-advisor-settings.mjs', 'ai-provider-catalog.mjs', 'health-experience.mjs', 'timetable-codec.mjs', 'timetable-workspace.mjs'];
    if (!modules.includes(name) && !/^[a-z0-9-]+\.mjs$/.test(name)) { res.writeHead(404).end(); return; }
    try { res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); res.end(await readFile(new URL('../modules/' + name, import.meta.url))); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await startChrome();
  // Only the window and read-only service dependencies are served, never the app/bundle.
  await browser.call('Network.setBlockedURLs', { urls: [] });
}, { timeout: 30000 });
after(async () => { await browser?.close(); await new Promise(resolve => server?.close(resolve)); });

async function mount(extra = '', { width = 1280, height = 900, formal = false } = {}) {
  await browser.call('Emulation.setFocusEmulationEnabled',{enabled:true});
  await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await browser.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await browser.call('Page.navigate', { url: origin + (formal ? '/formal-layout' : '') });
  await browser.waitFor('document.readyState === "complete"');
  const available = await browser.run(`(async()=>{
    try { window.advisorModule = await import('/ai-advisor-window.mjs'); }
    catch { window.advisorModule = {}; }
    return typeof advisorModule.initializeAdvisorWindow === 'function';
  })()`);
  assert.equal(available, true, 'initializeAdvisorWindow must exist before UI behaviors can work');
  await browser.run(`(()=>{
    window.data = {version:1,config:{voice:{}},messages:[],proposals:[],annotations:[],jobs:[],activity:[],usage:{},window:{x:300,y:100,width:480,height:580,dock:'none',maximized:false,minimized:false,launcher:{x:1170,y:800}}};
    window.calls = {send:[],decide:[],edit:[],transcribe:[],speak:[],stop:0,writes:[]};
    window.api = {
      getData:()=>data,
      updateData:async mutator=>{await Promise.resolve();const next=mutator(data);if(next)data=next;calls.writes.push(JSON.parse(JSON.stringify(data.window)));},
      send:async(text,references)=>{calls.send.push({text,references});data.messages.push({id:'user-1',role:'user',text},{id:'reply-1',role:'assistant',text:'真实答复'});},
      decide:async(id,decision)=>{calls.decide.push({id,decision});},
      editProposal:async(id,args)=>{calls.edit.push({id,args});const p=data.proposals.find(p=>p.id===id);p.args=args;p.after={title:args.title};},
      transcribe:async request=>{calls.transcribe.push({browser:request.browser,audio:request.audio?.size,remoteConsent:request.remoteConsent});return {text:'语音输入'};},
      speak:async text=>{calls.speak.push(text);},stop:()=>{calls.stop++;},onError:error=>{calls.error=error.message;}
    };
    ${extra}
    window.ui=advisorModule.initializeAdvisorWindow(api);ui.setInstalled(true);
  })()`);
}

test('composer shows verified currency and stale state without a fictional quota ring',async()=>{
 await mount(`data.config.model='account-model';data.usage.account={status:'available',freshness:'fresh',entries:[{kind:'balance',value:3,unit:'CNY'}],observedAt:'2026-10-07T00:00:00Z'};`);
 await browser.run('ui.open()');assert.match(await browser.run('document.querySelector("#ai-advisor-model").textContent'),/3 CNY/);
  assert.equal(await browser.run('document.querySelector("[data-advisor-action=new]")?.getAttribute("aria-label")'),'新建对话');
 assert.equal(await browser.run('document.querySelectorAll("[data-usage-ratio]").length'),0);
 await browser.run('data.usage.account.freshness="stale";ui.render()');assert.match(await browser.run('document.querySelector("#ai-advisor-model").textContent'),/过期/);
 await browser.run('data.config.authMode="chatgpt";delete data.usage.account;ui.render()');assert.equal(await browser.run('document.querySelector("[data-advisor-manage-usage]")'),null);
});
const run = expression => browser.run(expression);
const click = selector => browser.click(selector);
const key = (selector, value, shift = false) => run(`document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(value)},shiftKey:${shift},bubbles:true}))`);
const rect = selector => run(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}})()`);
async function drag(selector, dx, dy, capture = false) {
  const r = await rect(selector), x = r.x + r.width / 2, y = r.y + r.height / 2;
  await browser.call('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  if (capture) assert.equal(await run(`document.querySelector(${JSON.stringify(selector)}).hasPointerCapture(1)`), true, 'dragging must capture the actual pointer');
  await browser.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + dx, y: y + dy, button: 'left', buttons: 1 });
  await browser.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + dx, y: y + dy, button: 'left', clickCount: 1 });
}
const flush = () => browser.waitFor('calls.writes.length > 0', 'async window persistence');
async function dockTo(side){const v=await run('({width:document.documentElement.clientWidth||innerWidth,height:document.documentElement.clientHeight||innerHeight})'),r=await rect('[data-advisor-drag]');await drag('[data-advisor-drag]',(side==='left'?10:side==='right'?v.width-10:v.width/2)-r.x-r.width/2,(side==='bottom'?v.height-10:v.height/2)-r.y-r.height/2,true);}
async function restoreFloating(){if(await run('document.querySelector("#ai-advisor-window").dataset.maximized!=="true"'))await click('[data-advisor-action="maximize"]');await click('[data-advisor-action="maximize"]');}

test('opening animates from the launcher and honors reduced motion',async()=>{
 await mount();await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});await run('ui.open()');
 const frames=await run('document.querySelector("#ai-advisor-window").getAnimations()[0]?.effect.getKeyframes().map(f=>f.transform)');assert.ok(frames?.[0].includes('scale('));assert.notEqual(frames[0],frames[1]);
 await run('Promise.all(document.querySelector("#ai-advisor-window").getAnimations().map(a=>a.finished))');
 await mount();await run('ui.open()');assert.equal(await run('document.querySelector("#ai-advisor-window").getAnimations().length'),0);
});

test('redesigned launcher and composer provide icons and settings navigation',async()=>{
 await mount('api.openSettings=()=>calls.settings=true;', {width:976,height:676,formal:true});
 assert.ok(await run('!!document.querySelector("#ai-advisor-launcher svg")'));
 await click('#ai-advisor-launcher');
 assert.equal(await run('!!document.querySelector(".ai-advisor-toolbar")'),false);
 assert.ok(await run('!!document.querySelector("#ai-advisor-attach svg")'));
 assert.ok(await run('!!document.querySelector("#ai-advisor-send svg")'));
 const inputBox=await rect('.ai-advisor-input-box'),send=await rect('#ai-advisor-send'),attach=await rect('#ai-advisor-attach');
 assert.ok(send.right<=inputBox.right&&send.bottom<=inputBox.bottom);assert.ok(attach.x<send.x);
 await click('[data-advisor-action=settings]');assert.equal(await run('calls.settings'),true);
});

test('star launcher keeps its icon and follows the active theme tokens in both schemes',async()=>{
 await mount('',{width:907,height:676,formal:true});
 const icon=await run('document.querySelector("#ai-advisor-launcher svg").innerHTML');
 for(const scheme of ['light','dark']){
  await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:scheme}]});
  const colors=await run('(()=>{const s=getComputedStyle(document.querySelector("#ai-advisor-launcher"));return {background:s.backgroundColor,foreground:s.color}})()');
  const theme=await run(`(()=>{const probe=document.createElement('span');probe.style.cssText='background:var(--accent);color:var(--on-accent)';document.body.append(probe);const s=getComputedStyle(probe),result={background:s.backgroundColor,foreground:s.color};probe.remove();return result;})()`);
  assert.deepEqual(colors,theme);
  assert.equal(await run('document.querySelector("#ai-advisor-launcher svg").innerHTML'),icon);
 }
});

test('switching conversations preserves individual drafts and filters message display',async()=>{
 await mount(`data.activeConversationId='a';data.conversations=[{id:'a',title:'第一段'},{id:'b',title:'第二段'}];data.messages=[{id:'a1',conversationId:'a',role:'user',text:'ONLY A'},{id:'b1',conversationId:'b',role:'user',text:'ONLY B'}];api.selectConversation=async id=>{data.activeConversationId=id;};`);
 await click('#ai-advisor-launcher');await browser.fill('#ai-advisor-input','draft A');await click('[data-advisor-action=conversations]');await click('[data-conversation-id=b]');
 assert.equal(await run('document.querySelector("#ai-advisor-input").value'),'');
 assert.ok(!(await run('document.querySelector("#ai-advisor-messages").textContent')).includes('ONLY A'));
 await browser.fill('#ai-advisor-input','draft B');await click('[data-advisor-action=conversations]');await click('[data-conversation-id=a]');
 assert.equal(await run('document.querySelector("#ai-advisor-input").value'),'draft A');
});

test('installation shows launcher; removal stops work and removes UI but preserves history', async () => {
  await mount("data.messages=[{id:'m',role:'assistant',text:'历史保留'}]");
  assert.equal(await run('!!document.querySelector("#ai-advisor-launcher")'), true);
  await click('#ai-advisor-launcher');
  assert.equal(await run('document.querySelector("#ai-advisor-window").hidden'), false);
  await run('ui.setInstalled(false)');
  assert.equal(await run('!!document.querySelector("#ai-advisor-window")'), false);
  assert.equal(await run('!!document.querySelector("#ai-advisor-launcher")'), false);
  assert.equal(await run('calls.stop'), 1);
  assert.equal(await run('data.messages[0].text'), '历史保留');
  await run('ui.setInstalled(true);ui.open();ui.dispose();ui.dispose()');
  assert.equal(await run('!!document.querySelector("[data-ai-advisor-root]")'), false);
  assert.equal(await run('calls.stop'), 2);
});

test('open creates removable independent immutable reference cards and prefills input', async () => {
  await mount();
  await run(`window.ref={date:'2026-10-07',blockIds:['learning'],data:{minutes:60}};ui.open({reference:ref,text:'分析这一天'});ref.data.minutes=999;ref.blockIds.push('secret')`);
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '分析这一天');
  await click('[data-reference-preview-open]');assert.ok(await run('document.querySelector(".ai-advisor-preview").textContent.includes("60")'));await click('[aria-label="关闭预览"]');
  assert.equal(await run('document.querySelector("#ai-advisor-references").textContent.includes("999")'), false);
  assert.equal(await run('document.querySelector("#ai-advisor-references").textContent.includes("secret")'), false);
  await click('[data-reference-remove]');
  assert.equal(await run('document.querySelectorAll(".ai-advisor-reference").length'), 0);
});

test('messages display real roles and text without executing model HTML', async () => {
  await mount(`data.messages=[{id:'m1',role:'user',text:'用户正文'},{id:'m2',role:'assistant',text:'<img src=x onerror="window.injected=true">'},{id:'m3',role:'tool',text:'工具正文'}]`);
  await run('ui.open()');
  assert.deepEqual(await run('Array.from(document.querySelectorAll("[data-message-role]")).map(e=>e.dataset.messageRole)'), ['user', 'assistant', 'tool']);
  assert.equal(await run('document.querySelector("#ai-advisor-messages").textContent.includes("<img")'), true);
  assert.equal(await run('!!document.querySelector("#ai-advisor-messages img") || !!window.injected'), false);
  assert.equal(await run('document.querySelector("#ai-advisor-messages").getAttribute("role")'), 'log');
});

test('launcher drag is arbitrary and persisted, does not click-open, and supports arrows', async () => {
  await mount();
  const before = await rect('#ai-advisor-launcher');
  await drag('#ai-advisor-launcher', -137, -113, true);
  const moved = await rect('#ai-advisor-launcher');
  assert.equal(moved.x, before.x - 137); assert.equal(moved.y, before.y - 113);
  assert.equal(await run('document.querySelector("#ai-advisor-window").hidden'), true, 'pointer drag cannot masquerade as a click');
  await flush();
  assert.equal(await run('data.window.launcher.x'), moved.x);
  await key('#ai-advisor-launcher', 'ArrowLeft');
  assert.equal((await rect('#ai-advisor-launcher')).x, moved.x - 10);
  await run('window.saved=structuredClone(data);ui.dispose();data=saved;ui=advisorModule.initializeAdvisorWindow(api);ui.setInstalled(true)');
  assert.equal((await rect('#ai-advisor-launcher')).x, moved.x - 10);
});

test('window drag and free resize use pointer capture and keyboard geometry persistence', async () => {
  await mount(); await run('ui.open()');
  const before = await rect('#ai-advisor-window');
  await drag('[data-advisor-drag]', 100, 50, true);
  assert.equal((await rect('#ai-advisor-window')).x, before.x + 100);
  const moved = await rect('#ai-advisor-window');
  await drag('[data-advisor-resize="se"]', 61, 43, true);
  assert.equal((await rect('#ai-advisor-window')).width, moved.width + 61);
  assert.equal((await rect('#ai-advisor-window')).height, moved.height + 43);
  await key('[data-advisor-resize="se"]', 'ArrowRight');
  assert.equal((await rect('#ai-advisor-window')).width, moved.width + 71);
  await key('[data-advisor-drag]', 'ArrowUp');
  assert.equal((await rect('#ai-advisor-window')).y, moved.y - 10);
  await flush();
  assert.equal(await run('data.window.width'), moved.width + 71);
});

test('left/right/bottom docking, maximize and minimize restore a free floating window', async () => {
  await mount(); await run('ui.open()');
  const before = await rect('#ai-advisor-window');
  for (const dock of ['left', 'right', 'bottom']) {
    await dockTo(dock);
    const r = await rect('#ai-advisor-window');
    if (dock === 'left') assert.equal(r.x, 8);
    if (dock === 'right') assert.equal(r.right, 1272);
    if (dock === 'bottom') assert.equal(r.bottom, 892);
    assert.equal(await run('document.querySelector("#ai-advisor-window").dataset.dock'), dock);
    await restoreFloating();
    assert.deepEqual(await rect('#ai-advisor-window'), before);
  }
  await click('[data-advisor-action="maximize"]');
  assert.equal((await rect('#ai-advisor-window')).width, 1264);
  await restoreFloating();
  assert.deepEqual(await rect('#ai-advisor-window'), before);
  await click('[data-advisor-action="minimize"]');
  assert.ok((await rect('#ai-advisor-window')).height <= 60);
  await click('#ai-advisor-launcher');assert.equal(await run('document.querySelector("#ai-advisor-window").hidden'),true);await click('#ai-advisor-launcher');
  assert.deepEqual(await rect('#ai-advisor-window'), before);
});

test('small screens clamp layout; Escape returns focus and cannot overflow', async () => {
  await mount();
  await browser.call('Emulation.setDeviceMetricsOverride', { width: 280, height: 360, deviceScaleFactor: 1, mobile: false });
  await run('ui.open({text:"输入"})');
  const r = await rect('#ai-advisor-window');
  assert.ok(r.x >= 0 && r.y >= 0 && r.right <= 280 && r.bottom <= 360);
  assert.equal(await run('document.documentElement.scrollWidth <= innerWidth'), true);
  assert.equal(await run('document.querySelector("#ai-advisor-window").scrollWidth <= document.querySelector("#ai-advisor-window").clientWidth'), true);
  assert.equal(await run('document.activeElement.id'), 'ai-advisor-input');
  await key('#ai-advisor-input', 'Escape');
  assert.equal(await run('document.querySelector("#ai-advisor-window").hidden'), true);
  assert.equal(await run('document.activeElement.id'), 'ai-advisor-launcher');
  assert.deepEqual(browser.exceptions, []);
});

test('classic main CSS at 390 clamps floating/docked/maximized geometry to client viewport, not scrollbar space', async t => {
  await mount('', { width: 390, height: 844, formal: true });
  const viewport = await run('({width:document.documentElement.clientWidth,height:document.documentElement.clientHeight,innerWidth})');
  assert.equal(viewport.innerWidth, 390);
  assert.ok(viewport.width < viewport.innerWidth, 'regression needs a real classic scrollbar, not a mocked viewport');
  await run('ui.open()');
  for (const mode of ['none', 'left', 'right', 'bottom', 'maximized', 'minimized', 'restored']) {
    if (['left', 'right', 'bottom'].includes(mode)) await dockTo(mode);
    if (mode === 'maximized') await click('[data-advisor-action="maximize"]');
    if (mode === 'minimized') await click('[data-advisor-action="minimize"]');
    if (mode === 'restored') await restoreFloating();
    const r = await rect('#ai-advisor-window');
    assert.ok(r.x >= 0 && r.y >= 0 && r.right <= viewport.width && r.bottom <= viewport.height, mode + ': ' + JSON.stringify({r,viewport}));
  }
  t.diagnostic(JSON.stringify({viewport,window:await rect('#ai-advisor-window')}));
  if (process.env.ADVISOR_WINDOW_SCREENSHOT_DIR) await browser.screenshot(join(process.env.ADVISOR_WINDOW_SCREENSHOT_DIR, 'advisor-window-390-clamped.png'));
});

test('classic main CSS at 390 keeps launcher fully visible and persists keyboard clamping to client viewport', async t => {
  await mount('', { width: 390, height: 844, formal: true });
  const viewport = await run('({width:document.documentElement.clientWidth,height:document.documentElement.clientHeight,innerWidth})');
  assert.ok(viewport.width < viewport.innerWidth);
  const initial = await rect('#ai-advisor-launcher');
  assert.ok(initial.right <= viewport.width && initial.bottom <= viewport.height, JSON.stringify({initial,viewport}));
  await key('#ai-advisor-launcher', 'ArrowRight');
  await key('#ai-advisor-launcher', 'ArrowDown');
  await flush();
  assert.equal(await run('data.window.launcher.x'), viewport.width - 48);
  assert.ok((await rect('#ai-advisor-launcher')).bottom <= viewport.height);
  t.diagnostic(JSON.stringify({viewport,launcher:await rect('#ai-advisor-launcher')}));
  if (process.env.ADVISOR_WINDOW_SCREENSHOT_DIR) await browser.screenshot(join(process.env.ADVISOR_WINDOW_SCREENSHOT_DIR, 'advisor-launcher-390-clamped.png'));
});

test('geometry falls back to inner viewport when document client dimensions are unavailable', async () => {
  await mount(`Object.defineProperty(document.documentElement,'clientWidth',{configurable:true,get:()=>0});Object.defineProperty(document.documentElement,'clientHeight',{configurable:true,get:()=>0});`);
  await run('ui.open()'); await click('[data-advisor-action="maximize"]');
  assert.deepEqual(await rect('#ai-advisor-window'), {x:8,y:8,width:1264,height:884,right:1272,bottom:892});
});

test('async send forwards immutable snapshots, blocks duplicate requests and renders the actual reply', async () => {
  await mount(`api.send=(text,references)=>{calls.send.push({text,references,frozen:Object.isFrozen(references[0])&&Object.isFrozen(references[0]?.data)});return new Promise(resolve=>{window.finishSend=()=>{data.messages.push({role:'user',text},{role:'assistant',text:'完成分析'});resolve();}})}`);
  await run(`ui.open({reference:{date:'2026-10-07',blockIds:['learning'],data:{minutes:60}},text:'分析'});`);
  assert.equal(await run('!!document.querySelector("#ai-advisor-send")'), true, 'send control is implemented');
  await click('#ai-advisor-send');
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), true);
  assert.equal(await run('document.querySelector("#ai-advisor-window").getAttribute("aria-busy")'), 'true');
  await run('document.querySelector(".ai-advisor-composer").requestSubmit()');
  assert.equal(await run('calls.send.length'), 1);
  assert.equal(await run('calls.send[0].frozen'), true);
  assert.deepEqual(await run('calls.send[0].references[0]'), {date:'2026-10-07',blockIds:['learning'],data:{minutes:60}});
  await run('finishSend()');
  await browser.waitFor('!document.querySelector("#ai-advisor-send").disabled');
  assert.ok(await run('document.querySelector("#ai-advisor-messages").textContent.includes("完成分析")'));
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '');
});

test('send failure leaves the draft and reports error; cancellation ignores late settlement', async () => {
  await mount(`api.send=async()=>{throw new Error('连接失败')}`); await run('ui.open({text:"保留草稿"})');
  assert.equal(await run('!!document.querySelector("#ai-advisor-send")'), true);
  await click('#ai-advisor-send'); await browser.waitFor('document.querySelector("#ai-advisor-status").dataset.error==="true"');
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '保留草稿');
  assert.equal(await run('calls.error'), '连接失败');
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
  await run(`api.send=()=>new Promise((resolve,reject)=>{window.lateReject=reject});`);
  await click('#ai-advisor-send'); await click('#ai-advisor-stop');
  assert.equal(await run('calls.stop'), 1);
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
  await run(`lateReject(new Error('迟到错误'));`);
  assert.equal(await run('document.querySelector("#ai-advisor-status").textContent.includes("迟到错误")'), false);
  assert.deepEqual(browser.exceptions, []);
});

const proposalsFixture = `data.proposals=[{id:'p1',status:'pending',tool:'updateTask',args:{title:'新标题'},before:{title:'旧标题',minutes:20},after:{title:'新标题',minutes:40},summary:'调整任务与时长',createdAt:'2026-10-07T01:00:00Z'},{id:'p2',status:'cancelled',tool:'updateTask',args:{},before:{},after:{},summary:'已经取消',createdAt:'2026-10-07T01:00:00Z'}]`;
test('classic main CSS at 390 shows compact icon actions and typed proposal editing without raw JSON',async()=>{
 await mount(proposalsFixture,{width:390,height:844,formal:true});await run('ui.open()');
 for(const action of ['approve','edit','cancel']){const selector='[data-proposal-id=p1] [data-proposal-action='+action+']',r=await rect(selector);assert.ok(r.width>=30&&r.width<=40);assert.ok(r.right<=375);assert.equal(await run('(()=>{const el=document.querySelector("'+selector+'"),r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()'),true);}
 assert.equal(await run('document.querySelectorAll("[data-proposal-id] pre").length'),0);assert.match(await run('document.querySelector("[data-proposal-after]").textContent'),/新标题/);
 await click('[data-proposal-action=edit]');await browser.fill('[data-card-field=title]','手机端编辑');await click('[data-proposal-save]');await browser.waitFor('calls.edit.length===1');assert.equal(await run('calls.edit[0].args.title'),'手机端编辑');
 await browser.screenshot(fileURLToPath(new URL('../../tmp/advisor-interaction-cards-390.png',import.meta.url)));
});

test('proposals present before/after and pending status; only explicit approve/cancel reach the API', async () => {
  await mount(proposalsFixture); await run('ui.open()');
  assert.equal(await run('document.querySelectorAll("[data-proposal-id]").length'), 2, 'proposal cards must render');
  assert.ok(await run('document.querySelector("[data-proposal-id=p1]").textContent.includes("旧标题")'));
  assert.ok(await run('document.querySelector("[data-proposal-id=p1]").textContent.includes("新标题")'));
  assert.ok(await run('document.querySelector("[data-proposal-id=p1]").textContent.includes("待批准")'));
  assert.equal(await run('document.querySelector("[data-proposal-id=p1]").textContent.includes("执行完成")'), false);
  assert.equal(await run('calls.decide.length'), 0);
  assert.equal(await run('document.querySelectorAll("[data-proposal-id=p2] [data-proposal-action]").length'), 0);
  await click('[data-proposal-action="approve"]');
  await browser.waitFor('calls.decide.length===1');
  assert.deepEqual(await run('calls.decide[0]'), {id:'p1',decision:'approve'});
  assert.ok(await run('document.querySelector("[data-proposal-id=p1]").textContent.includes("待批准")'), 'an API resolution alone is not execution evidence');
  await click('[data-proposal-action="cancel"]');
  await browser.waitFor('calls.decide.length===2');
  assert.deepEqual(await run('calls.decide[1]'), {id:'p1',decision:'cancel'});
});

test('proposal typed editor preserves failed drafts and saves previews without implicitly approving',async()=>{
 await mount(proposalsFixture+';api.editProposal=async()=>{throw new Error("保存失败")}');await run('ui.open()');await click('[data-proposal-action=edit]');await browser.fill('[data-card-field=title]','编辑后的标题');await click('[data-proposal-save]');await browser.waitFor('document.querySelector("#ai-advisor-status").dataset.error==="true"');assert.equal(await run('document.querySelector("[data-card-field=title]").value'),'编辑后的标题');
 await run('api.editProposal=async(id,args)=>{calls.edit.push({id,args});data.proposals[0].args=args;data.proposals[0].after={title:args.title}}');await click('[data-proposal-save]');await browser.waitFor('calls.edit.length===1');assert.equal(await run('calls.edit[0].args.title'),'编辑后的标题');assert.equal(await run('calls.decide.length'),0);
});

test('proposal decision failure remains visible and does not claim success', async () => {
  await mount(proposalsFixture + `;api.decide=async()=>{throw new Error('快照冲突')}`); await run('ui.open()');
  assert.equal(await run('!!document.querySelector("[data-proposal-action=approve]")'), true);
  await click('[data-proposal-action="approve"]'); await browser.waitFor('document.querySelector("#ai-advisor-status").dataset.error==="true"');
  assert.ok(await run('document.querySelector("#ai-advisor-status").textContent.includes("快照冲突")'));
  assert.ok(await run('document.querySelector("[data-proposal-id=p1]").textContent.includes("待批准")'));
});

// Use the visible microphone menu when idle; the same button stops active capture.
async function toggleVoice(mode) {
  await click('#ai-advisor-voice');
  if(await run('!!document.querySelector(".ai-advisor-popover:not([hidden]) [data-voice-choice]")')) {
    const selected=mode||await run('document.querySelector("#ai-advisor-voice-mode").value');
    await click('[data-voice-choice='+selected+']');
  }
}

const recognitionFixture = `
  window.SpeechRecognition=class {
    constructor(){window.recognition=this;}
    start(){calls.recognitionStarts=(calls.recognitionStarts||0)+1;}
    stop(){calls.recognitionStops=(calls.recognitionStops||0)+1;this.onend?.();}
    abort(){calls.recognitionAborts=(calls.recognitionAborts||0)+1;this.onend?.();}
  };
  data.config.voice={enabled:true,voiceURI:'',rate:1,pitch:1,stt:{mode:'browser',consent:false,provider:'',model:'',baseUrl:'',protocol:'openai',region:''}};
`;
const recordingFixture = `
  data.config.voice={enabled:true,voiceURI:'',rate:1,pitch:1,stt:{mode:'model',consent:true,provider:'custom',model:'fixture',baseUrl:'https://speech.example/audio/transcriptions',protocol:'openai',region:''}};
  window.stream={getTracks:()=>[{stop:()=>{calls.trackStops=(calls.trackStops||0)+1}}]};
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{calls.microphoneRequests=(calls.microphoneRequests||0)+1;return stream}}});
  window.MediaRecorder=class {
    constructor(s){window.recorder=this;this.state='inactive';this.mimeType='audio/webm';}
    start(){this.state='recording';calls.recordingStarts=(calls.recordingStarts||0)+1;}
    stop(){this.state='inactive';calls.recordingStops=(calls.recordingStops||0)+1;this.ondataavailable?.({data:new Blob(['voice'],{type:'audio/webm'})});this.onstop?.();}
  };
`;

test('conversation switch aborts microphone and ignores late transcription without changing either draft',async()=>{
 await mount(recordingFixture+`;data.activeConversationId='a';api.transcribe=()=>new Promise(r=>window.finishConversationSTT=()=>r({text:'A voice'}));`);
 await run('ui.open({text:"draft A"})');await toggleVoice();await browser.waitFor('calls.recordingStarts===1');await toggleVoice();
 await browser.waitFor('typeof finishConversationSTT==="function"');
 await run('data.activeConversationId="b";ui.render()');await browser.fill('#ai-advisor-input','draft B');await run('finishConversationSTT()');
 assert.equal(await run('document.querySelector("#ai-advisor-input").value'),'draft B');assert.equal(await run('calls.stop'),1);
 await run('data.activeConversationId="a";ui.render()');assert.equal(await run('document.querySelector("#ai-advisor-input").value'),'draft A');
 await mount(recordingFixture+`;data.activeConversationId='a';`);await run('ui.open()');await toggleVoice();await browser.waitFor('calls.recordingStarts===1');
 await run('data.activeConversationId="b";ui.render()');assert.equal(await run('calls.trackStops'),1);assert.equal(await run('recorder.state'),'inactive');assert.equal(await run('calls.transcribe.length'),0);
});

test('conversation switch aborts browser recognition and removes stale consent',async()=>{
 await mount(recognitionFixture+`;data.activeConversationId='a';`);await run('ui.open()');await toggleVoice();
 await run('data.activeConversationId="b";ui.render()');assert.equal(await run('!!document.querySelector("#ai-advisor-voice-consent")'),false);
 await toggleVoice();await click('[data-voice-consent=agree]');await run('window.lateRecognition=recognition.onresult;data.activeConversationId="a";ui.render()');
 assert.equal(await run('calls.recognitionAborts'),1);await run('lateRecognition({results:[{0:{transcript:"late"},isFinal:true}]})');assert.equal(await run('calls.transcribe.length'),0);
});

test('proposals display only in their own conversation and legacy proposals remain in default',async()=>{
 await mount(proposalsFixture+`;data.activeConversationId='a';data.proposals[0].conversationId='a';`);await run('ui.open()');
 assert.deepEqual(await run('Array.from(document.querySelectorAll("[data-proposal-id]")).map(e=>e.dataset.proposalId)'),['p1']);
 await run('data.activeConversationId="b";ui.render()');assert.equal(await run('document.querySelectorAll("[data-proposal-id]").length'),0);
 await run('data.activeConversationId="default";ui.render()');assert.deepEqual(await run('Array.from(document.querySelectorAll("[data-proposal-id]")).map(e=>e.dataset.proposalId)'),['p2']);
 await run('data.activeConversationId="a";ui.render()');assert.deepEqual(await run('Array.from(document.querySelectorAll("[data-proposal-id]")).map(e=>e.dataset.proposalId)'),['p1']);
});

// Keep the coordinator/normalization real; replace only the remote STT transport.
async function useRealVoiceService(extra = '') {
  await run(`(async()=>{
    const {createAdvisorService}=await import('/ai-advisor-service.mjs');
    data.config.model='fixture-chat';
    window.serviceState={aiAdvisor:data,settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}}};
    calls.voiceRequests=[];calls.remoteSTT=[];
    window.voiceTransport={transcribe:async payload=>{calls.remoteSTT.push({size:payload.audio?.size,type:payload.audio?.type,tracksClosed:calls.trackStops||0});window.realSTTSignal=payload.signal;return {text:'真实 service 转写草稿'};}};
    window.realVoiceService=createAdvisorService({getState:()=>serviceState,today:()=> '2026-10-07',commit:async mutator=>{const draft=structuredClone(serviceState);mutator(draft);serviceState=draft;data=draft.aiAdvisor;}},{transport:voiceTransport,autoSync:false});
    api.getData=()=>realVoiceService.getData();api.updateData=mutator=>realVoiceService.updateData(mutator);
    api.transcribe=request=>{calls.voiceRequests.push({browser:request.browser,remoteConsent:request.remoteConsent,audioIsBlob:request.audio instanceof Blob,audioSize:request.audio?.size});return realVoiceService.transcribe(request);};
    api.stop=()=>{calls.stop++;realVoiceService.stop();};
    ${extra}
    ui.render();
  })()`);
}

for (const [reason, change] of [
  ['off', "data.config.voice.stt.mode='off'"],
  ['mode change', "data.config.voice.stt.mode='browser'"],
  ['consent withdrawn', 'data.config.voice.stt.consent=false'],
  ['endpoint change', "data.config.voice.stt.baseUrl='https://new-speech.example/audio/transcriptions'"],
]) {
  test('voice settings revocation stops active recorder and microphone: ' + reason, async () => {
    await mount(recordingFixture); await run('ui.open()');
    await toggleVoice(); await browser.waitFor('calls.recordingStarts===1');
    await run(`window.staleRecordingCallback=recorder.onstop;${change};ui.render()`);
    assert.equal(await run('calls.trackStops||0'), 1, reason + ' must close the microphone immediately');
    assert.equal(await run('recorder.state'), 'inactive');
    assert.equal(await run('recorder.onstop'), null);
    assert.equal(await run('calls.stop'), 1, 'revocation also aborts any real service request');
    assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
    await run('staleRecordingCallback()');
    assert.equal(await run('calls.transcribe.length'), 0, 'revocation discards captured audio, including late callbacks');
  });
}

test('voice settings revocation aborts browser recognition and clears a stale consent dialog', async () => {
  await mount(recognitionFixture); await run('ui.open()');
  await toggleVoice(); await click('[data-voice-consent="agree"]');
  await run("data.config.voice.stt.mode='off';ui.render()");
  assert.equal(await run('calls.recognitionAborts||0'), 1);
  assert.equal(await run('recognition.onresult'), null);
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
  await mount(recordingFixture + ';data.config.voice.stt.consent=false;'); await run('ui.open()');
  await toggleVoice();
  await run("window.staleAgree=document.querySelector('[data-voice-consent=agree]');data.config.voice.stt.baseUrl='https://changed.example/transcriptions';ui.render()");
  assert.equal(await run('!!document.querySelector("#ai-advisor-voice-consent")'), false);
  await run('staleAgree.click()');
  assert.equal(await run('calls.recordingStarts||0'), 0, 'stale approval cannot grant a changed endpoint');
});

test('voice settings revocation closes a microphone granted after the setting was disabled', async () => {
  await mount(recordingFixture + ';navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>window.grantChangedMicrophone=()=>resolve(stream));');
  await run('ui.open()'); await toggleVoice();
  await run("data.config.voice.stt.mode='off';ui.render();grantChangedMicrophone()");
  await browser.waitFor('calls.trackStops===1');
  assert.equal(await run('calls.recordingStarts||0'), 0);
  assert.equal(await run('calls.transcribe.length'), 0);
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
});

test('real service browser voice contract fills recognized text without remote STT or implicit send', async () => {
  await mount(recognitionFixture); await useRealVoiceService(); await run('ui.open()');
  await toggleVoice(); await click('[data-voice-consent="agree"]');
  await run(`recognition.onresult({resultIndex:0,results:[Object.assign([{transcript:'真实浏览器识别文字'}],{isFinal:true})]})`);
  await browser.waitFor('!document.querySelector("#ai-advisor-send").disabled');
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '真实浏览器识别文字');
  assert.deepEqual(await run('calls.voiceRequests[0].browser'), {text:'真实浏览器识别文字',language:'zh-CN'});
  assert.equal(await run('calls.remoteSTT.length'), 0, 'browser text never reaches the remote STT transport');
  assert.equal(await run('calls.send.length'), 0);
});

test('real service selector refuses unconfigured model when saved STT is off without requesting microphone', async () => {
  await mount(recordingFixture + ";data.config.voice.stt.mode='off';");
  await useRealVoiceService(); await run('ui.open()');
  assert.equal(await run('document.querySelector("#ai-advisor-voice-mode option[value=model]").disabled'), true);
  // The visible menu also enforces the configured model boundary.
  await toggleVoice('model');
  assert.equal(await run('calls.microphoneRequests||0'), 0);
  assert.equal(await run('calls.recordingStarts||0'), 0);
  assert.equal(await run('calls.voiceRequests.length'), 0);
  assert.equal(await run('calls.remoteSTT.length'), 0);
  assert.equal(await run('!!document.querySelector("#ai-advisor-voice-consent")'), false);
  assert.ok(await run('document.querySelector("#ai-advisor-status").textContent.includes("设置")'));
  assert.equal(await run('api.getData().config.voice.stt.mode'), 'off');
});

test('real service selector permits explicitly consented browser choice while saved STT is off', async () => {
  await mount(recordingFixture + recognitionFixture + ";data.config.voice.stt.mode='off';");
  await useRealVoiceService(); await run('ui.open()');
  await toggleVoice('browser');
  assert.equal(await run('calls.recognitionStarts||0'), 0);
  await click('[data-voice-consent="agree"]');
  await run(`recognition.onresult({resultIndex:0,results:[Object.assign([{transcript:'off 设置下的单次浏览器识别'}],{isFinal:true})]})`);
  await browser.waitFor('!document.querySelector("#ai-advisor-send").disabled');
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), 'off 设置下的单次浏览器识别');
  assert.equal(await run('calls.remoteSTT.length'), 0);
  assert.equal(await run('calls.microphoneRequests||0'), 0);
  assert.equal(await run('api.getData().config.voice.stt.mode'), 'off');
});

test('real service model voice contract receives endpoint-bound one-time consent and never persists it', async () => {
  const endpoint = 'https://speech.example/audio/transcriptions';
  await mount(recordingFixture + `;data.config.voice.stt.consent=false;data.config.voice.stt.baseUrl=${JSON.stringify(endpoint)};`);
  await useRealVoiceService(); await run('ui.open()');
  await toggleVoice();
  assert.equal(await run('calls.recordingStarts||0'), 0);
  await click('[data-voice-consent="agree"]'); await browser.waitFor('calls.recordingStarts===1');
  assert.equal(await run('api.getData().config.voice.stt.consent'), false);
  await toggleVoice(); await browser.waitFor('!document.querySelector("#ai-advisor-send").disabled');
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '真实 service 转写草稿');
  assert.deepEqual(await run('calls.voiceRequests[0].remoteConsent'), {granted:true,mode:'model',endpoint});
  assert.equal(await run('calls.voiceRequests[0].audioIsBlob'), true);
  assert.equal(await run('calls.remoteSTT[0].size'), 5);
  assert.equal(await run('calls.remoteSTT[0].tracksClosed'), 1, 'microphone closes before real service/transport receives the Blob');
  assert.equal(await run('api.getData().config.voice.stt.consent'), false);
  assert.equal(await run('JSON.stringify(data).includes("remoteConsent")'), false);
  await toggleVoice();
  assert.ok(await run('!!document.querySelector("[data-voice-consent=agree]")'), 'next recording needs fresh explicit consent');
  assert.equal(await run('calls.recordingStarts'), 1);
  await click('[data-voice-consent="cancel"]');
  assert.deepEqual(browser.exceptions, []);
});

test('voice settings revocation cancels fully recorded real service STT and ignores late transcript', async () => {
  await mount(recordingFixture + ";data.config.voice.stt.baseUrl='https://speech.example/audio/transcriptions';");
  await useRealVoiceService(`voiceTransport.transcribe=payload=>{window.realSTTSignal=payload.signal;calls.remoteSTT.push({size:payload.audio.size});return new Promise(resolve=>window.finishChangedSTT=()=>resolve({text:'不应填入的迟到转写'}));};`);
  await run('ui.open({text:"原有草稿"})'); await toggleVoice(); await browser.waitFor('calls.recordingStarts===1');
  await toggleVoice(); await browser.waitFor('calls.remoteSTT.length===1');
  assert.equal(await run('calls.trackStops'), 1);
  await run("data.config.voice.stt.consent=false;ui.render()");
  assert.equal(await run('realSTTSignal.aborted'), true, 'revocation calls api.stop even after microphone already closed');
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
  await run('finishChangedSTT();new Promise(resolve=>setTimeout(resolve,0))');
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '原有草稿');
  assert.equal(await run('document.querySelector("#ai-advisor-status").textContent.includes("迟到转写")'), false);
});
test('browser recognition requires fresh explicit remote-audio consent and returns text through API', async () => {
  await mount(recognitionFixture); await run('ui.open()');
  assert.equal(await run('!!document.querySelector("#ai-advisor-voice")'), true, 'voice control must exist');
  await toggleVoice();
  assert.equal(await run('calls.recognitionStarts||0'), 0);
  assert.ok(await run('document.querySelector("#ai-advisor-voice-consent").textContent.includes("远程")'));
  await click('[data-voice-consent="cancel"]');
  assert.equal(await run('calls.recognitionStarts||0'), 0);
  await toggleVoice(); await click('[data-voice-consent="agree"]');
  assert.equal(await run('calls.recognitionStarts'), 1);
  assert.equal(await run('recognition.lang'), 'zh-CN');
  await run(`recognition.onresult({resultIndex:0,results:[Object.assign([{transcript:'识别语句'}],{isFinal:true})]})`);
  await browser.waitFor('document.querySelector("#ai-advisor-input").value.includes("语音输入")');
  assert.deepEqual(await run('calls.transcribe[0].browser'), {text:'识别语句',language:'zh-CN'});
  assert.equal(await run('calls.send.length'), 0, 'transcription is a draft, never an implicit send');
  await toggleVoice();
  assert.equal(await run('calls.recognitionStarts'), 1, 'consent is not remembered as blanket permission');
});

test('unsupported recognition and recording paths give actionable support messages', async () => {
  await mount(`data.config.voice.stt={mode:'browser',consent:false};window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;window.MediaRecorder=undefined;`); await run('ui.open()');
  assert.equal(await run('!!document.querySelector("#ai-advisor-voice")'), true);
  await toggleVoice();
  assert.ok(await run('document.querySelector("#ai-advisor-status").textContent.includes("不支持")'));
  await toggleVoice('model');
  assert.ok(await run('document.querySelector("#ai-advisor-status").textContent.includes("不支持")'));
  assert.equal(await run('calls.transcribe.length'), 0);
});

test('custom STT stops recording, closes streams and sends a real Blob to transcribe', async () => {
  await mount(recordingFixture); await run('ui.open({text:"已有草稿"})');
  assert.equal(await run('!!document.querySelector("#ai-advisor-voice")'), true);
  await toggleVoice();
  await browser.waitFor('calls.recordingStarts===1');
  assert.equal(await run('calls.transcribe.length'), 0);
  await toggleVoice();
  await browser.waitFor('calls.transcribe.length===1');
  assert.equal(await run('calls.transcribe[0].audio'), 5);
  assert.equal(await run('calls.trackStops'), 1);
  assert.equal(await run('calls.recordingStops'), 1);
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '已有草稿\n语音输入');
});

test('cancelling custom recording discards audio and closes every stream', async () => {
  await mount(recordingFixture); await run('ui.open()');
  assert.equal(await run('!!document.querySelector("#ai-advisor-voice")'), true);
  await toggleVoice(); await browser.waitFor('calls.recordingStarts===1');
  await click('#ai-advisor-stop');
  assert.equal(await run('calls.trackStops'), 1);
  assert.equal(await run('calls.recordingStops'), 1);
  assert.equal(await run('calls.transcribe.length'), 0);
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
});

test('late microphone permission after cancellation immediately closes the granted stream', async () => {
  await mount(recordingFixture + `;navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>window.grantMicrophone=()=>resolve(stream));`); await run('ui.open()');
  assert.equal(await run('!!document.querySelector("#ai-advisor-voice")'), true);
  await toggleVoice(); await click('#ai-advisor-stop'); await run('grantMicrophone()');
  await browser.waitFor('calls.trackStops===1');
  assert.equal(await run('calls.recordingStarts||0'), 0);
  assert.equal(await run('calls.transcribe.length'), 0);
});

test('recording start failure releases microphone and exposes the error', async () => {
  await mount(recordingFixture + `;MediaRecorder.prototype.start=function(){throw new Error('录音启动失败')};`); await run('ui.open()');
  assert.equal(await run('!!document.querySelector("#ai-advisor-voice")'), true);
  await toggleVoice(); await browser.waitFor('calls.trackStops===1');
  assert.ok(await run('document.querySelector("#ai-advisor-status").textContent.includes("录音启动失败")'));
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
});

test('dispose aborts recognition, recording and async STT without retaining microphone or draft callbacks', async () => {
  await mount(recognitionFixture); await run('ui.open()');
  assert.equal(await run('!!document.querySelector("#ai-advisor-voice")'), true);
  await toggleVoice(); await click('[data-voice-consent="agree"]'); await run('ui.dispose()');
  assert.equal(await run('calls.recognitionAborts'), 1);
  assert.equal(await run('recognition.onresult'), null);
  await mount(recordingFixture); await run('ui.open()'); await toggleVoice(); await browser.waitFor('calls.recordingStarts===1');
  await run('ui.setInstalled(false)');
  assert.equal(await run('calls.trackStops'), 1);
  assert.equal(await run('calls.transcribe.length'), 0);
  await mount(recordingFixture + `;api.transcribe=()=>new Promise(resolve=>window.finishSTT=()=>resolve({text:'迟到语音'}));`);
  await run('ui.open()'); await toggleVoice(); await browser.waitFor('calls.recordingStarts===1'); await toggleVoice();
  await run('ui.dispose();finishSTT()');
  assert.equal(await run('!!document.querySelector("#ai-advisor-window")'), false);
  assert.equal(await run('calls.trackStops'), 1);
  assert.deepEqual(browser.exceptions, []);
});

test('speak uses actual assistant text and cancellation calls stop', async () => {
  await mount(`data.messages=[{role:'assistant',text:'实际播报内容'}];api.speak=text=>{calls.speak.push(text);return new Promise(resolve=>window.finishSpeak=resolve);}`); await run('ui.open()');
  assert.equal(await run('!!document.querySelector("[data-message-speak]")'), true);
  await click('[data-message-speak]');
  assert.deepEqual(await run('calls.speak'), ['实际播报内容']);
  await click('#ai-advisor-stop'); await run('finishSpeak()');
  assert.equal(await run('calls.stop'), 1);
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
});

test('configured voice stt off/browser/model controls input without silently granting remote consent', async () => {
  await mount(recognitionFixture + `;data.config.voice.stt.mode='off';data.config.voice.stt.consent=true;`); await run('ui.open()');
  assert.equal(await run('document.querySelector("#ai-advisor-voice-mode").value'), 'off');
  await toggleVoice();
  assert.equal(await run('calls.recognitionStarts||0'), 0);
  assert.equal(await run('document.querySelector("#ai-advisor-voice-mode").value'), 'off');
  assert.equal(await run('calls.transcribe.length'), 0);
  await run(`data.config.voice.stt.mode='browser';ui.render()`);
  assert.equal(await run('document.querySelector("#ai-advisor-voice-mode").value'), 'browser');
  await toggleVoice();
  assert.equal(await run('calls.recognitionStarts||0'), 0, 'saved consent is not silent remote authorization');
  await click('[data-voice-consent="cancel"]');
  await run(`data.config.voice.stt.mode='model';ui.render()`);
  assert.equal(await run('document.querySelector("#ai-advisor-voice-mode").value'), 'model');
});

test('configured advisorName is safe and updates from settings', async () => {
  await mount(`data.config.advisorName='我的顾问';`); await run('ui.open()');
  assert.equal(await run('document.querySelector("[data-advisor-drag]").textContent'), '我的顾问');
  await run(`data.config.advisorName='<img src=x onerror="window.injected=true">';ui.render()`);
  assert.equal(await run('document.querySelector("[data-advisor-drag]").textContent'), '<img src=x onerror="window.injected=true">');
  assert.equal(await run('!!document.querySelector("[data-advisor-drag] img")'), false);
});

test('bottom dock stays at bottom when minimized, then restores floating geometry', async () => {
  await mount(); await run('ui.open()');
  const floating = await rect('#ai-advisor-window');
  await dockTo('bottom'); await click('[data-advisor-action="minimize"]');
  assert.equal((await rect('#ai-advisor-window')).bottom, 892);
  await restoreFloating();
  assert.deepEqual(await rect('#ai-advisor-window'), floating);
});

test('model recording without configured consent waits for explicit service-audio consent', async () => {
  await mount(recordingFixture + `;data.config.voice.stt.consent=false;`); await run('ui.open()');
  await toggleVoice();
  assert.equal(await run('calls.recordingStarts||0'), 0, 'no microphone access without required consent');
  assert.ok(await run('document.querySelector("#ai-advisor-voice-consent").textContent.includes("配置")'));
  await click('[data-voice-consent="agree"]'); await browser.waitFor('calls.recordingStarts===1');
  await toggleVoice(); await browser.waitFor('calls.transcribe.length===1');
  assert.equal(await run('calls.transcribe[0].audio'), 5);
});

test('proposal editor draft and focus survive a render with unrelated message updates', async () => {
  await mount(proposalsFixture); await run('ui.open()'); await click('[data-proposal-action="edit"]');
  await browser.fill('[data-card-field=title]', '未保存的编辑');
  await run('document.querySelector("[data-card-field=title]").focus();data.messages.push({role:"assistant",text:"新消息"});ui.render()');
  assert.equal(await run('document.querySelector("[data-card-field=title]")?.value'), '未保存的编辑');
  assert.equal(await run('document.activeElement.dataset.cardField'), 'title');
});

test('async stop rejection is observed without leaving an unhandled browser error', async () => {
  await mount(`api.send=()=>new Promise(()=>{});api.stop=()=>{calls.stop++;return Promise.reject(new Error('取消服务失败'))}`); await run('ui.open({text:"异步取消"})');
  await click('#ai-advisor-send'); await click('#ai-advisor-stop');
  await run('new Promise(resolve=>setTimeout(resolve,30))');
  assert.equal(await run('calls.error'), '取消服务失败');
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
  assert.deepEqual(browser.exceptions, []);
});

test('dragging the window to all three viewport edges docks, and pointercancel releases capture', async () => {
  await mount(); await run('ui.open()');
  for (const [dock, targetX, targetY] of [['left',10,300],['right',1270,300],['bottom',700,890]]) {
    const handle = await rect('[data-advisor-drag]');
    await drag('[data-advisor-drag]', targetX - handle.x - handle.width / 2, targetY - handle.y - handle.height / 2, true);
    assert.equal(await run('document.querySelector("#ai-advisor-window").dataset.dock'), dock);
    await restoreFloating();
  }
  const r = await rect('[data-advisor-drag]');
  await browser.call('Input.dispatchMouseEvent',{type:'mousePressed',x:r.x+r.width/2,y:r.y+r.height/2,button:'left',clickCount:1});
  await run('document.querySelector("[data-advisor-drag]").dispatchEvent(new PointerEvent("pointercancel",{pointerId:1,bubbles:true}))');
  assert.equal(await run('document.querySelector("[data-advisor-drag]").hasPointerCapture(1)'), false);
  await browser.call('Input.dispatchMouseEvent',{type:'mouseReleased',x:r.x+r.width/2,y:r.y+r.height/2,button:'left',clickCount:1});
});

test('optional window persistence adapter writes only geometry and reports failures', async () => {
  await mount(`api.updateWindow=async snapshot=>{calls.adapter=structuredClone(snapshot);};`);
  await key('#ai-advisor-launcher','ArrowLeft');
  await browser.waitFor('!!calls.adapter');
  assert.equal(await run('calls.writes.length'), 0);
  assert.equal(await run('calls.adapter.launcher.x'), 1160);
  assert.equal(await run('Object.keys(calls.adapter).sort().join(",")'), 'dock,height,launcher,maximized,minimized,width,x,y');
  await run(`api.updateWindow=async()=>{throw new Error('位置保存失败')}`);
  await key('#ai-advisor-launcher','ArrowRight');
  await browser.waitFor('calls.error==="位置保存失败"');
  assert.equal(await run('!!document.querySelector("#ai-advisor-launcher")'), true);
});

test('domain-approved proposals show recorded outcome without claiming an operation is still queued', async () => {
  await mount(proposalsFixture + `;data.proposals[0].status='approved';`); await run('ui.open()');
  assert.ok(await run('document.querySelector("[data-proposal-id=p1]").textContent.includes("已应用 · 用户批准")'));
  assert.equal(await run('document.querySelector("[data-proposal-id=p1]").textContent.includes("等待执行")'), false);
  assert.equal(await run('document.querySelectorAll("[data-proposal-id=p1] [data-proposal-action]").length'), 0);
  assert.ok(await run('document.querySelector("[data-proposal-id=p1] [data-proposal-after]").textContent.includes("新标题")'));
});

test('public submit opens and sends immediately through visible busy UI and resolves after the real reply', async () => {
  await mount(`api.send=(text,references)=>{calls.send.push({text,references,frozen:Object.isFrozen(references[0])&&Object.isFrozen(references[0].data)});return new Promise(resolve=>window.finishSubmit=()=>{data.messages.push({role:'assistant',text:'已完成报告分析'});resolve();});}`);
  assert.equal(await run('typeof ui.submit'), 'function', 'public submit must be available');
  await run(`window.ref={date:'2026-10-07',blockIds:['learning'],data:{minutes:60}};window.submission=ui.submit({text:'直接批注',reference:ref});window.settled=false;submission.then(()=>settled=true);ref.data.minutes=999;void 0;`);
  assert.equal(await run('submission instanceof Promise'), true);
  assert.equal(await run('document.querySelector("#ai-advisor-window").hidden'), false);
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), true);
  assert.equal(await run('document.querySelector("#ai-advisor-stop").disabled'), false);
  assert.equal(await run('document.querySelector("#ai-advisor-window").getAttribute("aria-busy")'), 'true');
  assert.equal(await run('settled'), false);
  assert.equal(await run('calls.send.length'), 1);
  assert.equal(await run('calls.send[0].text'), '直接批注');
  assert.equal(await run('calls.send[0].references[0].data.minutes'), 60);
  assert.equal(await run('calls.send[0].frozen'), true);
  await run('finishSubmit();submission');
  assert.equal(await run('settled'), true);
  assert.ok(await run('document.querySelector("#ai-advisor-messages").textContent.includes("已完成报告分析")'));
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '');
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
});

test('public submit shares stop/cancellation and retains repeated handoffs without sending or overwriting the active draft', async () => {
  await mount(`api.send=(text,references)=>{calls.send.push({text,references});return new Promise((resolve,reject)=>window.rejectSubmit=reject);};`);
  assert.equal(await run('typeof ui.submit'), 'function');
  await run(`window.submission=ui.submit({text:'正在分析',reference:{date:'2026-10-07'}});void 0;`);
  await run(`ui.submit({text:'不得覆盖',reference:{date:'2026-10-08'}})`);
  assert.equal(await run('calls.send.length'), 1);
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '正在分析');
  assert.equal(await run('document.querySelectorAll(".ai-advisor-reference").length'), 1);
  await click('#ai-advisor-stop');
  assert.equal(await run('calls.stop'), 1);
  assert.equal(await run('document.querySelector("#ai-advisor-window").getAttribute("aria-busy")'), 'false');
  assert.ok(await run('document.querySelector("#ai-advisor-status").textContent.includes("已取消")'));
  await run(`rejectSubmit(new Error('迟到的分析错误'));submission`);
  assert.equal(await run('document.querySelector("#ai-advisor-status").textContent.includes("迟到")'), false);
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '正在分析');
});

test('busy report handoff restores minimized window and queues immutable incoming draft without replacing active request', async () => {
  await mount(`api.send=(text,references)=>{calls.send.push({text,references});return new Promise(resolve=>window.finishActiveHandoff=()=>{data.messages.push({role:'assistant',text:'当前分析完成'});resolve();});};`);
  await run(`window.activeHandoff=ui.submit({text:'当前分析',reference:{kind:'report',range:{start:'2026-10-07',end:'2026-10-07'},blocks:['learning'],data:{learning:{minutes:20}}}});void 0;`);
  await click('[data-advisor-action="minimize"]');
  await run(`(async()=>{window.incomingHandoff={kind:'report',range:{start:'2026-10-08',end:'2026-10-08'},blocks:['learning'],data:{learning:{minutes:60}}};window.busyOutcome=await ui.submit({text:'下一份报告分析',reference:incomingHandoff});incomingHandoff.data.learning.minutes=999;})()`);
  assert.equal(await run('document.querySelector("#ai-advisor-window").dataset.minimized'), 'false', 'busy handoff restores the visible window');
  assert.equal(await run('document.querySelector("#ai-advisor-window").hidden'), false);
  assert.equal(await run('busyOutcome?.status'), 'queued', 'caller receives an explicit queued outcome, not silent success');
  assert.ok(await run('document.querySelector("#ai-advisor-status").textContent.includes("待发送")'));
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '当前分析');
  assert.equal(await run('calls.send.length'), 1);
  assert.equal(await run('calls.stop'), 0);
  assert.equal(await run('document.querySelectorAll(".ai-advisor-reference").length'), 1);
  assert.equal(await run('document.querySelectorAll("[data-advisor-draft-id]").length'), 1);
  assert.ok(await run('document.querySelector("[data-advisor-draft-id]").textContent.includes("下一份报告分析")'));
  await click('[aria-label="预览草稿引用"]');assert.ok(await run('document.querySelector(".ai-advisor-preview").textContent.includes("60")'));await click('[aria-label="关闭预览"]');
  assert.equal(await run('document.querySelector("[data-advisor-draft-id]").textContent.includes("999")'), false);
  assert.equal(await run('document.querySelector("[data-advisor-draft-load]").disabled'), true);
  await run('finishActiveHandoff();activeHandoff');
  assert.equal(await run('document.querySelector("[data-advisor-draft-load]").disabled'), false);
  await click('[data-advisor-draft-load]');
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '下一份报告分析');
  await click('[data-reference-preview-open]');assert.ok(await run('document.querySelector(".ai-advisor-preview").textContent.includes("60")'));await click('[aria-label="关闭预览"]');
  assert.equal(await run('calls.send.length'), 1, 'queued report is never auto-sent');
  await click('#ai-advisor-send');
  assert.equal(await run('calls.send.length'), 2);
  assert.equal(await run('calls.send[1].text'), '下一份报告分析');
  assert.equal(await run('calls.send[1].references[0].data.learning.minutes'), 60);
  await run('finishActiveHandoff()');
});

test('busy report handoff retained after cancellation can load without losing the cancelled active draft', async () => {
  await mount(`api.send=(text,references)=>{calls.send.push({text,references});return new Promise((resolve,reject)=>window.finishCancelledHandoff=reject);};`);
  await run(`window.activeHandoff=ui.submit({text:'取消后仍需保留的草稿',reference:{date:'2026-10-07'}});void 0;`);
  await run(`ui.submit({text:'新的报告草稿',reference:{date:'2026-10-08'}})`);
  assert.equal(await run('document.querySelectorAll("[data-advisor-draft-id]").length'), 1);
  await click('#ai-advisor-stop');
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '取消后仍需保留的草稿');
  await click('[data-advisor-draft-load]');
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '新的报告草稿');
  await click('[data-reference-preview-open]');assert.ok(await run('document.querySelector(".ai-advisor-preview").textContent.includes("2026-10-08")'));await click('[aria-label="关闭预览"]');
  assert.ok(await run('document.querySelector("[data-advisor-draft-id]").textContent.includes("取消后仍需保留的草稿")'));
  await click('[aria-label="预览草稿引用"]');assert.ok(await run('document.querySelector(".ai-advisor-preview").textContent.includes("2026-10-07")'));await click('[aria-label="关闭预览"]');
  assert.equal(await run('calls.send.length'), 1);
  await run(`finishCancelledHandoff(new Error('迟到取消'));activeHandoff`);
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '新的报告草稿');
});

test('public submit returns a Promise but does not send blank text or start work after removal/disposal', async () => {
  await mount();
  assert.equal(await run('typeof ui.submit'), 'function');
  await run(`window.blank=ui.submit({text:'  '});blank`);
  assert.equal(await run('blank instanceof Promise'), true);
  assert.equal(await run('calls.send.length'), 0);
  await run(`ui.setInstalled(false);window.removed=ui.submit({text:'不可发送'});removed`);
  assert.equal(await run('removed instanceof Promise'), true);
  assert.equal(await run('calls.send.length'), 0);
  await run(`ui.dispose();ui.submit({text:'销毁后不可发送'})`);
  assert.equal(await run('calls.send.length'), 0);
  assert.equal(await run('!!document.querySelector("#ai-advisor-window")'), false);
});

test('public submit failures settle without throwing while exposing UI error and preserving the draft', async () => {
  await mount(`api.send=async()=>{throw new Error('报告分析失败')};`);
  assert.equal(await run('typeof ui.submit'), 'function');
  await run(`window.callerOutcome='pending';ui.submit({text:'待重试的批注'}).then(()=>callerOutcome='resolved',()=>callerOutcome='rejected')`);
  assert.equal(await run('callerOutcome'), 'resolved');
  assert.equal(await run('document.querySelector("#ai-advisor-status").dataset.error'), 'true');
  assert.ok(await run('document.querySelector("#ai-advisor-status").textContent.includes("报告分析失败")'));
  assert.equal(await run('document.querySelector("#ai-advisor-input").value'), '待重试的批注');
  assert.equal(await run('document.querySelector("#ai-advisor-send").disabled'), false);
});

test('send failure immediately renders recorded failed proposal and tool history without deleting earlier messages', async () => {
  await mount(proposalsFixture + `;data.messages=[{role:'assistant',text:'原有历史'}];api.send=async()=>{data.messages.push({role:'tool',text:'工具失败：快照冲突',status:'failure'});data.proposals[0].status='failed';throw new Error('分析失败，但记录保留');};`);
  await run('ui.open({text:"保留失败历史"})'); await click('#ai-advisor-send');
  await browser.waitFor('document.querySelector("#ai-advisor-status").dataset.error==="true"');
  assert.ok(await run('document.querySelector("[data-proposal-id=p1]").textContent.includes("执行失败")'), 'recorded failure is visible without another render/click');
  assert.equal(await run('document.querySelectorAll("[data-proposal-id=p1] [data-proposal-action]").length'), 0);
  assert.deepEqual(await run('Array.from(document.querySelectorAll("[data-message-role]")).map(e=>e.dataset.messageRole)'), ['assistant','tool']);
  assert.ok(await run('document.querySelector("#ai-advisor-messages").textContent.includes("工具失败：快照冲突")'));
  assert.ok(await run('document.querySelector("#ai-advisor-messages").textContent.includes("原有历史")'));
  await run('ui.render()');
  assert.equal(await run('data.messages.length'), 2);
  assert.equal(await run('data.proposals.length'), 2);
  assert.deepEqual(browser.exceptions, []);
});

test('messages render Markdown safely without visible role labels and manual speech bypasses autoplay',async()=>{
 await mount('data.config.voice.enabled=false;data.messages=[{role:"assistant",text:"## 今日计划\\n\\n**重点**\\n\\n- 阅读\\n- 练习\\n\\n<script>window.bad=1</script>\\n\\n[危险](javascript:alert(1))"}];api.speak=async(text,options)=>{calls.speechOptions=options;};');
 await run('ui.open()');
 assert.equal(await run('document.querySelectorAll(".ai-advisor-role").length'),0);
 assert.equal(await run('document.querySelector(".ai-advisor-message h2")?.textContent'),'今日计划');
 assert.equal(await run('document.querySelector(".ai-advisor-message strong")?.textContent'),'重点');
 assert.equal(await run('document.querySelectorAll(".ai-advisor-message li").length'),2);
 assert.equal(await run('document.querySelectorAll(".ai-advisor-message script,.ai-advisor-message a[href^=\\"javascript:\\"]").length'),0);
 await click('[data-message-speak]');await browser.waitFor('!document.querySelector("#ai-advisor-send").disabled');
 assert.equal(await run('calls.speechOptions?.force'),true);
 assert.equal(await run('document.querySelector("#ai-advisor-status").textContent'),'');
});
test('model and attachment menus open beside their own controls',async()=>{
 await mount('api.modelCatalog=async()=>({groups:[]});api.listReferenceSources=()=>[{kind:"timetable",label:"时间表",snapshot:{plans:[]}}];');
 await run('ui.open()');await click('#ai-advisor-model');
 let menuRect=await rect('.ai-advisor-popover'),anchor=await rect('#ai-advisor-model');
 assert.ok(Math.min(Math.abs(menuRect.bottom-anchor.y),Math.abs(menuRect.y-anchor.bottom))<24);
 await click('#ai-advisor-attach');menuRect=await rect('.ai-advisor-popover');anchor=await rect('#ai-advisor-attach');
 assert.ok(Math.min(Math.abs(menuRect.bottom-anchor.y),Math.abs(menuRect.y-anchor.bottom))<24);
});
test('browser interim recognition previews draft and cancellation restores original',async()=>{
 await mount(recognitionFixture);await run('ui.open();document.querySelector("#ai-advisor-input").value="原有草稿"');
 await toggleVoice();await click('[data-voice-consent=agree]');
 assert.equal(await run('recognition.interimResults'),true);
 await run('recognition.onresult({resultIndex:0,results:[Object.assign([{transcript:"实时文字"}],{isFinal:false})]})');
 assert.equal(await run('document.querySelector("#ai-advisor-input").value'),'原有草稿\n实时文字');
 assert.equal(await run('calls.transcribe.length'),0);
 await click('#ai-advisor-stop');
 assert.equal(await run('document.querySelector("#ai-advisor-input").value'),'原有草稿');
});

 test('reference picker previews selected plan and dates, rejects invalid ranges and deduplicates',async()=>{
  const fixture=`data.window={x:100,y:18,width:480,height:640};data.config.permissions={learning:true,timetable:true};data.config.model='deepseek-flash';data.messages=[{role:'user',text:'帮我安排今天的复习'},{role:'assistant',text:'## 今日安排\\n\\n先完成 **数学复习**，再整理错题。\\n\\n- 复习概念：25 分钟\\n- 练习与复盘：20 分钟'}];api.listReferenceSources=()=>[{kind:'timetable',label:'时间表',snapshot:{selectedPlanId:'p1',plans:[{id:'p1',name:'本周学习',cards:[{}]},{id:'p2',name:'期末复习',cards:[{},{}]}]}},{kind:'report',label:'学习记录报告',range:{start:'2026-10-07',end:'2026-10-07'}}];api.createReference=(kind,options)=>{if(kind==='timetable'){const plan=api.listReferenceSources()[0].snapshot.plans.find(p=>p.id===options.planId);return {kind,planId:plan.id,label:plan.name,snapshot:{plans:[plan]}};}if(!options.start||options.start>options.end||!options.blocks.length)throw new Error('请选择有效日期范围及至少一个报告内容');return {kind,range:{start:options.start,end:options.end},blocks:options.blocks,data:{learning:{sessionCount:2,totalHours:1}}};};`;
  await mount(fixture,{width:882,height:676,formal:true});await run('ui.open()');
  await browser.screenshot(fileURLToPath(new URL('../../tmp/advisor-final-882.png',import.meta.url)));
  await click('#ai-advisor-attach');await run('Array.from(document.querySelectorAll(".ai-advisor-popover button")).find(b=>b.textContent.includes("时间表")).click()');
  await browser.fill('[data-reference-plan]','p2');assert.ok(await run('document.querySelector("[data-reference-preview]").textContent.includes("2 张")'));
  await click('[data-reference-add]');
  await click('#ai-advisor-attach');await run('Array.from(document.querySelectorAll(".ai-advisor-popover button")).find(b=>b.textContent.includes("时间表")).click()');await browser.fill('[data-reference-plan]','p2');await click('[data-reference-add]');
  await click('#ai-advisor-attach');await run('Array.from(document.querySelectorAll(".ai-advisor-popover button")).find(b=>b.textContent.includes("学习记录报告")).click()');await browser.fill('[data-reference-start]','2026-10-08');assert.equal(await run('document.querySelector("[data-reference-add]").disabled'),true);await browser.fill('[data-reference-start]','2026-10-01');
  await browser.screenshot(fileURLToPath(new URL('../../tmp/advisor-final-report-882.png',import.meta.url)));
  await click('[data-reference-add]');await run('document.querySelector("#ai-advisor-input").value="分析引用"');await click('#ai-advisor-send');await browser.waitFor('calls.send.length===1');assert.equal(await run('calls.send[0].references.length'),2);assert.equal(await run('calls.send[0].references[0].planId'),'p2');assert.equal(await run('calls.send[0].references[1].range.start'),'2026-10-01');
  await mount(fixture,{width:390,height:844,formal:true});await run('ui.open()');await click('#ai-advisor-attach');await browser.screenshot(fileURLToPath(new URL('../../tmp/advisor-final-390.png',import.meta.url)));assert.equal(await run('document.documentElement.scrollWidth>innerWidth'),false);
 });

test('new interaction launcher toggles and inside blank area dismisses anchored menu',async()=>{
 await mount();await click('#ai-advisor-launcher');await click('#ai-advisor-mode');assert.equal(await run('document.querySelector(".ai-advisor-popover").hidden'),false);
 await run('document.querySelector("#ai-advisor-messages").dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}))');assert.equal(await run('document.querySelector(".ai-advisor-popover").hidden'),true);
 await click('#ai-advisor-launcher');assert.equal(await run('document.querySelector("#ai-advisor-window").hidden'),true);
});
test('new interaction user actions and in-chat progress replace busy footer',async()=>{
 await mount('data.messages=[{id:"u1",role:"user",text:"测试消息"}];api.send=()=>new Promise(resolve=>window.resolveSend=resolve);api.getProgress=()=>({steps:[{label:"正在等待模型分析"}]});');await run('ui.open()');
 assert.equal(await run('document.querySelectorAll("[data-message-action]").length'),5);
 await run('document.querySelector("#ai-advisor-input").value="新消息"');await click('#ai-advisor-send');assert.ok(await run('document.querySelector("[data-advisor-thinking]")'));assert.doesNotMatch(await run('document.querySelector("#ai-advisor-status").textContent'),/顾问正在回复/);await run('resolveSend()');
});
test('new interaction header title is editable and microphone choices immediately prompt',async()=>{
 await mount('data.activeConversationId="c";data.conversations=[{id:"c",title:"我的对话"}];api.renameConversation=async(id,title)=>{data.conversations[0].title=title};window.SpeechRecognition=class {start(){calls.started=true} abort(){}};');await run('ui.open()');assert.equal(await run('document.querySelector("[data-advisor-drag]").textContent'),'我的对话');
 await run('document.querySelector("[data-advisor-drag]").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');await run('document.querySelector("[data-conversation-title-input]").value="改名"');await key('[data-conversation-title-input]','Enter');assert.equal(await run('data.conversations[0].title'),'改名');
 await click('#ai-advisor-voice');await click('[data-voice-choice=browser]');assert.ok(await run('document.querySelector("#ai-advisor-voice-consent")'));assert.ok(await run('document.querySelector("[data-voice-remember]")'));
});

test('new interaction attachment cards offer original download and enforce cumulative ten-file limit',async()=>{
 await mount();await run('ui.open();window.originalInputClick=HTMLInputElement.prototype.click;HTMLInputElement.prototype.click=function(){if(this.type!=="file")return originalInputClick.call(this);const transfer=new DataTransfer();for(let i=0;i<6;i++)transfer.items.add(new File(["附件正文 "+i],"资料"+i+".txt",{type:"text/plain"}));this.files=transfer.files;this.dispatchEvent(new Event("change"));};');
 await click('#ai-advisor-attach');await click('[aria-label="选择外部文件"]');await browser.waitFor('document.querySelectorAll("[data-reference-card]").length===6');await click('[data-reference-preview-open]');await browser.waitFor('document.querySelector(".ai-advisor-preview")?.textContent.includes("下载完整原文件")');await click('[aria-label="关闭预览"]');
 await click('#ai-advisor-attach');await click('[aria-label="选择外部文件"]');await browser.waitFor('document.querySelector("#ai-advisor-status").textContent.includes("10")');assert.equal(await run('document.querySelectorAll("[data-reference-card]").length'),6);
 assert.equal(await run('document.querySelector("#ai-advisor-references").scrollWidth>document.querySelector("#ai-advisor-references").clientWidth'),true);
});
test('new interaction remembered browser consent skips app prompt and revocation stops recognition',async()=>{
 await mount(recognitionFixture);await run('ui.open()');await click('#ai-advisor-voice');await click('[data-voice-choice=browser]');await click('[data-voice-remember]');await click('[data-voice-consent=agree]');await browser.waitFor('calls.recognitionStarts===1');assert.equal(await run('data.config.voice.stt.browserConsent'),true);await click('#ai-advisor-stop');
 await click('#ai-advisor-voice');await click('[data-voice-choice=browser]');await browser.waitFor('calls.recognitionStarts===2');assert.equal(await run('!!document.querySelector("#ai-advisor-voice-consent")'),false);await run('data.config.voice.stt.browserConsent=false;ui.render()');assert.equal(await run('calls.recognitionAborts'),2);
});

test('new interaction delayed remembered consent cannot approve a changed destination or start after closing',async()=>{
 for(const changed of [true,false]){await mount(recordingFixture+';data.config.voice.stt.consent=false;api.updateConfig=fn=>new Promise(resolve=>window.finishConsent=()=>{fn(data.config);resolve()});');await run('ui.open()');await click('#ai-advisor-voice');await click('[data-voice-choice=model]');await click('[data-voice-remember]');await run('document.querySelector("[data-voice-consent=agree]").click()');
 if(changed)await run('data.config.voice.stt.baseUrl="https://different.example/audio"');else await click('[aria-label="关闭窗口"]');await run('try{finishConsent()}catch{}');assert.equal(await run('calls.microphoneRequests||0'),0);}
});
test('new interaction formal desktop and mobile card layout has no overflow',async()=>{
 for(const width of [882,390]){await mount('data.activeConversationId="c";data.conversations=[{id:"c",title:"本周复习安排"}];data.messages=[{id:"u",conversationId:"c",role:"user",text:"帮我整理今天的复习重点。"},{id:"a",conversationId:"c",role:"assistant",text:"建议先复习数学，再留出半小时巩固英语。你可以在下面的卡片中调整。"}];data.proposals=[{id:"p",conversationId:"c",tool:"present_card",status:"pending",args:{title:"今天的复习建议",summary:"保持两个专注时段，中间休息十分钟。",items:[{label:"建议顺序",value:"数学 → 英语"}],fields:[]}}];',{width,height:844,formal:true});await run('ui.open()');await browser.screenshot(fileURLToPath(new URL('../../tmp/advisor-interaction-'+width+'.png',import.meta.url)));assert.equal(await run('document.documentElement.scrollWidth>innerWidth'),false);await click('#ai-advisor-voice');const r=await rect('.ai-advisor-popover');assert.ok(r.x>=0&&r.right<=width&&r.y>=0&&r.bottom<=844);}
});

test('completion cards stay in their assistant reply and public thinking precedes the bubble',async()=>{
 await mount(`data.messages=[{id:'u1',role:'user',text:'一'},{id:'a1',role:'assistant',replyToMessageId:'u1',text:'答复一',workSummary:[{label:'已读取报告'}]},{id:'u2',role:'user',text:'二'},{id:'a2',role:'assistant',replyToMessageId:'u2',text:'答复二'}];data.proposals=[{id:'p1',originMessageId:'u1',tool:'present_card',status:'pending',args:{title:'卡一',summary:'**内容**'}},{id:'p2',originMessageId:'u2',tool:'present_card',status:'approved',args:{title:'卡二'}}];`);
 await run('ui.open()');assert.equal(await run('document.querySelector("[data-proposal-id=p1]").closest("[data-message-id]").dataset.messageId'),'a1');assert.equal(await run('document.querySelector("[data-proposal-id=p2]").closest("[data-message-id]").dataset.messageId'),'a2');
 assert.equal(await run('document.querySelector("[data-message-id=a1]").previousElementSibling.querySelector("summary").textContent'),'思考过程');
 await run('ui.render();ui.render()');assert.equal(await run('document.querySelectorAll("[data-proposal-id]").length'),2);
});

test('sent references preview and message edits save removed references',async()=>{
 await mount(`data.messages=[{id:'u',role:'user',text:'附件消息',references:[{kind:'file',name:'notes.txt',text:'附件内容',size:12}]}];api.editMessage=async(id,text,references)=>{calls.messageEdit={id,text,references};Object.assign(data.messages[0],{text,references});};`);
 await run('ui.open()');await click('[data-message-id=u] [data-reference-preview-open]');await browser.waitFor('document.querySelector("#ai-advisor-status").textContent.includes("原件不存在")');assert.equal(await run('!!document.querySelector(".ai-advisor-preview")'),false);
 await run('document.querySelector("[data-message-action=edit]").click()');await click('.ai-advisor-message-edit [data-reference-remove]');await browser.fill('[data-message-editor]','更新消息');await click('[aria-label="保存消息编辑"]');await browser.waitFor('!!calls.messageEdit');assert.deepEqual(await run('calls.messageEdit'),{id:'u',text:'更新消息',references:[]});
});

test('assistant rethink, context multiselect and compact delete confirmation work in formal layout',async()=>{
 await mount(`data.messages=[{id:'u',role:'user',text:'问题'},{id:'a',role:'assistant',text:'回答',replyToMessageId:'u'}];api.retryAssistantMessage=async id=>{calls.rethink=id;};api.deleteMessages=async ids=>{calls.deleted=ids;data.messages=data.messages.filter(m=>!ids.includes(m.id));};`,{formal:true,width:500,height:720});
 await run('ui.open();document.querySelector("[data-message-action=rethink]").click()');await browser.waitFor('calls.rethink==="a"');
 await run('document.querySelector("[data-message-id=a]").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}))');await click('[aria-label="多选消息"]');assert.equal(await run('document.querySelectorAll("[data-message-select]").length'),2);await click('[data-message-select=u]');await click('[aria-label="删除所选消息"]');
 const modal=await rect('.ai-advisor-confirm');assert.ok(modal.height<260);assert.ok(modal.width<=340);await click('[data-confirm-delete]');await browser.waitFor('!!calls.deleted');assert.deepEqual(await run('calls.deleted'),['u','a']);
});

test('pasted files become composer attachments while normal text paste is untouched',async()=>{
 await mount();await run('ui.open()');
 await run(`(()=>{const dt=new DataTransfer();dt.items.add(new File(['粘贴内容'],'paste.txt',{type:'text/plain'}));document.querySelector('#ai-advisor-input').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));})()`);
 await browser.waitFor('document.querySelectorAll("#ai-advisor-references [data-reference-card]").length===1');assert.match(await run('document.querySelector("#ai-advisor-references").textContent'),/paste.txt/);
 assert.equal(await run(`(()=>{const dt=new DataTransfer();dt.setData('text/plain','文字');const event=new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true});document.querySelector('#ai-advisor-input').dispatchEvent(event);return event.defaultPrevented;})()`),false);
});

test('message repairs paste files into edits and save only the edited message',async()=>{
 await mount(`data.messages=[{id:'u',role:'user',text:'原消息',references:[]}];api.editMessage=async(id,text,references)=>{calls.messageEdit={id,text,references};Object.assign(data.messages[0],{text,references});};`);
 await run('ui.open();document.querySelector("[data-message-action=edit]").click()');
 const prevented=await run(`(()=>{const dt=new DataTransfer();dt.items.add(new File(['完整粘贴文件'],'粘贴.txt',{type:'text/plain'}));const event=new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true});document.querySelector('[data-message-editor]').dispatchEvent(event);return event.defaultPrevented;})()`);
 assert.equal(prevented,true);await browser.waitFor('document.querySelector(".ai-advisor-message-edit").textContent.includes("粘贴.txt")');
 await click('[aria-label="保存消息编辑"]');await browser.waitFor('!!calls.messageEdit');assert.equal(await run('calls.messageEdit.references[0].name'),'粘贴.txt');assert.equal(await run('document.querySelectorAll("#ai-advisor-references [data-reference-card]").length'),0);
});

test('message repairs rename commits on blur once and Escape cancels',async()=>{
 await mount(`data.activeConversationId='c';data.conversations=[{id:'c',title:'原标题'}];calls.rename=[];api.renameConversation=async(id,title)=>{calls.rename.push(title);await new Promise(r=>setTimeout(r,30));data.conversations[0].title=title;ui.render();};`);
 await run('ui.open();document.querySelector("[data-advisor-drag]").dispatchEvent(new MouseEvent("dblclick"))');await browser.fill('[data-conversation-title-input]','失焦保存');await run('document.querySelector("#ai-advisor-input").focus()');
 await browser.waitFor('!document.querySelector("[data-conversation-title-input]")');assert.deepEqual(await run('calls.rename'),['失焦保存']);
 await run('document.querySelector("[data-advisor-drag]").dispatchEvent(new MouseEvent("dblclick"))');await browser.fill('[data-conversation-title-input]','取消标题');await key('[data-conversation-title-input]','Escape');assert.deepEqual(await run('calls.rename'),['失焦保存']);
});

test('message repairs open original attachment with host application without text preview',async()=>{
 await mount(`api.openAttachment=async(reference,blob)=>{calls.opened={name:reference.name,text:await blob.text()};return {opened:true};};`);
 await run(`(async()=>{const {readAdvisorAttachment}=await import('/ai-advisor-attachments.mjs');const ref=await readAdvisorAttachment(new File(['全部原件内容'],'原件.txt',{type:'text/plain'}));ref.text='截断片段';ui.open({reference:ref});})()`);await click('[data-reference-preview-open]');await browser.waitFor('!!calls.opened');assert.deepEqual(await run('calls.opened'),{name:'原件.txt',text:'全部原件内容'});assert.equal(await run('!!document.querySelector(".ai-advisor-preview")'),false);
});

test('message repairs rename Enter is single shot and failed drafts remain editable',async()=>{
 await mount(`data.activeConversationId='c';data.conversations=[{id:'c',title:'原标题'}];calls.rename=[];api.renameConversation=async(id,title)=>{calls.rename.push(title);await new Promise(r=>setTimeout(r,50));throw new Error('Network failure');};`);
 await run('ui.open();document.querySelector("[data-advisor-drag]").dispatchEvent(new MouseEvent("dblclick"))');await browser.fill('[data-conversation-title-input]','保留草稿');await key('[data-conversation-title-input]','Enter');await key('[data-conversation-title-input]','Enter');await run('document.querySelector("#ai-advisor-input").focus()');await browser.waitFor('document.querySelector("#ai-advisor-status").dataset.error==="true"');assert.equal(await run('calls.rename.length'),1);assert.equal(await run('document.querySelector("[data-conversation-title-input]").value'),'保留草稿');assert.doesNotMatch(await run('document.querySelector("#ai-advisor-status").textContent'),/Network failure/);
 await run(`api.renameConversation=async(id,title)=>{calls.rename.push(title);data.conversations[0].title=title;ui.render();};`);await key('[data-conversation-title-input]','Enter');await browser.waitFor('!document.querySelector("[data-conversation-title-input]")');assert.equal(await run('document.querySelector("[data-advisor-drag]").textContent'),'保留草稿');assert.equal(await run('calls.rename.length'),2);
});

test('message repairs cancelled edit cleans new files while preserving original attachments',async()=>{
 await mount(`data.messages=[{id:'u',role:'user',text:'原消息',references:[]}];`);
 await run(`(async()=>{const a=await import('/ai-advisor-attachments.mjs');window.stored=new Map();a.configureAttachmentStore({put:async(id,b)=>stored.set(id,b),get:async id=>stored.get(id),delete:async id=>stored.delete(id)});data.messages[0].references=[await a.readAdvisorAttachment(new File(['原文件'],'原.txt',{type:'text/plain'}))];ui.open();document.querySelector('[data-message-action=edit]').click();const dt=new DataTransfer();dt.items.add(new File(['新增'],'新.txt',{type:'text/plain'}));document.querySelector('[data-message-editor]').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));})()`);
 await browser.waitFor('document.querySelector(".ai-advisor-message-edit").textContent.includes("新.txt")');await click('[aria-label="取消消息编辑"]');await browser.waitFor('stored.size===1');assert.equal(await run('data.messages[0].references.length'),1);assert.equal(await run('[...stored.values()][0].name'),'原.txt');
});

test('message repairs edit rejects invalid paste atomically and keeps existing references',async()=>{
 await mount(`data.messages=[{id:'u',role:'user',text:'原消息',references:[]}];`);
 await run(`(async()=>{const a=await import('/ai-advisor-attachments.mjs');window.stored=new Map();a.configureAttachmentStore({put:async(id,b)=>stored.set(id,b),get:async id=>stored.get(id),delete:async id=>stored.delete(id)});ui.open();document.querySelector('[data-message-action=edit]').click();const dt=new DataTransfer();dt.items.add(new File(['有效'],'有效.txt',{type:'text/plain'}));dt.items.add(new File(['无效'],'无效.exe'));document.querySelector('[data-message-editor]').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));})()`);
 await browser.waitFor('document.querySelector("#ai-advisor-status").dataset.error==="true"');assert.equal(await run('stored.size'),0);assert.equal(await run('document.querySelectorAll(".ai-advisor-message-edit [data-reference-remove]").length'),0);
});

test('message repairs browser fallback downloads full original bytes',async()=>{
 await mount();await run(`(async()=>{const a=await import('/ai-advisor-attachments.mjs');const ref=await a.readAdvisorAttachment(new File(['原件完整内容'.repeat(5000)],'完整.txt',{type:'text/plain'}));ui.open({reference:ref});})()`);await click('[data-reference-preview-open]');await browser.waitFor('!!document.querySelector(".ai-advisor-preview a[download]")');assert.equal(await run(`(async()=>{const a=document.querySelector('.ai-advisor-preview a[download]');return (await (await fetch(a.href)).text()).length})()`),30000);assert.equal(await run('document.querySelectorAll(".ai-advisor-preview pre,.ai-advisor-preview img").length'),0);
});

test('browser recognition end preserves final segments and discards unfinished interim text',async()=>{
 await mount(recognitionFixture);await useRealVoiceService();await run('ui.open();document.querySelector("#ai-advisor-input").value="原有草稿"');
 await toggleVoice();await click('[data-voice-consent=agree]');
 await run('recognition.onresult({resultIndex:0,results:[Object.assign([{transcript:"已确定文字"}],{isFinal:true}),Object.assign([{transcript:"未确定文字"}],{isFinal:false})]});recognition.onend()');
 await browser.waitFor('!document.querySelector("#ai-advisor-send").disabled');
 assert.equal(await run('document.querySelector("#ai-advisor-input").value'),'原有草稿\n已确定文字');
 assert.equal(await run('calls.remoteSTT.length'),0);assert.equal(await run('calls.send.length'),0);
});
test('health-only report picker defaults to an authorized selectable block',async()=>{
 await mount(`data.config.permissions={health:true,learning:false};api.listReferenceSources=()=>[{kind:'report',label:'报告',range:{start:'2026-10-07',end:'2026-10-07'},blocks:['health']}];api.createReference=(kind,options)=>{if(!options.blocks.length)throw new Error('请选择报告内容');return {kind,range:{start:options.start,end:options.end},blocks:options.blocks,data:{health:{}}};};`);
 await run('ui.open()');await click('#ai-advisor-attach');await run('[...document.querySelectorAll(".ai-advisor-popover button")].find(b=>b.textContent.includes("报告")).click()');
 assert.equal(await run('document.querySelector("[data-reference-add]").disabled'),false);
 assert.deepEqual(await run('[...document.querySelectorAll(".ai-advisor-reference-check input:checked")].map(c=>c.value)'),['health']);
});
