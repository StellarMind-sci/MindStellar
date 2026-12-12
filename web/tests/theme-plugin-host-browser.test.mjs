import test from 'node:test';
import assert from 'node:assert/strict';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('theme market installation, preview, disable, uninstall and reinstall retain the saved theme and custom media',{timeout:180000},async t=>{
 const server=await startWebServer({port:0,knowledgeFilesystem:false,localDirectory:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}));"});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.plugins');await b.run('MindStellarExperience.ready.then(()=>true)');
 const card='[data-plugin-id="theme-appearance"]';
 const market=async()=>{await b.run(`__mindstellarExperienceApi.workspace.settings('plugins')`);await b.waitFor(`!!document.querySelector('${card}')`);};
 await market();assert.match(await b.run(`document.querySelector('${card}').textContent`),/官方/);assert.match(await b.run(`document.querySelector('${card}').textContent`),/主题外观/);
 let base=await b.run('JSON.stringify(MindStellarAppearance.get())');
 await b.click(card+' [data-action=install]');try{await b.waitFor(`MindStellarExperience.plugins.hasRuntime('theme-appearance')&&!!document.querySelector('${card} [data-action=open]')`);}catch(error){throw new Error(JSON.stringify({card:await b.run(`document.querySelector('${card}').textContent`),exceptions:b.exceptions,state:await b.run(`JSON.stringify(__mindstellarExperienceApi.getState().settings.plugins)`)}),{cause:error});}
 assert.equal(await b.run(`performance.getEntriesByType('resource').some(r=>r.name.includes('theme-appearance.mindplugin'))`),true);
 await b.click(card+' [data-action=open]');await b.waitFor('!!document.querySelector("[data-te-style=nature]")');
 await b.click('[data-te-style=nature]');await b.fill('[data-appearance-size]','18');base=await b.run('JSON.stringify(MindStellarAppearance.get())');await b.fill('[data-appearance-theme]','extension:lake');
 await b.run(`(()=>{const bytes=Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'),c=>c.charCodeAt(0)),input=document.querySelector('[data-te-file]'),transfer=new DataTransfer();transfer.items.add(new File([bytes],'保存素材.gif',{type:'image/gif'}));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await b.waitFor(`MindStellarExperience.plugins.getRuntime('theme-appearance').current().background.source==='custom'&&!document.querySelector('[data-te-action=save]').disabled`);await b.click('[data-te-action=save]');
 const config=await b.run(`MindStellarExperience.plugins.getRuntime('theme-appearance').get()`);assert.ok(config.background.assetId);assert.equal(config.style,'nature');assert.equal(await b.run('JSON.stringify(MindStellarAppearance.get())'),base);
 await b.click('[data-te-style=soft]');await b.run(`__mindstellarExperienceApi.workspace.settings('plugins')`);assert.equal(await b.run('document.documentElement.dataset.themeStyle'),'nature');
 await market();await b.click(card+' [data-action=toggle]');await b.waitFor(`!MindStellarExperience.plugins.hasRuntime('theme-appearance')`);assert.equal(await b.run('document.querySelector(".te-background")'),null);assert.equal(await b.run('document.documentElement.dataset.themeStyle'),undefined);assert.equal(await b.run('JSON.stringify(MindStellarAppearance.get())'),base);
 await b.waitFor(`document.querySelector('${card} [data-action=toggle]')?.textContent.includes('启用')`);await b.click(card+' [data-action=toggle]');await b.waitFor('!!document.querySelector(".te-background img")');assert.equal(await b.run(`MindStellarExperience.plugins.getRuntime('theme-appearance').get().background.assetId`),config.background.assetId);
 await b.waitFor(`!!document.querySelector('${card} [data-action=uninstall]')`);
 await b.click(card+' [data-action=uninstall]');await b.click('dialog[open] [data-dialog-confirm]');await b.waitFor(`!MindStellarExperience.plugins.hasRuntime('theme-appearance')&&!!document.querySelector('${card} [data-action=install]')`);
 assert.equal(await b.run(`MindStellarExperience.plugins.store.get('theme-appearance').then(Boolean)`),false);assert.equal(await b.run('document.querySelector(".te-background")'),null);
 await b.click(card+' [data-action=install]');await b.waitFor('!!document.querySelector(".te-background img")');assert.deepEqual(await b.run(`MindStellarExperience.plugins.getRuntime('theme-appearance').get()`),config);
 const origin=await b.run('performance.timeOrigin');await b.call('Page.reload');await b.waitFor(`performance.timeOrigin!==${origin}&&!!window.MindStellarExperience?.plugins?.hasRuntime('theme-appearance')`);await b.waitFor('!!document.querySelector(".te-background img")');assert.deepEqual(await b.run(`MindStellarExperience.plugins.getRuntime('theme-appearance').get()`),config);
 assert.equal(await b.run(`performance.getEntriesByType('resource').some(r=>r.name.includes('.mindplugin'))`),false);
 await b.run(`MindStellarExperience.plugins.open('theme-appearance').then(()=>true)`);await b.screenshot(new URL('../../docs/qa/theme-plugin-desktop-1111.png',import.meta.url));
 await b.run(`MindStellarAppearance.update({highContrast:true,fontSize:24})`);await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await b.screenshot(new URL('../../docs/qa/theme-plugin-contrast-narrow-1111.png',import.meta.url));
 assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth'),true);assert.equal(await b.run('getComputedStyle(document.querySelector(".te-background")).display'),'none');assert.deepEqual(b.exceptions,[]);
});
