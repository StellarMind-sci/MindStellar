import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';
import {learningStyles} from '../modules/learning-experience-styles.mjs';
import {advisorWindowStyles} from '../modules/ai-advisor-window-styles.mjs';
import {advisorCardStyles} from '../modules/ai-advisor-cards.mjs';
import {advisorUsageStyles} from '../modules/ai-advisor-usage-view.mjs';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const templates=source=>[...source.matchAll(/(?:const\s+(?:STYLES|styles|css|redesignCss|surfaceCss|layoutCss|preferenceCss)\s*=|style\.textContent\s*=)\s*`([\s\S]*?)`/g)].map(m=>m[1]).join('\n');
test('theme tokens reach real module CSS, manual scheme wins and typography scales once',async t=>{
 const b=await startChrome();t.after(()=>b.close());
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 const html=await read('../知星MindStellar-v1.0.html');
 let css=[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]).join('\n')+learningStyles+advisorWindowStyles+advisorCardStyles+advisorUsageStyles;
 for(const file of ['timetable-styles','health-experience','report-experience','data-management','ai-advisor-settings'])css+='\n'+templates(await read('../modules/'+file+'.mjs'));
 await b.call('Page.setDocumentContent',{frameId:(await b.call('Page.getFrameTree')).frameTree.frame.id,html:`<html><head><style>${css}
:root:not(#a#b#c) *,:root:not(#a#b#c) *::before,:root:not(#a#b#c) *::after{transition:none!important;animation:none!important}</style></head><body><div id="page-learning-clock"><div class="card"><button class="btn-primary" id="clock">开始</button><span class="card-label">学习钟</span><span class="pomo-timer">25:00</span><svg><circle class="countdown-arc"/></svg></div></div><div class="timetable-v3"><div class="tt-planner"><span class="tt-subtitle">课表</span><button class="tt-icon-button">+</button></div></div><div class="health-shell hx-root"><article class="hx-card"><button class="hx-button hx-primary">健康</button><span class="hx-subtle">记录</span></article></div><div class="rx-report"><article class="rx-panel">报告</article></div><div class="msdm"><article class="msdm-card"><span class="msdm-muted">备份</span></article></div><div data-ai-advisor-root><button id="ai-advisor-launcher">AI</button><div id="ai-advisor-window"><p class="ai-advisor-message">消息</p><div class="ai-advisor-card"><h3>建议</h3></div></div></div><div class="advisor-settings"><section><label>模型</label><div class="advisor-usage"><div class="au-card"><strong>123</strong></div><i class="au-input"></i><i class="au-output"></i></div></section></div></body></html>`});
 await b.run(await read('../scripts/soft-ui-runtime.js'));
 await b.run("document.head.insertAdjacentHTML('beforeend','<style>:root:not(#a#b#c) *,:root:not(#a#b#c) *::before,:root:not(#a#b#c) *::after{transition:none!important;animation:none!important}</style>')");
 await b.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]});
 await b.run(`(()=>{const r=document.documentElement;r.dataset.appearanceScheme='dark';Object.entries({'--bg':'#101827','--bg-card':'#182438','--bg-soft':'#202e44','--surface-hover':'#263953','--text':'#e6efff','--text-muted':'#b4c3db','--border':'#405069','--accent':'#78aaff','--accent-ink':'#a6c8ff','--accent-soft':'#243f65','--on-accent':'#081526','--sans':'Georgia, serif','--serif':'Georgia, serif','--appearance-font-family':'Georgia, serif','--appearance-font-scale':'1'}).forEach(([k,v])=>r.style.setProperty(k,v));})()`);
 const sample=()=>b.run(`(()=>{const read=s=>{const c=getComputedStyle(document.querySelector(s));return {color:c.color,bg:c.backgroundColor,size:parseFloat(c.fontSize),font:c.fontFamily}};return Object.fromEntries(['body','#clock','.countdown-arc','.tt-planner','.tt-subtitle','.hx-card','.hx-primary','.hx-subtle','.rx-panel','.msdm-card','.msdm-muted','#ai-advisor-launcher','#ai-advisor-window','.advisor-settings label','.card-label','.ai-advisor-message','.ai-advisor-card h3','.au-card strong'].map(s=>[s,read(s)]));})()`);
 const first=await sample();
 assert.equal(first['#clock'].bg,'rgb(120, 170, 255)');
 for(const s of ['.tt-planner','.hx-card','.rx-panel','.msdm-card','#ai-advisor-window'])assert.equal(first[s].bg,'rgb(24, 36, 56)',s);
 assert.equal(first['.hx-primary'].bg,'rgb(120, 170, 255)');
 assert.equal(first['#ai-advisor-launcher'].bg,'rgb(120, 170, 255)');
 for(const s of ['.tt-subtitle','.hx-subtle','.msdm-muted','.advisor-settings label'])assert.equal(first[s].color,'rgb(180, 195, 219)',s);
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 await b.run(`document.documentElement.style.setProperty('--appearance-font-scale',String(30/14))`);
 const large=await sample();
 for(const s of ['.tt-subtitle','.hx-subtle','.msdm-muted','.advisor-settings label','.card-label']){assert.ok(Math.abs(large[s].size/first[s].size-30/14)<.01,s+' scale');assert.match(large[s].font,/Georgia/,s+' family');}
 assert.equal(await b.run(`getComputedStyle(document.documentElement).colorScheme`),'dark');
 assert.notEqual(await b.run(`getComputedStyle(document.querySelector('.au-input')).backgroundColor`),await b.run(`getComputedStyle(document.querySelector('.au-output')).backgroundColor`),'chart categories remain distinct');
 assert.match(await b.run(`getComputedStyle(document.querySelector('.pomo-timer')).fontFamily`),/mono|Mono|Menlo/,'timer keeps monospace');
 assert.equal(await b.run(`document.documentElement.scrollWidth<=innerWidth`),true,'390px document fits');
});
