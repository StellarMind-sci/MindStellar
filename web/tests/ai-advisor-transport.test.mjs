import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

test('known provider errors survive native transport without accepting arbitrary detail',async()=>{
  const api=await transport({native:{request:async()=>{const error=new Error('secret-fixture');error.code='provider_credentials_rejected';throw error;}}});
  await assert.rejects(api.testConnection(),e=>e.code==='provider_credentials_rejected'&&/凭据/.test(e.message)&&!e.message.includes('secret-fixture'));
  assert.equal(typeof api.authBegin,'function');
});

async function transport(options) {
  const url = new URL('../modules/ai-advisor-transport.mjs', import.meta.url);
  assert.ok(existsSync(url), 'createAdvisorTransport is not implemented');
  return (await import(url)).createAdvisorTransport(options);
}

test('native bridge receives canonical actions and returns tool calls without execution', async () => {
  const seen = [];
  const api = await transport({ native: { request: async input => {
    seen.push(input); return { text: 'preview', toolCalls: [{ id: 't1', name: 'propose', arguments: { title: 'read' } }] };
  } } });
  assert.equal((await api.chat({ messages: [] })).toolCalls[0].name, 'propose');
  await api.configure({ providerId: 'openai', model: 'm' }, { apiKey: 'fixture-key' });
  assert.deepEqual(seen[1], { action: 'configure', payload: { config: { providerId: 'openai', model: 'm' }, credential: { apiKey: 'fixture-key' } } });
  for (const name of ['status','listModels','testConnection','usage','disconnect','syncBackground','pollBackground','transcribe','uninstall']) assert.equal(typeof api[name], 'function');
});

test('standalone transport reaches selected provider directly and keeps credentials in memory', async () => {
  const seen=[];
  const api=await transport({native:null,fetch:async(url,init)=>{seen.push({url,init});return Response.json({data:[{id:'fixture-model'}]});}});
  await api.configure({providerId:'deepseek',model:'fixture-model'},{apiKey:'fixture-key'});
  assert.equal(seen.length,0);
  assert.equal((await api.listModels()).models[0].id,'fixture-model');
  assert.equal(seen[0].url,'https://api.deepseek.com/models');
  assert.equal(new Headers(seen[0].init.headers).get('authorization'),'Bearer fixture-key');
  assert.equal((await api.status()).connected,false);
  assert.equal(JSON.stringify(await api.status()).includes('fixture-key'),false);
  const fresh=await transport({native:null});assert.equal((await fresh.status()).configured,false);
  await api.disconnect();assert.equal((await api.status()).configured,false);
});

test('transport hides unknown native errors and remote provider response details', async () => {
  const native=await transport({native:{request:async()=>{throw new Error('secret-fixture');}}});
  await assert.rejects(native.status(),error=>error.code==='advisor_failed'&&!error.message.includes('secret-fixture'));
  const api=await transport({native:null,fetch:async()=>Response.json({error:{message:'secret-fixture'}},{status:500})});
  await api.configure({providerId:'deepseek',model:'m'},'fixture-key');
  await assert.rejects(api.testConnection(),error=>error.code==='provider_failed'&&!error.message.includes('secret-fixture'));
});

test('main positional config methods and audio Blob keep canonical bridge payloads', async () => {
  const received = [];
  const api = await transport({ native: { request: async x => { received.push(x); return {}; } } });
  const config = { providerId: 'anthropic', model: 'm' };
  for (const action of ['listModels', 'testConnection', 'usage', 'disconnect']) await api[action](config);
  assert.deepEqual(received.map(x => x.payload), [{config},{config},{config},{config}]);
  const audio = new Blob(['audio'], {type:'audio/wav'});
  await api.transcribe({config,audio});
  assert.equal(received.at(-1).payload.audio, audio);
});

test('late native registration replaces browser transport without a page reload', async () => {
  const before = globalThis.window;
  try {
    globalThis.window = {};
    const api = await transport({ fetch: async () => { throw new Error('browser transport must not be used'); } });
    globalThis.window.__mindstellarAdvisorNative = { request: async ({action}) => ({ nativeAction: action }) };
    assert.deepEqual(await api.status(), {nativeAction:'status'});
  } finally { if (before === undefined) delete globalThis.window; else globalThis.window = before; }
});

test('native cancellation forwards the original signal without introducing undefined payload fields', async t => {
  const received = [];
  const api = await transport({ native: { request: input => {
    received.push(input);
    const signal = input.payload.signal;
    if (!signal) return Promise.resolve({ text: 'uncancelled' });
    return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Cancelled', 'AbortError')), { once: true });
    });
  } } });
  for (const action of ['chat', 'transcribe']) {
    const controller = new AbortController();
    t.after(() => controller.abort());
    const pending = api[action]({ config: { providerId: 'openai' }, signal: controller.signal });
    assert.equal(received.at(-1).payload.signal, controller.signal, 'native must receive the original AbortSignal');
    controller.abort();
    await assert.rejects(pending, { name: 'AbortError' });
  }
  await api.chat({ messages: [], signal: undefined });
  assert.equal(Object.hasOwn(received.at(-1).payload, 'signal'), false);
  const before = received.length;
  const alreadyAborted = new AbortController(); alreadyAborted.abort();
  await assert.rejects(api.chat({ signal: alreadyAborted.signal }), { name: 'AbortError' });
  assert.equal(received.length, before, 'pre-cancelled requests must not reach native');
});
