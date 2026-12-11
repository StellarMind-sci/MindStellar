import test from 'node:test';
import assert from 'node:assert/strict';
import { createTimetableShareService } from '../src/timetable-share-service.mjs';
import { readFile } from 'node:fs/promises';

test('writes a JSON timetable into cache then invokes the native share sheet', async () => {
  const calls = [];
  const service = createTimetableShareService({
    filesystem: { writeFile: async input => { calls.push(['write', input]); return { uri:'file:///cache/term.json' }; } },
    share: { share: async input => { calls.push(['share', input]); return { completed:true }; } },
    directoryCache: 'CACHE',
    encodingUtf8: 'UTF8'
  });
  await service.sharePlan({ name:'秋季 / 课表', cards:[] });
  assert.equal(calls[0][1].path, 'timetables/秋季 - 课表.json');
  assert.equal(calls[0][1].directory, 'CACHE');
  assert.match(calls[0][1].data, /秋季/);
  assert.deepEqual(calls[1][1], { title:'秋季 / 课表', text:'知星时间表：秋季 / 课表', url:'file:///cache/term.json', dialogTitle:'分享计划表' });
});
test('shares generated PNG from cache as binary without UTF8 encoding', async () => {
  const calls=[];
  const service=createTimetableShareService({
    filesystem:{writeFile:async value=>{calls.push(value);return {uri:'file:///cache/week.png'};}},
    share:{share:async value=>{calls.push(value);}},
    directoryCache:'CACHE',encodingUtf8:'UTF8'
  });
  assert.equal(typeof service.shareImage,'function');
  await service.shareImage({name:'本周',data:'iVBORw0KGgo='});
  assert.equal(calls[0].data,'iVBORw0KGgo=');
  assert.equal(calls[0].encoding,undefined);
  assert.equal(calls[0].path,'timetables/本周.png');
  assert.deepEqual(calls[1].files,['file:///cache/week.png']);
});
test('image sharing refuses invalid base64 before touching the filesystem', async () => {
  const service=createTimetableShareService({filesystem:{writeFile:()=>assert.fail('must not write')},share:{share:()=>assert.fail('must not share')}});
  assert.equal(typeof service.shareImage,'function');
  await assert.rejects(()=>service.shareImage({name:'bad',data:'not a PNG'}));
});

const png = 'iVBORw0KGgo=';
const text = Buffer.from('学习日志\n中文与 emoji 🌱', 'utf8').toString('base64');
const json = Buffer.from('{"title":"完整备份"}', 'utf8').toString('base64');
function genericService({ write, share: send } = {}) {
  const calls = [];
  const result = { activityType: 'com.android.documentsui' };
  const service = createTimetableShareService({
    filesystem: { writeFile: async input => { calls.push(['write', input]); return write ? write(input) : { uri: 'file:///cache/' + input.path }; } },
    share: { share: async input => { calls.push(['share', input]); return send ? send(input) : result; } },
    directoryCache: 'CACHE', encodingUtf8: 'UTF8'
  });
  assert.equal(typeof service.shareFile, 'function', 'generic native file sharing must be exposed');
  return { service, calls, result };
}

for (const [type, data, name] of [
  ['image/png', png, '学习日志.png'],
  ['text/plain', text, '学习日志.txt'],
  ['application/json', json, '完整备份.json'],
  ['application/pdf', text, '课表.pdf'],
  ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', text, '课表.xlsx'],
  ['text/markdown', text, '笔记.md']
]) {
  test('generic share preserves base64 bytes and uses Share.files for ' + type, async () => {
    const { service, calls, result } = genericService();
    assert.equal(await service.shareFile({ name, data, type }), result);
    assert.deepEqual(calls[0], ['write', { path: 'timetables/' + name, data, directory: 'CACHE', recursive: true }]);
    assert.deepEqual(calls[1], ['share', { title: name, files: ['file:///cache/timetables/' + name], dialogTitle: '分享文件' }]);
    assert.equal(calls[0][1].encoding, undefined, 'text/JSON are also base64, never UTF8-encoded twice');
    assert.equal(calls[1][1].url, undefined);
    assert.deepEqual(Buffer.from(calls[0][1].data, 'base64'), Buffer.from(data, 'base64'));
  });
}

test('generic filenames are path-safe with exactly one MIME-selected extension', async () => {
  const { service, calls } = genericService();
  for (const [name, type, expected] of [
    ['日报.PNG.png', 'image/png', '日报.png'],
    ['备份.json.txt', 'application/json', '备份.json'],
    ['日志.v2.json', 'text/plain', '日志-v2.txt'],
    ['../文件\\子目录:日志?.png', 'text/plain', '文件-子目录-日志.txt'],
    ['  日志\u0000.txt  ', 'text/plain', '日志.txt'],
    ['... ', 'application/json', '知星导出.json'],
    ['', 'text/plain', '知星导出.txt']
  ]) {
    await service.shareFile({ name, data: type === 'image/png' ? png : text, type });
    const write = calls.at(-2)[1];
    assert.equal(write.path, 'timetables/' + expected);
    assert.equal(write.path.split('/').length, 2);
    assert.equal(write.path.split('/')[1].split('.').length, 2);
  }
});

test('generic PNG validation accepts multi-megabyte exports without regexp stack overflow', async () => {
  const bytes = Buffer.alloc(2 * 1024 * 1024);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  const data = bytes.toString('base64');
  const { service, calls } = genericService();
  await service.shareFile({ name: '长日志.png', type: 'image/png', data });
  assert.equal(calls[0][1].data, data);
  assert.equal(calls[1][0], 'share');
});

test('generic sharing rejects nonallowlisted MIME and malformed base64 before cache or share calls', async () => {
  const { service, calls } = genericService();
  for (const type of ['application/x-msdownload', 'application/octet-stream', '__proto__', '', undefined]) {
    await assert.rejects(() => service.shareFile({ name: 'bad', type, data: text }), /类型|type/i);
  }
  for (const data of ['', null, 42, 'not base64!', 'a', 'AAAA=', 'YQ=', 'a===', 'YQ==\n', 'data:text/plain;base64,YQ==']) {
    await assert.rejects(() => service.shareFile({ name: 'bad', type: 'text/plain', data }), /base64/i);
  }
  assert.deepEqual(calls, []);
});

test('generic sharing waits for cache write and then native share completion', async () => {
  let finishWrite, finishShare;
  const { service, calls } = genericService({
    write: () => new Promise(resolve => { finishWrite = resolve; }),
    share: () => new Promise(resolve => { finishShare = resolve; })
  });
  let settled = false;
  const operation = service.shareFile({ name: '日志', type: 'text/plain', data: text }).then(result => { settled = true; return result; });
  assert.equal(calls.length, 1);
  assert.equal(settled, false);
  finishWrite({ uri: 'file:///cache/log.txt' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 2);
  assert.equal(settled, false);
  finishShare({ activityType: '' });
  assert.deepEqual(await operation, { activityType: '' }, 'do not manufacture a disk-save success');
});

test('generic cache failure or missing URI never invokes share', async () => {
  const diskError = new Error('cache full');
  for (const write of [async () => { throw diskError; }, async () => ({}), async () => ({ uri: '' })]) {
    const { service, calls } = genericService({ write });
    await assert.rejects(() => service.shareFile({ type: 'text/plain', data: text }));
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], 'write');
  }
});

test('generic share cancellation and errors propagate without a fake success result', async () => {
  for (const failure of [new DOMException('User cancelled', 'AbortError'), new Error('Share unavailable')]) {
    const { service } = genericService({ share: async () => { throw failure; } });
    await assert.rejects(() => service.shareFile({ type: 'application/json', data: json }), error => error === failure);
  }
});

test('native storage facade exposes shareTimetableFile forwarding the payload and native result', async () => {
  const source = await readFile(new URL('../src/native-bridge.mjs', import.meta.url), 'utf8');
  // Execute the production facade, substituting platform-only dependencies, not its methods.
  const start = source.lastIndexOf('  return {');
  const end = source.indexOf('\n  };', start) + '\n  };'.length;
  assert.ok(start > 0 && end > start);
  const calls = [];
  const service = createTimetableShareService({
    filesystem: { writeFile: async input => { calls.push(input); return { uri: 'file:///cache/native.txt' }; } },
    share: { share: async () => ({ activityType: 'chosen-app' }) }, directoryCache: 'CACHE'
  });
  const facade = new Function('state', 'repository', 'sqlite', 'flush', 'backupService', 'timetableShareService', 'hadNativeData', 'legacyPrimaryAbsent', source.slice(start, end))({}, {}, {}, () => {}, {}, service, true, false);
  assert.equal(typeof facade.shareTimetableFile, 'function');
  assert.deepEqual(await facade.shareTimetableFile({ name: '原生日志.txt', data: text, type: 'text/plain' }), { activityType: 'chosen-app' });
  assert.equal(calls[0].data, text);
  assert.equal(calls[0].path, 'timetables/原生日志.txt');
});
