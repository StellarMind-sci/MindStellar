import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createPersonalServer} from '../server/personal-server.mjs';
import {BROWSER_EXTENSION_ORIGIN} from '../modules/browser-release.mjs';
import {inBrowserSidebar,prepareSidebarAccount,sidebarCapture} from '../modules/browser-sidebar.mjs';
import {ACCOUNT_CURRENT} from '../modules/account-session-store.mjs';
import {browserConnection,probeBrowserConnection} from '../modules/browser-install.mjs';

function sidebar(ancestor,fragment=''){
 const storage=()=>{const map=new Map();return {setItem:(key,value)=>map.set(key,value),getItem:key=>map.get(key)??null};};
 const win={parent:{},location:{origin:BROWSER_EXTENSION_ORIGIN,pathname:'/workspace/index.html',ancestorOrigins:[ancestor],href:BROWSER_EXTENSION_ORIGIN+'/workspace/index.html?mindstellarSidebar=1'+fragment},
  history:{replaceState(_state,_title,url){win.location.href=url.href;}},localStorage:storage(),sessionStorage:storage()};
 return win;
}
test('only the official panel selects an account, with explicit guest and previous selection support',()=>{
 const embedded=sidebar('https://other.example','#browserAccount=123');
 assert.equal(inBrowserSidebar(embedded),false);prepareSidebarAccount(embedded);
 assert.equal(embedded.sessionStorage.getItem(ACCOUNT_CURRENT),null);
 const win=sidebar(BROWSER_EXTENSION_ORIGIN,'#browserAccount=chosen');
 win.localStorage.setItem('mindstellar-sidebar-account','previous');
 prepareSidebarAccount(win);
 assert.equal(win.sessionStorage.getItem(ACCOUNT_CURRENT),'chosen');
 assert.equal(new URL(win.location.href).hash,'');
 const again=sidebar(BROWSER_EXTENSION_ORIGIN);
 again.localStorage.setItem('mindstellar-sidebar-account','previous');prepareSidebarAccount(again);
 assert.equal(again.sessionStorage.getItem(ACCOUNT_CURRENT),'previous');
 const guest=sidebar(BROWSER_EXTENSION_ORIGIN,'#browserAccount=');
 guest.localStorage.setItem('mindstellar-sidebar-account','previous');prepareSidebarAccount(guest);
 assert.equal(guest.sessionStorage.getItem(ACCOUNT_CURRENT),'');
});
test('an authenticated sidebar does not send tab-only discovery probes',()=>{
 const win=sidebar(BROWSER_EXTENSION_ORIGIN);
 assert.equal(browserConnection(win),'connected');
 assert.doesNotThrow(()=>probeBrowserConnection(win));
});
test('an established tab bridge retries a slow response before changing status',()=>{
 class TestWindow extends EventTarget{}
 const win=new TestWindow(),timers=new Map();
 win.document=new EventTarget();win.CustomEvent=CustomEvent;win.__mindstellarBrowserConnectedAt=1;
 win.setTimeout=(callback)=>{const key=Symbol();timers.set(key,callback);return key;};
 win.clearTimeout=key=>timers.delete(key);
 const tick=()=>{const [key,callback]=timers.entries().next().value;timers.delete(key);callback();};
 let probes=0;win.document.addEventListener('mindstellar-academic-ping',()=>probes++);
 probeBrowserConnection(win);assert.equal(probes,1);
 tick();assert.equal(probes,2);assert.equal(browserConnection(win),'connected');
 tick();assert.equal(browserConnection(win),'unconfirmed');
});
test('the sidebar passes exact selection and file bytes to the destination',async()=>{
 const source={url:'https://study.example/material',title:'讲义',text:'只摘这一段'};
 assert.deepEqual(sidebarCapture('ask-selection',source),{...source,kind:'selection'});
 const {file}=sidebarCapture('save-file',{...source,filename:'讲义.pdf',mime:'application/pdf',base64:'AP8A'});
 assert.equal(file.name,'讲义.pdf');assert.deepEqual([...new Uint8Array(await file.arrayBuffer())],[0,255,0]);
 assert.throws(()=>sidebarCapture('save-page',{...source,url:'file:///test'}));
});
test('local server rejects cross-site framing including the old remote panel URL',async t=>{
 const server=await createPersonalServer({port:0,webRoot:fileURLToPath(new URL('..',import.meta.url)),connection:{request:async()=>({})}});
 t.after(()=>server.close());
 const headers={'sec-fetch-mode':'navigate','sec-fetch-dest':'iframe','sec-fetch-site':'cross-site'};
 const {request}=await import('node:http');
 const get=path=>new Promise((resolve,reject)=>{request(new URL(path,server.entryUrl),{headers},r=>{r.resume();resolve(r);}).on('error',reject).end();});
 const shell=await get('/?mindstellarSidebar=1');
 assert.equal(shell.statusCode,403);assert.equal(shell.headers['set-cookie'],undefined);
 assert.ok(shell.headers['content-security-policy'].includes("frame-ancestors 'none'"));
 assert.equal((await get('/')).statusCode,403);
 assert.equal((await get('/api/knowledge/session?mindstellarSidebar=1')).statusCode,403);
});
