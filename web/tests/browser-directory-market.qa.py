"""Check both public entry points with isolated profiles; run with a site URL or staging directory."""
import argparse, hashlib, json, os, threading, zipfile
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect
p = argparse.ArgumentParser()
p.add_argument('target')
p.add_argument('--output', required=True)
p.add_argument('--edge', action='store_true')
p.add_argument('--extension', action='store_true')
a = p.parse_args()
web = Path(__file__).resolve().parents[1]
output = Path(a.output)
output.mkdir(exist_ok=True, parents=True)

class Quiet(SimpleHTTPRequestHandler):

    def do_GET(self):
        if self.path == '/' and not (Path(self.directory) / 'index.html').is_file():
            self.path = '/知星MindStellar-v1.0.html'
        super().do_GET()

    def log_message(self, *args):
        pass
server = None
if a.target.startswith('https://'):
    url = a.target
else:
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=a.target))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = 'http://127.0.0.1:' + str(server.server_port)
exe = Path(os.environ['ProgramFiles(x86)']) / 'Microsoft/Edge/Application/msedge.exe' if a.edge else next((Path(os.environ['LOCALAPPDATA']) / 'ms-playwright').glob('chromium-*/chrome-win64/chrome.exe'))
archive = web / 'downloads/mindstellar-browser-2.0.3.zip'
sha = hashlib.sha256(archive.read_bytes()).hexdigest()
with TemporaryDirectory(ignore_cleanup_errors=True) as temp, sync_playwright() as pw:
    ext = Path(temp) / 'extension'
    args = []
    if a.extension:
        with zipfile.ZipFile(archive) as z:
            z.extractall(ext)
        args = [f'--load-extension={ext}', f'--disable-extensions-except={ext}']
    ctx = pw.chromium.launch_persistent_context(Path(temp) / 'profile', executable_path=exe, headless=True, args=args, ignore_default_args=['--disable-extensions'] if a.extension else [], viewport={'width': 1280, 'height': 850})
    try:
        page = ctx.pages[0]
        cloud_responses = []
        page.on('response', lambda r: cloud_responses.append(r.status) if '/rest/v1/university_directory?' in r.url else None)
        page.set_default_timeout(20000)
        page.goto(url, wait_until='domcontentloaded', timeout=50000)
        page.wait_for_function('!!window.MindStellarExperience?.plugins')
        skip = page.locator('.onboarding[open] [data-onboarding-action=exit]')
        if skip.count():
            skip.click()
        page.evaluate("switchPage('settings');selectSettingsSection('plugins')")
        card = page.locator('[data-plugin-id=mindstellar-browser]')
        expect(card).to_contain_text('外部浏览器扩展')
        entry = card.locator('[data-action=browser-install]')
        expect(entry).to_have_text('管理连接' if a.extension else '安装')
        entry.click()
        dialog = page.locator('#mindstellar-browser-install[open]')
        status = '已连接知星Browser' if a.extension else '尚未确认连接'
        expect(dialog.locator('[data-status]')).to_have_text(status)
        for name in ['chrome', 'edge']:
            dialog.locator('select').select_option(name)
            expect(dialog.locator('[data-address]')).to_have_value(name + '://extensions/')
            expect(dialog.locator('[data-store]')).to_contain_text('Chrome' if name == 'chrome' else 'Edge')
            expect(dialog.locator('.browser-step')).to_have_count(3)
            for step in dialog.locator('.browser-step figure').all():
                expect(step).to_be_visible()
            expect(dialog.locator('[data-instructions]')).to_contain_text('尚未上架')
        with page.expect_download() as event:
            dialog.locator('[data-download]').click()
        assert hashlib.sha256(Path(event.value.path()).read_bytes()).hexdigest() == sha
        expect(dialog.locator('[data-status]')).to_have_text(status)
        page.screenshot(path=output / 'market-install.png')
        dialog.locator('[data-close]').click()
        page.evaluate("switchPage('timetable');openTimetableImportModal()")
        page.locator('[data-import-tab=academic]').click()
        page.locator('[data-import-action=browser-install]').click()
        expect(dialog.locator('[data-status]')).to_have_text(status)
        expect(dialog.locator('select option')).to_have_text(['Chrome', 'Edge'])
        dialog.locator('[data-close]').click()
        search = page.locator('#academic-school-search')
        expect(page.locator('#academic-search-status')).to_contain_text('3196', timeout=30000)
        search.fill('清华')
        opts = page.locator('#academic-school')
        expect(opts).to_contain_text('清华大学')
        opts.select_option('4111010003')
        page.screenshot(path=output / 'directory.png')
        result = dict(site=url, browser=ctx.browser.version, engine='Edge' if a.edge else 'Chrome for Testing', connection=status, package_sha256=sha, school='清华大学', directory_count=3196, cloud_http=cloud_responses, source_label=page.locator('#academic-search-status').inner_text())
        print(json.dumps(result, ensure_ascii=True), flush=True)
        (output / 'result.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf8')
    finally:
        ctx.close()
if server:
    server.shutdown()
