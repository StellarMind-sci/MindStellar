import test from 'node:test';
import assert from 'node:assert/strict';
import { startChrome } from './helpers/chrome-browser.mjs';
const formalURL=new URL('../知星MindStellar-v1.0.html',import.meta.url).href;
const seed={
  settings:{defaultPage:'timetable',homepageTabs:['timetable','learning-clock','report']},
  events:[{id:'keep-event',title:'不能丢失的其他数据'}],
  timetable:{selectedPlanId:'formal-a',currentWeek:2,selectedSemesterId:'legacy-sem',semesters:[{id:'legacy-sem',name:'旧学期'}],courses:[{id:'legacy-course',semesterId:'legacy-sem',courseName:'旧课程',weekday:2,startPeriod:1,endPeriod:2,weeks:[1,2]}],plans:[
    {id:'formal-a',name:'正式验收课表',template:'study',startDate:'2026-09-07',weekCount:8,timeline:[{id:'t1',label:'第1段',startTime:'08:00',endTime:'08:45'},{id:'t2',label:'第2段',startTime:'09:00',endTime:'09:45'}],cards:[
      {id:'main-card',type:'course',title:'原始课程',teacher:'原教师',startTime:'08:00',endTime:'09:45',location:'201',weekdays:[1],weekRule:{mode:'custom',weeks:[1,2,3]},exceptions:[]},
      {id:'future-card',type:'course',title:'隔周课程',teacher:'张老师',startTime:'09:00',endTime:'09:45',weekdays:[3],weekRule:{mode:'custom',weeks:[3,5]},exceptions:[]},
      {id:'ended-card',type:'general',title:'已结束安排',startTime:'10:00',endTime:'11:00',weekdays:[4],weekRule:{mode:'custom',weeks:[1]},exceptions:[]},
      {id:'invalid-card',type:'course',title:'需补时间的旧课程',startTime:'',endTime:'',weekdays:[5],weekRule:{mode:'all'},exceptions:[]}
    ]},
    {id:'formal-b',name:'另一个时间表',startDate:'2026-09-07',weekCount:4,timeline:[{id:'b1',startTime:'08:00',endTime:'08:45'}],cards:[]}
  ]}
};
test('formal file page supports approved layout, edits, persistence and truthful sharing', {timeout:60000}, async()=>{
  const browser=await startChrome();const {run,call,waitFor,click,fill}=browser;
  try {
    await call('Page.addScriptToEvaluateOnNewDocument',{source:'if(!sessionStorage.getItem("formalQaSeeded")){localStorage.setItem("studyCockpitData_v2",'+JSON.stringify(JSON.stringify(seed))+');localStorage.setItem("voiceEnabled","false");sessionStorage.setItem("formalQaSeeded","1");}'});
    await call('Page.navigate',{url:formalURL});
    await waitFor('!!document.querySelector("#page-timetable .timetable-v2")');
    await waitFor('document.querySelector("#page-timetable").textContent.includes("正式验收课表")');
    assert.ok(await run('!!document.querySelector("[data-v2-action=title-manage]")'),'Title must be a management entry');
    assert.equal(await run('document.querySelectorAll(".timetable-v2-toolbar > .timetable-v2-actions > button").length'),3);
    assert.equal(await run('document.querySelectorAll(".timetable-v2-card[data-card-id=ended-card]").length'),0);
    assert.ok(await run('document.querySelector(".timetable-v2-card[data-card-id=future-card]").textContent.includes("非本周")'));
    assert.ok(await run('document.querySelector("#page-timetable").textContent.includes("补全时间")'));
    if(process.env.FORMAL_SCREENSHOTS)await browser.screenshot(new URL('../demos/formal-timetable-desktop.png',import.meta.url));
    await click('[data-v2-action=title-manage]');
    await waitFor('document.querySelector("#timetable-v2-drawer")?.open');
    assert.equal(await run('document.querySelectorAll("#timetable-v2-drawer [data-timetable-settings-section] svg").length'),5);
    assert.ok(await run('!!document.querySelector("#timetable-v2-drawer-title svg")'));
    await click('[data-timetable-settings-section=cards]');
    assert.ok(await run('document.querySelector("#timetable-v2-drawer").textContent.includes("需补时间的旧课程")'));
    assert.ok(await run('(()=>{const b=document.querySelector(".timetable-v2-heading [aria-label=添加时间卡]");const h=b.closest(".timetable-v2-heading");return b.getBoundingClientRect().bottom<=h.getBoundingClientRect().bottom+1;})()'),'Plus belongs to cards section heading');
    if(process.env.FORMAL_SCREENSHOTS)await browser.screenshot(new URL('../demos/formal-timetable-cards.png',import.meta.url));
    await click('.timetable-v2-card-tile[data-card-id=main-card]');
    assert.ok(await run('document.querySelector("#timetable-v2-drawer").textContent.includes("原教师")'));
    await click('[data-v2-action=edit-card]');
    await fill('[name=title]','已保存课程');
    await fill('[name=teacher]','修改后的教师');
    await run('document.querySelector("[data-week=\\"4\\"]").focus()');
    await click('[data-week="4"]');
    assert.equal(await run('document.activeElement.dataset.week'),'4','Week toggle restores keyboard focus');
    assert.equal(await run('document.querySelector("[name=title]").value'),'已保存课程','Week changes must preserve typed fields');
    await click('[data-display-field=teacher]');
    if(process.env.FORMAL_SCREENSHOTS)await browser.screenshot(new URL('../demos/formal-timetable-editor.png',import.meta.url));
    await fill('[name=startTime]','2500');
    await click('[data-v2-action=save-card]');
    assert.ok(await run('document.querySelector("[data-v2-error]").textContent.length>0'));
    assert.equal(await run('JSON.parse(localStorage.getItem("studyCockpitData_v2")).timetable.plans[0].cards[0].title'),'原始课程');
    await fill('[name=startTime]','800');
    await click('[data-v2-action=save-card]');
    await waitFor('!document.querySelector("#timetable-v2-drawer").open');
    assert.ok(await run('document.querySelector(".timetable-v2-card[data-card-id=main-card]").textContent.includes("修改后的教师")'));
    await run('window.__formalQaOutgoingDocument=true');await call('Page.reload');
    await waitFor('!window.__formalQaOutgoingDocument&&document.querySelector(".timetable-v2-card[data-card-id=main-card]")?.textContent.includes("修改后的教师")');
    assert.ok(await run('document.querySelector(".timetable-v2-card[data-card-id=main-card]").textContent.includes("修改后的教师")'),'Display flags persist across reload');
    assert.equal(await run('window.__mindstellarPageBridge.getState().events[0].id'),'keep-event');
    assert.equal(await run('window.__mindstellarPageBridge.getState().timetable.courses[0].id'),'legacy-course');

    await click('[data-v2-action=open-timeline]');
    const rows=await run('document.querySelectorAll("[data-timeline-index]").length');
    await fill('[data-timeline-index="0"] [data-timeline-field=startTime]','810');
    await click('[data-v2-action=timeline-insert]');
    assert.equal(await run('document.querySelectorAll("[data-timeline-index]").length'),rows+1);
    assert.equal(await run('document.querySelectorAll("[data-timeline-index]")[0].querySelector("[data-timeline-field=startTime]").value'),'810');
    await click('[data-timeline-index="1"] [data-v2-action=timeline-delete]');
    await click('[data-v2-action=timeline-save]');
    await waitFor('!document.querySelector("#timetable-v2-drawer").open');
    assert.equal(await run('JSON.parse(localStorage.getItem("studyCockpitData_v2")).timetable.plans[0].timeline[0].startTime'),'08:10');
    await click('[data-v2-action=open-timeline]');
    await fill('[data-timeline-index="0"] [data-timeline-field=startTime]','820');
    await click('[data-v2-action=close-control-surface]');
    await waitFor('!document.querySelector("#timetable-v2-drawer").open');
    assert.equal(await run('window.__mindstellarPageBridge.getState().timetable.plans[0].timeline[0].startTime'),'08:10','Cancel must not save draft');
    await click('[data-v2-action=title-manage]');
    await click('[data-v2-action=select-plan][data-plan-id=formal-b]');
    await click('[data-v2-action=close-control-surface]');
    await waitFor('!document.querySelector("#timetable-v2-drawer").open');
    assert.equal(await run('document.querySelectorAll(".timetable-v2-card").length'),0);
    await click('[data-v2-action=title-manage]');
    await click('[data-v2-action=select-plan][data-plan-id=formal-a]');
    await click('[data-timetable-settings-section=share]');
    assert.deepEqual(await run('Array.from(document.querySelectorAll("[data-share-target]")).map(el=>el.textContent.trim())'),['QQ好友','QQ空间','微信好友','微信朋友圈','另存为']);
    await click('[data-share-target=wechat-moments]');
    await waitFor('document.querySelector("#timetable-share-preview")?.naturalWidth>0');
    const signature=await run('(async()=>Array.from(new Uint8Array(await (await fetch(document.querySelector("#timetable-share-preview").src)).arrayBuffer()).slice(0,8)))()');
    assert.deepEqual(signature,[137,80,78,71,13,10,26,10]);
    assert.ok(await run('document.querySelector("#timetable-v2-drawer").textContent.includes("不能")'),'Share limitations visible');
    await run('Object.defineProperty(navigator,"canShare",{configurable:true,value:()=>false})');
    await click('[data-v2-action=share-system]');
    assert.ok(await run('document.querySelector("[data-share-status]").textContent.includes("不支持")'));
    assert.equal(browser.downloads.length,0,'Unsupported sharing must not silently download');
    if(process.env.FORMAL_SCREENSHOTS)await browser.screenshot(new URL('../demos/formal-timetable-share.png',import.meta.url));
    await click('[data-v2-action=close-control-surface]');
    await waitFor('!document.querySelector("#timetable-v2-drawer").open');
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    assert.equal(await run('document.documentElement.scrollWidth<=window.innerWidth'),true);
    await click('[data-v2-action=open-timeline]');
    assert.equal(await run('document.querySelector("#timetable-v2-drawer").scrollWidth<=document.querySelector("#timetable-v2-drawer").clientWidth'),true);
    if(process.env.FORMAL_SCREENSHOTS)await browser.screenshot(new URL('../demos/formal-timetable-mobile.png',import.meta.url));
    assert.deepEqual(browser.exceptions,[],'No runtime exceptions during real page flows');
  } finally {await browser.close();}
});

test('formal transactions recover from storage failure and legacy imports remain usable', {timeout:60000}, async()=>{
 const browser=await startChrome();const {run,call,waitFor,click,fill}=browser;
 try{
  await call('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.setItem("studyCockpitData_v2",'+JSON.stringify(JSON.stringify(seed))+');localStorage.setItem("voiceEnabled","false");'});
  await call('Page.navigate',{url:formalURL});await waitFor('!!document.querySelector("[data-v2-action=title-manage]")');
  await click('.timetable-v2-card[data-card-id=main-card]');await click('[data-v2-action=edit-card]');
  await fill('[name=title]','存储失败时保留的草稿');
  await run('window.qaOriginalSave=window.__mindstellarPageBridge.save;window.__mindstellarPageBridge.save=()=>{throw new Error("quota exceeded")};');
  await click('[data-v2-action=save-card]');
  assert.ok(await run('document.querySelector("[data-v2-error]").textContent.includes("保存失败")'));
  assert.equal(await run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards[0].title'),'原始课程');
  assert.equal(await run('document.querySelector("[name=title]").value'),'存储失败时保留的草稿');
  await run('window.__mindstellarPageBridge.save=window.qaOriginalSave');
  await click('[data-v2-action=save-card]');await waitFor('!document.querySelector("#timetable-v2-drawer").open');
  await click('[data-v2-action=title-manage]');await click('[data-v2-action=new-plan]');
  await fill('[name=plan-name]','尚未保存');await click('[data-v2-action=cancel-plan]');
  assert.equal(await run('window.__mindstellarPageBridge.getState().timetable.plans.length'),2);
  await click('[data-v2-action=edit-plan][data-plan-id=formal-a]');
  await fill('[name=plan-weekCount]','2');await click('[data-v2-action=save-plan]');
  assert.ok(await run('document.querySelector("[data-v2-error]").textContent.includes("自定义周次")'));
  assert.equal(await run('window.__mindstellarPageBridge.getState().timetable.plans[0].weekCount'),8);
  await click('[data-v2-action=cancel-plan]');
  await click('[data-v2-action=new-plan]');await fill('[name=plan-name]','新增计划');await click('[data-v2-action=save-plan]');
  assert.equal(await run('window.__mindstellarPageBridge.getState().timetable.plans.length'),3);
  await click('[data-v2-action=copy-legacy][data-semester-id=legacy-sem]');
  assert.equal(await run('window.__mindstellarPageBridge.getState().timetable.courses[0].id'),'legacy-course');
  await click('[data-v2-action=close-control-surface]');
  assert.ok(await run('document.querySelector("#page-timetable").textContent.includes("补全时间")'));
  await click('[data-v2-action=open-import-menu]');await click('[data-import-source=html]');
  await fill('#timetable-html-input','<table><tr><th>课程名称</th><th>星期</th><th>节次</th><th>周次</th></tr><tr><td>正式HTML导入课</td><td>周二</td><td>第1-2节</td><td>第1-8周</td></tr></table>');
  await run('parseTimetableHtmlInput()');
  await fill('#import-date','2026-09-07');
  await fill('[data-period-start="0"]','08:00');
  await fill('[data-period-end="1"]','09:45');
  await run('confirmTimetableImport("append")');
  assert.ok(await run('window.__mindstellarPageBridge.getState().timetable.plans.some(p=>p.cards.some(c=>c.title==="正式HTML导入课"))'));
  assert.ok(await run('!document.querySelector("#timetable-import-modal").classList.contains("open")'),'Confirmed import closes preview and directly fills the selected plan');
  await run('window.closeTimetableSettings()');
  await click('[data-v2-action=open-timeline]');await fill('[data-timeline-index="0"] [data-timeline-field=startTime]','820');
  const saved=await run('JSON.stringify(window.__mindstellarPageBridge.getState().timetable)');
  await run('window.closeTimetableSettings()');
  assert.equal(await run('JSON.stringify(window.__mindstellarPageBridge.getState().timetable)'),saved);
  assert.deepEqual(browser.exceptions,[]);
 }finally{await browser.close();}
});
