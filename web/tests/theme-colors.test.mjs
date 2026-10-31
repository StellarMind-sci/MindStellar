import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {advisorWindowStyles} from '../modules/ai-advisor-window-styles.mjs';

const luminance=color=>color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
async function advisorTheme(t){
 const b=await startChrome();t.after(()=>b.close());
 const html=await readFile(new URL('../知星MindStellar-v1.0.html',import.meta.url),'utf8');
 const css=[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]).join('\n');
 await b.call('Page.setDocumentContent',{frameId:(await b.call('Page.getFrameTree')).frameTree.frame.id,html:`<html data-appearance-scheme="light"><head><style>${css}\n${advisorWindowStyles}</style></head><body><div data-ai-advisor-root><div id="ai-advisor-window"><div class="ai-advisor-message" data-message-role="assistant"><span class="ai-advisor-role">顾问</span><p>回复正文</p></div><div class="ai-advisor-message" data-message-role="user"><span class="ai-advisor-role">用户</span><p>问题正文</p></div><div id="ai-advisor-status">状态</div></div></div><div id="settings-host"></div></body></html>`});
 const result=await build({stdin:{contents:`import {initializeAdvisorSettings} from './ai-advisor-settings.mjs';initializeAdvisorSettings({getData:()=>({config:{provider:'deepseek',model:'deepseek-chat',style:'supportive',voice:{},autonomy:{}},jobs:[{id:'job',title:'任务',status:'paused',schedule:{type:'daily',time:'18:00'},prompt:'任务说明'}]}),getTools:()=>[]}).render(document.querySelector('#settings-host'));`,resolveDir:fileURLToPath(new URL('../modules/',import.meta.url))},bundle:true,write:false,format:'iife',platform:'browser'});
 await b.run(result.outputFiles[0].text);
 await b.run(await readFile(new URL('../scripts/soft-ui-runtime.js',import.meta.url),'utf8'));return b;
}
test('manual light advisor surfaces keep readable text under either OS scheme',async t=>{
 const b=await advisorTheme(t);
 for(const theme of ['dark','light']){
  await b.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:theme}]});
  const samples=await b.run(`(()=>{const selectors=['.ai-advisor-message p','.ai-advisor-role','#ai-advisor-status','.advisor-settings h2','.advisor-settings label','.advisor-settings p','.advisor-settings input','.advisor-settings textarea','.advisor-settings select','.advisor-settings .as-job small','.advisor-settings .as-dirty','.advisor-settings .as-tabs button'];return selectors.flatMap(selector=>[...document.querySelectorAll(selector)].map(el=>{let node=el,bg;do{bg=getComputedStyle(node).backgroundColor;node=node.parentElement;}while(bg==='rgba(0, 0, 0, 0)'&&node);return {selector,fg:getComputedStyle(el).color,bg};}));})()`);
  for(const s of samples)assert.ok(contrast(s.fg,s.bg)>=4.5,theme+' contrast '+JSON.stringify(s));
  assert.equal(await b.run('getComputedStyle(document.documentElement).getPropertyValue("--accent").trim().toUpperCase()'),'#53B559');
 }
});
test('formal embedded settings apply button keeps accessible bounds and contrast despite global radius rules',async t=>{
 const b=await advisorTheme(t);
 for(const width of [907,390]){
  await b.call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:false});
  for(const theme of ['dark','light']){
   await b.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:theme}]});
   const shape=await b.run(`(()=>{
    const button=document.querySelector('[data-as-action=apply]'),bar=button.closest('.as-apply-bar'),host=button.closest('.advisor-settings'),icon=button.querySelector('svg');
    button.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    const s=getComputedStyle(button),r=button.getBoundingClientRect(),barRect=bar.getBoundingClientRect(),hostRect=host.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    const contains=outer=>r.left>=outer.left&&r.right<=outer.right&&r.top>=outer.top&&r.bottom<=outer.bottom;
    return {width:r.width,height:r.height,label:button.getAttribute('aria-label'),title:button.title,type:button.type,tabIndex:button.tabIndex,icon:!!icon,iconHidden:icon?.getAttribute('aria-hidden'),fg:icon?getComputedStyle(icon).color:s.color,bg:s.backgroundColor,position:s.position,barPosition:getComputedStyle(bar).position,inBar:contains(barRect),inHost:contains(hostRect),inViewport:r.left>=0&&r.right<=document.documentElement.clientWidth&&r.top>=0&&r.bottom<=innerHeight,hit:hit===button||button.contains(hit),radii:[s.borderTopLeftRadius,s.borderTopRightRadius,s.borderBottomLeftRadius,s.borderBottomRightRadius]};
   })()`);
   const context=width+'px '+theme+' '+JSON.stringify(shape);
   assert.equal(shape.width,96,context);assert.equal(shape.height,44,context);
   assert.equal(shape.label,'应用设置',context);assert.equal(shape.title,'应用设置',context);assert.equal(shape.type,'button',context);assert.equal(shape.tabIndex,0,context);
   assert.equal(shape.icon,true,context);assert.equal(shape.iconHidden,'true',context);
   assert.equal(shape.barPosition,'static',context);assert.ok(!['fixed','sticky'].includes(shape.position),context);
   assert.equal(shape.inBar,true,context);assert.equal(shape.inHost,true,context);assert.equal(shape.inViewport,true,context);assert.equal(shape.hit,true,context);
   assert.deepEqual(shape.radii,['12px','12px','12px','12px'],context);assert.ok(contrast(shape.fg,shape.bg)>=4.5,context);
  }
 }
});
test('formal theme renders the chosen green and readable primary buttons',async()=>{
 const browser=await startChrome();
 try{
  const html=await readFile(new URL('../知星MindStellar-v1.0.html',import.meta.url),'utf8');
  const css=[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]).join('\n');
  const soft=await readFile(new URL('../scripts/soft-ui-runtime.js',import.meta.url),'utf8');
  await browser.call('Page.setDocumentContent',{frameId:(await browser.call('Page.getFrameTree')).frameTree.frame.id,html:'<html data-appearance-scheme="light"><head><style>'+css+'</style></head><body><button class="btn-primary">开始学习</button><div class="progress-fill">进度</div></body></html>'});
  await browser.run(soft);
  for(const theme of ['light','dark']){
   await browser.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:theme}]});
   const result=await browser.run(`(()=>{const s=getComputedStyle(document.querySelector('.btn-primary'));return {bg:s.backgroundColor,fg:s.color,accent:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toUpperCase()}})()`);
   assert.equal(result.accent,'#53B559',theme+' theme accent');
   assert.equal(result.bg,'rgb(83, 181, 89)');
   assert.ok(contrast(result.bg,result.fg)>=4.5,'readable primary button: '+JSON.stringify(result));
  }
 }finally{await browser.close();}
});
