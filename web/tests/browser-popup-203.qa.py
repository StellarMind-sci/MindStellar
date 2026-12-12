"""Native Chrome popup sizing and extension behavior regression, using an isolated profile."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json, os
from playwright.sync_api import sync_playwright, expect
web=Path(__file__).resolve().parents[1]
exe=next(iter(sorted((Path(os.environ['LOCALAPPDATA'])/'ms-playwright').glob('chromium-*/chrome-win64/chrome.exe'),reverse=True)))
output=web.parent/'tmp/browser-popup-203';output.mkdir(parents=True,exist_ok=True)
capture=json.loads((web/'tests/fixtures/academic-ahnu-sanitized.json').read_text(encoding='utf8'))
receiver='''<!doctype html><html data-mindstellar-academic-receiver><title>知星测试接收端</title><script>window.received=0;document.addEventListener('mindstellar-academic-result',e=>{received++;document.dispatchEvent(new CustomEvent('mindstellar-academic-ack',{detail:{requestId:e.detail.requestId,ok:!window.fail,error:window.fail?'解析失败，请重新读取':null}}))});</script></html>'''
with TemporaryDirectory() as profile,sync_playwright() as pw:
 ctx=pw.chromium.launch_persistent_context(profile,executable_path=exe,headless=True,ignore_default_args=['--disable-extensions'],args=[f'--load-extension={web/"browser-extension"}',f'--disable-extensions-except={web/"browser-extension"}'])
 try:
  worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
  print('Chrome',ctx.browser.version,'extension',worker.evaluate('chrome.runtime.getManifest().version'),flush=True)
  ctx.route('http://127.0.0.1:18888/**',lambda r:r.fulfill(body=receiver,content_type='text/html; charset=utf-8'))
  host=ctx.pages[0];host.goto('http://127.0.0.1:18888/')
  worker.evaluate('(capture)=>chrome.storage.session.set({capture,requestId:"popup-203"})',capture)
  worker.evaluate('chrome.action.openPopup()')
  import base64
  cdp=ctx.browser.new_browser_cdp_session()
  target=next(t for t in cdp.send('Target.getTargets')['targetInfos'] if t['url'].endswith('/popup.html'))
  sid=cdp.send('Target.attachToTarget',{'targetId':target['targetId'],'flatten':False})['sessionId']
  replies={};seq=0
  def receive(event):
   message=json.loads(event['message'])
   if 'id' in message:replies[message['id']]=message
  cdp.on('Target.receivedMessageFromTarget',receive)
  def native(method,params={}):
   global seq
   seq+=1;key=seq
   cdp.send('Target.sendMessageToTarget',{'sessionId':sid,'message':json.dumps({'id':key,'method':method,'params':params})})
   for i in range(100):
    if key in replies:break
    host.wait_for_timeout(20)
   result=replies.pop(key)
   assert 'error' not in result,result
   return result['result']
  def evaluate(expression):
   return native('Runtime.evaluate',{'expression':expression,'returnByValue':True,'awaitPromise':True})['result'].get('value')
  host.wait_for_timeout(500)
  size=evaluate('({w:innerWidth,h:innerHeight,scroll:document.documentElement.scrollHeight,overflow:document.documentElement.scrollWidth>innerWidth,native:!document.documentElement.classList.contains("standalone")})')
  print('native',size,flush=True);assert size['native'] and 420<=size['w']<=435 and not size['overflow'] and size['scroll']<=600
  for scheme in ['light','dark']:
   native('Emulation.setEmulatedMedia',{'features':[{'name':'prefers-color-scheme','value':scheme}]})
   host.wait_for_timeout(250)
   (output/('native-'+scheme+'.png')).write_bytes(base64.b64decode(native('Page.captureScreenshot',{'format':'png'})['data']))
  cdp.send('Target.closeTarget',{'targetId':target['targetId']})
  popup=ctx.new_page();popup.goto(worker.url.rsplit('/',1)[0]+'/popup.html');popup.set_viewport_size({'width':420,'height':640})
  expect(popup.locator('#target option')).to_have_count(2)
  popup.locator('#send').click();expect(popup.locator('#status')).to_contain_text('回传成功');assert host.evaluate('received')==1
  popup.locator('#academic').uncheck();expect(popup.locator('#read')).to_be_disabled();expect(popup.locator('#send')).to_be_disabled();popup.locator('#academic').check()
  host.evaluate('window.fail=true');popup.locator('#send').click();expect(popup.locator('#status')).to_contain_text('解析失败');assert popup.locator('#status').get_attribute('data-kind')=='error';popup.screenshot(path=output/'native-error.png')
  with popup.expect_download() as dl:popup.locator('#download').click()
  assert dl.value.suggested_filename.endswith('.json')
  popup.close()
  tab=ctx.new_page();tab.goto(worker.url.rsplit('/',1)[0]+'/popup.html');tab.set_viewport_size({'width':320,'height':640});expect(tab.locator('#preview')).to_contain_text('排课');assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth');tab.screenshot(path=output/'narrow-320.png')
  tab.locator('summary').click();assert tab.locator('details').get_attribute('open') is not None
  print('PASS native420 width, compact height, light/dark/narrow320, ACK, module disable, error/download/help',flush=True)
 finally:ctx.close()
