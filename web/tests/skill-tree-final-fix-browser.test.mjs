import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('final fix actual cards, phase history, recovery, locked document opening and reload',{timeout:180000},async t=>{
 const server=await startWebServer({knowledgeFilesystem:false,port:0,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},provider:{},vault:{load:async()=>null,save:async()=>{},clear:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());
 const run=b.run;b.run=expression=>Promise.race([run(expression),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('CDP timed out: '+expression.slice(0,250))),20000);timer.unref();})]);
 await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.skillTree');
 await b.run(`(async()=>{
  window.host=__mindstellarExperienceApi;window.st=MindStellarExperience.skillTree;await st.ready;
  const {createAdvisorDefaults}=await import('./modules/ai-advisor-domain.mjs');
  await host.commit(d=>{for(const id of ['skill-tree','knowledge-base','ai-advisor'])d.settings.plugins[id]={status:'installed',enabled:true};d.sp=100;d.aiAdvisor??=createAdvisorDefaults();});
  window.svc=st.service;
  await svc.dispatch({type:'node.create',data:{id:'history',title:'阶段核验',targetMinutes:600,goal:'第一阶段'}});
  await svc.dispatch({type:'learning.allocate',sourceId:'proof-source',totalMinutes:240,allocations:[{nodeId:'history',minutes:240}]});
  await svc.dispatch({type:'sp.contribute',nodeId:'history',sp:10,operationId:'proof-sp'});
  const old=host.getState().skillTree.nodes.find(n=>n.id==='history').activePhaseId;
  await svc.dispatch({type:'calibration.apply',nodeId:'history',phaseId:old,percent:100,proposalId:'proof-calibration',confirmed:true,expectedRevision:svc.readSnapshot().revision});
  await svc.dispatch({type:'phase.next',nodeId:'history',targetMinutes:120,goal:'当前第二阶段'});
  await svc.dispatch({type:'learning.allocate',sourceId:'second-source',totalMinutes:60,allocations:[{nodeId:'history',minutes:60}]});
  window.phase=host.getState().skillTree.nodes.find(n=>n.id==='history').activePhaseId;
  window.proposals=[];const {proposeAdvisorTool}=await import('./modules/ai-advisor-domain.mjs');
  const {createAdvisorProposalCard}=await import('./modules/ai-advisor-cards.mjs');
  MindStellarExperience.advisor.hydrate();MindStellarExperience.advisor.open();window.cards=document.createElement('div');cards.id='final-fix-cards';document.querySelector('#ai-advisor-proposals').append(cards);
  for(const [name,args] of [['skill_phase_target',{nodeId:'history',targetMinutes:60}],['skill_calibrate',{nodeId:'history',phaseId:phase,percent:100,reason:'作品',source:'明确提交'}]]){
   const p=proposeAdvisorTool(host.getState(),{name,arguments:args});proposals.push(p);cards.append(createAdvisorProposalCard(document,p));
  }
  const kmod=await import('./modules/skill-tree-knowledge.mjs');window.ws=await kmod.getSkillKnowledgeWorkspace();window.k=kmod.createSkillTreeKnowledgeAdapter({source:host,skillTree:st});
  const {initializeSkillTreeUI}=await import('./modules/skill-tree-ui.mjs');window.ui=initializeSkillTreeUI(host,{service:svc,knowledge:k});switchPage('tree');ui.render();ui.openNode('history');
 })()`);
 const before=await b.run('Array.from(cards.querySelectorAll("[data-proposal-before]")).map(x=>x.textContent)');
 await t.test('I2 second phase cards and complete impact',()=>{for(const text of before){assert.match(text,/当前第二阶段/);assert.doesNotMatch(text,/第一阶段/);} });
 await t.test('I2 impact fields',async()=>{const text=await b.run('cards.textContent');for(const label of ['新增奖励','SP剩余额度','新增学习资格','既得资格保留'])assert.ok(text.includes(label),label);});
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.run(`document.documentElement.style.setProperty('--appearance-font-scale','1.5');cards.querySelector('[data-proposal-before]').open=true;cards.querySelector('[data-proposal-after]').scrollIntoView({block:'start'});`);
 await b.screenshot(fileURLToPath(new URL('../test-results/skill-tree-final-fix-approval-styled.png',import.meta.url)));
 await b.run(`Array.from(cards.querySelectorAll('dt')).find(x=>x.textContent==='新增奖励（SP）').scrollIntoView({block:'center'});`);
 await b.screenshot(fileURLToPath(new URL('../test-results/skill-tree-final-fix-approval-consequences.png',import.meta.url)));
 await b.run(`cards.remove();document.querySelector('button[aria-label=关闭窗口]')?.click();Array.from(document.querySelectorAll('.skill-detail details')).filter(x=>x.querySelector('summary')?.textContent==='历史').forEach(x=>{x.open=true;x.querySelectorAll('details').forEach(d=>d.open=true);});`);
 await t.test('I3 all historical investment and milestones',async()=>{const text=await b.run(`Array.from(document.querySelectorAll('.skill-detail details')).find(x=>x.querySelector('summary')?.textContent==='历史').textContent`);for(const expected of ['真实 240','SP 等效 180','校准 180','50%','100%','学习记录'])assert.ok(text.includes(expected),expected);});
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.run(`document.documentElement.style.fontSize='21px';document.querySelector('.skill-detail').style.fontSize='21px';`);
 assert.equal(await b.run('document.querySelector(".skill-detail").getBoundingClientRect().right<=innerWidth+1'),true);
 await b.run(`document.querySelector('[data-phase-history] summary').scrollIntoView({block:'start'});`);
 assert.equal(await b.run(`(()=>{const detail=document.querySelector('.skill-detail');return detail.scrollWidth<=detail.clientWidth+1;})()`),true);
 await b.screenshot(fileURLToPath(new URL('../test-results/skill-tree-final-fix-history-readable.png',import.meta.url)));
 await b.run(`document.querySelector('[data-phase-history] h4').scrollIntoView({block:'center'});`);
 await b.screenshot(fileURLToPath(new URL('../test-results/skill-tree-final-fix-history-rewards.png',import.meta.url)));
 
 await b.run(`(async()=>{await svc.dispatch({type:'node.create',data:{id:'unmet',targetMinutes:60}});await svc.dispatch({type:'node.create',data:{id:'locked',title:'锁定资料',targetMinutes:60,prerequisites:[{nodeId:'unmet'}]}});window.originalAtomic=svc.atomicCommand;svc.atomicCommand=async()=>{throw Error('controlled link failure')};window.failed=k.createAndLink({nodeId:'locked'}).then(()=>false,e=>{window.failureMessage=e.message;window.failedId=e.documentId;return true;});})()`);
 await b.waitFor('!!document.querySelector(".skill-knowledge-dialog")');await b.fill('.skill-knowledge-dialog [aria-label=文件名]','保留资料.md');await b.click('.skill-knowledge-dialog [aria-label=新建]');await b.waitFor('!!window.failureMessage');assert.equal(await b.run('failed'),true);
 assert.match(await b.run('failureMessage'),/选择已有资料/);
 const reload=b.call('Page.reload');await new Promise(r=>setTimeout(r,300));await b.call('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{});await reload;await b.waitFor('!!window.MindStellarExperience?.skillTree');
 await b.run(`(async()=>{window.host=__mindstellarExperienceApi;window.st=MindStellarExperience.skillTree;await st.ready;const m=await import('./modules/skill-tree-knowledge.mjs');window.ws=await m.getSkillKnowledgeWorkspace();window.k=m.createSkillTreeKnowledgeAdapter({source:host,skillTree:st});window.recover=k.selectExisting({nodeId:'locked'});})()`);
 await b.waitFor('!!document.querySelector(".skill-knowledge-dialog")');await b.run(`(()=>{const select=document.querySelector('.skill-knowledge-dialog [aria-label=资料]');select.value=Array.from(select.options).find(o=>o.textContent==='保留资料.md').value;})()`);await b.click('.skill-knowledge-dialog [aria-label=关联]');await b.run('recover');
 assert.equal(await b.run('ws.docs.filter(d=>d.name==="保留资料.md").length'),1);
 assert.equal(await b.run('host.getState().skillTree.phases.filter(p=>p.nodeId==="history").length'),2);
 await b.run(`(async()=>{window.docId=host.getState().skillTree.nodes.find(n=>n.id==='locked').references[0].documentId;const {initializeSkillTreeUI}=await import('./modules/skill-tree-ui.mjs');window.ui=initializeSkillTreeUI(host,{service:st.service,knowledge:k});switchPage('tree');ui.render();ui.openNode('locked');document.querySelector('[data-knowledge-links]').closest('details').open=true;})()`);
 await b.waitFor('!!document.querySelector("[data-knowledge-links] button[title=打开资料]")');
 assert.equal(await b.run('document.querySelector("[data-action=start-learning]").disabled'),true);
 await b.click('[data-knowledge-links] button[title=打开资料]');
 await b.waitFor('ws.state.current===docId && document.querySelector("#page-knowledge-base").classList.contains("active")');
 await b.run(`switchPage('tree');ui.render();ui.openNode('locked');document.querySelector('[data-knowledge-links]').closest('details').open=true;`);
 await b.waitFor('!!document.querySelector("[data-knowledge-links] button[title=打开资料]")');
 await b.run('document.querySelector("[data-knowledge-links] button[title=打开资料]").focus()');await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',text:'\r',windowsVirtualKeyCode:13});await b.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 
 await b.waitFor('ws.state.current===docId && document.querySelector("#page-knowledge-base").classList.contains("active")');
 await b.screenshot(fileURLToPath(new URL('../test-results/skill-tree-final-fix-open.png',import.meta.url)));
 await b.run(`(async()=>{await host.commit(d=>d.settings.plugins['knowledge-base'].enabled=false);switchPage('tree');ui.render();ui.openNode('locked');})()`);
 assert.equal(await b.run('document.querySelector("[data-action=knowledge-select]").disabled'),true);
 assert.equal(await b.run('!!document.querySelector("[data-knowledge-links] button[title=打开资料]")'),false);
});
