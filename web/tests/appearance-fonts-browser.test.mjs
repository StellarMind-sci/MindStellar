import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';
const url=new URL('../知星MindStellar-v1.0.html',import.meta.url).href;
test('offline font presets load Chinese and a local font survives refresh; bad imports preserve settings',{timeout:90000},async()=>{
 const b=await startChrome();
 try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarAppearance&&!!window.MindStellarExperience');await b.run('openSettings();selectSettingsSection("other")');await b.click('.settings-appearance-card summary');
 for(const kind of ['sans','serif']){await b.fill('[data-appearance-font]',kind);assert.ok(await b.run(`document.fonts.load('14px "Noto ${kind==='sans'?'Sans':'Serif'} SC"','知识').then(f=>f.length>0)`));}
 const font=await readFile(new URL('../assets/fonts/ui-serif/noto-serif-sc-latin-400-normal.woff2',import.meta.url));
 await b.run(`(()=>{const bytes=Uint8Array.from(atob('${font.toString('base64')}'),c=>c.charCodeAt(0));const dt=new DataTransfer();dt.items.add(new File([bytes],'test-font.woff2'));const input=document.querySelector('[data-font-file]');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await b.waitFor('window.MindStellarAppearance.get().theme.font.kind==="local"');const id=await b.run('window.MindStellarAppearance.get().theme.font.id');
 await b.run('window.__fontReload=true');await b.call('Page.reload');await b.waitFor('!window.__fontReload&&!!window.MindStellarAppearance');await b.waitFor('getComputedStyle(document.documentElement).getPropertyValue("--appearance-font-family").includes("MindStellarLocal_")');assert.equal(await b.run('window.MindStellarAppearance.get().theme.font.id'),id);
 await b.run('openSettings();selectSettingsSection("other")');await b.click('.settings-appearance-card summary');const saved=await b.run('JSON.stringify(window.MindStellarAppearance.get())');
 await b.run(`(()=>{const dt=new DataTransfer();dt.items.add(new File(['{"format":"mindstellar-theme","version":1,"theme":{"light":{"background":"url(evil)"}}}'],'bad.json'));const input=document.querySelector('[data-theme-file]');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);await b.waitFor('document.querySelector(".appearance-status").textContent.length>0');assert.equal(await b.run('JSON.stringify(window.MindStellarAppearance.get())'),saved);assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});
