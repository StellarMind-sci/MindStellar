"""Windows with Python Playwright: real shell, isolated profile, no user data."""
from pathlib import Path
from functools import partial
from tempfile import TemporaryDirectory
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
import os, argparse
from playwright.sync_api import sync_playwright, expect

web=Path(__file__).resolve().parents[1]
options=argparse.ArgumentParser();options.add_argument('--url');options.add_argument('--output',type=Path,default=web.parent/'tmp'/'permissions-events-qa');args=options.parse_args()
out=args.output
out.mkdir(exist_ok=True,parents=True)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=web))
Thread(target=server.serve_forever,daemon=True).start()
exe=next((Path(os.environ['LOCALAPPDATA'])/'ms-playwright').glob('chromium-*/chrome-win64/chrome.exe'))
with sync_playwright() as pw, TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    ctx=pw.chromium.launch_persistent_context(tmp,executable_path=exe,headless=True,viewport={'width':1131,'height':675})
    page=ctx.pages[0]
    page.goto(args.url or 'http://127.0.0.1:%s/知星MindStellar-v1.0.html'%server.server_port,wait_until='domcontentloaded')
    page.wait_for_function('!!window.MindStellarExperience?.permissions')
    skip=page.locator('.onboarding[open] [data-onboarding-action=exit]')
    if skip.count(): skip.click()
    page.evaluate("switchPage('events')")
    for w in [1131,720,390]:
        page.set_viewport_size({'width':w,'height':700})
        assert page.locator('.events-add').evaluate("""el=>{const r=el.getBoundingClientRect();return r.width>0&&[...el.querySelectorAll('input,select,button')].every(n=>{const a=n.getBoundingClientRect();return a.left>=r.left-1&&a.right<=r.right+1})}""")
        page.locator('.event-composer').screenshot(path=out/f'events-{w}.png')
    page.locator('#event-title').fill('权限验收测试事务')
    page.locator('#event-date').fill('2026-11-25')
    page.locator('#event-start-time').fill('09:30')
    page.locator('#event-end-time').fill('09:20')
    page.locator('.events-add button').click()
    assert page.evaluate("!state.events.some(e=>e.title==='权限验收测试事务')")
    page.locator('#event-end-time').fill('10:15')
    page.locator('.events-add button').click()
    page.wait_for_function("state.events.some(e=>e.title==='权限验收测试事务'&&e.startTime==='09:30'&&e.endTime==='10:15')")
    page.set_viewport_size({'width':1131,'height':675})
    def permissions():
        page.evaluate("switchPage('settings')")
        page.locator('[data-settings-section=permissions]').click()
        expect(page.locator('.permission-center')).to_contain_text('网站通知')
    permissions()
    expect(page.locator('.permission-center [data-status]')).not_to_have_text('正在检查…')
    choice=page.locator('[data-pref=banner]'); before=choice.is_checked(); choice.click()
    page.wait_for_function('(old)=>state.reminders.settings.banner!==old',arg=before)
    page.reload(wait_until='domcontentloaded');page.wait_for_function('!!window.MindStellarExperience?.permissions');permissions()
    assert choice.is_checked()!=before
    page.locator('.permission-center').screenshot(path=out/'permissions-1131.png')
    ctx.grant_permissions(['notifications'])
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(page.locator('.permission-center [data-status]')).to_have_text('已允许')
    page.locator('[data-settings-section=plugins]').click()
    card=page.locator('[data-plugin-id=knowledge-base]')
    if card.locator('[data-action=install]').count():
        card.locator('[data-action=install]').click()
    expect(card.locator('[data-action=open]')).to_be_visible(timeout=25000)
    permissions(); page.locator('[data-pc="plugin:knowledge-base"]').click()
    expect(page.locator('[data-module-permissions="knowledge-base"]').first).to_be_visible(timeout=12000)
    page.set_viewport_size({'width':390,'height':760})
    page.evaluate("selectSettingsSection('permissions')")
    expect(page.locator('[data-pc="plugin:knowledge-base"]')).to_be_visible()
    page.locator('.permission-center').screenshot(path=out/'permissions-390.png')
    page.evaluate("switchPage('report')")
    expect(page.locator('#page-report [data-learning-heatmap]')).to_be_visible()
    page.locator('#page-report [data-learning-heatmap]').screenshot(path=out/'report-heatmap.png')
    print('PASS events 1131/720/390, invalid/valid time, web permission, persisted banner, installed plugin -> permission panel')
    ctx.close()
server.shutdown()
