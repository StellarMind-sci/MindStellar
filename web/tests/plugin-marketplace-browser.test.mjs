import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {startChrome} from './helpers/chrome-browser.mjs';

const digest = text => createHash('sha256').update(text).digest('hex');
const makeOfficial = (id, name, tags) => ({manifest: {schemaVersion: 1, id, name, version: '1.0.0', description: `${name}帮助你安排学习`, tags, kind: 'official', entry: 'entry.js'}, files: {'entry.js': '/*' + 'x'.repeat(24000) + '*/'}});

test('market uses real package downloads and IndexedDB, previews imports, preserves data, and fits narrow dark large text', {timeout: 120000}, async () => {
  const fixture = await readFile(new URL('../../docs/study-cards.mindplugin', import.meta.url), 'utf8');
  const packages = [makeOfficial('ai-advisor', 'AI 顾问', ['AI', '学习']), makeOfficial('knowledge-base', '知识库', ['知识']), makeOfficial('skill-tree', '技能树', ['学习'])];
  const catalog = packages.map(pkg => ({...pkg.manifest, icon: pkg.manifest.id === 'ai-advisor' ? 'sparkles' : 'book', url: `/packages/${pkg.manifest.id}`, sha256: digest(JSON.stringify(pkg))}));
  // The knowledge package deliberately differs from its pinned catalog digest.
  const texts = new Map(packages.map(pkg => [pkg.manifest.id, JSON.stringify(pkg) + (pkg.manifest.id === 'knowledge-base' ? ' ' : '')]));
  const html = `<!doctype html><html><meta charset="utf-8"><style>:root{--bg:#f5f6f8;--bg-card:#fff;--bg-elev:#edf0f5;--text:#253047;--text-muted:#627088;--border:#dce1e9;--accent:#3f63c7;--accent-ink:#3457b5;font:16px/1.5 system-ui}*{box-sizing:border-box}body{margin:0;padding:16px;background:var(--bg)}main{max-width:1050px;margin:auto}</style><main id="market"></main><script type="module">
  import {initializePluginMarketplace} from '/modules/plugin-marketplace.mjs';
  import {createPluginPackageStore,downloadPluginPackage,parsePluginPackage,sha256Text} from '/modules/plugin-packages.mjs';
  window.catalog=${JSON.stringify(catalog)};window.fixture=${JSON.stringify(fixture).replaceAll('<', '\\u003c')};window.progress=[];window.state={settings:{plugins:{}}};
  window.store=createPluginPackageStore({name:'market-test'});window.parsePackage=parsePluginPackage;
  localStorage.setItem('learning-data',JSON.stringify({sp:93,records:[{minutes:50}]}));
  window.market=initializePluginMarketplace({getState:()=>state},{catalog,store,
    install:async(id,{signal,onProgress})=>{const entry=catalog.find(x=>x.id===id);const pkg=await downloadPluginPackage(entry.url,{signal,expectedSha256:entry.sha256,expectedId:id,onProgress:p=>{progress.push(p);onProgress(p)}});if(signal.aborted)throw new DOMException('cancel','AbortError');await store.put(pkg);state.settings.plugins[id]={status:'installed'};window.dispatchEvent(new Event('mindstellar-state-changed'));},
    uninstall:async id=>{await store.remove(id);delete state.settings.plugins[id]},open:async id=>{const pkg=await store.get(id);const entry=catalog.find(x=>x.id===id);if(entry&&await sha256Text(JSON.stringify(pkg))!==entry.sha256)throw Error('插件校验失败，请重新安装');window.opened=id},importPackage:async text=>{await store.put(parsePluginPackage(text))}
  });await market.render(document.getElementById('market'));window.ready=true;
  </script></html>`;
  const server = createServer(async (request, response) => {
    try {
      if (request.url === '/') { response.writeHead(200, {'content-type': 'text/html;charset=utf-8'}); response.end(html); return; }
      if (request.url.startsWith('/packages/')) {
        const text = texts.get(request.url.slice('/packages/'.length));
        if (!text) { response.writeHead(404); response.end(); return; }
        const bytes = Buffer.from(text); let offset = 0;
        response.writeHead(200, {'content-type': 'application/json', 'content-length': bytes.length});
        const send = () => { if (response.destroyed) return; response.write(bytes.subarray(offset, offset += 2000)); if (offset >= bytes.length) response.end(); else setTimeout(send, 35); };
        send(); return;
      }
      if (/^\/modules\/[a-z-]+\.mjs$/.test(request.url)) { response.writeHead(200, {'content-type': 'text/javascript'}); response.end(await readFile(new URL('..' + request.url, import.meta.url))); return; }
      response.writeHead(404); response.end();
    } catch { response.writeHead(500); response.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await startChrome(); const b = browser;
    await b.call('Network.setBlockedURLs', {urls: ['https://*']});
    const url = `http://127.0.0.1:${server.address().port}/`;
    await b.call('Page.navigate', {url}); await b.waitFor('window.ready');
    assert.equal(await b.run('document.querySelectorAll("[data-plugin-id]").length'), 4);
    await b.fill('[data-market-search]', 'AI'); assert.equal(await b.run('document.querySelectorAll("[data-plugin-id]").length'), 1);
    await b.run('window.dispatchEvent(new Event("mindstellar-state-changed"))');
    await b.waitFor('document.querySelector("[data-market-search]").value === "AI"');
    await b.click('[data-action=install][data-id=ai-advisor]');
    await b.waitFor('document.querySelector("progress")?.value > 0');
    assert.equal(await b.run('!!document.querySelector("[data-action=cancel]")'), true);
    await b.waitFor('!!document.querySelector("[data-action=open][data-id=ai-advisor]")');
    assert.ok(await b.run('progress.filter(p=>p.loaded>0&&p.percent<100).length>1'));
    assert.equal(await b.run('store.get("ai-advisor").then(p=>p.manifest.id)'), 'ai-advisor');
    await b.click('[data-action=open][data-id=ai-advisor]'); await b.waitFor('window.opened==="ai-advisor"');
    await b.run('store.get("ai-advisor").then(pkg=>{pkg.files["entry.js"]+="tampered";return store.put(pkg)})');
    await b.click('[data-action=open][data-id=ai-advisor]');
    await b.waitFor('!!document.querySelector("[data-action=install][data-id=ai-advisor]")');
    assert.match(await b.run('document.querySelector("[data-plugin-id=ai-advisor] .plugin-market-error").textContent'), /重新安装/);
    await b.click('[data-action=install][data-id=ai-advisor]');
    await b.waitFor('!!document.querySelector("[data-action=open][data-id=ai-advisor]")');
    assert.equal(await b.run('store.get("ai-advisor").then(pkg=>pkg.files["entry.js"].endsWith("tampered"))'), false);
    await b.fill('[data-market-search]', ''); await b.click('[data-tag=知识]');
    assert.equal(await b.run('document.querySelectorAll("[data-plugin-id]").length'), 1);
    await b.click('[data-action=install][data-id=knowledge-base]');
    await b.waitFor('document.querySelector(".plugin-market-card .plugin-market-error")?.textContent.includes("校验失败")');
    assert.equal(await b.run('store.get("knowledge-base")'), null);
    await b.click('[data-tag=""]'); await b.click('[data-action=install][data-id=skill-tree]');
    await b.waitFor('document.querySelector("[data-plugin-id=skill-tree] progress")?.value > 0');
    await b.click('[data-action=cancel][data-id=skill-tree]');
    await b.waitFor('document.querySelector("[data-plugin-id=skill-tree] .plugin-market-error")?.textContent.includes("取消")');
    assert.equal(await b.run('store.get("skill-tree")'), null);
    await b.run('const transfer=new DataTransfer();transfer.items.add(new File([fixture],"study-cards.mindplugin",{type:"application/json"}));const file=document.querySelector("[data-market-file]");file.files=transfer.files;file.dispatchEvent(new Event("change"))');
    await b.waitFor('!!document.querySelector("dialog[open]")');
    assert.equal(await b.run('store.get("study-cards")'), null, 'preview never installs');
    assert.match(await b.run('document.querySelector("dialog").textContent'), /第三方/);
    await b.call('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
    await b.call('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
    await b.waitFor('!document.querySelector("dialog[open]")');
    await b.run('const transfer2=new DataTransfer();transfer2.items.add(new File([fixture],"study-cards.mindplugin"));document.querySelector("[data-market-file]").files=transfer2.files;document.querySelector("[data-market-file]").dispatchEvent(new Event("change"))');
    await b.waitFor('!!document.querySelector("dialog[open]")'); await b.click('[data-dialog-confirm]');
    await b.waitFor('!!document.querySelector("[data-plugin-id=study-cards]")');
    assert.equal(await b.run('store.get("study-cards").then(p=>p.manifest.kind)'), 'sandbox');

    // Inject write failure and readback corruption into real IDB transactions.
    assert.deepEqual(await b.run(`(async()=>{const before=await store.get('study-cards');const next=structuredClone(before);next.manifest.version='2.0.0';const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('full','QuotaExceededError')};let message='';try{await store.put(next)}catch(e){message=e.message}finally{IDBObjectStore.prototype.put=original}return {message,version:(await store.get('study-cards')).manifest.version}})()`), {message: '本地空间不足，请清理空间后重试。已有插件与数据已保留。', version: '1.0.0'});
    assert.equal(await b.run(`(async()=>{const next=await store.get('study-cards');next.manifest.version='2.0.0';const original=IDBObjectStore.prototype.get;IDBObjectStore.prototype.get=function(key){const request=original.call(this,key);if(this.transaction.mode==='readwrite')request.addEventListener('success',()=>Object.defineProperty(request,'result',{value:null}));return request};let code;try{await store.put(next)}catch(e){code=e.code}finally{IDBObjectStore.prototype.get=original}return code+':'+(await store.get('study-cards')).manifest.version})()`), 'storage_verify_failed:1.0.0');
    await b.call('Page.reload'); await b.waitFor('window.ready && !!document.querySelector("[data-action=open][data-id=ai-advisor]")');
    assert.equal(await b.run('store.list().then(p=>p.length)'), 2);
    await b.click('[data-market-scope=personal]');
    await b.click('[data-status=installed]'); assert.equal(await b.run('document.querySelectorAll("[data-plugin-id]").length'), 2);
    await b.click('[data-action=uninstall][data-id=ai-advisor]');
    await b.waitFor('!!document.querySelector("dialog[open]")'); assert.match(await b.run('document.querySelector("dialog").textContent'), /数据保留/);
    assert.match(await b.run('document.querySelector("dialog").textContent'), /连接凭据会撤销/);
    await b.click('[data-dialog-confirm]'); await b.waitFor('!document.querySelector("[data-plugin-id=ai-advisor]")');
    assert.equal(await b.run('store.get("ai-advisor")'), null);
    assert.equal(await b.run('JSON.parse(localStorage.getItem("learning-data")).sp'), 93);
    await b.click('[data-market-scope=public]'); await b.click('[data-status=all]'); await b.click('[data-action=install][data-id=ai-advisor]');
    await b.waitFor('!!document.querySelector("[data-action=open][data-id=ai-advisor]")');
    assert.equal(await b.run('JSON.parse(localStorage.getItem("learning-data")).records[0].minutes'), 50);
    await b.screenshot(new URL('../../docs/qa/plugin-marketplace-desktop.png', import.meta.url));
    await b.call('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 1, mobile: false});
    await b.run(`document.documentElement.style.cssText='font-size:30px;--bg:#141b29;--bg-card:#1d2738;--bg-elev:#2a3549;--text:#edf1fa;--text-muted:#bbc6d9;--border:#43506a;--accent:#5879d4;--accent-ink:#afc4ff'`);
    await b.call('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]});
    assert.ok(await b.run('document.documentElement.scrollWidth<=innerWidth'), '390px dark theme at 30px must not overflow');
    await b.screenshot(new URL('../../docs/qa/plugin-marketplace-dark-390.png', import.meta.url));
    await b.click('[data-market-scope=personal]');
    await b.click('[data-action=uninstall][data-id=study-cards]'); await b.waitFor('!!document.querySelector("dialog[open]")');
    assert.ok(await b.run('(()=>{const d=document.querySelector("dialog").getBoundingClientRect();return d.left>=0&&d.right<=innerWidth})()'), 'large-text dialog fits narrow viewport');
    assert.equal(await b.run('document.activeElement.hasAttribute("data-dialog-cancel")'), true);
    await b.click('[data-dialog-cancel]');
    await b.fill('[data-market-search]', '无结果'); assert.match(await b.run('document.querySelector("[data-market-list]").textContent'), /没有匹配/);
    await b.run('market.dispose();window.dispatchEvent(new Event("mindstellar-state-changed"))');
    assert.equal(await b.run('document.querySelector(".plugin-marketplace")'), null);
    assert.deepEqual(b.exceptions, []);
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
});
