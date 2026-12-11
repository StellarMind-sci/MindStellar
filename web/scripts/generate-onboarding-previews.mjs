import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {startChrome} from '../tests/helpers/chrome-browser.mjs';
import {startOnboardingSourceServer} from '../tests/helpers/onboarding-source-server.mjs';
import {THEME_PRESETS} from '../modules/appearance-model.mjs';
import {THEME_PALETTES,normalizeThemeExtension} from '../modules/theme-extension-model.mjs';

const output=new URL('../assets/onboarding/learning-clock/',import.meta.url);
const server=await startOnboardingSourceServer();let b;
try{
 await mkdir(output,{recursive:true});b=await startChrome();
 await b.call('Network.setBlockedURLs',{urls:['https://*']});
 await b.call('Emulation.setDeviceMetricsOverride',{width:1440,height:1040,deviceScaleFactor:1,mobile:false});
 await b.call('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}));"});
 await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.timer');
 await b.run('MindStellarExperience.ready');await b.run('__mindstellarExperienceApi.workspace.navigate("learning-clock")');
 // Privacy checks fail closed: screenshots are produced only from an empty,
 // signed-out workspace in the newly-created disposable browser profile.
 const clean=await b.run('(()=>{const s=__mindstellarExperienceApi.getState();return {user:MindStellarExperience.account.getState().user,tasks:s.tasks.length,sessions:s.sessions.length,running:MindStellarExperience.timer.snapshot().running}})()');
 assert.deepEqual(clean,{user:null,tasks:0,sessions:0,running:false});
 const manifest={version:1,width:1440,height:1040,source:'Actual learning-clock page in an isolated, empty, signed-out browser profile',images:[]};
 const choices=[...THEME_PRESETS.map(theme=>({id:theme.id,name:theme.name,theme,extension:null})),...THEME_PALETTES.map(palette=>({id:'extension-'+palette.id,name:palette.name,theme:THEME_PRESETS[0],extension:normalizeThemeExtension({palette:palette.id,colors:{light:palette.light,dark:palette.dark}})}))];
 for(const item of choices)for(const mode of ['light','dark']){
  await b.run(`MindStellarAppearance.clearExtension();MindStellarAppearance.update(${JSON.stringify({style:'modern',theme:item.theme,mode,motion:false,fontSize:14})});${item.extension?`MindStellarAppearance.setExtension(${JSON.stringify(item.extension)});`:''}`);
  await b.run('document.fonts.ready');await b.run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  assert.equal(await b.run('document.getElementById("page-learning-clock").classList.contains("active")'),true);
  assert.equal(await b.run('document.getElementById("pomo-timer").textContent'),'30:00');
  const {data}=await b.call('Page.captureScreenshot',{format:'webp',quality:90,captureBeyondViewport:false});
  const bytes=Buffer.from(data,'base64'),file=`${item.id}-${mode}.webp`;await writeFile(new URL(file,output),bytes);
  manifest.images.push({id:item.id,name:item.name,mode,file,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 manifest.sourceSha256=createHash('sha256').update(await readFile(new URL('../modules/appearance-styles.mjs',import.meta.url))).digest('hex');
 await writeFile(new URL('manifest.json',output),JSON.stringify(manifest,null,2)+'\n');
 console.log(`Generated ${manifest.images.length} actual learning-clock previews without personal data.`);
}finally{await b?.close();await server.close();}
