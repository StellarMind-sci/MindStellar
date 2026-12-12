import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
const url=new URL('../知星MindStellar-v1.0.html',import.meta.url).href;
test('appearance mode, independent color popovers, size, theme copy and rollback persist',{timeout:90000},async()=>{
 const b=await startChrome();
 try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarAppearance&&!!window.MindStellarExperience');
 await b.run('openSettings();selectSettingsSection("appearance")');
 assert.equal(await b.run('document.querySelectorAll("[data-appearance-mode]").length'),3);
 assert.equal(await b.run('document.querySelector(".appearance-status").textContent'),'');
 await b.click('[data-appearance-mode=dark]');assert.equal(await b.run('document.documentElement.dataset.appearanceScheme'),'dark');
 await b.click('[data-appearance-color=background]');
 await b.run('let hex=document.querySelector("[data-color-popover=background] .appearance-hex");hex.value="#243044";hex.dispatchEvent(new Event("change",{bubbles:true}))');
 assert.equal(await b.run('getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()'),'#243044');
 await b.click('[data-color-popover=background] [data-color-close]');
 await b.run('let size=document.querySelector("input[type=number][data-appearance-size]");size.value="30";size.dispatchEvent(new Event("input",{bubbles:true}));size.dispatchEvent(new Event("change",{bubbles:true}))');
 assert.equal(await b.run('window.MindStellarAppearance.get().fontSize'),30);
 await b.click('[data-appearance-copy]');await b.run('document.querySelector(".appearance-name").value="测试主题"');await b.click('[data-theme-confirm]');
 assert.equal(await b.run('window.MindStellarAppearance.get().customThemes[0].name'),'测试主题');
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 assert.ok(await b.run('document.querySelector(".settings-appearance-card").scrollWidth<=document.querySelector(".settings-appearance-card").clientWidth'),JSON.stringify(await b.run('({w:innerWidth,card:document.querySelector(".settings-appearance-card").getBoundingClientRect().toJSON(),overflow:[...document.querySelectorAll(".settings-appearance-card *")].filter(e=>e.getBoundingClientRect().right>document.querySelector(".settings-appearance-card").getBoundingClientRect().right).map(e=>({tag:e.tagName,c:e.className,r:e.getBoundingClientRect().toJSON()}))})')));
 await b.click('[data-appearance-color=accent]');assert.ok(await b.run('(()=>{const r=document.querySelector("[data-color-popover=accent]").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()'),'color popover fits phone width');await b.click('[data-color-popover=accent] [data-color-close]');await b.run('window.__appearanceReload=true');await b.call('Page.reload');await b.waitFor('!window.__appearanceReload&&!!window.MindStellarAppearance');
 assert.equal(await b.run('window.MindStellarAppearance.get().theme.dark.background'),'#243044');assert.equal(await b.run('window.MindStellarAppearance.get().fontSize'),30);
 await b.run('openSettings();selectSettingsSection("appearance")');
 await b.run('window.__originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==="mindstellar.appearance.v1")throw Error("quota");return window.__originalSet.call(this,k,v)}');
 await b.click('[data-appearance-mode=light]');assert.equal(await b.run('document.documentElement.dataset.appearanceScheme'),'dark');assert.match(await b.run('document.querySelector(".appearance-status").textContent'),/无法保存/);
 await b.run('Storage.prototype.setItem=window.__originalSet');await b.click('[data-appearance-reset]');assert.equal(await b.run('window.MindStellarAppearance.get().fontSize'),14);assert.equal(await b.run('document.querySelector(".appearance-status").textContent'),'');
 assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});

