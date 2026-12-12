import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startWebServer} from '../server/main.mjs';
import {accountHttpFixture} from './helpers/account-http-fixture.mjs';

test('avatar in full application saves chosen crop, restores after reload, centers and keeps editor disabled states',{timeout:90000},async t=>{
 const server=await startWebServer({port:0,knowledgeFilesystem:false,localDirectory:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.addScriptToEvaluateOnNewDocument',{source:accountHttpFixture});
 const load=async()=>{await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.onboarding');await b.waitFor('MindStellarExperience.account.getState().status!=="loading"');};
 await load();await b.click('[data-onboarding-action=exit]');await b.run('__mindstellarExperienceApi.workspace.settings("account")');
 await b.fill('[data-account-panel] [name=email]','a@example.com');await b.click('[data-account-panel] [data-account-action=submit]');await b.waitFor('!!document.querySelector("[data-account-panel] [name=token]")');await b.fill('[data-account-panel] [name=token]','123456');await b.click('[data-account-panel] [data-account-action=submit]');await b.waitFor('!!document.querySelector("[data-action=avatar]")');
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await b.run('MindStellarAppearance.update({fontSize:20,mode:"dark"})');await b.click('[data-action=avatar]');
 assert.equal(await b.run('document.querySelector("[data-crop-pick]").textContent.trim()'),'选择图片');
 await b.run(`(async()=>{const c=document.createElement('canvas');c.width=800;c.height=600;const ctx=c.getContext('2d');ctx.fillStyle='#4277aa';ctx.fillRect(0,0,800,600);ctx.fillStyle='#fff';ctx.fillRect(250,150,300,300);const blob=await new Promise(r=>c.toBlob(r));const dt=new DataTransfer();dt.items.add(new File([blob],'test-avatar.png',{type:'image/png'}));const input=document.querySelector('[data-editor] input[type=file]');input.files=dt.files;input.dispatchEvent(new Event('change'));})()`);
 await b.waitFor('!document.querySelector("[data-crop-save]").disabled');assert.equal(await b.run('document.querySelector("[data-crop-pick]").textContent.trim()'),'更换图片');
 assert.equal(await b.run('document.querySelectorAll("[data-editor] input[type=range]").length'),0);assert.equal(await b.run('document.querySelector("[data-crop-zoom=out]").disabled'),true);
 await b.click('[data-crop-zoom=in]');assert.equal(await b.run('document.querySelector("[data-crop-zoom=out]").disabled'),false);
 await b.screenshot(new URL('../../tmp/avatar-integrated-mobile.png',import.meta.url));await b.click('[data-crop-save]');await b.waitFor('!document.querySelector(".account-dialog")');await b.waitFor('!!document.querySelector("[data-avatar] img")');
 assert.equal(await b.run('MindStellarExperience.account.getState().user.revision'),1);assert.equal(await b.run('accountRequests.filter(x=>x.action==="avatar.save").length'),1);
 await load();await b.run('__mindstellarExperienceApi.workspace.settings("account")');await b.waitFor('!!document.querySelector("[data-avatar] img")');assert.equal(await b.run('document.querySelector("[data-avatar] img").naturalWidth'),512);
 await b.run('document.querySelector("[data-action=avatar]").focus()');await b.click('[data-action=avatar]');await b.click('.account-dialog [data-action=close]');assert.equal(await b.run('document.activeElement.dataset.action'),'avatar');assert.deepEqual(b.exceptions,[]);
});
