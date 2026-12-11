import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startOnboardingSourceServer} from './helpers/onboarding-source-server.mjs';
import {THEME_PRESETS} from '../modules/appearance-model.mjs';
import {THEME_PALETTES} from '../modules/theme-extension-model.mjs';

test('theme onboarding uses real learning-clock previews, fits compact rail and persists selections',{timeout:150000},async t=>{
 const manifest=JSON.parse(await readFile(new URL('../assets/onboarding/learning-clock/manifest.json',import.meta.url),'utf8'));
 assert.equal(manifest.images.length,(THEME_PRESETS.length+THEME_PALETTES.length)*2);
 const server=await startOnboardingSourceServer();t.after(()=>server.close());const b=await startChrome();t.after(()=>b.close());
 await b.call('Network.setBlockedURLs',{urls:['https://*']});
 const load=async()=>{await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.onboarding');await b.run('MindStellarExperience.ready');};
 await load();await b.click('[data-onboarding-step=theme]');
 const imagesReady=()=>b.run(`Promise.all([...document.querySelectorAll('.ob-theme-preview')].map(img=>{img.loading='eager';return img.decode().then(()=>({width:img.naturalWidth,height:img.naturalHeight,src:img.src}))}))`);
 const pictures=await imagesReady();assert.equal(pictures.length,THEME_PRESETS.length);assert.ok(pictures.every(p=>p.width===1440&&p.height===1040));
 assert.equal(await b.run('!!document.querySelector("[data-onboarding-theme=modern] img")'),true);
 assert.equal(await b.run('getComputedStyle(document.querySelector(".ob-theme-preview"),"::before").content'),'none','no schematic color blocks');
 for(const [width,height] of [[1082,686],[910,686],[390,844]]){
  await b.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
  await b.run('Promise.all(document.querySelector(".onboarding").getAnimations().map(a=>a.finished))');await imagesReady();
  const layout=await b.run(`(()=>{const d=document.querySelector('.onboarding'),rail=d.querySelector('.ob-rail').getBoundingClientRect(),box=d.getBoundingClientRect(),main=d.querySelector('.ob-scroll');return {rail:rail.width,railHeight:rail.height,width:box.width,height:box.height,x:box.x,y:box.y,overflow:main.scrollWidth>main.clientWidth+1,viewportWidth:innerWidth,viewportHeight:innerHeight}})()`);
  assert.equal(layout.overflow,false,JSON.stringify(layout));assert.ok(layout.x>=0&&layout.y>=0&&layout.x+layout.width<=width+1&&layout.y+layout.height<=height+1);
  if(width>500){assert.ok(layout.rail<=180&&layout.rail/layout.width<.2,JSON.stringify(layout));}else assert.ok(layout.railHeight<140,JSON.stringify(layout));
  assert.equal(await b.run('(()=>{const name=document.querySelector(".ob-theme-caption").getBoundingClientRect(),footer=document.querySelector(".ob-footer").getBoundingClientRect();return name.bottom<footer.top})()'),true,'first theme name is visible without scrolling');
  await b.screenshot(new URL(`../../tmp/onboarding-theme-${width}x${height}.png`,import.meta.url));
 }
 await b.call('Emulation.setDeviceMetricsOverride',{width:1082,height:686,deviceScaleFactor:1,mobile:false});
 await b.click('[data-onboarding-preview=modern]');await b.waitFor('!!document.querySelector(".ob-theme-detail[open]")');
 assert.equal(await b.run('document.querySelector(".ob-theme-detail img").naturalWidth'),1440);
 await b.screenshot(new URL('../../tmp/onboarding-theme-expanded-1082.png',import.meta.url));
 await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await b.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await b.waitFor('!document.querySelector(".ob-theme-detail")');assert.equal(await b.run('document.activeElement.dataset.onboardingPreview'),'modern');assert.equal(await b.run('document.querySelector(".onboarding").open'),true);
 await b.click('[data-onboarding-theme=sky]');await b.click('.ob-modes [data-mode=dark]');await imagesReady();
 assert.equal(await b.run('MindStellarAppearance.get().theme.id'),'sky');assert.equal(await b.run('document.querySelector("[data-onboarding-theme=sky]").getAttribute("aria-pressed")'),'true');
 assert.ok((await b.run('[...document.querySelectorAll(".ob-theme-preview")].map(x=>x.src)')).every(src=>src.endsWith('-dark.webp')));
 await load();await b.waitFor('document.querySelector(".onboarding")?.dataset.step==="theme"');assert.equal(await b.run('MindStellarAppearance.get().theme.id'),'sky');assert.equal(await b.run('MindStellarAppearance.get().mode'),'dark');
 await b.click('[data-onboarding-step=plugins]');
 await b.run(`window.previewOriginalFetch=fetch;window.fetch=async(...args)=>{if(String(args[0]).includes('theme-appearance.mindplugin'))await new Promise(resolve=>window.previewReleasePackage=resolve);return previewOriginalFetch(...args);};`);
 await b.click('.onboarding [data-plugin="theme-appearance"]');await b.waitFor('!!window.previewReleasePackage');await b.click('[data-onboarding-step=theme]');assert.equal(await b.run('document.querySelectorAll("[data-onboarding-extension]").length'),0);
 await b.run('previewReleasePackage();window.fetch=previewOriginalFetch');await b.waitFor('document.querySelectorAll("[data-onboarding-extension]").length===2');
 assert.equal((await imagesReady()).length,THEME_PRESETS.length+THEME_PALETTES.length);
 await b.click('[data-onboarding-theme="extension:forest"]');await b.waitFor('MindStellarExperience.plugins.getRuntime("theme-appearance").get().palette==="forest"');
 await b.run('document.querySelector(".ob-extension").scrollIntoView({block:"start"})');await b.screenshot(new URL('../../tmp/onboarding-more-colors-1082.png',import.meta.url));
 await b.click('.ob-modes [data-mode=system]');await b.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]});await b.waitFor('document.querySelector("[data-onboarding-theme=modern] img").src.endsWith("-light.webp")');
 await b.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});await b.waitFor('document.querySelector("[data-onboarding-theme=modern] img").src.endsWith("-dark.webp")');
 await load();await b.waitFor('!!MindStellarExperience.plugins.getRuntime("theme-appearance")');assert.equal(await b.run('MindStellarExperience.plugins.getRuntime("theme-appearance").get().palette'),'forest');assert.equal(await b.run('document.querySelector("[data-onboarding-theme=\\"extension:forest\\"]").getAttribute("aria-pressed")'),'true');
 // The exact current appearance is shown by the real page, including combinations
 // and custom themes that cannot be represented by the shipped preset screenshots.
 await b.fill('[data-onboarding-extension=style]','editorial');await b.fill('[data-onboarding-extension=background]','lake');
 const combined=await b.run('JSON.stringify({base:MindStellarAppearance.get(),extension:MindStellarExperience.plugins.getRuntime("theme-appearance").get()})');
 await b.click('[data-onboarding-action=preview-current]');await b.waitFor('!!document.querySelector("[data-onboarding-return]")');
 assert.equal(await b.run('document.querySelector(".onboarding").open'),false);assert.equal(await b.run('document.querySelector(".page.active").id'),'page-learning-clock');assert.equal(await b.run('document.documentElement.dataset.themeStyle'),'editorial');assert.equal(await b.run('MindStellarExperience.timer.snapshot().running'),false);
 await b.screenshot(new URL('../../tmp/onboarding-live-appearance-1082.png',import.meta.url));
 await b.click('[data-onboarding-return]');await b.waitFor('document.querySelector(".onboarding")?.open');
 assert.equal(await b.run('JSON.stringify({base:MindStellarAppearance.get(),extension:MindStellarExperience.plugins.getRuntime("theme-appearance").get()})'),combined);assert.equal(await b.run('document.activeElement.dataset.onboardingAction'),'preview-current');
 const custom={id:'preview-custom',name:'我的自定义配色',light:{background:'#F2F6F3',accent:'#477358'},dark:{background:'#17251B',accent:'#A7CAA0'},font:{kind:'sans'}};
 await b.run(`MindStellarAppearance.update({customThemes:[${JSON.stringify(custom)}]})`);await b.click('[data-onboarding-theme=preview-custom]');
 assert.equal(await b.run('!!document.querySelector("[data-onboarding-theme=preview-custom] img")'),false,'never substitute an unrelated preset screenshot for a custom theme');
 await b.click('[data-onboarding-action=preview-current]');await b.waitFor('!!document.querySelector("[data-onboarding-return]")');
 assert.equal(await b.run('MindStellarAppearance.getApplied().theme.dark.background'),'#17251B');assert.equal(await b.run('MindStellarExperience.onboarding.getState().step'),'theme');
 await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await b.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await b.waitFor('document.querySelector(".onboarding")?.open');assert.equal(await b.run('document.querySelector("[data-onboarding-theme=preview-custom]").getAttribute("aria-pressed")'),'true');
 await b.click('[data-onboarding-theme="extension:forest"]');
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await b.run('MindStellarAppearance.update({fontSize:20})');await imagesReady();
 assert.equal(await b.run('document.querySelector(".ob-scroll").scrollWidth<=document.querySelector(".ob-scroll").clientWidth+1'),true);await b.screenshot(new URL('../../tmp/onboarding-theme-mobile-large-dark.png',import.meta.url));
 await b.click('[data-onboarding-action=next]');await b.waitFor('!document.querySelector(".onboarding")');await b.run('MindStellarExperience.onboarding.open()');await b.click('[data-onboarding-step=theme]');
 assert.equal(await b.run('MindStellarExperience.plugins.getRuntime("theme-appearance").get().palette'),'forest');assert.equal(await b.run('MindStellarAppearance.get().mode'),'system');assert.deepEqual(b.exceptions,[]);
});
