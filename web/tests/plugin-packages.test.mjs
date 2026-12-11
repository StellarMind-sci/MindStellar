import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePluginPackage, validatePluginPackage, sha256Text, downloadPluginPackage, createPluginPackageStore} from '../modules/plugin-packages.mjs';
import {filterPluginCatalog} from '../modules/plugin-marketplace.mjs';

function sandbox() { return {manifest: {schemaVersion: 1, id: 'study-cards', name: '学习卡片', version: '1.0.0', description: '随时复习', tags: ['学习'], kind: 'sandbox', entry: 'index.html'}, files: {'index.html': '<!doctype html><html><body>学习卡片</body></html>'}}; }
function official() { const value = sandbox(); Object.assign(value.manifest, {id: 'ai-advisor', kind: 'official', entry: 'entry.js', tags: ['官方', 'AI']}); value.files = {'entry.js': 'globalThis.MindStellarPluginModule={activate(){}}'}; return value; }

test('sandbox packages preserve source and metadata; trusted catalog alone allows official packages', () => {
  const value = sandbox();
  assert.deepEqual(parsePluginPackage(JSON.stringify(value)), value);
  assert.throws(() => parsePluginPackage(JSON.stringify(official())), /官方插件/);
  assert.deepEqual(parsePluginPackage(JSON.stringify(official()), {allowOfficial: true, expectedId: 'ai-advisor'}), official());
  assert.throws(() => validatePluginPackage(official(), {allowOfficial: true, expectedId: 'knowledge-base'}), /不一致/);
  const original = JSON.stringify(official());
  assert.equal(JSON.stringify(parsePluginPackage(original, {allowOfficial: true})), original, 'canonical package order supports verification on reopen');
});

test('invalid identity, traversal, prototype keys, metadata and unknown versions are rejected', () => {
  const mutations = [
    x => { x.manifest.schemaVersion = 2; }, x => { x.manifest.apiVersion = 99; }, x => { x.manifest.id = 'knowledge-base'; },
    x => { x.manifest.tags = ['OFFICIAL']; }, x => { x.manifest.kind = 'official'; }, x => { x.manifest.name = {}; },
    x => { x.manifest.tags = 'AI'; }, x => { x.manifest.version = 'latest'; }, x => { x.manifest.entry = 'other.html'; },
    x => { x.files['../outside.html'] = ''; }, x => { x.files['assets/../../outside'] = ''; }, x => { x.files['assets\\outside'] = ''; },
    x => { x.files['/absolute'] = ''; }, x => { x.files['https://evil'] = ''; }, x => { x.files['%2e%2e/outside'] = ''; },
    x => { x.files['constructor'] = ''; }, x => { x.files['index.html'] = {}; }, x => { delete x.files['index.html']; },
  ];
  for (const mutate of mutations) { const value = sandbox(); mutate(value); assert.throws(() => validatePluginPackage(value)); }
  assert.throws(() => parsePluginPackage('{"manifest":{},"files":{"__proto__":"bad"}}'));
  assert.throws(() => parsePluginPackage('{broken'), /JSON/);
  assert.throws(() => parsePluginPackage(JSON.stringify(sandbox()), {maxBytes: 20}), /超过/);
  assert.equal({}.polluted, undefined);
});

test('hash uses the exact UTF8 bytes; downloaded stream reports measured progress', async () => {
  assert.equal(await sha256Text('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const text = JSON.stringify(official()), bytes = new TextEncoder().encode(text), progress = [];
  const fetch = async () => new Response(new ReadableStream({start(controller) { controller.enqueue(bytes.slice(0, 40)); controller.enqueue(bytes.slice(40)); controller.close(); }}), {headers: {'content-length': String(bytes.length)}});
  assert.deepEqual(await downloadPluginPackage('/official', {fetch, expectedSha256: await sha256Text(text), expectedId: 'ai-advisor', onProgress: value => progress.push(value)}), official());
  assert.equal(progress[0].loaded, 0); assert.equal(progress[1].loaded, 40);
  assert.equal(progress.at(-1).loaded, bytes.length); assert.equal(progress.at(-1).percent, 100);
  assert.ok(progress.slice(0, -1).every(item => item.percent < 100));
});

test('corrupt bytes, missing digest, oversized streams and cancellation never produce an installable result', async () => {
  const text = JSON.stringify(official()), expectedSha256 = await sha256Text(text);
  await assert.rejects(downloadPluginPackage('/official', {fetch: async () => new Response(text + ' '), expectedSha256}), /校验失败/);
  await assert.rejects(downloadPluginPackage('/official', {fetch: async () => new Response(text)}), /完整性/);
  await assert.rejects(downloadPluginPackage('/official', {fetch: async () => new Response(text), expectedSha256, maxBytes: 10}), /超过/);
  const controller = new AbortController();
  await assert.rejects(downloadPluginPackage('/official', {fetch: async () => new Response(text), expectedSha256, signal: controller.signal, onProgress: ({loaded}) => { if (loaded) controller.abort(); }}), {name: 'AbortError'});
  await assert.rejects(downloadPluginPackage('/official', {fetch: async () => new Response(new Uint8Array([255, 254])), expectedSha256}), /编码/);
  await assert.rejects(createPluginPackageStore({indexedDB: null}).list(), /存储/);
});

test('search combines name, description, tags and installed filters without changing records', () => {
  const items = [{id: 'a', name: 'AI 顾问', description: '讨论计划', tags: ['官方', 'AI'], installed: true}, {id: 'k', name: '知识库', description: '阅读笔记', tags: ['官方', '知识'], installed: false}, {id: 'c', name: '卡片', description: '复习知识', tags: ['学习'], installed: true}];
  assert.deepEqual(filterPluginCatalog(items, {search: 'ai'}).map(x => x.id), ['a']);
  assert.deepEqual(filterPluginCatalog(items, {search: '知识', tag: '官方'}).map(x => x.id), ['k']);
  assert.deepEqual(filterPluginCatalog(items, {status: 'installed'}).map(x => x.id), ['a', 'c']);
  assert.deepEqual(filterPluginCatalog(items, {search: '没有'}), []);
});
