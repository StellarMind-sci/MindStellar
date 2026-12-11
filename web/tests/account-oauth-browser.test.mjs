import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';
import {accountHttpFixture} from './helpers/account-http-fixture.mjs';
import {startWebServer} from '../server/main.mjs';

test('real SDK GitHub callback activates isolated accounts; denial, replay and retry preserve current account',{timeout:120000},async t=>{
 const bundle=await build({stdin:{contents:`import {createClient} from '@supabase/supabase-js';import {createAccountManager} from './modules/account-manager.mjs';import {createAccountView} from './modules/account-view.mjs';
 const navigation={location:{get href(){return location.href},assign(url){sessionStorage.setItem('qa-authorization-url',url)}},history};
 window.manager=createAccountManager({createClient,config:MindStellarAccountConfig,navigation});window.view=createAccountView({manager});view.render(document.querySelector('main'));manager.start();`,resolveDir:fileURLToPath(new URL('../',import.meta.url))},bundle:true,write:false,format:'iife',platform:'browser'});
 const server=createServer((req,res)=>{if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);}else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px system-ui;margin:24px;background:#fafbfd}main{max-width:680px;margin:auto}</style><main></main><script src="/app.js"></script>');}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.addScriptToEvaluateOnNewDocument',{source:accountHttpFixture+`;window.accountProfileFailureFor=sessionStorage.getItem('qa-profile-failure');`});
 const base=`http://127.0.0.1:${server.address().port}/`,load=async url=>{await b.call('Page.navigate',{url});await b.waitFor('window.manager&&manager.getState().status!=="loading"&&!manager.getState().busy');};await load(base);
 await b.run(`localStorage.setItem('qa-learning-record','preserve-me')`);
 const start=async()=>{await b.click('[data-action=github]');await b.waitFor('!!sessionStorage.getItem("qa-authorization-url")');return b.run(`(()=>{const u=sessionStorage.getItem('qa-authorization-url');sessionStorage.removeItem('qa-authorization-url');return u})()`);};
 const back=async(authorization,{email='a@example.com',denied=false}={})=>{
  const url=new URL(authorization),callback=new URL(url.searchParams.get('redirect_to'));
  assert.equal(url.searchParams.get('provider'),'github');assert.equal(url.searchParams.get('code_challenge_method'),'s256');
  await b.run(`sessionStorage.setItem('qa-github-authorization',${JSON.stringify(JSON.stringify({email,code:'fixture-code',challenge:url.searchParams.get('code_challenge')}))})`);
  callback.searchParams.set(denied?'error':'code',denied?'access_denied':'fixture-code');if(denied)callback.searchParams.set('error_description','<script>untrusted</script>');await load(callback.href);return callback.href;
 };
 const first=await start();await back(first);assert.equal(await b.run('manager.getState().user.email'),'a@example.com');assert.equal(await b.run('location.search'),'');assert.equal(await b.run(`JSON.stringify(manager.getState()).includes('access_token')`),false);
 await b.run(`sessionStorage.setItem('qa-profile-failure','b@example.com')`);await b.click('[data-action=add]');await back(await start(),{email:'b@example.com'});assert.equal(await b.run('manager.getState().user.email'),'a@example.com');
 assert.equal(await b.run(`(()=>{const db=JSON.parse(localStorage.getItem('qa-account-fixture-v2'));return Object.values(db.sessions).filter(id=>db.users[id].email==='b@example.com').length})()`),0,'failed profile activation must revoke the rejected OAuth session');
 assert.equal(await b.run('accountRequests.some(x=>x.path.endsWith("/logout"))'),true);await b.run(`sessionStorage.removeItem('qa-profile-failure')`);
 await b.click('[data-action=add]');assert.equal(await b.run('document.querySelector("dialog [data-action=github]").textContent'),'使用 GitHub 登录');await back(await start(),{email:'b@example.com'});assert.equal(await b.run('manager.getState().user.email'),'b@example.com');assert.equal(await b.run('manager.getState().accounts.length'),2);
 await b.click('[data-action=switch]');await b.waitFor('manager.getState().user.email==="a@example.com"&&!manager.getState().busy');
 await b.click('[data-action=add]');await back(await start(),{denied:true});assert.equal(await b.run('manager.getState().user.email'),'a@example.com');assert.match(await b.run('manager.getState().message'),/取消/);
 await b.click('[data-action=add]');const repeated=await back(await start());assert.equal(await b.run('manager.getState().accounts.length'),2);await load(repeated);assert.equal(await b.run('manager.getState().user.email'),'a@example.com');assert.match(await b.run('manager.getState().message'),/过期/);
 assert.equal(await b.run(`localStorage.getItem('qa-learning-record')`),'preserve-me');assert.equal(await b.run(`sessionStorage.getItem('mindstellar-account-github-verifiers')`),null);assert.deepEqual(b.exceptions,[]);
});

test('GitHub entry renders in real onboarding and settings; callback failures return to the relevant account screen',{timeout:90000},async t=>{
 const server=await startWebServer({port:0,knowledgeFilesystem:false,localDirectory:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.addScriptToEvaluateOnNewDocument',{source:accountHttpFixture});
 await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.onboarding');await b.click('[data-onboarding-action=next]');await b.waitFor('!!document.querySelector(".onboarding [data-action=github]")');
 await b.screenshot(new URL('../../tmp/github-onboarding-desktop.png',import.meta.url));
 const callback=new URL(server.entryUrl);callback.searchParams.set('ms_account','github');callback.searchParams.set('ms_state','invalid');callback.searchParams.set('code','invalid');
 await b.call('Page.navigate',{url:callback.href});await b.waitFor('!!window.MindStellarExperience?.account&&!MindStellarExperience.account.getState().busy&&MindStellarExperience.account.getState().message.includes("过期")');assert.equal(await b.run('document.querySelector(".onboarding[open]").dataset.step'),'account');assert.equal(await b.run('new URL(location.href).searchParams.has("code")'),false);
 await b.run(`localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}));`);await b.call('Page.navigate',{url:callback.href});await b.waitFor('!!document.querySelector("[data-account-panel] [data-action=github]")&&MindStellarExperience.account.getState().message.includes("过期")');
 assert.equal(await b.run('!!document.querySelector(".onboarding[open]")'),false);assert.equal(await b.run('document.querySelector("[data-account-panel]").getBoundingClientRect().height>0'),true);
 await b.screenshot(new URL('../../tmp/github-account-desktop.png',import.meta.url));
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await b.run(`MindStellarAppearance.update({mode:'dark',fontSize:18})`);await b.screenshot(new URL('../../tmp/github-account-narrow-dark.png',import.meta.url));
 assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth'),true);assert.equal(await b.run('document.querySelector("[data-action=github]").getBoundingClientRect().height>=44'),true);assert.deepEqual(b.exceptions,[]);
});
