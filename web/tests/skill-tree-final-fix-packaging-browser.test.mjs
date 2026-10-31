import JSZip from 'jszip';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';
const root=fileURLToPath(new URL('../../mobile/www',import.meta.url));
test('packaged knowledge dependencies exist; deferred bare parser imports remain explicitly classified',async t=>{
 const seen=new Set(),deferredBare=new Set();
 async function visit(path,deferred=false){
  const key=path+deferred;if(seen.has(key))return;seen.add(key);
  const content=await readFile(path,'utf8'),kind=extname(path);
  let links=[];
  if(kind==='.html')links=[...content.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m=>({url:m[1]}));
  if(kind==='.css')links=[...content.matchAll(/url\(['"]?([^)'"\s]+)/g)].map(m=>({url:m[1]}));
  if(kind==='.mjs')links=[
   ...[...content.matchAll(/from\s*(['"])([^'"]+)\1/g)].map(m=>({url:m[2]})),
   ...[...content.matchAll(/import\s*\((['"])([^'"]+)\1/g)].map(m=>({url:m[2],dynamic:true}))
  ];
  for(const {url,dynamic} of links){
   if(/^(data:|https?:|#)/.test(url))continue;
   if(kind==='.mjs'&&!/^[./]/.test(url)){
    assert.ok(deferred||dynamic,'bare dependency must not enter startup graph: '+url);
    assert.ok(['ai-advisor-document-parser.mjs','ai-advisor-file-tools.mjs'].some(name=>path.endsWith(name)),'unexpected deferred bare importer: '+path);
    deferredBare.add(url);continue;
   }
   const target=resolve(dirname(path),url.split('?')[0].split('#')[0]);assert.ok(target.startsWith(root+sep));
   if(['.html','.css','.mjs'].includes(extname(target)))await visit(target,deferred||dynamic);else await readFile(target);
  }
 }
 await visit(resolve(root,'knowledge-base.html'));
 assert.deepEqual([...deferredBare].sort(),['@pdf-lib/fontkit','docx','exceljs','jszip','pdf-lib','pdfjs-dist/build/pdf.mjs','pdfjs-dist/build/pdf.worker.mjs','pptxgenjs'].sort());
 t.diagnostic('All local static/dynamic paths checked. Bare parser: knowledge-extract Node-only path; browser extraction uses tested local bundle; legacy standalone Advisor Office attachment/file generation branches remain unsupported by raw ESM and outside this fix; embedded Advisor uses the host runtime.');
});
test('offline packaged knowledge boots, saves, reloads and opens the same document',{timeout:60000},async t=>{
 const server=createServer(async(req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!path.startsWith(root+sep))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css'})[extname(path)]||'application/octet-stream');res.end(await readFile(path));}catch{res.statusCode=404;res.end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/knowledge-base.html`});await b.waitFor('!!window.knowledgeWorkspace');
 await b.run('knowledgeWorkspace.createNote()');await b.fill('#editor','# 打包资料\n\n离线读取验证');await b.click('[data-action=save]');await b.waitFor('document.querySelector("#save-state").textContent==="已保存到工作区"');
 const id=await b.run('knowledgeWorkspace.state.current');await b.run('window.knowledgeWorkspace=undefined');await b.call('Page.reload');await b.waitFor('!!window.knowledgeWorkspace');await b.run(`knowledgeWorkspace.select(${JSON.stringify(id)})`);assert.equal(await b.run('knowledgeWorkspace.state.current'),id);assert.match(await b.run('document.querySelector("#page").textContent'),/离线读取验证/);
 assert.equal(await b.run('getComputedStyle(document.querySelector("#app")).display'),'grid');
 const zip=new JSZip();zip.file('word/document.xml','<w:document><w:p><w:t>打包文档解析</w:t></w:p></w:document>');const bytes=await zip.generateAsync({type:'base64'});
 const parsed=await b.run(`(async()=>{const {extractKnowledgePages}=await import('./modules/knowledge-extract.mjs');const bytes=Uint8Array.from(atob(${JSON.stringify(bytes)}),c=>c.charCodeAt(0));return extractKnowledgePages({name:'proof.docx',type:'office',file:new File([bytes],'proof.docx')});})()`);assert.match(parsed[0].text,/打包文档解析/);
 await b.screenshot(fileURLToPath(new URL('../test-results/skill-tree-final-fix-packaged-knowledge.png',import.meta.url)));
});
