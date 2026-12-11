import test from 'node:test';
import assert from 'node:assert/strict';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('enabled plugins use main sidebar; disable removes entry and reload preserves configuration', {timeout:90000},async t=>{
 let saved=null;const server=await startWebServer({port:0,knowledgeFilesystem:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>saved,save:async value=>{saved=structuredClone(value);}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.navigation');
 const plugins=[['knowledge-base','知识库'],['skill-tree','技能树'],['ai-advisor','AI 顾问']];
 const labels=()=>b.run('[...document.querySelectorAll("#workspace-extension-items [data-nav-page]")].map(b=>b.textContent.trim())');
 const settings=async()=>{await b.run('openSettings();selectSettingsSection("plugins")');await b.waitFor('document.querySelectorAll("[data-plugin-id]").length===MindStellarExperience.plugins.catalog.length');};
 assert.deepEqual(await labels(),['作息','事务','提醒']);
 await settings();assert.equal(await b.run('document.querySelectorAll("[data-settings-section=functions],#settings-function-subnav").length'),0);
 for(const [id]of plugins){await settings();await b.click('[data-action="install"][data-id="'+id+'"]');await b.waitFor('MindStellarExperience.plugins.hasRuntime('+JSON.stringify(id)+') && !!document.querySelector(\'[data-nav-page="'+id+'"]\')');}
 assert.deepEqual(await labels(),['作息','事务','提醒','AI 顾问','知识库','技能树']);
 for(const [id]of plugins){await b.click('[data-nav-page="'+id+'"]');if(id==='knowledge-base'){await b.waitFor('!!document.querySelector("#knowledge-workspace-frame").contentWindow.knowledgeWorkspace');await b.run('document.querySelector("#knowledge-workspace-frame").contentDocument.querySelector("[data-action=home]").click()');}if(id==='skill-tree')await b.waitFor('document.querySelector("#page-tree").classList.contains("active")');if(id==='ai-advisor')await b.waitFor('!!document.querySelector("#page-ai-advisor.active #ai-advisor-window")');}
 await b.run('openSettings();selectSettingsSection("knowledge")');await b.click('[data-knowledge-settings] input[type="checkbox"]');
 await b.waitFor('!document.querySelector("[data-nav-page=knowledge-base]")');
 await b.run('(async()=>{await MindStellarExperience.advisor.updateConfig({advisorName:"保留顾问配置"});await __mindstellarExperienceApi.commit(d=>{d.settings.plugins["ai-advisor"].enabled=false;});MindStellarExperience.advisor.hydrate();window.beforePluginReload=true;})()');
 await b.call('Page.reload');await b.waitFor('!window.beforePluginReload && !!window.MindStellarExperience?.navigation');
 assert.deepEqual(await labels(),['作息','事务','提醒','技能树']);assert.equal(await b.run('__mindstellarExperienceApi.getState().aiAdvisor.config.advisorName'),'保留顾问配置');
 await b.run('openSettings();selectSettingsSection("knowledge")');await b.click('[data-knowledge-settings] input[type="checkbox"]');await b.waitFor('!!document.querySelector("[data-nav-page=knowledge-base]")');
 for(const [id,label]of plugins){await settings();await b.click('[aria-label="卸载'+label+'"]');await b.waitFor('!!document.querySelector(".plugin-market-dialog[open]")');await b.click('[data-dialog-confirm]');await b.waitFor('__mindstellarExperienceApi.getState().settings.plugins['+JSON.stringify(id)+'].status==="not-installed" && !document.querySelector(\'[data-nav-page="'+id+'"]\')');}
 assert.deepEqual(await labels(),['作息','事务','提醒']);assert.deepEqual(b.exceptions,[]);
});
