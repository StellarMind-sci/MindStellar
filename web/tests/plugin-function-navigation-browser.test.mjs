import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('installed plugins enter Functions, open their workspace, survive disable/reload and disappear after uninstall', {timeout: 90000}, async t => {
  let saved = null;
  const server = await startWebServer({
    port: 0, knowledgeFilesystem: false,
    auth: {status: async () => ({status: 'disconnected', accounts: []}), close: async () => {}},
    vault: {load: async () => saved, save: async value => {saved = structuredClone(value);}},
  });
  t.after(() => server.close());
  const b = await startChrome();
  t.after(() => b.close());
  await b.call('Network.setBlockedURLs', {urls: ['https://*']});
  await b.call('Page.navigate', {url: server.entryUrl});
  await b.waitFor('!!window.MindStellarExperience?.advisor && document.readyState === "complete"');
  const plugins = [['knowledge-base', '知识库'], ['skill-tree', '技能树'], ['ai-advisor', 'AI 顾问']];
  const labels = () => b.run('[...document.querySelectorAll("#settings-function-subnav .settings-function-row > button:first-child")].map(b => b.textContent.trim())');
  const functions = async () => {
    await b.run('openSettings()');
    if (!await b.run('document.querySelector("#settings-function-subnav").classList.contains("open")')) await b.click('[data-settings-section="functions"]');
  };
  const clickFunction = async label => {
    await b.run(`(()=>{const button=[...document.querySelectorAll('#settings-function-subnav .settings-function-row > button:first-child')].find(b=>b.textContent.includes(${JSON.stringify(label)}));if(!button)throw new Error('Missing function entry');button.click();})()`);
  };
  await functions();
  assert.deepEqual(await labels(), ['作息', '事务', '提醒']);
  for (const [id, label] of plugins) {
    await b.click('[data-settings-section="plugins"]');
    await b.click(`[aria-label="安装${label}"]`);
    await b.waitFor(`window.__mindstellarExperienceApi.getState().settings.plugins[${JSON.stringify(id)}].status === 'installed'`);
    await functions();
    assert.ok((await labels()).includes(label), `installing ${label} must immediately add its Functions entry`);
  }
  assert.deepEqual(await labels(), ['作息', '事务', '提醒', '知识库', '技能树', 'AI 顾问']);
  assert.equal(await b.run('document.querySelectorAll("#settings-function-subnav .settings-subnav-pin").length'), 3, 'plugin entries must not offer unsupported homepage pins');
  for (const [id, label] of plugins) {
    await functions();
    await clickFunction(label);
    if (id === 'knowledge-base') await b.waitFor('document.querySelector("#page-knowledge-base").classList.contains("active") && !!document.querySelector("#knowledge-workspace-frame").contentWindow.knowledgeWorkspace');
    if (id === 'skill-tree') await b.waitFor('document.querySelector("#page-tree").classList.contains("active")');
    if (id === 'ai-advisor') {
      await b.waitFor('!document.querySelector("#ai-advisor-window").hidden');
      await b.click('#ai-advisor-window [aria-label="关闭窗口"]');
    }
  }
  await b.run('openSettings();selectSettingsSection("knowledge")');
  await b.click('[data-knowledge-settings] input[type="checkbox"]');
  await functions();
  assert.ok((await labels()).some(label => label.includes('知识库') && label.includes('已停用')));
  await b.run(`(async()=>{await MindStellarExperience.advisor.updateConfig({advisorName:'保留顾问配置'});await window.__mindstellarExperienceApi.commit(draft=>{draft.settings.plugins['ai-advisor'].enabled=false;});MindStellarExperience.advisor.hydrate();renderSettingsWorkspace();})()`);
  const advisorConfig = await b.run('structuredClone(window.__mindstellarExperienceApi.getState().aiAdvisor.config)');
  await b.run('window.__pluginNavigationReload=true');
  await b.call('Page.reload');
  try { await b.waitFor('!window.__pluginNavigationReload && !!window.MindStellarExperience?.advisor && document.readyState === "complete"'); }
  catch(error) { t.diagnostic(JSON.stringify({page:await b.run('({reload:!!window.__pluginNavigationReload,ready:document.readyState,advisor:!!window.MindStellarExperience?.advisor})'),exceptions:b.exceptions})); throw error; }
  await functions();
  assert.equal((await labels()).length, 6);
  assert.equal(await b.run('window.__mindstellarExperienceApi.getState().settings.plugins["knowledge-base"].enabled'), false);
  await clickFunction('知识库');
  await b.waitFor('!!document.querySelector("[data-knowledge-settings]")');
  await b.click('[data-knowledge-settings] input[type="checkbox"]');
  assert.equal(await b.run('window.__mindstellarExperienceApi.getState().settings.plugins["knowledge-base"].enabled'), true);
  await functions();
  await clickFunction('知识库');
  await b.waitFor('document.querySelector("#page-knowledge-base").classList.contains("active")');
  await functions();
  await clickFunction('AI 顾问');
  await b.waitFor(`!!document.querySelector('[aria-label="启用并打开 AI 顾问"]')`);
  await b.run(`window.__saveStorageItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='studyCockpitData_v2')throw new DOMException('Quota exceeded','QuotaExceededError');return window.__saveStorageItem.call(this,key,value);}`);
  await b.click('[aria-label="启用并打开 AI 顾问"]');
  await b.waitFor(`!document.querySelector('[aria-label="启用并打开 AI 顾问"]').disabled`);
  assert.equal(await b.run('window.__mindstellarExperienceApi.getState().settings.plugins["ai-advisor"].enabled'), false, 'failed persistence must keep the advisor disabled');
  assert.deepEqual(await b.run('window.__mindstellarExperienceApi.getState().aiAdvisor.config'), advisorConfig);
  await b.run('Storage.prototype.setItem=window.__saveStorageItem');
  await b.click('[aria-label="启用并打开 AI 顾问"]');
  await b.waitFor('window.__mindstellarExperienceApi.getState().settings.plugins["ai-advisor"].enabled && !document.querySelector("#ai-advisor-window").hidden');
  assert.deepEqual(await b.run('window.__mindstellarExperienceApi.getState().aiAdvisor.config'), advisorConfig, 'reenabling must preserve every advisor setting');
  await b.click('#ai-advisor-window [aria-label="关闭窗口"]');
  await b.run('selectSettingsSection("skills")');
  await b.click('[data-skills-settings] input[type="checkbox"]');
  await functions();
  await clickFunction('技能树');
  await b.waitFor('!!document.querySelector("[data-skills-settings]")');
  assert.equal(await b.run('document.querySelector("[data-skills-settings] input").checked'), false);
  await b.click('[data-skills-settings] input[type="checkbox"]');
  await functions();
  await clickFunction('技能树');
  await b.waitFor('document.querySelector("#page-tree").classList.contains("active")');
  await functions();

  const evidence = new URL('../../docs/qa/plugin-function-navigation-2026-10-23/', import.meta.url);
  await mkdir(evidence, {recursive: true});
  await b.waitFor('!document.querySelector("#toast").classList.contains("show")', 'storage-failure feedback to clear before screenshots');
  const inspectLayout = async () => {
    await b.waitFor(`(()=>{const host=document.querySelector('#settings-function-subnav'),bottom=host.getBoundingClientRect().bottom;return [...host.querySelectorAll('.settings-function-row')].every(row=>row.getBoundingClientRect().bottom<=bottom+1)})()`, 'all six function entries fit inside the expanded list');
    assert.ok(await b.run(`(()=>{const host=document.querySelector('#settings-function-subnav');return host.scrollHeight<=host.clientHeight+1})()`), 'plugin entries must not be clipped');
  };
  await inspectLayout();
  await b.screenshot(new URL('desktop-light.png', evidence));
  await b.run('selectSettingsSection("other")');
  await b.click('.settings-appearance-card summary');
  await b.click('[data-appearance-mode="dark"]');
  await b.run('let size=document.querySelector("input[type=number][data-appearance-size]");size.value="24";size.dispatchEvent(new Event("input",{bubbles:true}));size.dispatchEvent(new Event("change",{bubbles:true}))');
  await functions();
  await inspectLayout();
  await b.screenshot(new URL('desktop-dark-large-text.png', evidence));
  await b.call('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 1, mobile: false});
  await inspectLayout();
  assert.ok(await b.run(`(()=>{const host=document.querySelector('#settings-function-subnav');return [...host.querySelectorAll('button > span:last-child')].every(label=>label.scrollWidth<=label.clientWidth+1)})()`), 'narrow-screen labels must fit without clipping or vertical character wrapping');
  await b.run('document.querySelector("#settings-function-subnav").scrollIntoView({block:"center",inline:"center"})');
  await b.screenshot(new URL('narrow-dark-large-text.png', evidence));
  await b.call('Emulation.setDeviceMetricsOverride', {width: 1280, height: 900, deviceScaleFactor: 1, mobile: false});
  for (const [id, label] of plugins) {
    await b.click('[data-settings-section="plugins"]');
    await b.click(`[aria-label="卸载${label}"]`);
    await b.waitFor(`!!document.querySelector('[data-ai-uninstall="${id}"]')`);
    await b.click('[data-ai-uninstall-action="confirm"]');
    await b.waitFor(`window.__mindstellarExperienceApi.getState().settings.plugins[${JSON.stringify(id)}].status === 'not-installed'`);
    await functions();
    assert.ok(!(await labels()).some(text => text.includes(label)), `uninstalling ${label} must remove its Functions entry`);
  }
  assert.deepEqual(await labels(), ['作息', '事务', '提醒']);
  assert.deepEqual(b.exceptions, []);
});
