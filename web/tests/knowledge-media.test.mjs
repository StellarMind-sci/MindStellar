import test from 'node:test';import assert from 'node:assert/strict';
globalThis.FileReader=class{readAsDataURL(blob){blob.arrayBuffer().then(buffer=>{this.result='data:'+blob.type+';base64,'+Buffer.from(buffer).toString('base64');this.onload?.();},()=>this.onerror?.());}};
const api=await import('../modules/knowledge-media.mjs').catch(()=>({}));
test('portable text carries embedded media bytes instead of workspace-only ids',async()=>{assert.equal(typeof api.portableText,'function');const text=await api.portableText('hello\n{{media:a}}',new Map([['a',{name:'voice.wav',kind:'audio',file:new Blob(['wave'],{type:'audio/wav'})}]]));assert.ok(text.includes('data:audio/wav;base64,d2F2ZQ=='));assert.ok(!text.includes('{{media:'));});
test('missing media blocks export rather than silently dropping it',async()=>{assert.equal(typeof api.portableText,'function');await assert.rejects(()=>api.portableText('{{media:missing}}',new Map()));});
