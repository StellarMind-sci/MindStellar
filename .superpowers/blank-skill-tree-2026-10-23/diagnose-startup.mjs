import {startChrome} from '../../web/tests/helpers/chrome-browser.mjs';
import {startWebServer} from '../../web/server/main.mjs';
import {pathToFileURL} from 'node:url';
const server=await startWebServer({knowledgeFilesystem:false,port:0,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},provider:{},vault:{load:async()=>null,save:async()=>{},clear:async()=>{}}});
const b=await startChrome();
try {
 await b.call('Network.setBlockedURLs',{urls:['https://*']});
 for(const url of [pathToFileURL(process.cwd()+'/web/知星MindStellar-v1.0.html').href,server.entryUrl]){
  await b.call('Page.addScriptToEvaluateOnNewDocument',{source:`if(!sessionStorage.getItem('seeded')){localStorage.setItem('studyCockpitData_v2',JSON.stringify({sp:58,settings:{defaultPage:'tree',enabledModules:['tree'],visibleTabs:['tree','timetable'],tabOrder:['tree','timetable'],homepageTabs:['tree','timetable'],plugins:{'skill-tree':{status:'installed',enabled:true,visible:true}}}}));sessionStorage.setItem('seeded','1');}`});
  await b.call('Page.navigate',{url});
  await b.waitFor('document.readyState==="complete"');
  await new Promise(r=>setTimeout(r,1400));
  console.log(JSON.stringify(await b.run(`({url:location.href,runtime:!!window.MindStellarExperience,ready:window.MindStellarExperience?.skillTree?.isReady(),error:String(window.MindStellarExperience?.skillTree?.error()?.stack||''),plugin:window.__mindstellarExperienceApi?.getState().settings.plugins['skill-tree'],active:document.querySelector('.page.active')?.id,tree:document.querySelector('#page-tree')?.textContent.slice(0,200),nodes:document.querySelectorAll('[data-skill-node]').length})`)));
  await b.run(`openSettings();selectSettingsSection('plugins')`);
  await b.click('[data-plugin-open="skill-tree"]');
  console.log('AFTER OPEN',JSON.stringify(await b.run(`({ready:MindStellarExperience.skillTree.isReady(),error:String(MindStellarExperience.skillTree.error()?.stack||''),active:document.querySelector('.page.active')?.id,tree:document.querySelector('#page-tree')?.textContent.slice(0,200),nodes:document.querySelectorAll('[data-skill-node]').length})`)));
  console.log(JSON.stringify(b.exceptions));
 }
}finally {await b.close();await server.close();}

