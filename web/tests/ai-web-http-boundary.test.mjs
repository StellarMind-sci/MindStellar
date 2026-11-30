import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {existsSync} from 'node:fs';
import {mkdtemp, mkdir, writeFile, symlink, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const alternateCredential = crypto.randomUUID();
const providerCredential = crypto.randomUUID();
const runtimeCredential = crypto.randomUUID();

const moduleUrl = new URL('../server/personal-server.mjs', import.meta.url);
function request(origin, route, {method = 'GET', headers = {}, body} = {}) {
  const url = new URL(origin);
  return new Promise((resolve, reject) => {
    // Preserve hostile paths literally; URL parsing would normalize dot traversal away.
    const req = http.request({hostname: url.hostname, port: url.port, path: route, method, headers, agent: false}, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString();
        let json;
        try { json = JSON.parse(text); } catch {}
        resolve({status: res.statusCode, headers: res.headers, text, json});
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

async function fixture(t, {handler = async () => ({configured: false}), limits} = {}) {
  assert.ok(existsSync(moduleUrl), 'loopback personal backend has not been implemented');
  const {createPersonalServer} = await import(moduleUrl);
  const sandbox = await mkdtemp(path.join(tmpdir(), 'mindstellar-personal-test-'));
  t.after(() => rm(sandbox, {recursive: true, force: true}));
  const webRoot = path.join(sandbox, 'web');
  await mkdir(webRoot);
  await writeFile(path.join(webRoot, '知星MindStellar-v1.0.html'), '<!doctype html><title>fixture page</title>');
  await writeFile(path.join(webRoot, 'knowledge-base.html'), '<!doctype html><title>knowledge fixture</title>');
  for (const name of ['scripts', 'modules', 'assets', 'tests', 'node_modules', '.git']) await mkdir(path.join(webRoot, name));
  for (const [name, content] of [
    ['scripts/soft-ui-runtime.js', 'window.fixture = true;'],
    ['modules/ai-desktop-bridge.mjs', 'export const fixture = true;'],
    ['assets/logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>'],
    ['scripts/build-private.mjs', 'private build code'], ['tests/secret.js', 'private test'],
    ['node_modules/secret.js', 'private dependency'], ['.git/config', 'private git'],
    ['backup.json', 'private backup'], ['assets/key.txt', 'private text'], ['other.html', 'private page'],
  ]) await writeFile(path.join(webRoot, name), content);
  await writeFile(path.join(sandbox, 'outside.js'), 'outside private data');
  const calls = [];
  const connection = {request: async input => {calls.push(input); return handler(input);}};
  const server = await createPersonalServer({connection, webRoot, limits});
  t.after(() => server.close());
  const h = {...server, webRoot, sandbox, calls};
  h.login = async () => {
    const page = await request(h.origin, '/');
    assert.equal(page.status, 200);
    const setCookie = page.headers['set-cookie']?.[0];
    assert.ok(setCookie, 'direct navigation must bootstrap a host-only session');
    h.cookie = setCookie.split(';')[0];
    const runtime = await request(h.origin, '/api/runtime', {headers: {Cookie: h.cookie}});
    assert.equal(runtime.status, 200);
    h.csrf = runtime.json.csrfToken;
    assert.match(h.csrf, /^[A-Za-z0-9_-]{40,}$/);
    return {page, runtime, probeCalls: h.calls.splice(0)};
  };
  h.post = (action = 'status', payload = {}, options = {}) => request(h.origin, '/api/advisor', {
    method: 'POST', body: JSON.stringify({action, payload}), ...options,
    headers: {Cookie: h.cookie ?? '', Origin: h.origin, 'X-MindStellar-CSRF': h.csrf ?? '',
      'Content-Type': 'application/json', ...options.headers},
  });
  return h;
}

test('direct local navigation bootstraps a session and projects only runtime capability from registry status', async t => {
  const h = await fixture(t);
  assert.match(h.origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(h.entryUrl, h.origin + '/');
  const {page, runtime, probeCalls} = await h.login();
  assert.match(page.text, /fixture page/);
  assert.match(page.headers['set-cookie'][0], /HttpOnly/i);
  assert.match(page.headers['set-cookie'][0], /SameSite=Strict/i);
  assert.doesNotMatch(page.headers['set-cookie'][0], /Domain=/i);
  assert.equal(runtime.json.personalBackend, true);
  assert.equal(runtime.json.supportsSubscription, false);
  assert.equal(runtime.json.runtime, 'personal-backend');
  assert.equal(Object.hasOwn(runtime.json, 'configured'), false);
  assert.equal(Object.hasOwn(runtime.json, 'config'), false);
  assert.equal(runtime.headers['cache-control'], 'no-store');
  assert.equal(probeCalls.length, 1);
  assert.equal(probeCalls[0].action, 'status');
  assert.equal(h.calls.length, 0);
  assert.deepEqual((await h.post()).json, {ok: true, data: {configured: false}});
});

test('health exposes no connection data and neither health nor assets create a session', async t => {
  const h = await fixture(t);
  for (const route of ['/health', '/api/health']) {
    const health = await request(h.origin, route);
    assert.deepEqual(health.json, {ok: true, app: 'mindstellar-web'});
    assert.equal(health.headers['set-cookie'], undefined);
  }
  assert.equal((await request(h.origin, '/scripts/soft-ui-runtime.js')).headers['set-cookie'], undefined);
  assert.equal((await request(h.origin, '/api/runtime')).status, 401);
  assert.equal((await h.post('chat', {}, {headers: {Cookie: ''}})).status, 401);
  assert.equal(h.calls.length, 0);
});

test('host validation blocks rebinding and alternate localhost spellings before issuing cookies', async t => {
  const h = await fixture(t);
  for (const Host of ['attacker.example', 'localhost:' + new URL(h.origin).port, '127.0.0.1:1', '127.1', '127.0.0.1:' + new URL(h.origin).port + '.attacker.example']) {
    const reply = await request(h.origin, '/', {headers: {Host}});
    assert.equal(reply.status, 403, Host);
    assert.equal(reply.headers['set-cookie'], undefined);
    assert.equal(reply.headers['access-control-allow-origin'], undefined);
  }
  assert.equal(h.calls.length, 0);
});

test('cross-site, file and iframe navigation cannot bootstrap a local session', async t => {
  const h = await fixture(t);
  for (const headers of [
    {Origin: 'null'}, {Origin: 'file://'}, {Origin: 'https://attacker.example'},
    {Referer: 'https://attacker.example/'}, {'Sec-Fetch-Site': 'cross-site'},
    {'Sec-Fetch-Site': 'same-site', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document'},
    {'Sec-Fetch-Site': 'none', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'iframe'},
    {'Sec-Fetch-Site': 'none', 'Sec-Fetch-Mode': 'no-cors', 'Sec-Fetch-Dest': 'image'},
  ]) {
    const reply = await request(h.origin, '/', {headers});
    assert.equal(reply.status, 403, JSON.stringify(headers));
    assert.equal(reply.headers['set-cookie'], undefined);
  }
  const direct = await request(h.origin, '/', {headers: {'Sec-Fetch-Site': 'none', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document'}});
  assert.equal(direct.status, 200);
  assert.ok(direct.headers['set-cookie']);
});

test('advisor requires the exact origin, genuine session and CSRF token even with forged same-site headers', async t => {
  const h = await fixture(t);
  await h.login();
  for (const headers of [
    {Origin: ''}, {Origin: 'null'}, {Origin: 'file://'}, {Origin: 'https://attacker.example'},
    {Origin: h.origin + '/'}, {'X-MindStellar-CSRF': ''}, {'X-MindStellar-CSRF': 'forged'},
    {Cookie: 'mindstellar_personal=forged'}, {'Sec-Fetch-Site': 'cross-site'},
    {'Sec-Fetch-Site': 'same-site'}, {Referer: 'https://attacker.example/'}, {Cookie: h.cookie + '; ' + h.cookie},
  ]) {
    const reply = await h.post('chat', {}, {headers});
    assert.ok([401, 403].includes(reply.status), JSON.stringify(headers));
    assert.equal(reply.json.ok, false);
    assert.equal(reply.headers['access-control-allow-origin'], undefined);
  }
  assert.equal((await request(h.origin, '/api/advisor', {method: 'OPTIONS', headers: {Origin: 'https://attacker.example'}})).status, 403);
  assert.equal((await request(h.origin, '/api/runtime', {headers: {Cookie: h.cookie, Origin: 'null'}})).status, 403);
  assert.equal(h.calls.length, 0);
});

test('static serving permits only frontend namespaces and rejects literal and encoded traversal', async t => {
  const h = await fixture(t);
  for (const [route, mime] of [
    ['/知星MindStellar-v1.0.html', /text\/html/], ['/knowledge-base.html', /text\/html/],
    ['/scripts/soft-ui-runtime.js', /javascript/], ['/modules/ai-desktop-bridge.mjs', /javascript/], ['/assets/logo.svg', /image\/svg\+xml/],
  ]) {
    const reply = await request(h.origin, encodeURI(route));
    assert.equal(reply.status, 200, route);
    assert.match(reply.headers['content-type'], mime);
    assert.equal(reply.headers['x-content-type-options'], 'nosniff');
  }
  for (const route of ['/tests/secret.js', '/node_modules/secret.js', '/.git/config', '/backup.json',
    '/assets/key.txt', '/other.html', '/scripts/build-private.mjs', '/scripts/', '/../outside.js',
    '/scripts/../../outside.js', '/%2e%2e/outside.js', '/scripts/%2e%2e/%2e%2e/outside.js',
    '/scripts/%252e%252e/outside.js', '/scripts%5c..%5c..%5coutside.js', '/scripts/..%5coutside.js',
    '/scripts//soft-ui-runtime.js', '/scripts/soft-ui-runtime.js%00', '/scripts/soft-ui-runtime.js:private',
    '/scripts/soft-ui-runtime.js.', '/assets/tests/secret.js']) {
    const reply = await request(h.origin, route);
    assert.ok([400, 403, 404].includes(reply.status), route + ': ' + reply.status);
    assert.doesNotMatch(reply.text, /private|outside private data/);
  }
  const head = await request(h.origin, '/scripts/soft-ui-runtime.js', {method: 'HEAD'});
  assert.equal(head.status, 200);
  assert.equal(head.text, '');
  assert.equal((await request(h.origin, '/', {method: 'POST'})).status, 405);
});

test('realpath containment rejects junction escapes and internal aliases of forbidden directories', async t => {
  const h = await fixture(t);
  await symlink(h.sandbox, path.join(h.webRoot, 'assets', 'escape'), process.platform === 'win32' ? 'junction' : 'dir');
  await symlink(path.join(h.webRoot, 'tests'), path.join(h.webRoot, 'scripts', 'alias'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.equal((await request(h.origin, '/assets/escape/outside.js')).status, 404);
  assert.equal((await request(h.origin, '/scripts/alias/secret.js')).status, 404);
});

test('security headers frame-protect legacy inline-script HTML and restrict provider connections to same origin', async t => {
  const h = await fixture(t);
  const reply = await request(h.origin, '/');
  assert.equal(reply.headers['x-frame-options'], 'DENY');
  assert.equal(reply.headers['referrer-policy'], 'no-referrer');
  assert.equal(reply.headers['cross-origin-resource-policy'], 'same-origin');
  assert.match(reply.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.match(reply.headers['content-security-policy'], /base-uri 'none'/);
  assert.match(reply.headers['content-security-policy'], /connect-src 'self';/);
  assert.match(reply.headers['content-security-policy'], /script-src 'self' 'unsafe-inline'/);
});

test('the finite action contract reaches the injected registry with a server-owned signal', async t => {
  const h = await fixture(t, {handler: async ({action, payload}) => ({action, hasSignal: payload.signal instanceof AbortSignal})});
  await h.login();
  for (const action of ['status', 'configure', 'listModels', 'testConnection', 'chat', 'usage', 'disconnect',
    'syncBackground', 'pollBackground', 'transcribe', 'uninstall', 'authBegin', 'authStatus', 'authCancel',
    'authSelect', 'authSignOut', 'connections', 'selectConnection', 'modelCatalog']) {
    assert.deepEqual((await h.post(action)).json, {ok: true, data: {action, hasSignal: true}});
  }
});

test('JSON validation denies unknown actions, copied envelope fields and injected signal/prototype fields', async t => {
  const h = await fixture(t);
  await h.login();
  for (const body of ['{', 'null', '[]', '{"action":"executeShell","payload":{}}',
    '{"action":"status","payload":null}', '{"action":["status"],"payload":{}}',
    '{"action":"status","payload":[]}', '{"action":"status","payload":{"signal":{}}}',
    '{"action":"status","payload":{"extra":"not an API field"}}', '{"action":"status","payload":{},"secret":"do-not-copy"}',
    '{"action":"chat","payload":{"messages":[{"__proto__":{"admin":true}}]}}',
    '{"action":"chat","payload":{"tools":[{"constructor":{}}]}}']) {
    assert.equal((await h.post('status', {}, {body})).status, 400, body);
  }
  for (const headers of [{'Content-Type': 'text/plain'}, {'Content-Type': 'application/json', 'Content-Encoding': 'gzip'}]) {
    assert.equal((await h.post('status', {}, {headers})).status, 415);
  }
  assert.equal((await request(h.origin, '/api/advisor', {headers: {Cookie: h.cookie}})).status, 405);
  assert.equal(h.calls.length, 0);
});

test('payload projection preserves legitimate chat input but never forwards the HTTP envelope', async t => {
  const h = await fixture(t, {handler: async ({payload}) => ({messages: payload.messages, tools: payload.tools, config: payload.config})});
  await h.login();
  const reply = await h.post('chat', {messages: [{role: 'user', content: 'fixture hello'}], tools: [], config: {model: 'fixture-model'}});
  assert.deepEqual(reply.json, {ok: true, data: {messages: [{role: 'user', content: 'fixture hello'}], tools: [], config: {model: 'fixture-model'}}});
  assert.deepEqual(Object.keys(h.calls[0]).sort(), ['action', 'payload']);
});

test('only allowlisted error codes escape and credentials are redacted from successful nested results', async t => {
  const secret = 'fixture-private-api-key';
  const h = await fixture(t, {handler: async ({action}) => {
    if (action === 'chat') throw Object.assign(new Error(secret + ' private request'), {code: secret});
    if (action === 'usage') throw Object.assign(new Error(secret), {code: 'provider_credentials_rejected'});
    if (action === 'authStatus') throw new Error('provider_credentials_rejected ' + secret);
    return {configured: true, apiKey: secret, nested: {access_token: secret, refreshToken: secret, public: 'kept'},
      summary: secret + ' ' + encodeURIComponent(secret) + ' ' + Buffer.from(secret).toString('base64')};
  }});
  await h.login();
  const configured = await h.post('configure', {config: {providerId: 'deepseek'}, credential: {apiKey: secret}});
  assert.equal(configured.json.data.nested.public, 'kept');
  assert.equal(Object.hasOwn(configured.json.data, 'apiKey'), false);
  assert.equal(Object.hasOwn(configured.json.data.nested, 'access_token'), false);
  assert.doesNotMatch(configured.text, /fixture-private-api-key/);
  assert.equal((await h.post('chat')).json.error, 'advisor_failed');
  assert.deepEqual((await h.post('usage')).json, {ok: false, error: 'provider_credentials_rejected'});
  assert.equal((await h.post('authStatus')).json.error, 'advisor_failed');
  assert.doesNotMatch((await h.post('status')).text, /fixture-private-api-key/);
});

test('declared and chunked oversized bodies never reach the registry', async t => {
  const h = await fixture(t, {limits: {maxBodyBytes: 1024}});
  await h.login();
  const body = JSON.stringify({action: 'chat', payload: {messages: [{role: 'user', content: 'x'.repeat(2048)}]}});
  assert.equal((await h.post('chat', {}, {body, headers: {'Content-Length': Buffer.byteLength(body)}})).status, 413);
  assert.equal((await h.post('chat', {}, {body, headers: {'Transfer-Encoding': 'chunked'}})).status, 413);
  assert.equal(h.calls.length, 0);
});

function abortablePending(input, onStart, onAbort) {
  onStart(input);
  return new Promise((resolve, reject) => {
    input.payload.signal.addEventListener('abort', () => {
      onAbort(input);
      reject(new DOMException('Cancelled', 'AbortError'));
    }, {once: true});
  });
}

test('concurrency rejection prevents an extra paid call while disconnect retains a control lane', {timeout: 5000}, async t => {
  let started;
  const ready = new Promise(resolve => {started = resolve;});
  let aborted = false;
  const h = await fixture(t, {limits: {maxConcurrent: 1}, handler: input => input.action === 'chat'
    ? abortablePending(input, started, () => {aborted = true;}) : {connected: false}});
  await h.login();
  const pending = h.post('chat');
  await ready;
  const busy = await h.post('chat');
  assert.equal(busy.status, 429);
  assert.deepEqual(busy.json, {ok: false, error: 'server_busy'});
  assert.equal(h.calls.length, 1);
  assert.deepEqual((await h.post('disconnect')).json, {ok: true, data: {connected: false}});
  assert.equal(aborted, true);
  assert.equal((await pending).json.error, 'cancelled');
  assert.equal((await h.post()).status, 200);
});

test('browser connection loss aborts the owned provider signal before its deadline', {timeout: 5000}, async t => {
  let started, cancelled;
  const ready = new Promise(resolve => {started = resolve;});
  const stopped = new Promise(resolve => {cancelled = resolve;});
  const h = await fixture(t, {handler: input => input.action === 'chat' ? abortablePending(input, started, cancelled) : {supportsSubscription: false}});
  await h.login();
  const req = http.request(h.origin + '/api/advisor', {method: 'POST', agent: false, headers: {
    Cookie: h.cookie, Origin: h.origin, 'X-MindStellar-CSRF': h.csrf, 'Content-Type': 'application/json',
  }});
  req.on('error', () => {});
  t.after(() => req.destroy());
  req.end(JSON.stringify({action: 'chat', payload: {}}));
  await ready;
  req.destroy();
  const input = await Promise.race([stopped, delay(1500).then(() => {throw new Error('provider signal was not aborted on disconnect');})]);
  assert.equal(input.payload.signal.aborted, true);
});

test('provider deadline returns a safe timeout and aborts the injected connection', {timeout: 5000}, async t => {
  let aborted = false;
  const h = await fixture(t, {limits: {requestTimeoutMs: 60}, handler: input => input.action === 'chat' ? abortablePending(input, () => {}, () => {aborted = true;}) : {supportsSubscription: false}});
  await h.login();
  const reply = await h.post('chat');
  assert.equal(reply.status, 504);
  assert.deepEqual(reply.json, {ok: false, error: 'request_timeout'});
  assert.equal(aborted, true);
});

test('timed-out uncooperative connections keep their slot until they actually settle', {timeout: 5000}, async t => {
  let finish;
  const h = await fixture(t, {limits: {maxConcurrent: 1, requestTimeoutMs: 60}, handler: input => input.action === 'chat'
    ? new Promise(resolve => {finish = resolve;}) : {configured: false}});
  await h.login();
  assert.equal((await h.post('chat')).status, 504);
  assert.equal((await h.post('chat')).status, 429);
  assert.equal(h.calls.length, 1);
  finish({text: 'late result must not be sent'});
  await delay(10);
  assert.equal((await h.post()).status, 200);
});

test('slow incomplete bodies are bounded without starting any connection action', {timeout: 5000}, async t => {
  const h = await fixture(t, {limits: {bodyTimeoutMs: 60}});
  await h.login();
  const result = await new Promise((resolve, reject) => {
    const req = http.request(h.origin + '/api/advisor', {method: 'POST', agent: false, headers: {
      Cookie: h.cookie, Origin: h.origin, 'X-MindStellar-CSRF': h.csrf, 'Content-Type': 'application/json', 'Content-Length': 100,
    }}, res => {res.resume(); res.on('end', () => {resolve(res.statusCode); req.destroy();});});
    req.on('error', reject);
    t.after(() => req.destroy());
    req.write('{');
  });
  assert.equal(result, 408);
  assert.equal(h.calls.length, 0);
});

test('closing aborts pending work and closes sockets idempotently without owning the shared registry', {timeout: 5000}, async t => {
  let started;
  const ready = new Promise(resolve => {started = resolve;});
  const h = await fixture(t, {handler: input => input.action === 'chat' ? abortablePending(input, started, () => {}) : {supportsSubscription: false}});
  await h.login();
  const pending = h.post('chat').catch(() => null);
  const input = await ready;
  await h.close();
  assert.equal(input.payload.signal.aborted, true);
  await pending;
  await h.close();
  await assert.rejects(request(h.origin, '/health'));
});

test('authenticated runtime reports actual subscription support without exposing private registry status', async t => {
  for (const [state, expected] of [
    [{supportsSubscription: false}, false], [{supportsSubscription: true}, true], [{}, false],
    [{capabilities: {subscription: true}}, true], [{supportsSubscription: false, capabilities: {subscription: true}}, false],
  ]) {
    const h = await fixture(t, {handler: async () => ({...state, config: {apiKey: runtimeCredential}, connections: [{accountId: 'private-account'}], activeConnectionId: 'private-connection'})});
    const {runtime, probeCalls} = await h.login();
    assert.equal(runtime.json.supportsSubscription, expected);
    assert.equal(runtime.json.personalBackend, true);
    assert.ok(!runtime.text.includes(runtimeCredential));
    assert.doesNotMatch(runtime.text, /private-account|private-connection/);
    assert.equal(probeCalls.length, 1);
    assert.equal(probeCalls[0].action, 'status');
  }
});

test('runtime capability probing has the same owned cancellation and time budget as advisor calls', {timeout: 5000}, async t => {
  let aborted = false;
  const h = await fixture(t, {limits: {requestTimeoutMs: 60}, handler: input => abortablePending(input, () => {}, () => {aborted = true;})});
  const page = await request(h.origin, '/');
  const cookie = page.headers['set-cookie'][0].split(';')[0];
  const reply = await request(h.origin, '/api/runtime', {headers: {Cookie: cookie}});
  assert.equal(reply.status, 504);
  assert.deepEqual(reply.json, {ok: false, error: 'request_timeout'});
  assert.equal(aborted, true);
});

test('real HTTP model selection and addressed config use the existing registry without replacing saved credentials', async t => {
  const {createAdvisorConnection} = await import('../../web/modules/ai-advisor-connection.mjs');
  const registry = createAdvisorConnection({provider: {
    chat: async (config, credential) => ({text: config.model + ':' + (credential.apiKey === providerCredential ? 'deepseek' : 'zai'), toolCalls: [], usage: {totalTokens: 2}}),
    listModels: async config => ({models: [{id: config.providerId + '-fixture', name: 'Fixture model'}]}),
  }});
  t.after(() => registry.close());
  const h = await fixture(t, {handler: input => registry.request(input)});
  await h.login();
  const first = await h.post('configure', {config: {providerId: 'deepseek', model: 'ds-fixture'}, credential: providerCredential});
  const second = await h.post('configure', {config: {providerId: 'zai', region: 'cn', model: 'glm-fixture'}, credential: alternateCredential});
  assert.equal(first.json.ok, true);
  assert.equal(second.json.ok, true);
  const selected = await h.post('selectConnection', {connectionId: first.json.data.connectionId, model: 'ds-selected'});
  assert.equal(selected.status, 200);
  assert.equal(selected.json.data.config.model, 'ds-selected');
  assert.equal(selected.json.data.connections.length, 2);
  assert.equal((await h.post('chat', {messages: [{role: 'user', content: 'fixture'}]})).json.data.text, 'ds-selected:deepseek');
  const addressed = await h.post('chat', {connectionId: second.json.data.connectionId, config: {...second.json.data.config, model: 'glm-addressed'}, messages: []});
  assert.equal(addressed.json.data.text, 'glm-addressed:zai');
  assert.equal((await h.post('listModels', {config: first.json.data.config})).json.data.models[0].id, 'deepseek-fixture');
  assert.equal((await h.post('modelCatalog', {refresh: true})).json.data.groups.length, 2);
  for (const value of [providerCredential, alternateCredential]) {
    assert.ok(!(selected.text + addressed.text).includes(value));
  }
});

test('background sync and polling preserve explicitly addressed connection and config fields', async t => {
  const h = await fixture(t, {handler: async ({action, payload}) => {
    if (action === 'status') return {supportsSubscription: false};
    return {action, connectionId: payload.connectionId, model: payload.config.model, ackIds: payload.ackIds ?? []};
  }});
  await h.login();
  const sync = await h.post('syncBackground', {connectionId: 'fixture-connection', config: {model: 'fixture-model'}, state: {}, jobs: [], enabled: false, events: []});
  assert.deepEqual(sync.json, {ok: true, data: {action: 'syncBackground', connectionId: 'fixture-connection', model: 'fixture-model', ackIds: []}});
  const poll = await h.post('pollBackground', {connectionId: 'fixture-connection', config: {model: 'fixture-model'}, ackIds: ['fixture-ack']});
  assert.deepEqual(poll.json, {ok: true, data: {action: 'pollBackground', connectionId: 'fixture-connection', model: 'fixture-model', ackIds: ['fixture-ack']}});
});




test('HTTP boundary preserves only bounded provider diagnostics',async t=>{
 const diagnostic={httpStatus:400,providerCode:'invalid_request_error',param:'model',requestId:'req-123',message:'private-content',apiKey:'private-key'};
 const h=await fixture(t,{handler:async input=>{if(input.action==='status')return {};throw Object.assign(new Error('private-content'),{code:'provider_model_not_found',diagnostic});}});
 await h.login();const response=await h.post('testConnection');
 assert.equal(response.status,502);
 assert.deepEqual(response.json.diagnostic,{httpStatus:400,providerCode:'invalid_request_error',param:'model',requestId:'req-123'});
 assert.doesNotMatch(response.text,/private-content|private-key/);
});

test('default request budget transports ten compressed images without original file bytes', async t => {
  const h=await fixture(t);await h.login();
  const url='data:image/jpeg;base64,'+Buffer.alloc(512*1024,0x61).toString('base64');
  const messages=[{role:'user',content:[{type:'text',text:'Review these ten previews'},...Array.from({length:10},()=>({type:'image_url',image_url:{url}}))]}];
  const response=await h.post('chat',{messages}).catch(error=>({status:error.code}));
  assert.equal(response.status,200);
  assert.equal(h.calls.length,1);
  assert.equal(h.calls[0].payload.messages[0].content.length,11);
  assert.equal(h.calls[0].payload.messages[0].content[10].image_url.url,url);
});

test('default 16 MiB boundary accepts exactly the cap and rejects one byte over declared or chunked', async t => {
  const h=await fixture(t);await h.login();
  const limit=16*1024*1024;
  const json=JSON.stringify({action:'chat',payload:{messages:[{role:'user',content:'bounded request'}]}});
  const body=json+' '.repeat(limit-Buffer.byteLength(json));
  assert.equal((await h.post('chat',{}, {body,headers:{'Content-Length':limit}}).catch(error=>({status:error.code}))).status,200);
  assert.equal(h.calls.length,1);
  h.calls.length=0;
  for(const headers of [{'Content-Length':limit+1},{'Transfer-Encoding':'chunked'}]) {
    const response=await h.post('chat',{}, {body:headers['Content-Length']?json:body+' ',headers});
    assert.equal(response.status,413);assert.equal(response.json.error,'payload_too_large');
  }
  assert.equal(h.calls.length,0);
});

