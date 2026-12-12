"""Comments 6/7: browser installer UI with real Chromium navigation/download/clipboard."""
from pathlib import Path
from tempfile import TemporaryDirectory
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
import os,json,hashlib
from playwright.sync_api import sync_playwright,expect
web=Path(__file__).resolve().parents[1]
out=web.parent/'tmp/browser-install-guide'/('edge' if os.environ.get('BROWSER_QA_EXECUTABLE') else 'chrome');out.mkdir(parents=True,exist_ok=True)
fixture='''<!doctype html><meta charset="utf-8"><style>:root{--text:#253c2c;--text-muted:#68736a;--bg-card:#fffcf5;--bg-elev:#f3f3eb;--border:#dedfd3;--accent:#326e3a;--accent-text:white;font:14px/1.5 "Microsoft YaHei",sans-serif}body{background:var(--bg-elev)}@media(prefers-color-scheme:dark){:root{--text:#edf2e8;--text-muted:#aab9ad;--bg-card:#202b24;--bg-elev:#2b3930;--border:#475749;--accent:#8acb91;--accent-text:#17341d}}</style><button id="open">安装</button><script type="module">import{openBrowserInstall}from'/modules/browser-install.mjs';window.openInstall=()=>openBrowserInstall(window);document.querySelector('#open').onclick=openInstall;</script>'''
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(web),**kwargs)
 def do_GET(self):
  if self.path=='/install-test':
   self.send_response(200);self.send_header('Content-Type','text/html;charset=utf-8');self.end_headers();self.wfile.write(fixture.encode());return
  super().do_GET()
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
exe=os.environ.get('BROWSER_QA_EXECUTABLE') or next(iter(sorted((Path(os.environ['LOCALAPPDATA'])/'ms-playwright').glob('chromium-*/chrome-win64/chrome.exe'),reverse=True)))
with TemporaryDirectory() as profile,sync_playwright() as pw:
 ctx=pw.chromium.launch_persistent_context(profile,executable_path=exe,headless=True,viewport={'width':1280,'height':900})
 try:
  ctx.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
  store_requests=[]
  ctx.route('https://chromewebstore.google.com/**',lambda r:(store_requests.append(r.request.url),r.abort()))
  ctx.route('https://microsoftedge.microsoft.com/**',lambda r:(store_requests.append(r.request.url),r.abort()))
  page=ctx.pages[0];page.goto(origin+'/install-test');page.click('#open');dialog=page.locator('#mindstellar-browser-install')
  expect(dialog).to_be_visible();expect(dialog.locator('.browser-step')).to_have_count(3)
  for node in dialog.locator('.browser-step figure').all():expect(node).to_be_visible()
  expect(dialog.locator('[data-status]')).to_have_text('尚未确认连接');expect(dialog.locator('[data-open]')).to_be_hidden()
  for target,domain in [('chrome','chromewebstore.google.com'),('edge','microsoftedge.microsoft.com')]:
   dialog.locator('select').select_option(target);expect(dialog.locator('[data-address]')).to_have_value(target+'://extensions/')
   with page.expect_popup() as tab:dialog.locator('[data-store]').click()
   tab.value.wait_for_load_state();assert any(domain in u for u in store_requests);tab.value.close()
   dialog.locator('[data-copy]').click();expect(dialog.locator('[data-launch-status]')).to_contain_text('地址已复制');assert page.evaluate('navigator.clipboard.readText()')==target+'://extensions/'
   with page.expect_download() as download:dialog.locator('[data-download]').click()
   file=web/'downloads'/download.value.suggested_filename;assert file.exists();assert hashlib.sha256(Path(download.value.path()).read_bytes()).digest()==hashlib.sha256(file.read_bytes()).digest()
  dialog.locator('select').select_option('chrome');page.screenshot(path=out/'web-chrome-light.png')
  page.emulate_media(color_scheme='dark');page.screenshot(path=out/'web-chrome-dark.png');page.emulate_media(color_scheme='light')
  page.set_viewport_size({'width':390,'height':844});dialog.locator('select').select_option('edge');page.screenshot(path=out/'web-edge-narrow.png');assert dialog.evaluate('(d)=>d.scrollWidth<=d.clientWidth')
  page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})")
  dialog.locator('[data-copy]').click();expect(dialog.locator('[data-launch-status]')).to_contain_text('地址已选中');assert page.locator('[data-address]').evaluate('(e)=>e.selectionEnd-e.selectionStart')>0
  dialog.locator('[data-close]').click();page.evaluate("window.calls=[];window.__mindstellarAcademic={install:async p=>{calls.push(p);return {ok:!window.fail}}};openInstall()")
  page.set_viewport_size({'width':1280,'height':900});dialog=page.locator('#mindstellar-browser-install')
  for name in ['chrome','edge']:
   dialog.locator('select').select_option(name);dialog.locator('[data-open]').click();expect(dialog.locator('[data-launch-status]')).to_contain_text('管理页已打开');assert page.evaluate('calls.at(-1).browser')==name
  page.evaluate('window.fail=true');dialog.locator('[data-open]').click();expect(dialog.locator('[data-launch-status]')).to_contain_text('请复制上方地址')
  page.evaluate("document.dispatchEvent(new CustomEvent('mindstellar-academic-ready',{detail:{browser:true}}))");expect(dialog.locator('[data-status]')).to_have_text('已连接知星Browser');page.screenshot(path=out/'desktop-edge-fallback.png')
  dialog.locator('[data-close]').click();expect(page.locator('#mindstellar-browser-install')).to_have_count(0)
  print(json.dumps({'browser':ctx.browser.version,'passed':['default expanded SVG guide','Chrome and Edge official store request targets (network aborted after capture)','target-specific actual clipboard','ZIP bytes preserved','clipboard denied fallback selection','desktop chosen-browser bridge','desktop failure fallback','connection status preserved','dark and narrow render']},ensure_ascii=False),flush=True)
 finally:
  try:ctx.close()
  except Exception:pass
  server.shutdown()
