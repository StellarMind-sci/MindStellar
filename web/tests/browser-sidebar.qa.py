"""Load the release ZIP in a fresh profile and invoke its actual toolbar button."""
import argparse
import json
import os
import runpy
import socket
import tempfile
import time
import uuid
import zipfile
from contextlib import ExitStack
from pathlib import Path
from urllib.request import urlopen

from playwright.sync_api import sync_playwright
from pywinauto import Desktop

WEB = Path(__file__).resolve().parents[1]
Panel = runpy.run_path(str(Path(__file__).with_name("browser-academic-workflow.qa.py")))["Panel"]
ID = "bbigkcighbgfalmlffmkojlncoachiip"


def activate(control):
    import win32gui
    import win32process
    import win32api
    import win32con
    root=control.top_level_parent()
    root.set_focus()
    for _ in range(5):
        r=control.rectangle()
        point=((r.left+r.right)//2,(r.top+r.bottom)//2)
        handle=win32gui.WindowFromPoint(point)
        if win32process.GetWindowThreadProcessId(handle)[1]==control.process_id():
            control.click_input()
            return
        time.sleep(.12)
    # Send the same native mouse events directly to this test browser's
    # toolbar window when another application owns the foreground.
    hwnd=root.handle
    assert hwnd and win32process.GetWindowThreadProcessId(hwnd)[1]==control.process_id()
    x,y=win32gui.ScreenToClient(hwnd,point)
    bounds=win32gui.GetClientRect(hwnd)
    assert 0<=x<bounds[2] and 0<=y<bounds[3],(x,y,bounds)
    pos=win32api.MAKELONG(x,y)
    win32gui.SendMessage(hwnd,win32con.WM_MOUSEMOVE,0,pos)
    win32gui.SendMessage(hwnd,win32con.WM_LBUTTONDOWN,win32con.MK_LBUTTON,pos)
    win32gui.SendMessage(hwnd,win32con.WM_LBUTTONUP,0,pos)


def toolbar_button(window):
    from pywinauto.uia_defines import NoPatternInterfaceError
    def choose(control):
        try:
            control.invoke()
        except (AttributeError, NotImplementedError, NoPatternInterfaceError):
            activate(control)
    def buttons():
        return [(node, node.window_text()) for node in window.descendants(control_type="Button")]

    def pinned():
        return next((node for node,label in buttons() if "打开知星侧边栏" in label),None)

    def wait_control(get,seconds):
        until=time.monotonic()+seconds
        while time.monotonic()<until:
            control=get()
            if control is not None:
                return control
            time.sleep(.15)
        return None

    observed=set()
    def pin_control():
        for owned in Desktop(backend="uia").windows(process=window.process_id(),visible_only=True):
            for node in owned.descendants(control_type="Button"):
                label=node.window_text()
                if label:
                    observed.add(label)
                if any(key in label for key in ("在工具栏中显示","显示在工具栏","Show in toolbar","Pin to toolbar","固定到工具栏")):
                    return node
        return None

    action=wait_control(pinned,1)
    if action:
        return action
    for _ in range(3):
        later=next((node for node,label in buttons() if label in ("以后再说","Not now","Maybe later")),None)
        if later:
            choose(later)
        action=wait_control(pinned,1)
        if action:
            return action
        menu=next((node for node,label in buttons() if label in ("Extensions","扩展","扩展程序")),None)
        if menu:
            choose(menu)
            pin=wait_control(pin_control,4)
            if pin:
                choose(pin)
                window.type_keys("{ESC}")
                action=wait_control(pinned,4)
                if action:
                    return action
            window.type_keys("{ESC}")
            action=wait_control(pinned,1)
            if action:return action
    raise AssertionError("Missing pinned toolbar action: "+str(sorted(observed)))


def main(args):
    args.output.mkdir(parents=True, exist_ok=True)
    version = json.loads((WEB/"browser-extension/manifest.json").read_text(encoding="utf8"))["version"]
    binary = Path(os.environ["ProgramFiles(x86)"])/"Microsoft/Edge/Application/msedge.exe" if args.edge else next(
        (Path(os.environ["LOCALAPPDATA"])/"ms-playwright").glob("chromium-*/chrome-win64/chrome.exe"))
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as temp, sync_playwright() as pw, ExitStack() as resources:
        ext, profile = Path(temp)/"ext", Path(temp)/"profile"
        with zipfile.ZipFile(WEB/f"downloads/mindstellar-browser-{version}.zip") as release:
            release.extractall(ext)
        (profile/"Default").mkdir(parents=True)
        (profile/"Default/Preferences").write_text(json.dumps({"extensions":{"pinned_extensions":[ID]}}), encoding="utf8")
        with socket.socket() as sock:
            sock.bind(("127.0.0.1",0))
            port = sock.getsockname()[1]
        site_args=["--host-resolver-rules=MAP mindstellar.pages.dev ~NOTFOUND"]
        if args.resume_account:
            account=runpy.run_path(str(Path(__file__).with_name("browser-account-sync.qa.py")))
            tenant,secure,local,site_args=account["fixtures"]((WEB.parent/"tmp/sites-public/dist").resolve(),Path(temp))
            for server in (secure,local):
                resources.callback(server.server_close)
                resources.callback(server.shutdown)
        def launch():
            return pw.chromium.launch_persistent_context(profile, executable_path=binary, headless=False,
            ignore_default_args=["--disable-extensions"], args=[f"--load-extension={ext}",f"--disable-extensions-except={ext}",
                f"--remote-debugging-port={port}","--force-renderer-accessibility","--no-proxy-server",
                *site_args,"--disable-features=msEdgeSidebarV2Intro"])
        if args.edge:
            # Pinning is a one-time installation step in Edge. Exercise the
            # ordinary toolbar after reopening that same isolated profile.
            setup=launch()
            try:
                title="MindStellar-Setup-"+uuid.uuid4().hex[:12]
                page=setup.pages[0]
                page.goto("data:text/html,<title>"+title+"</title>")
                window=Desktop(backend="uia").window(title_re=".*"+title+".*")
                window.wait("exists visible",timeout=15)
                toolbar_button(window)
            finally:
                setup.close()
        ctx=launch()
        try:
            page=ctx.pages[0]
            verify=ctx.new_page()
            if args.resume_account:
                ctx.add_init_script("try{localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}));}catch{}")
                verify.goto(account["SITE"],wait_until="domcontentloaded")
                account["login"](verify,account["A"])
                account["add"](verify,account["TASK"])
                original=account["task"](verify,account["TASK"])
                assert original
            else:
                try:
                    verify.goto("https://mindstellar.pages.dev/",timeout=8000)
                except Exception as exc:
                    assert "net::ERR_" in str(exc),exc
                else:
                    raise AssertionError("Official site should be unreachable")
            verify.close()
            title="MindStellar-Toolbar-"+uuid.uuid4().hex[:12]
            page.route("https://study.example/**",lambda r:r.fulfill(status=200,content_type="text/html",body="<title>"+title+"</title><p>学习页</p>"))
            page.goto("https://study.example/")
            window=Desktop(backend="uia").window(title_re=".*"+title+".*")
            window.wait("exists visible",timeout=15)
            button=toolbar_button(window)
            label=button.window_text()
            activate(button)
            print("Native toolbar invoked",repr(label),flush=True)
            target=None
            for i in range(80):
                targets=json.load(urlopen(f"http://127.0.0.1:{port}/json/list",timeout=3))
                target=next((t for t in targets if t["url"]==f"chrome-extension://{ID}/sidepanel.html"),None)
                if target: break
                page.wait_for_timeout(150)
            if not target:
                from pywinauto.uia_defines import NoPatternInterfaceError
                try:
                    button.invoke()
                except (AttributeError,NotImplementedError,NoPatternInterfaceError):
                    activate(button)
                for _ in range(35):
                    targets=json.load(urlopen(f"http://127.0.0.1:{port}/json/list",timeout=3))
                    target=next((t for t in targets if t["url"]==f"chrome-extension://{ID}/sidepanel.html"),None)
                    if target:break
                    page.wait_for_timeout(150)
            assert target,"Toolbar did not create a native panel: "+str([(t["type"],t["url"]) for t in targets])
            panel=Panel(target["webSocketDebuggerUrl"],page)
            panel.wait(lambda:panel.js("!!window.MindStellarExperience?.browser?.panel"),"packaged app loaded")
            panel.wait(lambda:panel.js("location.pathname")=="/workspace/index.html","packaged workspace document")
            if args.resume_account:
                panel.wait(lambda:panel.js("window.MindStellarExperience?.account?.getState().user?.email") == account["A"],"resume A")
                panel.js("__mindstellarExperienceApi.workspace.navigate('learning-clock')")
                record="window.__mindstellarPageBridge.getState().tasks.find(t=>[t.name,t.text,t.title].includes("+json.dumps(account["TASK"])+"))"
                panel.wait(lambda:panel.js(record)==original,"restore task from closed web tab")
                panel.js("document.querySelectorAll('#page-learning-clock .task-item').forEach(row=>{if(row.innerText.includes("+json.dumps(account["TASK"])+"))row.dataset.qaAccountTask='true'})")
                panel.click("[data-qa-account-task] :is(input[type=checkbox],.task-check,.task-checkbox,[role=checkbox])")
                panel.wait(lambda:panel.js(record)!=original,"task edit")
                changed=panel.js(record)
                panel.screenshot(args.output/"native-account-task.png")
                account["wait"](lambda:any(row.get('payload')==changed for records in tenant.records.values() for row in records.values()),"native panel edit reaches cloud with web tab closed",page.wait_for_timeout)
                verify=ctx.new_page();verify.goto(account["SITE"],wait_until="domcontentloaded")
                account["wait"](lambda:account["identity"](verify)==account["A"] and account["task"](verify,account["TASK"])==changed,"web reflects native panel edit",verify.wait_for_timeout)
                page.bring_to_front()
                panel.js("__mindstellarExperienceApi.workspace.settings('account')")
                panel.wait(lambda:panel.js("document.querySelector('[data-account-panel]')?.innerText.includes("+json.dumps(account["A"])+")"),"native account settings show A")
                panel.click('[data-account-panel] [data-action=logout]')
                panel.click('dialog[open] [data-action=logout-confirm]')
                account["wait"](lambda:not tenant.sessions and account["guest"](verify),"native panel logout revoked on server and web",verify.wait_for_timeout)
                print("PASS last web tab closed, toolbar resumes A, native edit syncs to web, native logout revokes A",ctx.browser.version,flush=True)
                return
            assert not panel.visible("#tools",True) and not panel.visible("#feedback",True)
            assert panel.js("!document.querySelector('.onboarding[open]')")
            panel.screenshot(args.output/"toolbar-offline.png")
            panel.call("Emulation.setEmulatedMedia",features=[{"name":"prefers-color-scheme","value":"dark"}])
            panel.call("Emulation.setDeviceMetricsOverride",width=320,height=780,deviceScaleFactor=1,mobile=False)
            panel.wait(lambda:panel.js("innerWidth<=320 && document.documentElement.scrollWidth<=innerWidth+1"),"320px layout")
            panel.screenshot(args.output/"toolbar-320-dark.png")
            panel.call("Emulation.clearDeviceMetricsOverride")
            panel.call("Emulation.setEmulatedMedia",features=[])
            for plugin in ["knowledge-base","ai-advisor"]:
                panel.js("void MindStellarExperience.plugins.install('"+plugin+"').catch(e=>window.qaInstallError=String(e))")
                panel.wait(lambda:panel.js("!!__mindstellarExperienceApi.getState().settings?.plugins?.['"+plugin+"']?.enabled"),"Offline install "+plugin)
            panel.js("void MindStellarExperience.plugins.open('knowledge-base')")
            panel.wait(lambda:panel.js("!!document.querySelector('#knowledge-workspace-frame')?.contentWindow?.knowledgeWorkspace"),"Knowledge base loaded")
            panel.screenshot(args.output/"offline-knowledge.png")
            result={"browser":ctx.browser.version,"release":version,"toolbar":label,"entry":target["url"],
                    "app":panel.js("location.href"),"officialSiteBlocked":True,"offlinePlugins":["knowledge-base","ai-advisor"]}
            (args.output/"toolbar-result.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf8")
            print(json.dumps(result,ensure_ascii=False),flush=True)
        finally:
            ctx.close()

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--edge",action="store_true")
    parser.add_argument("--resume-account",action="store_true")
    parser.add_argument("--output",required=True,type=Path)
    main(parser.parse_args())
