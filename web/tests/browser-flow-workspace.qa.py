"""Exercise the published web fallback and the release ZIP in temporary browser profiles."""
import argparse
import json
import mimetypes
import os
import time
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit
from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--edge", action="store_true")
parser.add_argument("--output", required=True, type=Path)
options = parser.parse_args()
web = Path(__file__).resolve().parents[1]
dist = web.parent / "tmp/sites-public/dist"
version = json.loads((web / "browser-extension/manifest.json").read_text(encoding="utf8"))["version"]
browser = (Path(os.environ["ProgramFiles(x86)"]) / "Microsoft/Edge/Application/msedge.exe" if options.edge else
           next((Path(os.environ["LOCALAPPDATA"]) / "ms-playwright").glob("chromium-*/chrome-win64/chrome.exe")))
options.output.mkdir(exist_ok=True, parents=True)
site = "https://mindstellar.pages.dev"
card = '[data-plugin-id="flow-focus"]'

def published(route):
    url = urlsplit(route.request.url)
    if url.hostname == "github.com":
        return route.fulfill(content_type="text/html", body="<title>Study fixture</title>Study fixture")
    if url.hostname != "mindstellar.pages.dev":
        return route.abort()
    path = (dist / (unquote(url.path).lstrip("/") or "index.html")).resolve()
    if not path.is_relative_to(dist) or not path.is_file():
        return route.fulfill(status=404, body="")
    mime = {".mjs": "application/javascript", ".mindplugin": "application/json"}.get(path.suffix)
    route.fulfill(path=path, content_type=mime or mimetypes.guess_type(path)[0] or "application/octet-stream")

def wait(app, expression):
    deadline = time.monotonic() + 25
    while time.monotonic() < deadline:
        if app.evaluate(expression):
            return
        time.sleep(.1)
    raise AssertionError(expression + " | " + str(app.locator("dialog[open]").all_inner_texts()))

def setup(app):
    wait(app, "!!window.MindStellarExperience?.timer")
    app.evaluate("__mindstellarExperienceApi.commit(d=>{d.sp=100})")
    app.evaluate("__mindstellarExperienceApi.workspace.navigate('learning-clock')")
    app.locator('[data-study-kind="flow"]').click()
    app.locator(card + " [data-action=install]").click()
    app.locator(card + " [data-action=open]").click()
    app.locator("#flow-threshold").fill("57")
    app.locator("#flow-stake").fill("3")

def snapshot(app):
    return app.evaluate("()=>{const s=__mindstellarExperienceApi.getState();return {sp:s.sp,ledger:s.flowLedger||[],session:s.activeStudySession||null}}")

with TemporaryDirectory(ignore_cleanup_errors=True) as temp, sync_playwright() as pw:
    root = Path(temp)
    for extension in (False, True):
        flags = ["--no-proxy-server"]
        if extension:
            ext = root / "extension"
            with zipfile.ZipFile(web / f"downloads/mindstellar-browser-{version}.zip") as archive:
                archive.extractall(ext)
            flags.extend([f"--load-extension={ext}", f"--disable-extensions-except={ext}"])
        context = pw.chromium.launch_persistent_context(root / ("sidebar" if extension else "web"),
            executable_path=browser, headless=True, args=flags, ignore_default_args=["--disable-extensions"],
            viewport={"width":390 if extension else 1180, "height":844})
        try:
            context.route("https://**/*", published)
            context.add_init_script("try{localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}))}catch{}")
            page = context.pages[0]
            if extension:
                worker = context.service_workers[0] if context.service_workers else context.wait_for_event("serviceworker")
                page.goto(worker.url.rsplit("/",1)[0] + "/sidepanel.html")
                expect(page.frame_locator("#app").locator(".study-kind-tabs")).to_be_attached(timeout=25000)
                app = next(frame for frame in page.frames if "/workspace/" in frame.url)
            else:
                page.goto(site)
                app = page
            setup(app)
            initial = snapshot(app)
            app.locator("[data-flow-start]").click()
            dialog = app.locator('dialog[open]:has(#flow-connection-title)')
            expect(app.locator("#flow-threshold")).to_have_value("57")
            expect(app.locator("#flow-stake")).to_have_value("3")
            assert snapshot(app)==initial
            if extension:
                study = context.new_page()
                study.goto("https://github.com/lesson?private=1")
                study.bring_to_front()
                # Keep the study tab in front while operating the side-panel frame.
                dialog.locator("[data-flow-retry]").evaluate("(button)=>button.click()")
                wait(app, "!!__mindstellarExperienceApi.getState().activeStudySession?.flow")
                active = snapshot(app)
                assert active["ledger"][-1]["quote"]["stake"]==3 and active["sp"]<100
            else:
                expect(dialog.locator("[data-flow-ordinary]")).to_be_visible()
                page.screenshot(path=options.output/"flow-web-fallback.png")
                dialog.locator("[data-flow-ordinary]").click()
                wait(app, "__mindstellarExperienceApi.getState().activeStudySession?.plannedSeconds===3420")
                assert snapshot(app)["sp"]==100 and not snapshot(app)["ledger"]
            app.locator("#pomo-stop").evaluate("(button)=>button.click()")
            wait(app, "!__mindstellarExperienceApi.getState().activeStudySession")
            app.evaluate("__mindstellarExperienceApi.workspace.settings('plugins')")
            if not extension:
                app.locator(card + " [data-action=toggle]").click()
                wait(app, "!MindStellarExperience.plugins.hasRuntime('flow-focus')")
                app.evaluate("""async()=>{const host=MindStellarExperience.plugins,pkg=await host.store.get('flow-focus');
                    pkg.manifest.version='0.9.0';await host.store.put(pkg);
                    await host.render(document.querySelector('#settings-plugin-marketplace'));}""")
                app.locator(card).get_by_role("button",name="更新",exact=True).click()
                wait(app, "MindStellarExperience.plugins.store.get('flow-focus').then(p=>p.manifest.version==='1.0.0')")
                assert not app.evaluate("MindStellarExperience.plugins.hasRuntime('flow-focus')")
                app.locator(card + " [data-action=toggle]").click()
                wait(app, "MindStellarExperience.plugins.hasRuntime('flow-focus')")
            app.locator(card + " [data-action=uninstall]").click()
            app.locator("dialog[open] [data-dialog-confirm]").click()
            expect(app.locator(card + " [data-action=install]")).to_be_visible()
            print("PASS", "packaged browser monitoring" if extension else "website ordinary focus", flush=True)
        finally:
            context.close()
