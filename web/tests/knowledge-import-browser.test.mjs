import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,stat} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createPersonalServer} from '../server/personal-server.mjs';
import {createKnowledgeFilesystem} from '../server/knowledge-filesystem.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('native import choices manage complete folders, copies, links, moves and reload',{timeout:120000},async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'mindstellar-import-ui-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const source=path.join(dir,'外部课程'),root=path.join(dir,'个人知识库');
 await mkdir(path.join(source,'空目录'),{recursive:true});await mkdir(root);
 await writeFile(path.join(source,'课件.md'),'共享原文');
 await writeFile(path.join(source,'source.cpp'),'int main() {}');
 await writeFile(path.join(source,'raw.bin'),Buffer.from([0,255,12,3]));
 const dirs=[root],files=[];
 const fs=createKnowledgeFilesystem({dataDir:path.join(dir,'settings'),chooseDirectory:async()=>dirs.shift(),chooseFiles:async()=>files.shift()||[],openPath:async()=>{},revealPath:async()=>{}});
 const server=await createPersonalServer({port:18825,webRoot:fileURLToPath(new URL('..',import.meta.url)),connection:{request:async()=>({})},knowledgeFilesystem:fs});
 t.after(()=>server.close());const b=await startChrome();t.after(()=>b.close());
 await b.call('Network.setBlockedURLs',{urls:['https://*']});
 await b.call('Page.navigate',{url:server.entryUrl+'knowledge-base.html'});
 await b.waitFor('!!window.knowledgeWorkspace');await b.run('knowledgeWorkspace.ready');
 await b.click('.kft-root-drop');await b.waitFor('document.querySelector(".kft-root-drop").title.includes("个人知识库")');
 async function begin(kind){await b.click('#drop-hint');await b.click('[data-import-kind="'+kind+'"]');await b.waitFor('!!document.querySelector("#knowledge-import-choice[open]")');}
 async function choose(mode){await b.click('[data-import-mode="'+mode+'"]');try{await b.waitFor('!knowledgeWorkspace.nativeFiles.busy');}catch(error){throw Error(error.message+' '+JSON.stringify(await b.run('(async()=>({status:document.querySelector("#knowledge-file-status").textContent,toast:document.querySelector("#toast").textContent,locks:await navigator.locks.query()}))()')));}}
 const find=(name,mount='root')=>`knowledgeWorkspace.docs.find(d=>!d.nativeHidden&&d.name===${JSON.stringify(name)}&&d.nativeLocation?.mountId${mount==='root'?'===':'!=='}"root")`;
 dirs.push(source);await begin('folder');
 assert.equal(await b.run('document.querySelectorAll("[data-import-mode]").length'),2);
 await choose('copy');assert.equal(await readFile(path.join(root,'外部课程','课件.md'),'utf8'),'共享原文');
 assert.ok((await stat(path.join(root,'外部课程','空目录'))).isDirectory());
 assert.deepEqual(await readFile(path.join(root,'外部课程','raw.bin')),Buffer.from([0,255,12,3]));
 await writeFile(path.join(source,'课件.md'),'外部独立版本');await b.run('knowledgeWorkspace.checkSources()');
 assert.equal(await b.run(find('课件.md')+'.text'),'共享原文');
 dirs.push(source);await begin('folder');await choose('link');
 await b.waitFor(find('课件.md','linked')+'?.text==="外部独立版本"');
 await b.run(`knowledgeWorkspace.select(${find('课件.md','linked')}.id)`);
 await b.click('[data-action=edit]');await b.fill('#editor','共管编辑');await b.click('[data-action=save]');
 await b.waitFor('!knowledgeWorkspace.docs.find(d=>d.id===knowledgeWorkspace.state.current).dirty');
 assert.equal(await readFile(path.join(source,'课件.md'),'utf8'),'共管编辑');
 await writeFile(path.join(source,'课件.md'),'外部再次编辑');await b.run('knowledgeWorkspace.checkSources()');
 assert.equal(await b.run(find('课件.md','linked')+'.text'),'外部再次编辑');
 // The actual tree move callback must ask before changing either location.
 await b.run(`void(window.treeMove=knowledgeWorkspace.fileTree.move([${find('课件.md','linked')}.id],null))`);
 await b.waitFor('!!document.querySelector("#knowledge-import-choice[open]")');
 assert.equal(await b.run('document.querySelectorAll("[data-import-mode]").length'),3);
 await b.click('[aria-label="取消导入"]');await b.run('window.treeMove');
 assert.equal(await readFile(path.join(source,'课件.md'),'utf8'),'外部再次编辑');
 await b.run(`void(window.treeMove=knowledgeWorkspace.fileTree.move([${find('课件.md','linked')}.id],null))`);
 await b.waitFor('!!document.querySelector("#knowledge-import-choice[open]")');
 await b.click('[data-import-mode=copy]');await b.run('window.treeMove');await b.waitFor('knowledgeWorkspace.docs.some(d=>d.nativeLocation?.mountId==="root"&&d.nativePath==="课件.md")');
 assert.equal(await readFile(path.join(root,'课件.md'),'utf8'),'外部再次编辑');
 assert.equal(await readFile(path.join(source,'课件.md'),'utf8'),'外部再次编辑');
 await b.run(`void(window.treeMove=knowledgeWorkspace.fileTree.move([${find('source.cpp','linked')}.id],null))`);
 await b.waitFor('!!document.querySelector("#knowledge-import-choice[open]")');
 await b.click('[data-import-mode=move]');await b.run('window.treeMove');
 await b.waitFor('knowledgeWorkspace.docs.some(d=>d.nativeLocation?.mountId==="root"&&d.nativePath==="source.cpp")');
 await assert.rejects(stat(path.join(source,'source.cpp')),{code:'ENOENT'});
 assert.equal(await readFile(path.join(root,'source.cpp'),'utf8'),'int main() {}');
 const moveFile=path.join(dir,'移入.md');await writeFile(moveFile,'移动原文');
 files.push([moveFile]);await begin('file');await choose('move');
 await assert.rejects(stat(moveFile),{code:'ENOENT'});assert.equal(await readFile(path.join(root,'移入.md'),'utf8'),'移动原文');
 const parent=path.join(dir,'另一课程');await mkdir(parent);await writeFile(path.join(parent,'选中文件.md'),'选中');await writeFile(path.join(parent,'同级.md'),'同级');
 files.push([path.join(parent,'选中文件.md')]);await begin('file');await choose('link-parent');
 assert.equal(await b.run(find('同级.md','linked')+'.text'),'同级');
 // Rename and delete in a linked directory affect the original; unlink preserves it.
 await b.run(`knowledgeWorkspace.nativeFiles.rename(${find('同级.md','linked')}.id,"已改名.md")`);
 assert.equal(await readFile(path.join(parent,'已改名.md'),'utf8'),'同级');
 await b.run(`knowledgeWorkspace.nativeFiles.remove([${find('已改名.md','linked')}.id])`);
 await assert.rejects(stat(path.join(parent,'已改名.md')),{code:'ENOENT'});
 await b.run('knowledgeWorkspace.nativeFiles.remove([knowledgeWorkspace.nativeFiles.folders.find(f=>f.linked&&f.name==="另一课程").id])');
 assert.equal(await readFile(path.join(parent,'选中文件.md'),'utf8'),'选中');
 // Reload reads the same canonical locations; no duplicate records are created.
 const before=await b.run('knowledgeWorkspace.docs.filter(d=>!d.nativeHidden&&!d.welcome).map(d=>d.id).sort()');
 await b.call('Page.reload');await b.waitFor('!!window.knowledgeWorkspace');await b.run('knowledgeWorkspace.ready');
 assert.deepEqual(await b.run('knowledgeWorkspace.docs.filter(d=>!d.nativeHidden&&!d.welcome).map(d=>d.id).sort()'),before);
 // Inspect the import dialog at desktop and narrow/dark/large-font sizes.
 dirs.push(source);await begin('folder');
 const shots=fileURLToPath(new URL('../test-results/',import.meta.url));await mkdir(shots,{recursive:true});
 await b.screenshot(path.join(shots,'knowledge-import-desktop.png'));
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.run('localStorage.setItem("mindstellar.appearance.v1",JSON.stringify({mode:"dark",fontSize:20}));window.dispatchEvent(new StorageEvent("storage",{key:"mindstellar.appearance.v1"}))');
 await b.screenshot(path.join(shots,'knowledge-import-narrow-dark.png'));
 assert.equal(await b.run('(()=>{const r=document.querySelector("#knowledge-import-choice").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()'),true);
 await b.click('[aria-label="取消导入"]');
 assert.deepEqual(b.exceptions,[]);
});
