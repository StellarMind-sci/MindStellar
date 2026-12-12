import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {landscapeLight} from '../modules/theme-nature-environment.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startOnboardingSourceServer} from './helpers/onboarding-source-server.mjs';

const output=fileURLToPath(new URL('../../docs/qa/nature-woodland-20261125/',import.meta.url));
test('the meadow follows local civil time, including both sides of midnight',()=>{
  for(const [hour,from,to] of [[0,'night','night'],[5,'night','dawn'],[6,'dawn','dawn'],[12,'day','day'],[18,'sunset','sunset'],[23,'night','night']]){
    const light=landscapeLight(new Date(2026,10,25,hour,15));
    assert.equal(light.from,from);assert.equal(light.to,to);
    assert.ok(light.mix>=0&&light.mix<=1);
  }
});

test('installed nature follows the real timer across pause, page return and reload',{timeout:120000},async t=>{
  await mkdir(output,{recursive:true});
  const server=await startOnboardingSourceServer();t.after(()=>server.close());
  const b=await startChrome();t.after(()=>b.close());
  await b.call('Network.setBlockedURLs',{urls:['https://*']});
  await b.call('Emulation.setDeviceMetricsOverride',{width:1440,height:960,deviceScaleFactor:1,mobile:false});
  await b.call('Page.addScriptToEvaluateOnNewDocument',{source:`
    localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}));
    window.testOffset=0;const realNow=Date.now.bind(Date);Date.now=()=>realNow()+testOffset;
  `});
  await b.call('Page.navigate',{url:server.entryUrl});
  await b.waitFor('!!window.MindStellarExperience?.plugins&&!!window.MindStellarAppearance');
  await b.run(`(async()=>{await MindStellarExperience.plugins.install('theme-appearance');const theme=MindStellarExperience.plugins.getRuntime('theme-appearance');theme.update({style:'nature'});switchPage('learning-clock')})()`);
  await b.waitFor('!!document.querySelector(".nature-growth")&&!document.querySelector(".te-background").hidden');
  async function localHour(hour){
    const utc=await b.run('new Date().getUTCHours()');
    const offset=((hour-utc+36)%24)-12;
    await b.call('Emulation.setTimezoneOverride',{timezoneId:offset?'Etc/GMT'+(offset>0?'-':'+')+Math.abs(offset):'UTC'});
    await b.run("document.dispatchEvent(new Event('visibilitychange'))");
  }
  const sweep=()=>b.run('parseFloat(document.querySelector(".nature-growth").style.getPropertyValue("--sweep"))');
  await localHour(12);
  await b.click('[data-study-kind=rest]');
  const selectedLabel = () => b.run(`(()=>{const el=document.querySelector('.study-kind-tabs [aria-pressed=true]');return {
    kind:el.dataset.studyKind,paper:getComputedStyle(el,'::before').borderImageSource.includes('data:image/webp'),
    borderDecoration:getComputedStyle(el,'::after').backgroundImage
  }})()`);
  assert.deepEqual(await selectedLabel(),{kind:'rest',paper:true,borderDecoration:'none'});
  await b.click('[data-study-kind=study]');
  assert.deepEqual(await selectedLabel(),{kind:'study',paper:true,borderDecoration:'none'});
  assert.equal(await b.run("getComputedStyle(document.querySelector('[data-study-kind=rest]')).backgroundImage"),'none');
  assert.equal(await b.run("getComputedStyle(document.querySelector('[data-study-kind=rest]'),'::before').borderImageSource"),'none');
  assert.ok(await b.run("!!document.getElementById('nature-cut-deep')&&getComputedStyle(document.querySelector('#pomo-timer')).filter.includes('nature-cut-deep')"));
  for(const title of ['复习线性代数','阅读课程讲义','整理课堂笔记']){
    await b.fill('#task-input',title);await b.click('#page-learning-clock .task-add button');await b.click('#task-edit-modal .btn-primary');
  }
  assert.equal(await sweep(),0);
  await b.click('#pomo-start');
  await b.waitFor('MindStellarExperience.timer.snapshot().running');
  await b.run('window.testOffset+=900000;MindStellarExperience.timer.tick()');
  await b.click('#pomo-pause');
  await b.waitFor('MindStellarExperience.timer.snapshot().status==="paused"');
  const halfway=await sweep();assert.ok(Math.abs(halfway-180)<2);
  const opened=await b.run('Array.from(document.querySelectorAll(".nature-growth i"),i=>Number(i.style.getPropertyValue("--open")))');
  assert.equal(opened.length,28);
  assert.ok(opened.slice(0,14).every(value=>value===1));
  assert.ok(opened.slice(14).every(value=>value===0));
  await b.run('window.testOffset+=60000;MindStellarExperience.timer.tick()');
  assert.equal(await sweep(),halfway);
  await b.run("switchPage('report');switchPage('learning-clock')");
  assert.equal(await b.run("getComputedStyle(document.querySelector('.card.pomodoro')).animationName"),'nature-board-arrive');
  await b.waitFor("!document.querySelector('#toast').classList.contains('show')");
  await b.screenshot(output+'clock-day-halfway.png');
  await localHour(22);await b.screenshot(output+'clock-night-halfway.png');
  await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  await localHour(18);await b.screenshot(output+'clock-sunset-390.png');
  assert.ok(await b.run('document.documentElement.scrollWidth<=innerWidth'));
  await b.run('MindStellarExperience.timer.flush()');await b.call('Page.reload');
  await b.waitFor('!!document.querySelector(".nature-growth")&&window.MindStellarExperience?.timer?.snapshot()?.status==="paused"');
  assert.equal(await sweep(),halfway);
  await b.click('#pomo-start');await b.waitFor('MindStellarExperience.timer.snapshot().running');
  await b.run('window.testOffset+=150000;MindStellarExperience.timer.tick()');assert.ok(await sweep()>halfway+28);
  await b.run('MindStellarAppearance.update({highContrast:true})');
  assert.equal(await b.run('document.querySelector(".nature-growth")===null'),true);
  assert.equal(await b.run('document.getElementById("nature-cut-deep")'),null);
  await b.run('MindStellarAppearance.update({highContrast:false,motion:false})');
  assert.equal(await b.run('document.querySelectorAll(".nature-growth").length'),1);
  assert.equal(await b.run("getComputedStyle(document.querySelector('.card.pomodoro')).animationName"),'none');
  await b.run('MindStellarExperience.plugins.setEnabled("theme-appearance",false)');
  await b.waitFor('!document.querySelector(".nature-growth")&&!document.querySelector(".te-background")');
  assert.ok(await b.run('MindStellarExperience.timer.snapshot().running'));
});
