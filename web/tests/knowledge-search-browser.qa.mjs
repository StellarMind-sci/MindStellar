import test from 'node:test';import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';import {startChrome} from './helpers/chrome-browser.mjs';
test('search content filtering, location and replacement in real browser',{timeout:120000},async()=>{
const root=resolve('web'),server=createServer(async(req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!path.startsWith(root))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css'})[extname(path)]||'application/octet-stream');res.end(await readFile(path));}catch{res.statusCode=404;res.end();}});await new Promise(r=>server.listen(18822,'127.0.0.1',r));let browser;try{browser=await startChrome();
 await browser.call('Network.setBlockedURLs',{urls:['https://*']});await browser.call('Page.navigate',{url:'http://127.0.0.1:18822/knowledge-base.html'});await browser.waitFor('!!window.knowledgeWorkspace');
 await browser.run(`(async()=>{document.querySelector('#knowledge-search-dialog')?.remove();const {initializeKnowledgeSearch}=await import('/modules/knowledge-search.mjs?searchQA=2');window.qaDocs=[{id:'qa',name:'搜索示例.md',text:'target 正文\\n~~~js\\nconst target = 1;\\n~~~\\n![target 图片](target.png)\\n[target 链接](https://target.test)'}];window.qaLocated=[];window.qaReplaced=[];window.qaSearch=initializeKnowledgeSearch({getDocs:()=>qaDocs,getCurrent:()=>qaDocs[0],locate:async(...args)=>qaLocated.push(args),replaceText:async(id,text)=>{qaDocs[0].text=text;qaReplaced.push(text)},canEdit:()=>true,toast:console.log});qaSearch.open();})()`);
 await browser.fill('#knowledge-file-filter','target');assert.equal(await browser.run('document.querySelectorAll("#knowledge-file-results section").length'),1);
 await browser.click('[data-content-type="code"]');assert.equal(await browser.run('document.querySelectorAll(".knowledge-search-hit").length'),1);
 await browser.click('.knowledge-search-hit');assert.equal(await browser.run('qaLocated[0][1]'),await browser.run('qaDocs[0].text.indexOf("target",8)'));
 await browser.fill('#knowledge-replace','changed');await browser.click('#knowledge-replace-one');await browser.waitFor('qaReplaced.length===1');assert.ok(await browser.run('qaDocs[0].text.includes("const changed") && qaDocs[0].text.includes("target 正文")'));
 await browser.click('[data-content-type="all"]');await browser.screenshot('web/tests/search-desktop.png');await browser.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await browser.screenshot('web/tests/search-narrow.png');assert.ok(await browser.run('document.querySelector("#knowledge-search-dialog").getBoundingClientRect().right<=innerWidth'));console.log('PASS search grouping, content filters, original offsets, locate callback, selected replacement and narrow layout');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
});



