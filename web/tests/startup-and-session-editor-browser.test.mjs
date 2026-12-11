import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startOnboardingSourceServer} from './helpers/onboarding-source-server.mjs';

test('cold shell follows the default route and the log editor retains drafts through a failed save', {timeout:120000}, async t => {
  const server=await startOnboardingSourceServer();
  t.after(()=>server.close());
  const browser=await startChrome();
  t.after(()=>browser.close());
  await browser.call('Network.setCacheDisabled',{cacheDisabled:true});
  await browser.call('Page.addScriptToEvaluateOnNewDocument',{source:`
    localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}));
    window.bootFrames=[];
    const observe=()=>{
      if(document.body)bootFrames.push([document.querySelector('#workspace-startup h1')?.textContent||'',document.querySelector('main.active')?.id||'',Boolean(document.querySelector('header.topbar'))]);
      if(!window.MindStellarExperience?.navigation)requestAnimationFrame(observe);
    };
    requestAnimationFrame(observe);
  `});
  for(const [route,title] of [['learning-clock','学习钟'],['report','报告']]){
    await browser.call('Network.setBlockedURLs',{urls:['https://*','*learning-workspace-runtime.js','*timetable-management-runtime.js']});
    await browser.call('Page.navigate',{url:server.entryUrl});
    await browser.waitFor('window.bootFrames?.some(frame=>frame[0])');
    assert.equal(await browser.run('bootFrames.find(frame=>frame[0])[0]'),title);
    assert.equal(await browser.run('bootFrames.some(frame=>frame[2])'),false);
    await browser.call('Network.setBlockedURLs',{urls:['https://*']});
    await browser.call('Page.reload');
    await browser.waitFor('!!window.MindStellarExperience?.navigation');
    assert.equal(await browser.run('document.querySelector("main.active").id'),'page-'+route);
    if(route==='learning-clock')await browser.run("__mindstellarExperienceApi.commit(s=>{s.settings.defaultPage='report'})");
  }
  await browser.run(`(async()=>{
    const api=__mindstellarExperienceApi;
    await api.commit(s=>s.sessions.push({id:'qa-log',mode:'focus30',startAt:new Date().toISOString(),durationSec:1800,log:'原文',focus:3,skillNodes:[]}));
    await api.workspace.navigate('learning-clock');api.refresh();
  })()`);
  const open='[data-edit-log="qa-log"]';
  await browser.click(open);
  await browser.waitFor("document.querySelector('#session-edit-modal:modal')");
  await browser.fill('#edit-session-log','修改后');
  await browser.run(`const service=MindStellarExperience.skillTree;
    const edit=service.editSession;service.editSession=(...args)=>{service.editSession=edit;throw Error('storage unavailable')}`);
  await browser.click('#session-edit-modal .btn-primary');
  await browser.waitFor("document.querySelector('#session-edit-modal [role=alert]').textContent.includes('重试')");
  assert.equal(await browser.run("document.querySelector('#edit-session-log').value"),'修改后');
  assert.equal(await browser.run("__mindstellarExperienceApi.getState().sessions.find(s=>s.id==='qa-log').log"),'原文');
  await browser.click('#session-edit-modal .btn-primary');
  await browser.waitFor("!document.querySelector('#session-edit-modal:modal')");
  await browser.call('Page.reload');
  await browser.waitFor('!!window.MindStellarExperience?.navigation');
  assert.equal(await browser.run("__mindstellarExperienceApi.getState().sessions.find(s=>s.id==='qa-log').log"),'修改后');
  assert.deepEqual(browser.exceptions,[]);
});
