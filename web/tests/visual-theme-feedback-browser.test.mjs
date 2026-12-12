import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {startChrome} from './helpers/chrome-browser.mjs';

test('live theme colors reach profile/report heatmaps and painted offline theme stays readable',{timeout:180000},async t=>{
 const web=fileURLToPath(new URL('../',import.meta.url));
 const html=await readFile(web+'/知星MindStellar-v1.0.html','utf8');
 const shellStyle=html.match(/<style>([\s\S]*?)<\/style>/)[1];
 const learningMarkup=html.match(/<main class="page" id="page-learning-clock">[\s\S]*?<\/main>/)[0];
 const themePackage=JSON.parse(await readFile(web+'/plugins/theme-appearance.mindplugin','utf8'));
 assert.equal(themePackage.manifest.version,'1.4.0');
 const artFiles=Object.fromEntries(Object.entries(themePackage.files).filter(([key])=>key.startsWith('assets/illustrations/')));
 assert.equal(Object.keys(artFiles).length,0);
 const entry=`import {initializeAppearanceSettings} from './appearance-settings.mjs';
 import {THEME_PRESETS} from './appearance-model.mjs';
 import {createAccountView} from './account-view.mjs';
 import {initializeReportExperience} from './report-experience.mjs';
 import {learningStyles} from './learning-experience-styles.mjs';
 import {experienceIcon} from './experience-ui.mjs';
 const extra=document.createElement('style');extra.textContent=learningStyles;document.head.append(extra);
 document.querySelectorAll('[data-learning-icon]').forEach(node=>node.innerHTML=experienceIcon(node.dataset.learningIcon));document.querySelector('#voice-toggle').innerHTML=experienceIcon('volume');
 window.base=initializeAppearanceSettings();window.presets=THEME_PRESETS;
 window.learning={sessions:Array.from({length:80},(_,i)=>({mode:'focus30',startAt:new Date(Date.UTC(2026,10,23-i)).toISOString(),durationSec:[5,30,75,150,0][i%5]*60})),tasks:[]};
 const accountState={status:'signed-in',user:{id:'qa-visual',email:'reader@example.test',emailVerified:true,name:'山间读者',identities:[{id:'qa-email',provider:'email',email:'reader@example.test'}]},accounts:[],busy:false};
 const manager={getState:()=>accountState,subscribe:()=>()=>{},cancelFlow(){}};
 window.account=createAccountView({manager,getLearningState:()=>learning,today:()=> '2026-11-24'});account.render(document.querySelector('#profile-host'));
 window.report=initializeReportExperience({getState:()=>learning,today:()=> '2026-11-24'});report.render();
 window.theme=MindStellarPluginModule.activate({}, {package:{files:${JSON.stringify(artFiles)}}});
 window.show=id=>{for(const p of document.querySelectorAll('.page'))p.classList.toggle('active',p.id===id);scrollTo(0,0)};
 window.rgb=value=>{const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.fillStyle=value;x.fillRect(0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3)};
 window.colors=()=>[...document.querySelectorAll('[data-learning-heatmap]')].map(chart=>({cells:[0,1,2,3,4].map(n=>rgb(getComputedStyle(chart.querySelector('.lh-cell[data-level="'+n+'"]')).backgroundColor)),legend:[...chart.querySelectorAll('.lh-legend i')].map(el=>rgb(getComputedStyle(el).backgroundColor))}));
 show('page-learning-clock');`;
 const code=(await build({stdin:{contents:entry,resolveDir:web+'/modules'},bundle:true,write:false,format:'iife',platform:'browser'})).outputFiles[0].text;
 const fixture=`<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${shellStyle}\nbody{margin:0;padding:24px;background:var(--bg);color:var(--text)}.page{display:none!important;max-width:1180px;margin:0 auto}.page.active{display:block!important}#profile-host{max-width:900px;margin:auto}@media(max-width:600px){body{padding:12px}}</style>${learningMarkup}<main class="page" id="page-profile"><div id="profile-host"></div></main><main class="page" id="page-report"><div id="report-render-area"></div></main><script src="theme.js"></script><script src="fixture.js"></script></html>`;
 const server=createServer((req,res)=>{res.setHeader('content-type',req.url==='/'?'text/html;charset=utf-8':'text/javascript');res.end(req.url==='/fixture.js'?code:req.url==='/theme.js'?themePackage.files['entry.js']:fixture);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const b=await startChrome();t.after(()=>b.close());
 await b.call('Network.setBlockedURLs',{urls:['https://*']});
 await b.call('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});await b.waitFor('!!window.theme');
 await b.run('theme.update({style:"illustration",palette:"inherit"})');
 const output=fileURLToPath(new URL('../../tmp/visual-theme-feedback-20261124/',import.meta.url));await mkdir(output,{recursive:true});
 const evidence=[];
 for(const mode of ['light','dark']){
  let previous;
  for(const palette of ['rose','tidal']){
   await b.run(`base.update({mode:'${mode}',theme:presets.find(p=>p.id==='${palette}')})`);
   const actual=await b.run('colors()'),accent=await b.run('rgb(getComputedStyle(document.documentElement).getPropertyValue("--accent"))');
   assert.equal(actual.length,2);assert.deepEqual(actual[0],actual[1],'profile/report use the same theme scale');
   assert.deepEqual(actual[0].cells,actual[0].legend,'legend and cells match all five levels');
   assert.deepEqual(actual[0].cells[4],accent,'strongest activity uses the actual current theme accent');
   assert.equal(new Set(actual[0].cells.map(JSON.stringify)).size,5,'all intensity levels remain distinct');
   if(previous)for(let i=0;i<5;i++)assert.notDeepEqual(actual[0].cells[i],previous[i],'every level changes immediately with the theme');
   previous=actual[0].cells;evidence.push({mode,palette,colors:actual[0]});
  }
  await b.run(`base.update({theme:presets.find(p=>p.id==='rose')})`);
  for(const width of [1280,390]){
   await b.call('Emulation.setDeviceMetricsOverride',{width,height:1050,deviceScaleFactor:1,mobile:false});
   for(const [id,name]of [['page-learning-clock','illustration'],['page-profile','profile-heatmap'],['page-report','report-heatmap']]){
    await b.run(`show('${id}')`);assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth'),true);
    await b.run('for(const chart of document.querySelectorAll(".page.active .lh-scroll"))chart.scrollLeft=chart.scrollWidth');await b.screenshot(output+`${name}-${mode}-${width}.png`);
   }
   await b.run('show("page-learning-clock")');

  }
 }
 await b.run('theme.open()');await b.waitFor('!!document.querySelector(".te-dialog")');
 assert.equal(await b.run('document.querySelector(".te-sample.illustration")===null'),true);
 await b.screenshot(output+'illustration-preview-dark-390.png');
 await b.click('[data-te-style=default]');assert.equal(await b.run('document.documentElement.dataset.themeStyle'),'default');
 await b.click('[data-te-action=cancel]');assert.equal(await b.run('document.documentElement.dataset.themeStyle'),'inherit');await b.click('[data-te-action=close]');
 await b.call('Page.reload');await b.waitFor('!!window.theme');assert.equal(await b.run('theme.get().style'),'inherit');
 await b.run('base.update({highContrast:true})');assert.equal(await b.run('getComputedStyle(document.querySelector(".col-left>.card:first-child"),"::after").content'),'none');
 assert.deepEqual(b.exceptions,[]);await writeFile(output+'results.json',JSON.stringify({checks:['theme cells and legend live in profile/report','five distinct theme intensity levels','rose and tidal light/dark','1280 and 390 layouts','retired artwork omitted','preview cancel and persisted style','high contrast removes decorative artwork'],evidence},null,2));
});
