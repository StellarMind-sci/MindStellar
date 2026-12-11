import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createPersonalServer} from '../server/personal-server.mjs';
test('shared HTTP directory returns identity and separate evidence, package download is available',async t=>{
 const server=await createPersonalServer({connection:{request:async()=>({})},webRoot:fileURLToPath(new URL('../',import.meta.url))});t.after(()=>server.close());
 const response=await fetch(server.origin+'/api/universities?q='+encodeURIComponent('安徽师范大学'));
 assert.equal(response.status,200);const result=await response.json();
 assert.ok(result.items.some(s=>s.name==='安徽师范大学'&&s.code.length===10));
 assert.equal(result.coverage.identityCount,3196);
 assert.equal((await fetch(server.origin+'/downloads/mindstellar-browser-2.0.3.zip')).headers.get('content-type'),'application/zip');
 assert.equal((await fetch(server.origin+'/downloads/other.zip')).status,404);
});
