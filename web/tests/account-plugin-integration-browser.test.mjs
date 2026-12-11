import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';
import {accountHttpFixture} from './helpers/account-http-fixture.mjs';

test('the local Web entry CSP permits its configured account origin', async t => {
  const server = await startWebServer({port:0, knowledgeFilesystem:false, localDirectory:false,
    auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}}, vault:{load:async()=>null,save:async()=>{}}});
  t.after(()=>server.close());
  const response = await fetch(server.entryUrl,{method:'HEAD'});
  assert.equal(response.status,200);
  const browserConfig = {window:{}};
  vm.runInNewContext(await readFile(new URL('../scripts/account-config.js',import.meta.url),'utf8'),browserConfig);
  const accountOrigin = new URL(browserConfig.window.MindStellarAccountConfig.url).origin;
  const connect = response.headers.get('content-security-policy').split(';').map(x=>x.trim()).find(x=>x.startsWith('connect-src ')).split(' ');
  assert(connect.includes(accountOrigin));
  assert(!connect.includes('https:') && !connect.includes('*'));
});

// Shared loopback fixture for two separate browser profiles. SQL policies have
// their own PostgreSQL test. No production credentials or requests are used.
function siteFixture() {
  const rows = new Map();
  const root = fileURLToPath(new URL('../', import.meta.url));
  return createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (!url.pathname.startsWith('/rest/v1/')) {
      const key = url.pathname === '/' ? '知星MindStellar-v1.0.html' : decodeURIComponent(url.pathname.slice(1));
      const file = path.resolve(root,key);
      if (!file.startsWith(path.resolve(root)+path.sep) || !/^(知星MindStellar-v1\.0\.html|scripts\/|assets\/|plugins\/|styles\/)/.test(key)) {
        res.writeHead(404); res.end(); return;
      }
      const type = {'.js':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html; charset=utf-8','.svg':'image/svg+xml'}[path.extname(file)];
      try { const bytes = await readFile(file); res.setHeader('content-type',type || 'application/octet-stream'); res.end(bytes); }
      catch { res.writeHead(404); res.end(); }
      return;
    }
    res.setHeader('content-type','application/json');
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    const owner = req.headers['x-test-owner'];
    const list = url.pathname.endsWith('/account_plugin_library');
    if (!owner || (!list && !url.pathname.endsWith('/account_plugin_preferences'))) {
      res.writeHead(403); res.end('{}'); return;
    }
    const key = owner + '/' + url.pathname;
    const owned = rows.get(key) ?? [];
    rows.set(key, owned);
    if (req.method === 'GET') {
      assert.equal(url.searchParams.get('user_id'), 'eq.' + owner);
      res.end(JSON.stringify(owned)); return;
    }
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const data = raw ? JSON.parse(raw) : null;
    if (req.method === 'POST') {
      assert.equal(data.user_id, owner);
      if (list) {
        assert.deepEqual(Object.keys(data).sort(), ['enabled','kind','name','plugin_id','user_id']);
        if (!owned.some(x => x.plugin_id === data.plugin_id)) owned.push(data);
      } else owned.splice(0, owned.length, data);
      res.writeHead(201); res.end(); return;
    }
    if(list&&req.method==='PATCH'){
      assert.equal(url.searchParams.get('user_id'),'eq.'+owner);
      const id=url.searchParams.get('plugin_id')?.slice(3),row=owned.find(p=>p.plugin_id===id);
      assert(row);assert.deepEqual(Object.keys(data),['enabled']);
      row.enabled=data.enabled;res.end(JSON.stringify({plugin_id:id}));return;
    }
    res.writeHead(400); res.end('{}');
  });
}

test('full application: shared SDK library in Chrome and Edge, local official restore and a separate account', {timeout:180000}, async t => {
  const rest = siteFixture();
  await new Promise(r=>rest.listen(0,'127.0.0.1',r)); t.after(()=>rest.close());
  const redirect = `
    const fixtureFetch = window.fetch;
    window.fetch = (input, init={}) => {
      const url = new URL(input?.url || input, location.href);
      if (url.origin !== 'https://account-test.supabase.co' || !url.pathname.startsWith('/rest/v1/')) return fixtureFetch(input,init);
      const token = new Headers(init.headers).get('Authorization')?.split(' ')[1];
      const claims = JSON.parse(atob(token.split('.')[1]));
      if(readDB().sessions[claims.session_id]!==claims.sub) throw Error('Invalid fixture session');
      (window.qaPluginRequests ||= []).push([init.method,url.pathname]);
      return realAccountFetch('http://127.0.0.1:${rest.address().port}'+url.pathname+url.search,{
        method:init.method,body:init.body,headers:{'content-type':'application/json','x-test-owner':claims.sub}
      });
    };
    localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}));
  `;
  const library = "window[Symbol.for('mindstellar.accountPluginLibrary.v1')]";
  async function launch(executablePath) {
    const browser = await startChrome({executablePath});
    t.after(()=>browser.close());
    await browser.call('Network.setBlockedURLs',{urls:['https://*']});
    await browser.call('Page.addScriptToEvaluateOnNewDocument',{source:accountHttpFixture+'\n'+redirect});
    await browser.call('Page.navigate',{url:'http://127.0.0.1:'+rest.address().port+'/'});
    await browser.waitFor('!!window.MindStellarExperience?.account');
    return browser;
  }
  async function login(b, email) {
    await b.waitFor("MindStellarExperience.account.getState().status==='signed-out' && !MindStellarExperience.account.getState().busy");
    await b.run("__mindstellarExperienceApi.workspace.settings('account')");
    await b.waitFor("!!document.querySelector('[data-account-panel] [name=email]')");
    await b.fill('[data-account-panel] [name=email]',email);
    await b.click('[data-account-panel] [data-account-action=submit]');
    await b.waitFor('!!document.querySelector("[data-account-panel] [name=token]") && !MindStellarExperience.account.getState().busy');
    await b.fill('[data-account-panel] [name=token]','123456');
    await b.click('[data-account-panel] [data-account-action=submit]');
    try { await b.waitFor(library+"?.getSnapshot().status==='ready' && window.__mindstellarStudyOwner==="+library+".getSnapshot().owner"); }
    catch (cause) {
      const detail = await b.run(`({account:window.MindStellarExperience?.account?.getState().status, library:${library}?.getSnapshot().status,
        calls:window.qaPluginRequests, authCalls:window.accountRequests?.map(r=>r.path).slice(-6)})`);
      throw new Error(JSON.stringify(detail), {cause});
    }
  }
  const chrome = await launch();
  const edge = await launch(process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe');
  const evidence=new URL('../../tmp/current-plugin-acceptance/',import.meta.url);
  await mkdir(evidence,{recursive:true});
  await edge.call('Emulation.setDeviceMetricsOverride',{width:1360,height:900,deviceScaleFactor:1,mobile:false});
  await login(chrome,'a@example.com');
  await chrome.run("MindStellarExperience.plugins.install('skill-tree',{enabled:false}).then(()=>true)");
  assert.equal(await chrome.run(library+".getSnapshot().items.find(item=>item.id==='skill-tree')?.enabled"),false);
  for (const item of [
    {id:'mindstellar-browser',name:'知星Browser',kind:'external-browser',enabled:true},
    {id:'study-notes',name:'学习随记',kind:'sandbox',enabled:false}
  ]) await chrome.run(library+'.add('+JSON.stringify(item)+').then(()=>true)');
  await login(edge,'a@example.com');
  assert.equal(await edge.run(library+'.getSnapshot().items.length'),3);
  assert.equal(await edge.run(library+'.getSnapshot().autoRestore'),false);
  await edge.run("__mindstellarExperienceApi.workspace.settings('plugins')");
  await edge.click('[data-market-scope=personal]');
  await edge.run("document.querySelector('[data-account-library]').scrollIntoView({block:'start'})");
  await edge.waitFor("__mindstellarExperienceApi.getState().settings.plugins?.['skill-tree']?.status==='installed'");
  assert.equal(await edge.run("__mindstellarExperienceApi.getState().settings.plugins['skill-tree'].enabled"),false);
  assert.equal(await edge.run("MindStellarExperience.plugins.hasRuntime('skill-tree')"),false);
  await edge.waitFor("document.querySelector('[data-account-library]').textContent.includes('本机已停用')");
  await edge.screenshot(new URL('edge-account-a-restored.png',evidence));
  await edge.run("__mindstellarExperienceApi.workspace.settings('account')");
  await edge.click('[data-action=logout]'); await edge.click('[data-action=logout-confirm]');
  await edge.waitFor(library+"?.getSnapshot().status==='signed-out' && window.__mindstellarStudyOwner===null");
  await login(edge,'b@example.com');
  assert.deepEqual(await edge.run(library+'.getSnapshot().items'),[]);
  assert.equal(await edge.run("__mindstellarExperienceApi.getState().settings.plugins?.['skill-tree']?.status==='installed'"),false);
  assert.equal(await edge.run("MindStellarExperience.plugins.hasRuntime('skill-tree')"),false);
  await edge.run("__mindstellarExperienceApi.workspace.settings('plugins')");
  await edge.click('[data-market-scope=personal]');
  await edge.waitFor("document.querySelector('[data-account-library]')?.textContent.includes('清单为空')");
  await edge.screenshot(new URL('edge-account-b.png',evidence));
  assert.equal(await chrome.run(library+'.getSnapshot().items.length'),3);
});
