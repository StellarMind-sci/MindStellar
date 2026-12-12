import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import {collectEams} from '../browser-extension/academic/collect-eams.mjs';
import {ACADEMIC_SCHOOLS} from '../academic-bridge/schools.mjs';

const config = ACADEMIC_SCHOOLS[0];
const fixture = JSON.parse(await readFile(new URL('./fixtures/academic-ahnu-sanitized.json', import.meta.url)));
async function readTimetable({delay = 0, status = 200, type = 'application/json', responseDelayPhase = 'headers'}) {
  const location = new URL(config.route, config.origin);
  let deadline;
  const context = {
    location, URL, TextEncoder, Uint8Array, crypto: globalThis.crypto,
    document: {querySelector: () => ({value: '301'})},
    AbortSignal: {timeout(ms) { deadline = ms; return new AbortController().signal; }},
    async fetch(_url, {signal}) {
      const waitForResponse = () => {
        if (delay < deadline) return;
        // Model the real timer without making every test wait 45 seconds.
        const error = new DOMException('request timed out', 'TimeoutError');
        Object.defineProperties(signal, {aborted: {value: true}, reason: {value: error}});
        throw error;
      };
      if (responseDelayPhase === 'headers') waitForResponse();
      return {status, ok: status === 200, headers: {get: () => type}, async text() {
        if (responseDelayPhase === 'body') waitForResponse();
        return JSON.stringify({
          studentTableVm: {id: 'anonymous-test', activities: fixture.activities},
          lessonIds: fixture.lessonIds,
          lessons: [{semester: {...fixture.semester, id: '301'}}],
        });
      }};
    },
  };
  return vm.runInNewContext('('+collectEams.toString()+')(config)', {...context,config});
}

test('a timetable returned after 15 seconds still reaches the extension preview', async () => {
  const result = await readTimetable({delay: 20_000});
  assert.equal(result.schema,'mindstellar.academic.capture.v2');
  assert.equal(result.activities.length, fixture.activities.length);
});

test('timeouts at either response phase return retry guidance without a capture', async () => {
  for (const responseDelayPhase of ['headers', 'body']) {
    const result = await readTimetable({delay: 50_000, responseDelayPhase});
    assert.match(result.error, /教务系统响应超时.*重试/);
    assert.equal(result.activities, undefined);
  }
});

test('HTTP session rejection produces login guidance rather than a timeout', async () => {
  const result = await readTimetable({status: 403});
  assert.match(result.error, /重新登录/);
  assert.doesNotMatch(result.error, /超时|未能读取课表/);
  assert.equal(result.activities, undefined);
});
