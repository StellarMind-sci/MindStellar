import test from 'node:test';import assert from 'node:assert/strict';
import {access,readFile,writeFile} from 'node:fs/promises';import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createPackageStage,removePackageStage,includeWebPayload} from '../scripts/package-stage.mjs';
test('desktop payload excludes build-only files and retains runtime resources byte-for-byte',async t=>{
 const root=fileURLToPath(new URL('../../',import.meta.url));const {stage,report}=await createPackageStage(root);t.after(()=>removePackageStage(stage));
 const manifest=JSON.parse(await readFile(stage+'/package.json','utf8'));
 assert.equal(manifest.dependencies?.jose,'6.2.12','installer packaging must retain the declared runtime dependency');
 const browserManifest=JSON.parse(await readFile(stage+'/web/browser-extension/manifest.json','utf8'));
 const browserZip='mindstellar-browser-'+browserManifest.version+'.zip';
 const embedded=await readFile(stage+'/web/downloads/'+browserZip);
 assert.equal(createHash('sha256').update(embedded).digest('hex'),report.browserExtension.sha256);
 assert.deepEqual(embedded,await readFile(root+'/web/downloads/'+browserZip));
 await access(stage+'/web/browser-extension/workspace/index.html');
 await access(stage+'/web/browser-extension/desktop-academic.html');
 await assert.rejects(access(stage+'/web/browser-extension/flow-content.js'));
 assert.ok(report.excluded.some(x=>x.path==='assets/brand/mindstellar-logo.png'));
 assert.ok(report.excluded.some(x=>x.path==='scripts/build-workspace.mjs'));
 for(const relative of ['scripts/knowledge-document-runtime.js','scripts/timetable-export-runtime.js','scripts/learning-workspace-runtime.js','assets/brand/mindstellar-logo-transparent.png','assets/product-services.json','plugins/knowledge-base.mindplugin','server/personal-server.mjs']){
  assert.deepEqual(await readFile(new URL('file:///'+stage.replaceAll('\\','/')+'/web/'+relative)),await readFile(root+'/web/'+relative));
 }
 await assert.rejects(access(stage+'/web/scripts/build-workspace.mjs'));
 await writeFile(root+'/tmp/governance-package-report.json',JSON.stringify(report,null,2));
 t.diagnostic(JSON.stringify(report));
});
test('unknown resources are retained and cleanup rejects non-owned directories',async()=>{
 assert.equal(includeWebPayload('scripts/future-runtime.mjs'),true);assert.equal(includeWebPayload('assets/fonts/OFL-NotoSansSC.txt'),true);
 await assert.rejects(removePackageStage(fileURLToPath(new URL('../',import.meta.url))));
});
