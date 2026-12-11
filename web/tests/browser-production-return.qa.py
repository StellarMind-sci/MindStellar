"""Run the installed extension against the public site in a temporary Chrome for Testing profile."""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
import json, os, sys, zipfile
from playwright.sync_api import sync_playwright, expect

web = Path(__file__).resolve().parents[1]
origin = 'https://mindstellar.pages.dev'
extension = web / 'browser-extension'
exe = os.environ.get('EXTENSION_BROWSER') or next(iter(sorted((Path(os.environ['LOCALAPPDATA'])/'ms-playwright').glob('chromium-*/chrome-win64/chrome.exe'),reverse=True)),None)
if not exe: raise RuntimeError('Set EXTENSION_BROWSER to the Chrome for Testing executable')
capture = json.loads((web/'tests/fixtures/academic-ahnu-sanitized.json').read_text(encoding='utf8'))
output = web.parent / 'tmp/browser-return-20261121'
output.mkdir(exist_ok=True)
with TemporaryDirectory() as profile, sync_playwright() as pw:
    baseline = '--baseline' in sys.argv
    if baseline:
        extension = Path(profile)/'extension-200'
        with zipfile.ZipFile(web/'downloads/mindstellar-browser-2.0.0.zip') as archive:
            archive.extractall(extension)
    ctx = pw.chromium.launch_persistent_context(profile, executable_path=exe, headless=True,
        ignore_default_args=['--disable-extensions'],
        args=[f'--load-extension={extension}', f'--disable-extensions-except={extension}'])
    try:
        worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker',timeout=20000)
        print('Chrome', ctx.browser.version, 'extension', worker.evaluate('chrome.runtime.getManifest().version'),flush=True)
        page = ctx.pages[0]
        page.on('pageerror',lambda e: print('page error:',str(e)[:180],flush=True))
        page.on('requestfailed',lambda r: print('request failed:',urlsplit(r.url).path,r.failure,flush=True) if 'timetable' in r.url else None)
        page.goto(origin, wait_until='domcontentloaded',timeout=45000)
        print('loaded production',page.url,flush=True)
        page.wait_for_function("!!window.__mindstellarImportLoader || !!window.__mindstellarImportCenterReady",timeout=60000)
        page.evaluate('openTimetableImportModal()')
        page.wait_for_selector('#academic-url',state='attached')
        page.evaluate("selectTimetableImportSource('academic')")
        skip=page.locator('.onboarding[open] [data-onboarding-action=exit]')
        if skip.count(): skip.click()
        page.locator('#academic-url').fill('https://academic.example.edu.cn/')
        ctx.route('https://academic.example.edu.cn/**',lambda r:r.fulfill(body='<title>Test schedule</title>'))
        with ctx.expect_page() as opened:
            page.locator('[data-import-action=academic-open]').click()
        school=opened.value
        before=page.evaluate("JSON.stringify(window.__mindstellarPageBridge.getState().timetable)")
        worker.evaluate("(capture)=>chrome.storage.session.set({capture,requestId:'public-site-test'})",capture)
        popup=ctx.new_page()
        popup.goto(worker.url.rsplit('/',1)[0]+'/popup.html')
        if baseline:
            expect(popup.locator('#target option')).to_have_text(['未发现接收端'])
            popup.locator('#send').click()
            expect(popup.locator('#status')).to_contain_text('没有接收端')
            print('2.0.0 failure reproduced on public site',flush=True)
            sys.exit(0)
        expect(popup.locator('#target option')).to_have_count(2,timeout=12000)
        print('receiver discovered',popup.locator('#target option').last.inner_text(),flush=True)
        popup.locator('#send').click()
        expect(popup.locator('#status')).to_contain_text('回传成功',timeout=35000)
        expect(page.locator('#timetable-import-preview')).to_contain_text('预览')
        assert page.evaluate("JSON.stringify(window.__mindstellarPageBridge.getState().timetable)") == before
        page.locator('#timetable-import-preview strong').first.scroll_into_view_if_needed()
        page.screenshot(path=output/'production-preview.png')
        if page.locator('#import-ack').count():page.locator('#import-ack').check()
        page.locator('[data-import-action=new]').click()
        page.wait_for_function("!document.querySelector('#timetable-import-modal.open')")
        count=page.evaluate("window.__mindstellarPageBridge.getState().timetable.plans.at(-1).cards.length")
        page.reload(wait_until='domcontentloaded')
        page.wait_for_function("!!window.__mindstellarPageBridge")
        assert page.evaluate("window.__mindstellarPageBridge.getState().timetable.plans.at(-1).cards.length")==count and count>0
        print('production preview, explicit save and reload passed, cards:',count,flush=True)
    finally:
        ctx.close()
