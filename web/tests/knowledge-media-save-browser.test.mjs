import test from 'node:test';
import assert from 'node:assert/strict';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';
test('workspace save keeps media as stored binary without base64 encoding or blocking the editor',{timeout:60000},async t=>{
 const server=await startWebServer({knowledgeFilesystem:false,port:18810});t.after(()=>server.close());const b=await startChrome();t.after(()=>b.close());
 await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl+'knowledge-base.html'});await b.waitFor('!!window.knowledgeWorkspace');
 await b.run(`(async()=>{await knowledgeWorkspace.acceptMedia(new File(['video fixture'],'lecture.mp4',{type:'video/mp4'}),knowledgeWorkspace.docs[0],'video');window.mediaReads=0;const original=Blob.prototype.arrayBuffer;Blob.prototype.arrayBuffer=function(){if(this.type==='video/mp4'){mediaReads++;throw Error('Workspace save must not expand a video')}return original.call(this)};})()`);
 await b.click('[data-action=save]');await b.run('new Promise(r=>setTimeout(r,500))');
 assert.equal(await b.run('mediaReads'),0);
 await b.waitFor('document.querySelector("#save-state").textContent.includes("已保存")');
 assert.equal(await b.run('knowledgeWorkspace.docs[0].dirty'),false);
 await b.run('window.knowledgeWorkspace=undefined');await b.call('Page.reload');await b.waitFor('!!window.knowledgeWorkspace');
 assert.match(await b.run('knowledgeWorkspace.docs[0].text'),/\{\{media:/);
 assert.ok(await b.run('!!document.querySelector("video")'));assert.deepEqual(b.exceptions,[]);
});
