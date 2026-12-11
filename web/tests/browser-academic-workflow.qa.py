"""Exercise the packed extension, native browser side panel and a controlled school origin."""
import argparse
import base64
import hashlib
import json
import mimetypes
import os
import socket
import ssl
import threading
import time
import zipfile
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit
from urllib.request import urlopen

import websocket
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from playwright.sync_api import expect, sync_playwright


WEB = Path(__file__).resolve().parents[1]
COURSE = "/student/for-std/course-table"
READ = '[data-import-action="academic-read"]'
SAVE = '[data-import-action="append"]'
STATUS = '#timetable-import-status'
MODAL = '#timetable-import-modal.open'
PREFIX = "知星教务验收"


class Panel:
    """The native side panel is a CDP 'other' target with the packaged, same-origin app iframe."""
    def __init__(self, endpoint, page):
        self.page = page
        self.seq = 0
        self.contexts = {}
        self.conn = websocket.create_connection(endpoint, suppress_origin=True, timeout=10)
        self.call("Runtime.enable")

    def call(self, method, **params):
        self.seq += 1
        self.conn.send(json.dumps(dict(id=self.seq, method=method, params=params)))
        while True:
            result = json.loads(self.conn.recv())
            if result.get("method") == "Runtime.executionContextCreated":
                ctx=result["params"]["context"]
                if ctx.get("auxData",{}).get("isDefault"):
                    self.contexts[ctx["auxData"]["frameId"]]=ctx["id"]
            if result.get("id") == self.seq:
                if "error" in result:
                    raise RuntimeError(result["error"])
                return result.get("result", {})

    def js(self, expression, panel=False):
        tree = self.call("Page.getFrameTree")["frameTree"]
        frame = tree if panel else next((f for f in tree.get("childFrames",[]) if "/workspace/" in f["frame"]["url"]),None)
        if not frame or frame["frame"]["id"] not in self.contexts:
            return None
        try:
            result = self.call("Runtime.evaluate",contextId=self.contexts[frame["frame"]["id"]], expression=expression, returnByValue=True)
        except RuntimeError as error:
            if "Cannot find context with specified id" in str(error):
                return None
            raise
        if result.get("exceptionDetails"):
            raise RuntimeError(result["exceptionDetails"].get("exception", {}).get("description", expression))
        return result["result"].get("value")

    def wait(self, predicate, label):
        deadline = time.monotonic() + 22
        while time.monotonic() < deadline:
            self.page.wait_for_timeout(120)
            if predicate():
                return
        raise AssertionError(label + " | panel: " + str(self.js("document.body.innerText.slice(-500)", True)) +
                             " | app: " + str(self.js("document.querySelector('#timetable-import-status')?.textContent")))

    def visible(self, selector, panel=False):
        return self.js(f"Boolean(document.querySelector({json.dumps(selector)})?.getClientRects().length)", panel)

    def click(self, selector, panel=False):
        self.wait(lambda: self.visible(selector, panel), selector)
        pos = self.js(f"""(()=>{{const n=document.querySelector({json.dumps(selector)});n.scrollIntoView({{block:'center'}});
            const r=n.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}})()""", panel)
        if not panel:
            offset = self.js("(()=>{const r=document.querySelector('#app').getBoundingClientRect();return [r.x,r.y]})()", True)
            pos = [a + b for a, b in zip(pos, offset)]
        for name in ["mousePressed", "mouseReleased"]:
            self.call("Input.dispatchMouseEvent", type=name, x=pos[0], y=pos[1], button="left", clickCount=1)

    def screenshot(self, path):
        path.write_bytes(base64.b64decode(self.call("Page.captureScreenshot", format="png")["data"]))

    def saved(self):
        return self.js("JSON.stringify(__mindstellarPageBridge.getState().timetable)")

    def confirm(self):
        if self.visible("#import-ack"):
            self.click("#import-ack")
        self.click(SAVE)
        self.wait(lambda: not self.visible(MODAL), "confirmation closes import")


def native_menu(school, output):
    from pywinauto import Desktop
    from pywinauto.uia_defines import NoPatternInterfaceError
    school.bring_to_front()
    school.locator("h1").click(button="right")
    # Restrict native controls to this test profile's unique school window.
    windows = Desktop(backend="uia").windows(title_re=".*"+PREFIX+".*", visible_only=True)
    if len(windows) != 1:
        raise AssertionError("test browser window could not be uniquely identified: " + str([w.window_text() for w in windows]))
    pid = windows[0].process_id()
    def item(name):
        for _ in range(30):
            for tree in Desktop(backend="uia").windows(process=pid, visible_only=True):
                for child in tree.descendants(control_type="MenuItem"):
                    if name in child.window_text():
                        return child
            time.sleep(.1)
        raise AssertionError("native menu item missing: " + name)
    parent = item("知星")
    try:
        parent.expand()
    except (NoPatternInterfaceError, AttributeError):
        parent.click_input()
    action=item("导入当前课表")
    action.parent().capture_as_image().save(output/"native-menu.png")
    action.click_input()


def main(args):
    site = args.site.resolve()
    assert (site/"知星MindStellar-v1.0.html").is_file(), site
    version = json.loads((WEB/"browser-extension/manifest.json").read_text(encoding="utf8"))["version"]
    package = WEB/f"downloads/mindstellar-browser-{version}.zip"
    fixture = json.loads((WEB/"tests/fixtures/academic-ahnu-sanitized.json").read_text(encoding="utf8"))
    args.output.mkdir(exist_ok=True, parents=True)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port = sock.getsockname()[1]
    binary = Path(os.environ["ProgramFiles(x86)"])/"Microsoft/Edge/Application/msedge.exe" if args.edge else next(
        (Path(os.environ["LOCALAPPDATA"])/"ms-playwright").glob("chromium-*/chrome-win64/chrome.exe"))
    with TemporaryDirectory(ignore_cleanup_errors=True) as temp, sync_playwright() as pw:
        ext = Path(temp)/"ext"
        with zipfile.ZipFile(package) as archive:
            archive.extractall(ext)
        reads = []
        class Handler(BaseHTTPRequestHandler):
          def log_message(self,*args):
            pass
          def send(self,content,mime,status=200):
            data=content if isinstance(content,bytes) else content.encode("utf8")
            self.send_response(status)
            self.send_header("Content-Type",mime)
            self.send_header("Content-Length",str(len(data)))
            self.end_headers()
            self.wfile.write(data)
          def do_GET(self):
            u=urlsplit(self.path)
            if self.server is app_server:
                rel = unquote(u.path).lstrip("/") or "知星MindStellar-v1.0.html"
                path = (site/rel).resolve()
                if path.is_relative_to(site) and path.is_file():
                    return self.send(path.read_bytes(),{".js":"application/javascript",".mjs":"application/javascript"}.get(path.suffix,mimetypes.guess_type(path)[0] or "application/octet-stream"))
                return self.send("","text/plain",404)
            else:
                if u.path == COURSE+"/get-data":
                    reads.append(u.query)
                    activity = {**fixture["activities"][0], "courseName":"课表验收课程 "+str(len(reads)), "lessonId":1}
                    data = dict(studentTableVm=dict(id="qa-student",activities=[activity],
                        timeTableLayout=dict(courseUnitList=[{**p,"indexNo":p["index"]} for p in fixture["periods"]])),
                        lessonIds=[1], lessons=[dict(semester={**fixture["semester"],"id":301,"nameZh":"验收示例学期"})])
                    return self.send(json.dumps(data),"application/json")
                contents = ('<h1>个人课表</h1><select id="allSemesters"><option value="301">验收学期</option></select>'
                    if u.path==COURSE else '<h1>学校登录</h1><a href="'+COURSE+'">登录并查看个人课表</a>')
                return self.send("<title>"+PREFIX+"</title>"+contents,"text/html;charset=utf-8")
        app_server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
        school_server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
        APP=f"http://localhost:{app_server.server_port}"
        SCHOOL=f"https://mindstellar.pages.dev:{school_server.server_port}"
        key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
        cn=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,"localhost")])
        now=datetime.now(timezone.utc)
        cert=(x509.CertificateBuilder().subject_name(cn).issuer_name(cn).public_key(key.public_key())
            .serial_number(x509.random_serial_number()).not_valid_before(now-timedelta(minutes=1))
            .not_valid_after(now+timedelta(hours=2)).sign(key,hashes.SHA256()))
        cert_path=Path(temp)/"school-cert.pem"
        key_path=Path(temp)/"school-key.pem"
        cert_path.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
        cert_pin=base64.b64encode(hashlib.sha256(key.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)).digest()).decode()
        key_path.write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
        tls=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(cert_path,key_path)
        school_server.socket=tls.wrap_socket(school_server.socket,server_side=True)
        for server in [app_server,school_server]:
            threading.Thread(target=server.serve_forever,daemon=True).start()
        context = pw.chromium.launch_persistent_context(Path(temp)/"profile", executable_path=binary, headless=False,
            ignore_default_args=["--disable-extensions"], no_viewport=True,ignore_https_errors=True,
            args=[f"--remote-debugging-port={port}", f"--load-extension={ext}", f"--disable-extensions-except={ext}",
                  "--no-first-run","--no-proxy-server",f"--ignore-certificate-errors-spki-list={cert_pin}","--host-resolver-rules=MAP mindstellar.pages.dev 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE localhost",
                  "--disable-search-engine-choice-screen","--window-size=1250,900","--force-renderer-accessibility"])
        worker = context.service_workers[0] if context.service_workers else context.wait_for_event("serviceworker")
        context.add_init_script("if(location.origin==="+json.dumps(APP)+")localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}))")
        page = context.pages[0]
        page.goto(APP, wait_until="domcontentloaded")
        page.locator("[data-nav-page=timetable]").first.click()
        def open_web_import():
            page.locator("[data-v2-action=open-import-menu]").click()
            page.get_by_role("button",name="教务导入",exact=True).click()
            expect(page.locator(READ)).to_be_visible(timeout=25000)
        def panel_target():
            targets = json.load(urlopen(f"http://127.0.0.1:{port}/json/list"))
            return next((t for t in targets if t["url"].endswith("/sidepanel.html")),None)
        def attached_panel():
            for _ in range(65):
                page.wait_for_timeout(200)
                match = panel_target()
                if match:
                    return Panel(match["webSocketDebuggerUrl"],page)
            raise AssertionError("native sidebar did not open")
        def permission_page():
            for _ in range(80):
                page.wait_for_timeout(120)
                candidate = next((p for p in context.pages if "/control.html" in p.url),None)
                if candidate:
                    return candidate
            raise AssertionError(("missing target/consent window",page.locator(STATUS).text_content()))
        def launch_school(click):
            previous = set(context.pages)
            click()
            for _ in range(80):
                page.wait_for_timeout(125)
                for candidate in context.pages:
                    if candidate not in previous and candidate.url.startswith(SCHOOL+"/login"):
                        expect(candidate.locator("h1")).to_have_text("学校登录")
                        return candidate
            raise AssertionError(("missing newly opened school tab",[p.url for p in context.pages]))
        def web_saved():
            return page.evaluate("JSON.stringify(__mindstellarPageBridge.getState().timetable)")
        def web_confirm():
            ack=page.locator("#import-ack")
            if ack.is_visible():
                ack.check()
            page.locator(SAVE).click()
            expect(page.locator(MODAL)).not_to_be_visible()

        open_web_import()
        page.locator(".academic-import-guide summary").click()
        expect(page.locator(".academic-import-guide li").last).to_be_visible()
        assert page.locator(".academic-import-guide li svg").count()==5
        page.locator(".academic-import-guide ol").screenshot(path=args.output/"guide.png",animations="disabled")
        page.locator(".academic-import-guide summary").click()
        page.locator("#academic-school-search").fill("安徽师范大学")
        school_choice=page.locator("#academic-school option").filter(has_text="安徽师范大学").first
        school_choice.wait_for(state="attached")
        page.locator("#academic-school").select_option(school_choice.get_attribute("value"))
        assert page.locator("#academic-url").input_value().startswith(("http://","https://"))
        page.locator("#academic-url").fill(SCHOOL+"/login")
        school=launch_school(page.locator("[data-import-action=academic-open]").click)
        school.locator("a").click()
        page.bring_to_front()
        before=web_saved()
        page.wait_for_timeout(450)
        assert panel_target() is None and not reads and not page.locator(SAVE).is_visible()
        page.locator(READ).click()
        consent=permission_page()
        expect(consent.locator("#target-tab option").first).to_contain_text(PREFIX)
        consent.locator("#use-target").click()
        expect(consent.locator("#consent")).to_be_visible()
        consent.locator("#deny").click()
        expect(page.locator(STATUS)).to_contain_text("取消")
        assert before==web_saved() and not reads
        page.locator(READ).click()
        consent=permission_page()
        consent.locator("#use-target").click()
        consent.locator("#always").click()
        expect(page.locator(SAVE)).to_be_visible(timeout=15000)
        assert len(reads)==1 and before==web_saved() and panel_target() is None
        page.locator("#timetable-import-preview").screenshot(path=args.output/"web-preview.png",animations="disabled")
        web_confirm()
        assert "课表验收课程 1" in web_saved()
        print("PASS web school launch, no sidebar, manual-only read, deny/retry, preview and save in source tab",flush=True)

        open_web_import()
        before=web_saved()
        page.locator(READ).click()
        picker=permission_page()
        option=picker.locator("#target-tab option").filter(has_text=PREFIX).first
        option.wait_for(state="attached")
        picker.locator("#target-tab").select_option(option.get_attribute("value"))
        picker.locator("#use-target").click()
        expect(page.locator(SAVE)).to_be_visible(timeout=15000)
        assert len(reads)==2 and before==web_saved() and panel_target() is None
        page.locator("[data-import-action=close]").first.click()
        assert before==web_saved()
        print("PASS choosing an already open school tab from a web page; cancel preserves existing timetable",flush=True)

        native_menu(school,args.output)
        panel=attached_panel()
        panel.wait(lambda:panel.visible(SAVE),"native right-click opens preview")
        assert "课表验收课程 3" not in panel.saved() and len(reads)==3
        panel.confirm()
        assert "课表验收课程 3" in panel.saved() and before==web_saved()
        print("PASS school native context menu opens sidebar and saves after confirmation",flush=True)

        panel.click("[data-v2-action=open-import-menu]")
        assert "教务导入" in panel.js("document.querySelector('[data-import-source=academic]').textContent")
        panel.click("[data-import-source=academic]")
        panel.wait(lambda:panel.visible("#academic-school-search"),"same university entry in sidebar")
        panel.wait(lambda:"3196" in panel.js("document.querySelector('#academic-search-status').textContent"),"offline university directory in sidebar")
        panel.click("#academic-url")
        panel.call("Input.insertText",text=SCHOOL+"/login")
        school=launch_school(lambda:panel.click("[data-import-action=academic-open]"))
        prior=panel.saved()
        panel.click(READ)
        panel.click("#use-target",panel=True)
        panel.wait(lambda:"未识别" in panel.js("document.querySelector('#timetable-import-status').textContent"),"login-page error")
        panel.screenshot(args.output/"unrecognized.png")
        school.locator("a").click()
        page.wait_for_timeout(400)
        assert len(reads)==3 and not panel.visible(SAVE) and prior==panel.saved()
        panel.click(READ)
        panel.click("#use-target",panel=True)
        panel.wait(lambda:panel.visible(SAVE),"manual read returns to original sidebar")
        assert len(reads)==4 and prior==panel.saved() and before==web_saved()
        panel.screenshot(args.output/"sidebar-preview.png")
        panel.confirm()
        assert "课表验收课程 4" in panel.saved() and before==web_saved()
        print("PASS sidebar school launch, login-page recovery, manual gate with prior grant, consent and save in sidebar",flush=True)
        context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--edge",action="store_true")
    parser.add_argument("--site",type=Path,default=WEB.parent/"tmp/sites-public/dist",help="root of the built website")
    parser.add_argument("--output",type=Path,required=True)
    main(parser.parse_args())
