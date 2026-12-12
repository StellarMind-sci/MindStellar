import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
const webOnly=new Set(['web-account.mjs','web-account-domain.mjs']);
test('every common web module has an explicit Android source, with web accounts excluded',async()=>{
 const names=(await readdir(new URL('../../web/modules/',import.meta.url))).filter(n=>n.endsWith('.mjs')&&!webOnly.has(n));
 const mobile=new Set(await readdir(new URL('../src/modules/',import.meta.url)));
 assert.deepEqual(names.filter(n=>!mobile.has(n)),[],'Review new common modules for Android parity; do not overwrite native adapters.');
 for(const name of webOnly)assert.equal(mobile.has(name),false,'Accounts remain web only.');
});
test('standalone knowledge uses the same tested native export adapters as the main app',async()=>{
 for(const name of ['knowledge-workspace.mjs','knowledge-backup-ui.mjs','mobile-file-export.mjs','timetable-share.mjs']){
  assert.equal(await readFile(new URL('../public/modules/'+name,import.meta.url),'utf8'),await readFile(new URL('../src/modules/'+name,import.meta.url),'utf8'),name);
 }
});
