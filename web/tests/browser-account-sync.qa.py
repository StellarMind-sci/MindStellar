"""Account and learning-data interoperability against isolated Supabase-compatible HTTP endpoints.

Run separately for each installed browser. The UI, SDK, official-origin website and ZIP are
the release build. Only the remote Auth, account-profile and record endpoints are fixtures.
"""
import argparse
import base64
import hashlib
import json
import mimetypes
import os
import re
import subprocess
import socket
from http.client import HTTPConnection
from contextlib import ExitStack
import ssl
import threading
import time
import uuid
import zipfile
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, unquote, urlsplit

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError, expect, sync_playwright

WEB=Path(__file__).resolve().parents[1]
SITE='https://mindstellar.pages.dev'
A='a@example.test'
B='b@example.test'
TASK='验收 · 微积分习题'
OFFLINE='验收 · 离线复习'
PANEL_OFFLINE='验收 · 侧栏离线任务'

def b64(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')

class Tenant:
    def __init__(self):
        self.sessions={}
        self.users={}
        self.records={}
        self.plugins={}
        self.codes={}
        self.otp=set()
        self.offline=False
        self.events=[]
        self.lock=threading.Lock()

    def session(self,user):
        sid=str(uuid.uuid4())
        self.sessions[sid]=user['id']
        now=int(time.time())
        jwt=b64({'alg':'HS256','typ':'JWT'})+'.'+b64(dict(sub=user['id'],session_id=sid,role='authenticated',iat=now,exp=now+3600))+'.cWE'
        return dict(access_token=jwt,refresh_token=sid,expires_in=3600,expires_at=now+3600,token_type='bearer',user=user)

    def api(self,method,path,query,headers,body):
        if self.offline: return 503,{'error':'fixture offline'}
        sid=''
        try:
            segment=headers.get('Authorization','').split('.')[1]
            sid=json.loads(base64.urlsafe_b64decode(segment+'='*(-len(segment)%4)))['session_id']
        except (ValueError,IndexError,KeyError): pass
        uid=self.sessions.get(sid)
        user=self.users.get(uid)
        self.events.append((method,path,uid))
        if path=='/auth/v1/otp':
            self.otp.add(body['email']);return 200,{}
        if path=='/auth/v1/verify' and body.get('token')=='123456' and body.get('email') in self.otp:
            email=body['email'];uid=str(uuid.uuid5(uuid.NAMESPACE_DNS,email))
            user=self.users.setdefault(uid,dict(id=uid,email=email,aud='authenticated',role='authenticated',user_metadata={'display_name': '甲' if email==A else '乙'}))
            return 200,self.session(user)
        if path=='/auth/v1/token':
            if query.get('grant_type')==['pkce']:
                challenge=self.codes.pop(body.get('auth_code'),None)
                actual=base64.urlsafe_b64encode(hashlib.sha256(body.get('code_verifier','').encode()).digest()).decode().rstrip('=')
                if not challenge or challenge!=actual:return 400,{'msg':'invalid code'}
                return 200,self.session(self.users[str(uuid.uuid5(uuid.NAMESPACE_DNS,A))])
            uid=self.sessions.pop(body.get('refresh_token'),None)
            return (200,self.session(self.users[uid])) if uid else (401,{'msg':'invalid refresh token'})
        if not user: return 401,{'code':'session_not_found','msg':'session not found'}
        if path=='/auth/v1/user': return 200,user
        if path=='/auth/v1/logout':
            self.sessions.pop(sid,None);return 200,{}
        if path=='/functions/v1/account-service' and body.get('action')=='profile.get':
            return 200,{'data':dict(id=uid,email=user['email'],display_name=user['user_metadata']['display_name'],revision=0,avatar_path=None,lifecycle='active')}
        if path=='/rest/v1/rpc/merge_study_records':
            records=self.records.setdefault(uid,{})
            for row in body['entries']:
                key=row['key']
                if key not in records or row['stamp']>records[key]['stamp']:
                    records[key]=dict(record_key=key,stamp=row['stamp'],payload=row.get('value'))
            return 200,None
        if path=='/rest/v1/study_sync_records':
            if query.get('owner_id')!=['eq.'+uid]:return 403,{'code':'owner_mismatch'}
            rows=list(self.records.get(uid,{}).values())
            offset=int(query.get('offset',['0'])[0]);limit=int(query.get('limit',['100'])[0])
            return 200,sorted(rows,key=lambda r:r['record_key'])[offset:offset+limit]
        if path=='/rest/v1/account_plugin_preferences':return 200,None
        if path=='/rest/v1/account_plugin_library':
            rows=self.plugins.setdefault(uid,{})
            if method=='POST':
                if body.get('user_id')!=uid:return 403,{}
                rows.setdefault(body['plugin_id'],dict(body));return 201,None
            if query.get('user_id')!=['eq.'+uid]:return 403,{}
            if method=='GET':return 200,list(rows.values())
            pid=query.get('plugin_id',[''])[0].removeprefix('eq.')
            if method=='PATCH' and pid in rows:
                assert set(body)=={'enabled'}
                rows[pid].update(body);return 200,{'plugin_id':pid}
            if method=='DELETE':rows.pop(pid,None);return 200,None
        return 404,{'error':'unexpected endpoint'}

def fixtures(site,temp,trace=False):
    tenant=Tenant()
    config=(site/'scripts/account-config.js').read_text(encoding='utf-8-sig')
    auth=urlsplit(re.search(r"url:\s*['\"]([^'\"]+)",config).group(1)).hostname
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args): pass
        def handle(self):
            try:super().handle()
            except (ConnectionAbortedError,ConnectionResetError,BrokenPipeError):pass
        def result(self,data,mime,status):
            if not isinstance(data,bytes):data=json.dumps(data,ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header('Content-Type',mime);self.send_header('Content-Length',str(len(data)))
            self.send_header('Cache-Control','no-store')
            self.send_header('Access-Control-Allow-Origin',self.headers.get('Origin','*'))
            self.send_header('Access-Control-Allow-Headers',self.headers.get('Access-Control-Request-Headers','*'))
            self.send_header('Access-Control-Allow-Methods','GET, HEAD, POST, PATCH, DELETE, OPTIONS')
            self.send_header('Access-Control-Allow-Credentials','true');self.send_header('x-supabase-api-version','2024-01-01')
            self.end_headers()
            if self.command!='HEAD':
                try:self.wfile.write(data)
                except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):pass
        def serve(self):
            path=urlsplit(self.path)
            if self.command=='OPTIONS':return self.result(b'','text/plain',200)
            if self.headers['Host'].split(':')[0]==auth:
                if path.path=='/auth/v1/authorize':
                    query=parse_qs(path.query);target=query['redirect_to'][0]
                    assert query['provider']==['github'] and query['code_challenge_method']==['s256']
                    assert target.startswith(SITE+'/account-portal?ms_account=github&ms_state=')
                    code=str(uuid.uuid4());tenant.codes[code]=query['code_challenge'][0]
                    tenant.events.append(('GET',path.path,None))
                    self.send_response(302);self.send_header('Location',target+'&code='+code);self.end_headers();return
                size=int(self.headers.get('Content-Length') or 0)
                body=json.loads(self.rfile.read(size)) if size else {}
                with tenant.lock:status,result=tenant.api(self.command,path.path,parse_qs(path.query),self.headers,body)
                return self.result(result,'application/json',status)
            name=unquote(path.path).lstrip('/') or '知星MindStellar-v1.0.html'
            if name=='account-portal.html':
                self.send_response(308);self.send_header('Location',self.path.replace('/account-portal.html','/account-portal',1));self.end_headers();return
            file=(site/('account-portal.html' if name=='account-portal' else name)).resolve()
            if not file.is_relative_to(site) or not file.is_file():return self.result(b'','text/plain',404)
            mime={'.js':'application/javascript','.mjs':'application/javascript','.mindplugin':'application/json'}.get(file.suffix,mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
            data=file.read_bytes()
            if trace and file.name in ['learning-workspace-runtime.js','account-portal.js']:
                # Diagnostic only: retain error category and code locations, never credentials or request contents.
                text=data.decode('utf8');pattern=r'(function [\w$]+\(([\w$]+)\)\{)(let [\w$]+=\2\?\.code;return\["last_login_method")'
                def trace_error(match):
                    var=match.group(2)
                    record=f"(window.__qaAccountErrors??=[]).push({{n:{var}?.name,c:{var}?.code,s:{var}?.status,stack:String({var}?.stack||'').split('\\n').slice(1,5).map(x=>x.slice(-140))}});"
                    return match.group(1)+record+match.group(3)
                text,count=re.subn(pattern,trace_error,text,count=1)
                if not count:raise RuntimeError('account diagnostic insertion point changed')
                data=text.encode('utf8')
            self.result(data,mime,200)
        do_GET=do_POST=do_PATCH=do_DELETE=do_HEAD=do_OPTIONS=serve
    key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
    subject=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'mindstellar QA')]);now=datetime.now(timezone.utc)
    cert=(x509.CertificateBuilder().subject_name(subject).issuer_name(subject).public_key(key.public_key())
          .serial_number(x509.random_serial_number()).not_valid_before(now-timedelta(minutes=1))
          .not_valid_after(now+timedelta(hours=2)).sign(key,hashes.SHA256()))
    (temp/'key.pem').write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
    (temp/'cert.pem').write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    pin=base64.b64encode(hashlib.sha256(key.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)).digest()).decode()
    tls=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);tls.load_cert_chain(str(temp/'cert.pem'),str(temp/'key.pem'))
    class SecureServer(ThreadingHTTPServer):
        request_queue_size=128
        def process_request_thread(self,request,address):
            # Speculative Chromium connections can remain idle. Perform their
            # TLS handshakes on separate threads so navigation never blocks accept.
            try:
                request.settimeout(15)
                connection=tls.wrap_socket(request,server_side=True)
            except OSError:
                request.close()
                return
            super().process_request_thread(connection,address)
    secure=SecureServer(('127.0.0.1',0),Handler)
    local=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    for server in [secure,local]:threading.Thread(target=server.serve_forever,daemon=True).start()
    return tenant,secure,local,[f'--ignore-certificate-errors-spki-list={pin}',f'--host-resolver-rules=MAP mindstellar.pages.dev 127.0.0.1:{secure.server_port}, MAP {auth} 127.0.0.1:{secure.server_port}, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-proxy-server']

def wait(check,label,delay):
    deadline=time.monotonic()+30
    while time.monotonic()<deadline:
        try:
            if check():return
        except Exception as exc:
            if 'Execution context was destroyed' not in str(exc) and 'Frame was detached' not in str(exc):raise
        delay(150)
    raise AssertionError(label)

def goto_account(frame):
    frame.evaluate("()=>__mindstellarExperienceApi.workspace.settings('account')")
    expect(frame.locator('[data-account-panel]')).to_be_visible(timeout=15000)

def login(page,email):
    wait(lambda:page.evaluate("!!window.MindStellarExperience?.account"),'account ready',page.wait_for_timeout)
    goto_account(page)
    form=page.locator('[data-account-panel]')
    if not form.locator('[name=email]').is_visible():form.locator('[data-action=add]').click()
    email_input=page.locator('[name=email]:visible').last
    email_input.fill(email);page.locator('[data-account-action=submit]:visible').last.click()
    page.locator('[name=token]:visible').last.fill('123456');page.locator('[data-account-action=submit]:visible').last.click()
    wait(lambda:identity(page)==email,'OTP login '+email,page.wait_for_timeout)
    wait(lambda:page.evaluate("""() => {
        const account = window.MindStellarExperience?.account?.getState();
        return !!account?.user && !account.busy && window.__mindstellarStudyOwner === account.user.id;
    }"""),'account partition',page.wait_for_timeout)

def identity(frame):
    return frame.evaluate("()=>window.MindStellarExperience?.account?.getState?.().user?.email||null")
def guest(frame):
    return frame.evaluate("""() => window.MindStellarExperience?.account?.getState().status === 'signed-out'
        && window.__mindstellarStudyOwner === null && !!window.__mindstellarPageBridge""")
def clock_page(frame):
    frame.evaluate("()=>__mindstellarExperienceApi.workspace.navigate('learning-clock')")
def tasks(frame):
    return frame.evaluate("()=>window.__mindstellarPageBridge?.getState().tasks||[]")
def task(frame,title):
    return next((t for t in tasks(frame) if title in [t.get('name'),t.get('text'),t.get('title')]),None)
def add(frame,title):
    clock_page(frame);frame.locator('#task-input').fill(title);frame.locator('#page-learning-clock .task-add button').click()
    frame.locator('#task-edit-modal .btn-primary').click()

def desktop_client(pw,flags,stack):
    # Launch the normal desktop entry with its own hidden window and profile.
    base=WEB.parent/'desktop'
    packaged=os.environ.get('MINDSTELLAR_PACKAGED_DIR')
    app_dir=Path(packaged) if packaged else base
    parent=app_dir/'qa-profiles' if packaged else WEB.parent/'tmp'
    parent.mkdir(exist_ok=True)
    profile=Path(stack.enter_context(TemporaryDirectory(prefix='desktop-qa-',dir=parent,ignore_cleanup_errors=True)))
    with socket.socket() as probe:
        probe.bind(('127.0.0.1',0));port=probe.getsockname()[1]
    binary=[str(app_dir/'MindStellar.exe')] if packaged else [str(base/'node_modules/electron/dist/electron.exe'),str(base)]
    process=subprocess.Popen([*binary,'--mindstellar-qa-profile='+str(profile),'--user-data-dir='+str(profile),
        '--remote-debugging-port='+str(port),'--remote-debugging-address=127.0.0.1',*flags],
        cwd=base,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
        env={k:v for k,v in os.environ.items() if k!='ELECTRON_RUN_AS_NODE'})
    def stop():
        try:process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.terminate();process.wait(timeout=10)
    stack.callback(stop)
    deadline=time.monotonic()+30
    while True:
        assert process.poll() is None and time.monotonic()<deadline,'Desktop debugging endpoint unavailable'
        try:
            http=HTTPConnection('127.0.0.1',port,timeout=1);http.request('GET','/json/version')
            ready=http.getresponse().status==200;http.close()
            if ready:break
        except OSError:pass
        time.sleep(.1)
    browser=pw.chromium.connect_over_cdp('http://127.0.0.1:'+str(port))
    stack.callback(browser.close)
    ctx=browser.contexts[0]
    page=ctx.pages[0] if ctx.pages else ctx.wait_for_event('page')
    wait(lambda:page.evaluate("!!window.__mindstellarDesktopIpc && !!window.MindStellarExperience?.account"),'desktop workspace ready',page.wait_for_timeout)
    assert page.url.startswith('file:')
    skip=page.locator('.onboarding[open] [data-onboarding-action=exit]')
    if skip.is_visible():skip.click()
    return ctx,page

def run(args):
    site=args.site.resolve();tenant=None
    assert (site/'account-portal.html').is_file() and (site/'scripts/account-portal.js').is_file(),'Build the public site first'
    version=json.loads((WEB/'browser-extension/manifest.json').read_text(encoding='utf-8-sig'))['version']
    package=args.package or WEB/f'downloads/mindstellar-browser-{version}.zip'
    binary=Path(os.environ['ProgramFiles(x86)'])/'Microsoft/Edge/Application/msedge.exe' if args.edge else next((Path(os.environ['LOCALAPPDATA'])/'ms-playwright').glob('chromium-*/chrome-win64/chrome.exe'))
    with TemporaryDirectory(ignore_cleanup_errors=True) as directory,sync_playwright() as pw,ExitStack() as stack:
        temp=Path(directory);ext=temp/'extension'
        with zipfile.ZipFile(package) as zipfile_:zipfile_.extractall(ext)
        tenant,secure,local,flags=fixtures(site,temp,args.trace)
        contexts=[]
        try:
            def new(profile,extension=False):
                options=flags+['--disable-search-engine-choice-screen','--no-first-run','--enable-unsafe-extension-debugging']
                if extension:options+=['--load-extension='+str(ext),'--disable-extensions-except='+str(ext)]
                ctx=pw.chromium.launch_persistent_context(temp/profile,executable_path=binary,headless=True,ignore_default_args=['--disable-extensions'],args=options)
                contexts.append(ctx);ctx.set_default_timeout(10000)
                if args.trace:
                    ctx.on('requestfailed',lambda r:print('Request failed',urlsplit(r.url).path,r.failure,flush=True) if urlsplit(r.url).path.startswith(('/auth/','/functions/','/rest/')) else None)
                    ctx.on('console',lambda msg:print('Browser network:',msg.text[:230],flush=True) if msg.type=='error' and ('CORS' in msg.text or 'Refused to connect' in msg.text) else None)
                ctx.add_init_script("try{localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}));}catch{}")
                if extension and not ctx.service_workers:
                    try:ctx.wait_for_event('serviceworker',timeout=5000)
                    except PlaywrightTimeoutError:
                        ctx.new_cdp_session(ctx.pages[0]).send('Extensions.loadUnpacked',{'path':str(ext)})
                return ctx
            ctx=new('main',True);portal=ctx.pages[0];portal.goto(SITE,wait_until='domcontentloaded')
            print('Web client opened',flush=True);login(portal,A);print('OTP A verified',flush=True);add(portal,TASK);print('Task saved locally',flush=True)
            aid=str(uuid.uuid5(uuid.NAMESPACE_DNS,A))
            def rows():return list(tenant.records.get(aid,{}).values())
            wait(lambda:any(TASK in str(r['payload']) for r in rows()),'A task never reached cloud',portal.wait_for_timeout)
            print('A task uploaded',flush=True);anchor=ctx.new_page();portal.close()
            worker=ctx.service_workers[0];origin=worker.url.rsplit('/',1)[0]
            view=ctx.new_page();view.goto(origin+'/sidepanel.html',wait_until='domcontentloaded')
            def app():return next((f for f in view.frames if '/workspace/index.html' in f.url),None)
            wait(lambda:app() and task(app(),TASK),'sidebar did not restore A after last web tab closed',view.wait_for_timeout)
            frame=app();clock_page(frame)
            state=task(frame,TASK)
            row=frame.locator('#page-learning-clock .task-item').filter(has_text=TASK).first
            row.locator('input[type=checkbox],.task-check,.task-checkbox,[role=checkbox]').first.click()
            wait(lambda:task(frame,TASK)!=state,'sidebar task edit',view.wait_for_timeout)
            updated=task(frame,TASK);wait(lambda:any(r['payload']==updated for r in rows()),'sidebar edit not uploaded',view.wait_for_timeout)
            print('PASS web OTP A, task create, close web, packaged sidebar resumes and edits A',flush=True)
            if args.desktop:
                other,third=desktop_client(pw,flags,stack)
            else:
                other=new('independent');third=other.pages[0];third.goto(f'http://127.0.0.1:{local.server_port}/',wait_until='domcontentloaded')
            login(third,A);wait(lambda:task(third,TASK)==updated,'third client did not receive A task edit',third.wait_for_timeout)
            tenant.offline=True;other.set_offline(True);add(third,OFFLINE)
            assert not any(OFFLINE in str(r['payload']) for r in rows())
            tenant.offline=False;other.set_offline(False)
            wait(lambda:any(OFFLINE in str(r['payload']) for r in rows()),'offline record not uploaded after reconnect',third.wait_for_timeout)
            wait(lambda:task(app(),OFFLINE),'sidebar missed offline edit after reconnect',view.wait_for_timeout)
            print('PASS '+('Windows desktop' if args.desktop else 'independent web client')+' receives edits, edits offline, and synchronizes on reconnect',flush=True)
            # No ordinary website tab exists here. Close and reopen the packaged
            # workspace with both the browser and the test account service offline.
            tenant.offline=True;ctx.set_offline(True);view.close()
            view=ctx.new_page();view.goto(origin+'/sidepanel.html',wait_until='domcontentloaded')
            wait(lambda:app() and identity(app())==A and task(app(),TASK)==updated,'offline sidebar lost A or its data',view.wait_for_timeout)
            add(app(),PANEL_OFFLINE)
            wait(lambda:task(app(),PANEL_OFFLINE),'offline sidebar write',view.wait_for_timeout)
            assert not any(PANEL_OFFLINE in str(r['payload']) for r in rows())
            view.close();view=ctx.new_page();view.goto(origin+'/sidepanel.html',wait_until='domcontentloaded')
            wait(lambda:app() and identity(app())==A and task(app(),PANEL_OFFLINE),'offline sidebar edit did not survive reopen',view.wait_for_timeout)
            tenant.offline=False;ctx.set_offline(False)
            wait(lambda:task(third,PANEL_OFFLINE),'sidebar edit did not sync to third client after reconnect',third.wait_for_timeout)
            portal=ctx.new_page();portal.goto(SITE,wait_until='domcontentloaded')
            wait(lambda:identity(portal)==A and task(portal,TASK)==updated and task(portal,PANEL_OFFLINE),'returning web client missed sidebar edits',portal.wait_for_timeout)
            print('PASS offline sidebar reopened twice, retained A and offline edit, and synced to website and '+('Electron desktop' if args.desktop else 'independent web client'),flush=True)
            def plugin(frame):
                return frame.evaluate("()=>window.__mindstellarExperienceApi?.getState().settings.plugins?.['skill-tree']")
            portal.evaluate("()=>MindStellarExperience.plugins.install('skill-tree',{enabled:false}).then(()=>true)")
            wait(lambda:(plugin(app()) or {}).get('status')=='installed' and not plugin(app()).get('enabled'),
                 'sidebar did not automatically restore disabled official plugin',view.wait_for_timeout)
            if args.evidence:
                args.evidence.mkdir(parents=True,exist_ok=True)
                view.set_viewport_size({'width':390,'height':844})
                app().evaluate("()=>__mindstellarExperienceApi.workspace.settings('plugins')")
                app().locator('[data-market-scope=personal]').click()
                expect(app().locator('[data-account-library]')).to_contain_text('本机已停用')
                app().locator('[data-account-library]').scroll_into_view_if_needed()
                view.screenshot(path=str(args.evidence/'sidebar-390-official-plugins.png'))
                portal.evaluate("()=>__mindstellarExperienceApi.workspace.settings('plugins')")
                portal.locator('[data-market-scope=personal]').click()
                expect(portal.locator('[data-account-library]')).to_contain_text('本机已停用')
                portal.locator('[data-account-library]').scroll_into_view_if_needed()
                portal.screenshot(path=str(args.evidence/'web-official-plugins.png'))
            app().evaluate("()=>MindStellarExperience.plugins.setEnabled('skill-tree',true).then(()=>true)")
            wait(lambda:(plugin(portal) or {}).get('enabled'),'web did not enable sidebar plugin',view.wait_for_timeout)
            portal.evaluate("()=>MindStellarExperience.plugins.setEnabled('skill-tree',false).then(()=>true)")
            wait(lambda:not plugin(app()).get('enabled'),'sidebar did not disable web plugin',view.wait_for_timeout)
            app().evaluate("()=>MindStellarExperience.plugins.uninstall('skill-tree').then(()=>true)")
            wait(lambda:(plugin(portal) or {}).get('status')=='not-installed','web did not uninstall sidebar plugin',view.wait_for_timeout)
            assert 'skill-tree' not in tenant.plugins.get(aid,{})
            print('PASS automatic official plugin install, enable, disable and uninstall in both directions',flush=True)
            login(portal,B)
            wait(lambda:app() and identity(app())==B and not task(app(),TASK) and not task(app(),OFFLINE),'A data visible to B in sidebar',view.wait_for_timeout)
            add(portal,'验收 · 乙账号');wait(lambda:task(app(),'验收 · 乙账号'),'B task did not reach sidebar',view.wait_for_timeout)
            # The test hosts the packaged panel in a tab. Activate it before
            # interacting with its cross-origin account settings, as the user would.
            view.bring_to_front()
            goto_account(app())
            widget=view.frame_locator('#app')
            bid=str(uuid.uuid5(uuid.NAMESPACE_DNS,B))
            for uid,email,expected,absent in [(aid,A,PANEL_OFFLINE,'验收 · 乙账号'),(bid,B,'验收 · 乙账号',PANEL_OFFLINE)]:
                widget.locator('[data-action=switch][data-id="'+uid+'"]').click()
                wait(lambda:app() and identity(app())==email and identity(portal)==email
                     and task(app(),expected) and task(portal,expected) and not task(app(),absent) and not task(portal,absent),
                     'saved account switch from sidebar '+email,view.wait_for_timeout)
                goto_account(app())
            logout=widget.locator('[data-action=logout]')
            logout.click()
            widget.locator('[data-action=logout-confirm]').click()
            wait(lambda:bid not in tenant.sessions.values(),'remote B session not revoked',view.wait_for_timeout)
            wait(lambda:app() and guest(app()) and guest(portal),'sidebar logout did not clear B from both interfaces',view.wait_for_timeout)
            assert not task(app(),TASK) and not task(app(),'验收 · 乙账号')
            assert not task(portal,TASK) and not task(portal,'验收 · 乙账号')
            assert task(third,TASK) and task(third,OFFLINE) and task(third,PANEL_OFFLINE)
            print('PASS switch A/B, logout from sidebar, remote B session revoked, independent A remains signed in',flush=True)
            goto_account(app())
            widget.locator('[data-action=github]').click()
            wait(lambda:app() and identity(app())==A and identity(portal)==A and
                 not any('/account-portal' in p.url for p in ctx.pages),
                 'sidebar GitHub PKCE callback/return',view.wait_for_timeout)
            assert len([e for e in tenant.events if e[1]=='/auth/v1/authorize'])==1
            print('PASS sidebar GitHub click completed PKCE with fixture provider, closed authorization tab and resumed A on web and sidebar',flush=True)
            login(app(),B)
            wait(lambda:identity(portal)==B and task(portal,'验收 · 乙账号') and not task(portal,TASK),
                 'sidebar OTP login did not restore B on web',portal.wait_for_timeout)
            print('PASS email login inside the sidebar restores B on web',flush=True)
            print(json.dumps({'binary':str(binary),'zip':package.name,'owner_count':len(tenant.records),'session_count':len(tenant.sessions)},ensure_ascii=False))
        except Exception:
            for ctx in contexts:
                for page in ctx.pages:
                    for fr in page.frames:
                        try:print(json.dumps([fr.url,fr.evaluate("()=>({config:!!window.MindStellarAccountConfig,index:JSON.parse(localStorage.getItem('mindstellar-account-v2-index')||'[]').map(x=>[x.id,x.needsLogin]),enabled:window.MindStellarExperience?.account?.enabled,busy:window.MindStellarExperience?.account?.getState().busy,diag:window.__qaAccountErrors||[],email:window.MindStellarExperience?.account?.getState().user?.email,status:window.MindStellarExperience?.account?.getState().status,message:window.MindStellarExperience?.account?.getState().message,last:localStorage.getItem('mindstellar-account-v2-last'),selected:sessionStorage.getItem('mindstellar-account-v2-current'),owner:localStorage.getItem('mindstellar.study.owner')})")],ensure_ascii=True),flush=True)
                        except Exception:pass
            print(json.dumps({'endpoints':tenant.events[-18:],'owners':list(tenant.records),'windows':[[(p.url[:120]) for p in c.pages] for c in contexts]},ensure_ascii=True),flush=True)
            raise
        finally:
            for c in reversed(contexts):c.close()
            secure.shutdown();local.shutdown();secure.server_close();local.server_close()

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--edge',action='store_true');p.add_argument('--desktop',action='store_true');p.add_argument('--trace',action='store_true');p.add_argument('--evidence',type=Path);p.add_argument('--package',type=Path);p.add_argument('--site',type=Path,default=WEB.parent/'tmp/sites-public/dist');run(p.parse_args())
