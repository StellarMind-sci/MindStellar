import {createUniversityDirectory} from './university-directory.mjs';
import {createFlowExtensionInstaller} from './flow-extension-install.mjs';
import {relayComponent} from './flow-component-service.mjs';
import {searchGitHubProjects,readGitHubProject} from './github-projects.mjs';
import {KnowledgeError} from './knowledge-filesystem.mjs';
import {createFlowMonitor} from './flow-monitor.mjs';
import {createPublicDocumentDownload} from './public-documents.mjs';
import {createLocalAttachmentOpener,validateAttachmentOpen} from './local-attachments.mjs';
import {createServer} from 'node:http';
import {createWebSearch} from './web-search.mjs';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat, realpath, open} from 'node:fs/promises';
import path from 'node:path';
import {safeDiagnostic} from '../modules/ai-provider-diagnostics.mjs';
import {ADVISOR_ERRORS} from '../modules/ai-advisor-errors.mjs';

const ENTRY = '知星MindStellar-v1.0.html';
const HTML = new Set([ENTRY, 'knowledge-base.html', 'knowledge-base-legacy.html']);
// Only browser-facing namespaces and content types, never an arbitrary webRoot file.
const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
});
const ASSET_TYPES = new Set(['.css', '.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff', '.woff2', '.ttf', '.wasm']);
const FORBIDDEN_SEGMENTS = new Set(['node_modules', 'tests', 'test', '.git', 'desktop', '.codex', '.agents']);
const FIELDS = Object.freeze({
  searchWeb: ['query', 'maxResults'],
  searchGitHubProjects: ['query'], readGitHubProject: ['repository','path','offset'],
  downloadDocument: ['url'],
  status: [], configure: ['config', 'credential', 'connectionId'],
  listModels: ['config', 'connectionId'], testConnection: ['config', 'connectionId'],
  chat: ['config', 'connectionId', 'messages', 'tools'], usage: ['config', 'connectionId'],
  disconnect: ['config', 'connectionId'], uninstall: [],
  syncBackground: ['config', 'connectionId', 'state', 'jobs', 'enabled', 'events'], pollBackground: ['config', 'connectionId', 'ackIds'],
  transcribe: ['config', 'connectionId', 'audio', 'audioBase64', 'mimeType'],
  authBegin: ['accountId'], authStatus: [], authCancel: [], authSelect: ['accountId'], authSignOut: ['accountId'],
  connections: [], selectConnection: ['connectionId', 'model'], modelCatalog: ['connectionId', 'providerId', 'refresh'],
});
const CONTROL = new Set(['disconnect', 'uninstall', 'authCancel', 'authSignOut']);
const DEFAULT_LIMITS = Object.freeze({maxBodyBytes: 16 * 1024 * 1024, maxConcurrent: 4, bodyTimeoutMs: 10_000, requestTimeoutMs: 60_000});
const SESSION_MS = 8 * 60 * 60 * 1000;
const MAX_READERS = 8, MAX_STATIC_BYTES = 16 * 1024 * 1024, MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self';";
const HEADERS = Object.freeze({
  'Cache-Control': 'no-store', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin', 'Permissions-Policy': 'camera=(), geolocation=()',
});
const secretField = name => /^(apikey|key|token|accesstoken|refreshtoken|idtoken|sessiontoken|credential|credentials|authorization|password|secret|secretkey|privatekey|sttapikey|usageapikey)$/i.test(name.replace(/[-_]/g, ''));
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const random = () => randomBytes(32).toString('base64url');
const equal = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
class BoundaryError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
function limitsOf(input = {}) {
  if (!plain(input) || Object.keys(input).some(key => !Object.hasOwn(DEFAULT_LIMITS, key))) throw new Error('server_configuration_invalid');
  const limits = {...DEFAULT_LIMITS};
  for (const [key, value] of Object.entries(input)) {
    // Hosts may tighten limits; they cannot silently weaken this local boundary.
    if (!Number.isSafeInteger(value) || value < 1 || value > limits[key]) throw new Error('server_configuration_invalid');
    limits[key] = value;
  }
  return Object.freeze(limits);
}
function contained(root, filename) {
  const relative = path.relative(root, filename);
  return relative !== '' && !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep);
}
function pathnameOf(target) {
  if (typeof target !== 'string' || target.length > 8192 || !target.startsWith('/') || target.startsWith('//')) throw new BoundaryError(400, 'request_invalid');
  let pathname;
  try { pathname = decodeURIComponent(target.split('?')[0]); } catch { throw new BoundaryError(400, 'request_invalid'); }
  if (/[\\%:#\x00-\x20\x7f]/.test(pathname)) throw new BoundaryError(400, 'request_invalid');
  if (pathname === '/') return pathname;
  const segments = pathname.slice(1).split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..' || segment.endsWith('.') ||
    !/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(segment) || FORBIDDEN_SEGMENTS.has(segment.toLowerCase()))) throw new BoundaryError(404, 'not_found');
  return '/' + segments.join('/');
}
function staticType(relative) {
  if(/^downloads\/mindstellar-browser-\d+\.\d+\.\d+\.zip$/.test(relative))return 'application/zip';
  if(['assets/product-services.json','assets/announcements.json','assets/university-directory.json'].includes(relative))return 'application/json; charset=utf-8';
  if (/^plugins\/(?:ai-advisor|knowledge-base|skill-tree|theme-appearance|flow-focus)\.mindplugin$/.test(relative)) return 'application/json; charset=utf-8';
  const segments = relative.split('/'), extension = path.extname(relative).toLowerCase();
  if (segments.length === 1 && HTML.has(relative)) return MIME['.html'];
  if (segments[0] === 'scripts' && extension === '.js') return MIME[extension];
  if (segments[0] === 'modules' && extension === '.mjs') return MIME[extension];
  if (segments[0] === 'assets' && ASSET_TYPES.has(extension)) return MIME[extension];
  return null;
}
async function assetFile(root, relative) {
  if (!staticType(relative)) throw new BoundaryError(404, 'not_found');
  const filename = path.resolve(root, ...relative.split('/'));
  if (!contained(root, filename)) throw new BoundaryError(404, 'not_found');
  try {
    // Reject every link/junction, including aliases to forbidden files *inside* webRoot.
    if ((await realpath(root)) !== root || (await lstat(root)).isSymbolicLink()) throw new Error();
    let current = root;
    for (const segment of relative.split('/')) {
      current = path.join(current, segment);
      if ((await lstat(current)).isSymbolicLink()) throw new Error();
    }
    const resolved = await realpath(filename);
    if (!contained(root, resolved) || resolved !== filename) throw new Error();
    return filename;
  } catch { throw new BoundaryError(404, 'not_found'); }
}
function projectMessage(message) {
  if (!plain(message) || typeof message.action !== 'string' || Object.keys(message).some(key => !['action', 'payload'].includes(key)) ||
    !Object.hasOwn(FIELDS, message.action) || (message.payload !== undefined && !plain(message.payload))) throw new BoundaryError(400, 'request_invalid');
  const allowed = FIELDS[message.action], payload = message.payload ?? {};
  if (Object.keys(payload).some(key => !allowed.includes(key))) throw new BoundaryError(400, 'request_invalid');
  let nodes = 0;
  function copy(value, depth = 0) {
    if (++nodes > 50_000 || depth > 40) throw new BoundaryError(400, 'request_invalid');
    if (Array.isArray(value)) return value.map(item => copy(item, depth + 1));
    if (plain(value)) {
      if (Object.keys(value).some(key => ['__proto__', 'prototype', 'constructor', 'signal'].includes(key))) throw new BoundaryError(400, 'request_invalid');
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copy(item, depth + 1)]));
    }
    return value;
  }
  return {action: message.action, payload: Object.fromEntries(allowed.filter(key => Object.hasOwn(payload, key)).map(key => [key, copy(payload[key])]))};
}
function readJson(req, limits, project = projectMessage) {
  const declared = req.headers['content-length'];
  if (declared !== undefined && (!/^\d+$/.test(declared) || Number(declared) > limits.maxBodyBytes)) return Promise.reject(new BoundaryError(413, 'payload_too_large'));
  return new Promise((resolve, reject) => {
    let bytes = 0, chunks = [];
    const cleanup = () => {
      clearTimeout(timer);
      req.off('data', onData); req.off('end', onEnd); req.off('aborted', onAbort); req.off('error', onAbort);
      chunks = [];
    };
    const fail = error => { cleanup(); req.resume(); reject(error); };
    const onAbort = () => fail(new BoundaryError(409, 'cancelled'));
    const onData = chunk => {
      bytes += chunk.length;
      if (bytes > limits.maxBodyBytes) fail(new BoundaryError(413, 'payload_too_large'));
      else chunks.push(chunk);
    };
    const onEnd = () => {
      try {
        const text = new TextDecoder('utf-8', {fatal: true}).decode(Buffer.concat(chunks));
        const message = project(JSON.parse(text));
        cleanup(); resolve(message);
      } catch (error) { fail(error instanceof BoundaryError ? error : new BoundaryError(400, 'request_invalid')); }
    };
    const timer = setTimeout(() => fail(new BoundaryError(408, 'body_timeout')), limits.bodyTimeoutMs);
    req.on('data', onData); req.once('end', onEnd); req.once('aborted', onAbort); req.once('error', onAbort);
  });
}

/**
 * Single trusted local OS-user sidecar; no pairing helper, cloud service or provider fetch.
 * HTTP loopback cookies cannot isolate malicious local processes/users or a compromised
 * frontend. Legacy HTML needs inline script/style CSP allowances. The injected registry
 * must honor payload.signal and sanitize credentials loaded from its own private vault.
 * close() owns this listener, not connection (which may also serve desktop file IPC).
 */
export async function createPersonalServer({connection, webRoot, port = 0, limits: inputLimits, searchWeb = createWebSearch(), downloadDocument = createPublicDocumentDownload(), openAttachment = createLocalAttachmentOpener(), knowledgeFilesystem, localDirectory, flowMonitor: providedFlowMonitor, flowInstaller, githubProjects = {search:searchGitHubProjects,read:readGitHubProject}} = {}) {
  if (typeof connection?.request !== 'function' || typeof webRoot !== 'string' || !Number.isInteger(port) || port < 0 || port > 65535) throw new Error('server_configuration_invalid');
  const limits = limitsOf(inputLimits);
  let root;
  try {
    root = await realpath(path.resolve(webRoot));
    if (!(await lstat(root)).isDirectory()) throw new Error();
    await assetFile(root, ENTRY);
  } catch { throw new Error('web_root_invalid'); }
  let origin, cookieName, session = null, closing = false, closePromise, readers = 0, staticReaders = 0, attachmentReaders = 0;
  const installFlowExtension=flowInstaller??createFlowExtensionInstaller({webRoot});
  const flowMonitor=providedFlowMonitor??createFlowMonitor({appOrigin:()=>origin});
  const pending = new Set(), sockets = new Set(), secrets = new Set();
  function send(res, status, data) {
    if (res.destroyed || res.writableEnded) return;
    const body = JSON.stringify(data);
    res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body)});
    res.end(body);
  }
  const deny = (res, status, code) => send(res, status, {ok: false, error: code});
  function uniqueHeaders(req) {
    const seen = new Set();
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = req.rawHeaders[i].toLowerCase();
      if (!['host', 'origin', 'referer', 'cookie', 'x-mindstellar-csrf', 'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest', 'content-type', 'content-encoding', 'x-mindstellar-filename', 'x-mindstellar-file-size', 'x-mindstellar-relative-path', 'x-mindstellar-root'].includes(name)) continue;
      if (seen.has(name)) return false;
      seen.add(name);
    }
    return true;
  }
  function sameOrigin(req) {
    const {origin: source, referer, 'sec-fetch-site': site} = req.headers;
    if (source !== undefined && source !== origin) return false;
    if (site !== undefined && !['none', 'same-origin'].includes(site)) return false;
    if (referer !== undefined) {
      try { const url = new URL(referer); if (url.origin !== origin || url.username || url.password) return false; } catch { return false; }
    }
    return true;
  }
  function authenticated(req) {
    if (!session || Date.now() >= session.expiresAt) return false;
    const cookies = (req.headers.cookie ?? '').split(';').map(value => value.trim()).filter(value => value.startsWith(cookieName + '='));
    return cookies.length === 1 && equal(cookies[0].slice(cookieName.length + 1), session.token);
  }
  function bootstrap(req, res) {
    const site = req.headers['sec-fetch-site'], mode = req.headers['sec-fetch-mode'], dest = req.headers['sec-fetch-dest'];
    // Fetch Metadata, when available, must describe a top-level direct/same-origin visit.
    // Non-browser local clients omit it; this is intentionally not OS-user authentication.
    if ((site !== undefined || mode !== undefined || dest !== undefined) &&
      (!['none', 'same-origin'].includes(site) || mode !== 'navigate' || dest !== 'document')) throw new BoundaryError(403, 'origin_denied');
    if (!session || Date.now() >= session.expiresAt) session = {token: random(), csrf: random(), expiresAt: Date.now() + SESSION_MS};
    const remaining = Math.max(1, Math.floor((session.expiresAt - Date.now()) / 1000));
    // Host-only, port-specific cookie name; Secure is unavailable on plain HTTP loopback.
    res.setHeader('Set-Cookie', `${cookieName}=${session.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${remaining}`);
  }
  function rememberSecrets(message) {
    const fresh = new Set();
    function collect(value, sensitive = false) {
      if (typeof value === 'string' && sensitive && value) {
        if (value.length > 4096) throw new BoundaryError(400, 'request_invalid');
        fresh.add(value);
      } else if (Array.isArray(value)) value.forEach(item => collect(item, sensitive));
      else if (plain(value)) for (const [key, item] of Object.entries(value)) collect(item, sensitive || secretField(key));
    }
    collect(message.payload);
    if (new Set([...secrets, ...fresh]).size > 256) throw new BoundaryError(429, 'server_busy');
    for (const secret of fresh) secrets.add(secret);
  }
  function sanitized(value) {
    const forms = [...secrets].flatMap(secret => [secret, encodeURIComponent(secret), Buffer.from(secret).toString('base64')]);
    const redact = text => { for (const secret of forms) text = text.split(secret).join('[redacted]'); return text; };
    let nodes = 0;
    function visit(item, depth = 0) {
      if (++nodes > 50_000 || depth > 40) throw new BoundaryError(502, 'provider_response_invalid');
      if (typeof item === 'string') return redact(item);
      if (Array.isArray(item)) return item.map(child => visit(child, depth + 1));
      if (plain(item)) return Object.fromEntries(Object.entries(item)
        .filter(([key]) => !secretField(key) && !['__proto__', 'prototype', 'constructor', 'stack'].includes(key))
        .map(([key, child]) => [redact(key), visit(child, depth + 1)]));
      if (item == null) return null;
      if (typeof item === 'boolean' || (typeof item === 'number' && Number.isFinite(item))) return item;
      throw new BoundaryError(502, 'provider_response_invalid');
    }
    const result = visit(value);
    if (Buffer.byteLength(JSON.stringify(result)) > MAX_RESPONSE_BYTES) throw new BoundaryError(502, 'provider_response_invalid');
    return result;
  }
  async function dispatch(req, res, message, project) {
    const control = CONTROL.has(message.action);
    if ((control && [...pending].some(item => item.control)) || (!control && [...pending].filter(item => !item.control).length >= limits.maxConcurrent)) throw new BoundaryError(429, 'server_busy');
    rememberSecrets(message);
    const controller = new AbortController(), record = {controller, control, action: message.action};
    pending.add(record);
    if (control) for (const item of pending) {
      if (item === record || (message.action === 'authCancel' && !['authBegin','authStatus'].includes(item.action))) continue;
      item.controller.abort(new BoundaryError(409, 'cancelled'));
    }
    const onClose = () => { if (!res.writableFinished) controller.abort(new BoundaryError(409, 'cancelled')); };
    req.once('aborted', onClose); res.once('close', onClose);
    let onAbort;
    const aborted = new Promise((resolve, reject) => {
      onAbort = () => reject(controller.signal.reason ?? new BoundaryError(409, 'cancelled'));
      controller.signal.addEventListener('abort', onAbort, {once: true});
    });
    const timeout = setTimeout(() => controller.abort(new BoundaryError(504, 'request_timeout')), limits.requestTimeoutMs);
    const work = Promise.resolve().then(() => {
      if (controller.signal.aborted || closing || res.destroyed) throw new BoundaryError(409, 'cancelled');
      if (message.action === 'searchGitHubProjects') return githubProjects.search(message.payload.query,{signal:controller.signal}).catch(error=>{if(error.name==='AbortError')throw error;throw new BoundaryError(502,'github_project_unavailable');});
      if (message.action === 'readGitHubProject') return githubProjects.read(message.payload.repository,{path:message.payload.path,offset:message.payload.offset,signal:controller.signal}).catch(error=>{if(error.name==='AbortError')throw error;throw new BoundaryError(502,'github_project_unavailable');});
      if (message.action === 'downloadDocument') return downloadDocument({...message.payload, signal: controller.signal});
      if (message.action === 'searchWeb') return searchWeb({...message.payload, signal: controller.signal});
      return connection.request({action: message.action, payload: {...message.payload, signal: controller.signal}});
    });
    // Do not release capacity on timeout alone: uncooperative work may still be billable.
    work.then(() => pending.delete(record), () => pending.delete(record));
    try {
      const result = await Promise.race([aborted, work]);
      send(res, 200, project ? project(result) : {ok: true, data: message.action==='downloadDocument'?result:sanitized(result)});
    }
    finally {
      clearTimeout(timeout); controller.signal.removeEventListener('abort', onAbort);
      req.off('aborted', onClose); res.off('close', onClose);
    }
  }
  async function serveStatic(req, res, pathname) {
    if (!['GET', 'HEAD'].includes(req.method)) throw new BoundaryError(405, 'method_not_allowed');
    if (staticReaders >= MAX_READERS) throw new BoundaryError(429, 'server_busy');
    const relative = pathname === '/' ? ENTRY : pathname.slice(1);
    const filename = await assetFile(root, relative);
    staticReaders++;
    let file;
    try {
      file = await open(filename, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
      const stat = await file.stat();
      const maxBytes=relative.startsWith('downloads/')||relative.startsWith('plugins/')?32*1024*1024:MAX_STATIC_BYTES;
      if (!stat.isFile() || stat.size > maxBytes || await assetFile(root, relative) !== filename) throw new BoundaryError(404, 'not_found');
      if (req.method === 'GET' && (relative === ENTRY || relative === 'knowledge-base.html' && (!req.headers['sec-fetch-mode'] || req.headers['sec-fetch-mode']==='navigate' && req.headers['sec-fetch-dest']!=='iframe'))) bootstrap(req, res);
      const body = req.method === 'HEAD' ? null : await file.readFile();
      if (body && body.length > maxBytes) throw new BoundaryError(404, 'not_found');
      if (res.destroyed) return;
      if(relative===ENTRY){
        const origins=new Set();let configFile;
        try{const configPath=await assetFile(root,'assets/product-services.json');configFile=await open(configPath,'r');if((await configFile.stat()).size<16384){const config=JSON.parse(await configFile.readFile('utf8'));origins.add('https://api.github.com');for(const value of [config.announcementsUrl,config.feedbackUrl,config.accountUrl]){try{const url=new URL(value);if(url.protocol==='https:'&&!url.username&&!url.password)origins.add(url.origin);}catch{}}}}catch{}finally{await configFile?.close();}
        res.setHeader('Content-Security-Policy',origins.size?CSP.replace("connect-src 'self'", "connect-src 'self' "+[...origins].join(' ')):CSP);

      }
      if(relative==='knowledge-base.html'){res.setHeader('Content-Security-Policy',CSP.replace("frame-ancestors 'none'","frame-ancestors 'self'"));res.setHeader('X-Frame-Options','SAMEORIGIN');}
      res.writeHead(200, {'Content-Type': staticType(relative), 'Content-Length': body ? body.length : stat.size});
      res.end(body);
    } catch (error) { throw error instanceof BoundaryError ? error : new BoundaryError(404, 'not_found'); }
    finally { await file?.close(); staticReaders--; }
  }
  let universityDirectory;
  async function handle(req, res) {
    for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
    try {
      if (closing) throw new BoundaryError(503, 'advisor_runtime_closed');
      if (!uniqueHeaders(req) || req.headers.host !== new URL(origin).host || req.socket.remoteAddress !== '127.0.0.1') throw new BoundaryError(403, 'host_denied');
      const pathname = pathnameOf(req.url);
      if (!sameOrigin(req)) throw new BoundaryError(403, 'origin_denied');
      if(pathname==='/api/universities'){
        if(req.method!=='GET')throw new BoundaryError(405,'method_not_allowed');
        try{
          universityDirectory??=await createUniversityDirectory();
          const params=new URL(req.url,origin).searchParams;
          return send(res,200,universityDirectory.search({query:params.get('q')||'',province:params.get('province')||'',level:params.get('level')||'',limit:Number(params.get('limit')||30),offset:Number(params.get('offset')||0)}));
        }catch{return send(res,503,{error:'学校目录暂不可用，请粘贴教务网址或从文件导入。'});}
      }
      if (['/health', '/api/health'].includes(pathname)) {
        if (req.method !== 'GET') throw new BoundaryError(405, 'method_not_allowed');
        return send(res, 200, {ok: true, app: 'mindstellar-web'});
      }
      if (pathname === '/api/knowledge/session') {
        if(req.method!=='GET')throw new BoundaryError(405,'method_not_allowed');
        if(!authenticated(req))throw new BoundaryError(401,'session_required');
        return send(res,200,{csrfToken:session.csrf,capabilities:{knowledgeFilesystem:!!knowledgeFilesystem,openAttachment:process.platform==='win32'}});
      }
      if (pathname === '/api/local-directory/session') {
        if(req.method!=='GET')throw new BoundaryError(405,'method_not_allowed');
        if(!authenticated(req))throw new BoundaryError(401,'session_required');
        return send(res,200,{csrfToken:session.csrf,available:typeof localDirectory?.request==='function'});
      }
      if (pathname.startsWith('/api/local-directory/')) {
        if(req.method!=='POST')throw new BoundaryError(405,'method_not_allowed');
        if(!authenticated(req))throw new BoundaryError(401,'session_required');
        if(req.headers.origin!==origin||!equal(req.headers['x-mindstellar-csrf'],session.csrf))throw new BoundaryError(403,'csrf_denied');
        if(!localDirectory?.request)throw new BoundaryError(404,'not_found');
        const action=pathname.slice('/api/local-directory/'.length);
        if(!['status','choose','use','list','read','write','remove'].includes(action))throw new BoundaryError(404,'not_found');
        if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']??'')||req.headers['content-encoding']!==undefined)throw new BoundaryError(415,'content_type_denied');
        if(readers>=MAX_READERS)throw new BoundaryError(429,'server_busy');
        readers++;
        try {
          const payload=await readJson(req,{...limits,maxBodyBytes:inputLimits?.maxBodyBytes??32*1024*1024},value=>{if(!plain(value))throw new BoundaryError(400,'request_invalid');return value;});
          try{return send(res,200,{ok:true,data:await localDirectory.request({action,payload})});}
          catch(error){const code=['EACCES','EPERM','ENOSPC','ENOENT'].includes(error?.code)?error.code:'directory_failed';return send(res,400,{ok:false,code});}
        } finally {readers--;}
      }
      if (pathname === '/api/runtime') {
        if (req.method !== 'GET') throw new BoundaryError(405, 'method_not_allowed');
        if (!authenticated(req)) throw new BoundaryError(401, 'session_required');
        const activeSession = session;
        // Read only status, within the same bounded/cancellable lane. No private status
        // fields or saved connection/account metadata become part of runtime discovery.
        return await dispatch(req, res, {action: 'status', payload: {}}, status => ({
          personalBackend: true,
          supportsSubscription: typeof status?.supportsSubscription === 'boolean' ? status.supportsSubscription : status?.capabilities?.subscription === true,
          runtime: 'personal-backend', csrfToken: activeSession.csrf,
          capabilities: {sameOrigin: true, cancellation: true, knowledgeFilesystem: !!knowledgeFilesystem, openAttachment: process.platform === 'win32', actions: Object.keys(FIELDS)}, limits,
        }));
      }
      if (pathname === '/api/github/projects') {
        if(req.method!=='GET')throw new BoundaryError(405,'method_not_allowed');
        if(!authenticated(req))throw new BoundaryError(401,'session_required');
        const query=new URL(req.url,origin).searchParams.get('q');
        return await dispatch(req,res,{action:'searchGitHubProjects',payload:{query}},result=>result);
      }
      if (pathname.startsWith('/api/flow/')) {
        if(!authenticated(req))throw new BoundaryError(401,'session_required');
        if(pathname==='/api/flow/status'){
          if(req.method!=='GET')throw new BoundaryError(405,'method_not_allowed');
          return send(res,200,{ok:true,data:flowMonitor.status()});
        }
        if(!['/api/flow/component','/api/flow/install','/api/flow/start','/api/flow/observe','/api/flow/rules','/api/flow/action','/api/flow/presentation','/api/flow/stop'].includes(pathname))throw new BoundaryError(404,'not_found');
        if(req.method!=='POST')throw new BoundaryError(405,'method_not_allowed');
        if(req.headers.origin!==origin||!equal(req.headers['x-mindstellar-csrf'],session.csrf))throw new BoundaryError(403,'csrf_denied');
        if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']??'')||req.headers['content-encoding']!==undefined)throw new BoundaryError(415,'content_type_denied');
        if(readers>=MAX_READERS)throw new BoundaryError(429,'server_busy');
        readers++;let payload;try{payload=await readJson(req,{...limits,maxBodyBytes:Math.min(limits.maxBodyBytes,128*1024)},value=>{if(!plain(value))throw new BoundaryError(400,'request_invalid');return value;});}finally{readers--;}
        if(pathname==='/api/flow/component'){const result=await relayComponent(payload);return send(res,result.ok?200:400,result);}
        const operation=pathname.slice('/api/flow/'.length),allowed={install:['browser'],start:['sessionId','rules'],observe:['token','browser','url'],rules:['rules'],action:['token','sessionId','eventId','choice'],presentation:['sessionId','eventId','deadline','phase'],stop:[]}[operation];
        if(Object.keys(payload).some(key=>!allowed.includes(key)))throw new BoundaryError(400,'request_invalid');
        try{const data=operation==='install'?await installFlowExtension(payload):operation==='start'?await flowMonitor.start(payload):operation==='observe'?flowMonitor.observe(payload):operation==='rules'?flowMonitor.rules(payload.rules):operation==='action'?flowMonitor.action(payload):operation==='presentation'?flowMonitor.presentation(payload):await flowMonitor.stop();return send(res,200,{ok:true,data});}
        catch(error){throw new BoundaryError(error.message==='flow_session_expired'?409:400,error.message==='flow_session_expired'?'flow_session_expired':'flow_request_invalid');}
      }
      if (pathname.startsWith('/api/knowledge/')) {
        if(req.method!=='POST')throw new BoundaryError(405,'method_not_allowed');
        if(!authenticated(req))throw new BoundaryError(401,'session_required');
        if(req.headers.origin!==origin||!equal(req.headers['x-mindstellar-csrf'],session.csrf))throw new BoundaryError(403,'csrf_denied');
        if(!knowledgeFilesystem)throw new BoundaryError(404,'not_found');
        if(pathname==='/api/knowledge/file/upload'){
          if(req.headers['content-type']!=='application/octet-stream'||req.headers['content-encoding']!==undefined)throw new BoundaryError(415,'content_type_denied');
          if(attachmentReaders>=2)throw new BoundaryError(429,'server_busy');
          const size=Number(req.headers['x-mindstellar-file-size']);if(!Number.isSafeInteger(size)||size<0||size>256*1024*1024)throw new BoundaryError(413,'payload_too_large');
          let name,mountId,relativePath,expectedRoot;try{name=decodeURIComponent(req.headers['x-mindstellar-filename']||'');mountId=decodeURIComponent(req.headers['x-mindstellar-mount']??'root');relativePath=decodeURIComponent(req.headers['x-mindstellar-relative-path']||'');expectedRoot=req.headers['x-mindstellar-root']===undefined?undefined:decodeURIComponent(req.headers['x-mindstellar-root']);}catch{throw new BoundaryError(400,'request_invalid');}
          attachmentReaders++;const chunks=[];let total=0;const timer=setTimeout(()=>req.destroy(),60000);
          try{for await(const chunk of req){total+=chunk.length;if(total>size)throw new BoundaryError(413,'payload_too_large');chunks.push(chunk);}if(total!==size)throw new BoundaryError(400,'request_invalid');const data=await knowledgeFilesystem.importUpload({name,mountId,relativePath,expectedRoot,bytes:Buffer.concat(chunks)});return send(res,200,{ok:true,data});}
          catch(error){if(error instanceof BoundaryError)throw error;return send(res,400,{ok:false,error:'knowledge_failed',message:error instanceof KnowledgeError?error.message:'文件导入失败，请检查目录权限后重试。'});}
          finally{clearTimeout(timer);attachmentReaders--;}
        }
        if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']??'')||req.headers['content-encoding']!==undefined)throw new BoundaryError(415,'content_type_denied');
        if(readers>=MAX_READERS)throw new BoundaryError(429,'server_busy');
        readers++;let payload;try{payload=await readJson(req,{...limits,maxBodyBytes:Math.min(limits.maxBodyBytes,20*1024*1024)},value=>{if(!plain(value))throw new BoundaryError(400,'request_invalid');return value;});}finally{readers--;}
        try{
          if(pathname==='/api/knowledge/file/binary'){
            const file=await knowledgeFilesystem.readBinary(payload.locator??{mountId:'root',relativePath:payload.relativePath},{expectedRoot:payload.expectedRoot});
            res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':file.bytes.length,'X-MindStellar-Filename':encodeURIComponent(file.name),'X-MindStellar-Fingerprint':file.fingerprint||'','X-MindStellar-Modified':String(file.modified||0)});res.end(file.bytes);return;
          }
          return send(res,200,{ok:true,data:await knowledgeFilesystem.request(pathname.slice('/api/knowledge/'.length),payload)});
        }
        catch(error){return send(res,400,{ok:false,error:'knowledge_failed',message:error instanceof KnowledgeError?error.message:'无法访问知识库目录，请检查目录是否存在和访问权限。'});}
      }
      if (pathname === '/api/attachments/open') {
        if(req.method!=='POST')throw new BoundaryError(405,'method_not_allowed');
        if(!authenticated(req))throw new BoundaryError(401,'session_required');
        if(req.headers.origin!==origin||!equal(req.headers['x-mindstellar-csrf'],session.csrf))throw new BoundaryError(403,'csrf_denied');
        if(req.headers['content-type']!=='application/octet-stream'||req.headers['content-encoding']!==undefined)throw new BoundaryError(415,'content_type_denied');
        if(attachmentReaders>=2)throw new BoundaryError(429,'server_busy');
        let name;try{name=decodeURIComponent(req.headers['x-mindstellar-filename']??'');}catch{throw new BoundaryError(400,'attachment_open_name_invalid');}
        const sizeText=req.headers['x-mindstellar-file-size'];if(!/^(?:0|[1-9]\d*)$/.test(sizeText??''))throw new BoundaryError(400,'attachment_open_size_invalid');
        const size=Number(sizeText);validateAttachmentOpen(name,size);
        if(req.headers['content-length']!==undefined&&Number(req.headers['content-length'])!==size)throw new BoundaryError(400,'attachment_open_incomplete');
        attachmentReaders++;const controller=new AbortController(),record={controller,control:false,action:'openAttachment'};pending.add(record);
        const abort=()=>{if(!res.writableFinished)controller.abort(new BoundaryError(409,'cancelled'));};
        const timer=setTimeout(()=>{controller.abort(new BoundaryError(504,'request_timeout'));req.destroy();},60000);req.once('aborted',abort);res.once('close',abort);
        try{const result=await openAttachment(req,{name,size,signal:controller.signal});if(!controller.signal.aborted)send(res,200,{ok:true,data:result});}
        finally{clearTimeout(timer);req.off('aborted',abort);res.off('close',abort);pending.delete(record);attachmentReaders--;}
        return;
      }
      if (pathname === '/api/advisor') {
        if (req.method !== 'POST') throw new BoundaryError(405, 'method_not_allowed');
        if (!authenticated(req)) throw new BoundaryError(401, 'session_required');
        if (req.headers.origin !== origin || !equal(req.headers['x-mindstellar-csrf'], session.csrf)) throw new BoundaryError(403, 'csrf_denied');
        if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? '') || req.headers['content-encoding'] !== undefined) throw new BoundaryError(415, 'content_type_denied');
        if (readers >= MAX_READERS) throw new BoundaryError(429, 'server_busy');
        readers++;
        let message;
        try { message = await readJson(req, limits); } finally { readers--; }
        if (closing || req.aborted || res.destroyed) throw new BoundaryError(409, 'cancelled');
        return await dispatch(req, res, message);
      }
      if (pathname.startsWith('/api/')) throw new BoundaryError(404, 'not_found');
      await serveStatic(req, res, pathname);
    } catch (error) {
      // Never copy messages, stack traces, request JSON, URLs or arbitrary provider codes.
      const code = error instanceof BoundaryError ? error.code : error?.name === 'AbortError' ? 'cancelled' :
        typeof error?.code === 'string' && Object.hasOwn(ADVISOR_ERRORS, error.code) ? error.code : 'advisor_failed';
      const status = error instanceof BoundaryError ? error.status : code === 'cancelled' ? 409 : 502;
      if (!res.headersSent && !res.destroyed) { res.removeHeader('Set-Cookie'); res.setHeader('Connection', 'close'); const diagnostic=safeDiagnostic(error?.diagnostic);send(res,status,{ok:false,error:code,...(Object.keys(diagnostic).length?{diagnostic}:{})}); }
      else if (!res.writableEnded) res.destroy();
      req.resume();
    }
  }
  const server = createServer({maxHeaderSize: 16_384, headersTimeout: 10_000, requestTimeout: 15_000, keepAliveTimeout: 2000}, (req, res) => { void handle(req, res); });
  server.maxConnections = 32;
  server.maxHeadersCount = 32;
  server.maxRequestsPerSocket = 100;
  server.on('connection', socket => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); });
  server.on('upgrade', (req, socket) => socket.destroy());
  server.on('clientError', (error, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); else socket.destroy(); });
  server.on('checkContinue', (req, res) => { res.setHeader('Connection', 'close'); deny(res, 417, 'request_invalid'); });
  try {
    await new Promise((resolve, reject) => {
      const failed = () => reject(new Error('server_start_failed'));
      server.once('error', failed);
      server.listen(port, '127.0.0.1', () => { server.off('error', failed); resolve(); });
    });
  } catch { server.close(); throw new Error('server_start_failed'); }
  server.on('error', () => {});
  origin = `http://127.0.0.1:${server.address().port}`;
  cookieName = `mindstellar_personal_${server.address().port}`;
  return Object.freeze({origin, entryUrl: origin + '/', close() {
    if (closePromise) return closePromise;
    closing = true; session = null;
    void flowMonitor.dispose();
    for (const item of pending) item.controller.abort(new BoundaryError(409, 'cancelled'));
    closePromise = new Promise(resolve => { server.close(() => resolve()); for (const socket of sockets) socket.destroy(); });
    return closePromise;
  }});
}
