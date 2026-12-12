import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {startChrome} from './helpers/chrome-browser.mjs';

const web=fileURLToPath(new URL('../',import.meta.url));
for(const [name,root,entry] of [['Web',web,'知星MindStellar-v1.0.html'],['Android WebView assets',process.env.MINDSTELLAR_MOBILE_TEST_ROOT,'index.html']]){
 test(name+' keeps a saved denial and a single UI grant across reloads',{skip:!root,timeout:90000},async t=>{
  const server=createServer(async(req,res)=>{
   try{
    const relative=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\//,'')||entry;
    const file=path.resolve(root,relative);
    if(!file.startsWith(path.resolve(root)+path.sep))throw Error('outside root');
    res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');
    res.end(await readFile(file));
   }catch{res.statusCode=404;res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const b=await startChrome();t.after(()=>b.close());
  await b.call('Network.setBlockedURLs',{urls:['https://*']});
  await b.call('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});
  await b.waitFor('!!window.MindStellarExperience?.plugins');
  await b.run(`(async()=>{await MindStellarExperience.ready;for(const id of ['ai-advisor','knowledge-base'])await MindStellarExperience.plugins.install(id);await __mindstellarExperienceApi.commit(s=>{s.aiAdvisor=MindStellarExperience.advisor.getData();s.aiAdvisor.config.capabilities=['information_read'];s.aiAdvisor.config.permissions.plugins=true;delete s.aiAdvisor.config.libraryPermissionsVersion;});})()`);
  async function reload(){const origin=await b.run('performance.timeOrigin');await b.call('Page.reload');await b.waitFor(`performance.timeOrigin!==${origin}&&!!window.MindStellarExperience?.plugins`);await b.run('MindStellarExperience.ready.then(()=>true)');await b.waitFor('MindStellarExperience.advisor.isInstalled()');}
  await reload();
  assert.deepEqual(await b.run('MindStellarExperience.advisor.getData().config.capabilities'),['information_read']);
  assert.equal(await b.run('MindStellarExperience.advisor.listKnowledgeFiles().then(()=>false,()=>true)'),true);
  await b.run(`__mindstellarExperienceApi.workspace.settings('knowledge')`);
  await b.waitFor('!!document.querySelector(\'[data-module-permissions="knowledge-base"] [data-mp-key="cap:library_list"]\')');
  await b.run(`document.querySelector('[data-module-permissions="knowledge-base"] details').open=true`);
  await b.click('[data-module-permissions="knowledge-base"] [data-mp-key="cap:library_list"]');
  await b.waitFor('MindStellarExperience.advisor.getData().config.capabilities.includes("library_list")');
  assert.deepEqual(await b.run('MindStellarExperience.advisor.getData().config.capabilities'),['information_read','library_list']);
  assert.equal(await b.run('MindStellarExperience.advisor.listKnowledgeFiles().then(()=>true)'),true);
  await reload();
  assert.deepEqual(await b.run('MindStellarExperience.advisor.getData().config.capabilities'),['information_read','library_list']);
  await b.run(`MindStellarExperience.advisor.updateConfig(c=>{c.permissions.plugins=false;})`);
  await reload();
  assert.equal(await b.run('MindStellarExperience.advisor.listKnowledgeFiles().then(()=>false,()=>true)'),true);
 });
}
