import {startWebServer} from '../server/main.mjs';
import {startChrome} from '../tests/helpers/chrome-browser.mjs';
import {writeFile,stat,mkdir} from 'node:fs/promises';

const phase=process.argv[2]||'current';
if(!/^[a-z0-9-]+$/.test(phase))throw Error('Use a simple report name.');
const server=await startWebServer({port:0,knowledgeFilesystem:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});
let browser;
try{
 browser=await startChrome();
 await browser.call('Network.setBlockedURLs',{urls:['https://*']});
 await browser.call('Page.navigate',{url:server.entryUrl});
 await browser.waitFor('!!window.MindStellarExperience?.navigation');
 const sample=await browser.run(`(()=>{const nav=performance.getEntriesByType('navigation')[0],resources=performance.getEntriesByType('resource').map(r=>({path:new URL(r.name).pathname,size:r.decodedBodySize,duration:r.duration}));return {readyMs:performance.now(),domContentLoadedMs:nav.domContentLoadedEventEnd,resources,resourceBytes:resources.reduce((n,r)=>n+r.size,0),plugins:__mindstellarExperienceApi.getState().settings.plugins};})()`);
 sample.bundleBytes=(await stat(new URL('./learning-workspace-runtime.js',import.meta.url))).size;
 sample.exceptions=browser.exceptions;
 await mkdir(new URL('../../tmp/',import.meta.url),{recursive:true});
 await writeFile(new URL(`../../tmp/startup-${phase}.json`,import.meta.url),JSON.stringify(sample,null,2));
 console.log(JSON.stringify(sample,null,2));
}finally{try{await browser?.close();}finally{await server.close();}}
