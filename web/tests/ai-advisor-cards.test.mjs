import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';
let browser, server, origin;
before(async()=>{
 server=createServer(async(req,res)=>{if(req.url==='/'){res.end('<!doctype html><meta charset="utf-8"><body>');return;}try{res.setHeader('Content-Type','text/javascript');res.end(await readFile(new URL('../modules/'+req.url.slice(1),import.meta.url)));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;browser=await startChrome();await browser.call('Network.setBlockedURLs',{urls:[]});
});
after(async()=>{await browser?.close();await new Promise(r=>server.close(r));});
async function mount(proposal,schema){await browser.call('Page.navigate',{url:origin});await browser.waitFor('document.readyState==="complete"');await browser.run(`(async()=>{window.cards=await import('/ai-advisor-cards.mjs');window.calls=[];const style=document.createElement('style');style.textContent=cards.advisorCardStyles;document.body.append(style);document.body.append(cards.createAdvisorProposalCard(document,${JSON.stringify(proposal)},{schema:${JSON.stringify(schema)},onApprove:()=>calls.push('approve'),onCancel:()=>calls.push('cancel'),onSave:args=>calls.push(args)}));})()`);}
test('previews show only changed business entity with readable fields and icon actions',async()=>{
 await mount({id:'p',tool:'task_create',status:'pending',args:{title:'复习'},before:{tasks:[{id:'old',title:'无关隐私'}]},after:{tasks:[{id:'old',title:'无关隐私'},{id:'new',title:'复习',priority:'high'}]}});
 const result=await browser.run(`({text:document.body.textContent,icons:document.querySelectorAll('[data-proposal-action] svg').length,types:[...document.querySelectorAll('button')].map(x=>x.type),preview:document.querySelector('[data-proposal-after]').textContent})`);
 assert.match(result.preview,/复习/);assert.match(result.preview,/优先级.*高/);assert.doesNotMatch(result.text,/无关隐私|task_create|"tasks"/);assert.equal(result.icons,3);assert.ok(result.types.every(t=>t==='button'));
 await browser.click('[data-proposal-action=approve]');assert.deepEqual(await browser.run('calls'),['approve']);
});
test('schema editor saves typed nested and array inputs without approving',async()=>{
 await mount({id:'p',tool:'task_update',status:'pending',args:{id:'t',title:'旧',enabled:true,tags:['甲'],schedule:{time:'09:00'}}},{type:'object',properties:{id:{type:'string'},title:{type:'string'},enabled:{type:'boolean'},tags:{type:'array',items:{type:'string'}},schedule:{type:'object',properties:{time:{type:'string'}}}}});
 await browser.click('[data-proposal-action=edit]');await browser.fill('[data-card-field="title"]','新');await browser.fill('[data-card-field="schedule.time"]','10:00');await browser.click('[data-proposal-save]');
 assert.deepEqual(await browser.run('calls'),[{id:'t',title:'新',enabled:true,tags:['甲'],schedule:{time:'10:00'}}]);assert.equal(await browser.run('document.querySelectorAll("textarea").length'),0);
});
test('present_card accepts limited interactive fields and treats model markup as text',async()=>{
 await mount({id:'c',tool:'present_card',status:'pending',args:{title:'下一步',summary:'<img src=x onerror=alert(1)>',items:[{label:'建议',value:'复习'}],fields:[{id:'pace',label:'节奏',type:'choice',options:['慢','快'],value:'慢'},{id:'ready',label:'准备好了',type:'boolean',value:false}]}});
 assert.equal(await browser.run('document.querySelectorAll("img,script,a").length'),0);assert.match(await browser.run('document.body.textContent'),/下一步/);
 await browser.click('[data-proposal-action=edit]');await browser.fill('[data-card-field="fields.0.value"]','快');await browser.click('[data-proposal-save]');assert.equal(await browser.run('calls[0].fields[0].value'),'快');
});
test('processed cards retain result and disable actions',async()=>{
 await mount({id:'done',tool:'present_card',status:'approved',args:{title:'本次结果',summary:'已完成',fields:[]}});assert.match(await browser.run('document.body.textContent'),/已完成/);assert.equal(await browser.run('[...document.querySelectorAll("[data-proposal-action]")].some(x=>!x.disabled)'),false);
});
test('update and delete previews select requested record, never neighboring records',async()=>{
 const before={events:[{id:'a',title:'无关事务'},{id:'b',title:'原事务'}]};
 await mount({id:'p',tool:'event_update',status:'pending',args:{id:'b',title:'新事务'},before,after:{events:[{id:'a',title:'无关事务'},{id:'b',title:'新事务'}]}});
 assert.match(await browser.run('document.querySelector("[data-proposal-after]").textContent'),/新事务/);assert.doesNotMatch(await browser.run('document.body.textContent'),/无关事务/);
 await mount({id:'p',tool:'event_delete',status:'pending',args:{id:'b'},before,after:{events:[{id:'a',title:'无关事务'}]}});assert.match(await browser.run('document.querySelector("[data-proposal-before]").textContent'),/原事务/);assert.doesNotMatch(await browser.run('document.body.textContent'),/无关事务/);
});
test('array additions and checkbox edits survive saving; narrow actions do not overflow',async()=>{
 await mount({id:'p',tool:'task_update',status:'pending',args:{title:'计划',enabled:true,tags:['甲']}},{type:'object',properties:{title:{type:'string'},enabled:{type:'boolean'},tags:{type:'array',items:{type:'string'}}}});
 await browser.run('document.body.style.width="280px"');
 assert.equal(await browser.run('document.querySelector(".ai-advisor-card-actions").scrollWidth <= document.querySelector(".ai-advisor-card-actions").clientWidth'),true);
 await browser.click('[data-proposal-action=edit]');await browser.click('[data-card-field=enabled]');
 await browser.run('[...document.querySelectorAll("button")].find(b=>b.textContent==="添加项目").click()');await browser.fill('[data-card-field="tags.1"]','乙');await browser.click('[data-proposal-save]');assert.deepEqual(await browser.run('calls[0]'),{title:'计划',enabled:false,tags:['甲','乙']});
});
test('invalid number never reaches save callback',async()=>{
 await mount({id:'p',tool:'exercise_create',status:'pending',args:{duration:30}},{type:'object',properties:{duration:{type:'integer',minimum:1,maximum:600}},required:['duration']});
 await browser.click('[data-proposal-action=edit]');await browser.fill('[data-card-field=duration]','-1');await browser.click('[data-proposal-save]');assert.deepEqual(await browser.run('calls'),[]);
});
test('required, maximum and integer step constraints block save',async()=>{
 for(const invalid of ['', '601', '1.5']){
  await mount({id:'p',tool:'exercise_create',status:'pending',args:{duration:30}},{type:'object',properties:{duration:{type:'integer',minimum:1,maximum:600}},required:['duration']});
  await browser.click('[data-proposal-action=edit]');await browser.fill('[data-card-field=duration]',invalid);await browser.click('[data-proposal-save]');assert.deepEqual(await browser.run('calls'),[], 'invalid duration '+invalid);
 }
});
test('real timetable schema preserves absent optional objects until explicitly enabled',async()=>{
 const {getAdvisorTools,createAdvisorDefaults}=await import('../modules/ai-advisor-domain.mjs');const schema=getAdvisorTools(createAdvisorDefaults().config).find(t=>t.function.name==='timetable_update_plan_block');
 await mount({id:'p',tool:'timetable_update_plan_block',status:'pending',args:{planId:'plan',blockId:'block',title:'旧'}},schema);
 await browser.click('[data-proposal-action=edit]');await browser.fill('[data-card-field=title]','新');await browser.click('[data-proposal-save]');assert.deepEqual(await browser.run('calls'),[{planId:'plan',blockId:'block',title:'新'}]);
});
test('real jobs schema allows explicitly enabling optional schedule',async()=>{
 const {getAdvisorTools,createAdvisorDefaults}=await import('../modules/ai-advisor-domain.mjs');const schema=getAdvisorTools(createAdvisorDefaults().config).find(t=>t.function.name==='jobs_update');
 await mount({id:'p',tool:'jobs_update',status:'pending',args:{id:'job',title:'旧'}},schema);await browser.click('[data-proposal-action=edit]');
 await browser.click('[data-card-object-enable=schedule]');await browser.fill('[data-card-field="schedule.type"]','daily');await browser.fill('[data-card-field="schedule.time"]','09:00');await browser.click('[data-proposal-save]');assert.deepEqual(await browser.run('calls[0]'),{id:'job',title:'旧',schedule:{type:'daily',time:'09:00'}});
});

test('rich card values use safe Markdown including summaries, items and business details',async()=>{
 await mount({id:'rich',tool:'present_card',status:'pending',args:{title:'内容',summary:'**摘要**\n\n- 列表',items:[{label:'说明',value:'*重点* [危险](javascript:alert) <img src=x onerror=alert(1)>'}],fields:[]}});
 assert.equal(await browser.run('document.querySelectorAll(".ai-advisor-card strong").length'),1);
 assert.equal(await browser.run('document.querySelectorAll(".ai-advisor-card em").length'),1);
 assert.equal(await browser.run('document.querySelectorAll(".ai-advisor-card img,.ai-advisor-card a,.ai-advisor-card script").length'),0);
 await mount({id:'task',tool:'task_create',status:'pending',args:{title:'学习'},before:{tasks:[]},after:{tasks:[{title:'**数学**',note:'- 练习\n- 复盘'}]}});
 assert.equal(await browser.run('document.querySelectorAll("[data-proposal-after] strong").length'),1);
 assert.equal(await browser.run('document.querySelectorAll("[data-proposal-after] li").length'),3);
});

test('interactive numeric, date, multiline and multichoice fields preserve their value types',async()=>{
 await mount({id:'rich',tool:'present_card',status:'pending',args:{title:'计划',summary:'',fields:[{id:'hours',label:'小时',type:'number',value:2},{id:'day',label:'日期',type:'date',value:'2026-10-12'},{id:'note',label:'备注',type:'textarea',value:'第一行\n第二行'},{id:'subjects',label:'科目',type:'multichoice',options:['数学','英语'],value:['数学']}]}});
 await browser.click('[data-proposal-action=edit]');await browser.fill('[data-card-field="fields.0.value"]','3.5');await browser.fill('[data-card-field="fields.1.value"]','2026-10-13');await browser.fill('[data-card-field="fields.2.value"]','长说明\n下一步');await browser.click('[data-card-field="fields.3.value"][value="英语"]');await browser.click('[data-proposal-save]');
 assert.deepEqual(await browser.run('calls[0].fields.map(f=>f.value)'),[3.5,'2026-10-13','长说明\n下一步',['数学','英语']]);
});

test('inline choices save typed values before confirmation without entering editor',async()=>{
 await mount({id:'inline',tool:'present_card',status:'pending',args:{title:'直接选择',fields:[{id:'pace',label:'节奏',type:'choice',options:['慢','快'],value:'慢'},{id:'hours',label:'小时',type:'number',value:1}]}});
 await browser.fill('[data-card-input=pace]','快');await browser.fill('[data-card-input=hours]','2.5');await browser.click('[data-proposal-action=approve]');await browser.waitFor('calls.length===2');
 assert.equal(await browser.run('calls[0].fields[0].value'),'快');assert.equal(await browser.run('calls[0].fields[1].value'),2.5);assert.equal(await browser.run('calls[1]'),'approve');assert.equal(await browser.run('document.querySelectorAll(".ai-advisor-card-editor").length'),0);
});
