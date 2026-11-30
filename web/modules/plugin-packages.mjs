export const PLUGIN_PACKAGE_MAX_BYTES = 32 * 1024 * 1024;
export const OFFICIAL_PLUGIN_IDS = Object.freeze(['ai-advisor', 'knowledge-base', 'skill-tree', 'theme-appearance', 'flow-focus']);
const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor']);
const encoder = new TextEncoder();

export class PluginPackageError extends Error {
  constructor(code, message) { super(message); this.name = 'PluginPackageError'; this.code = code; }
}
const fail = (code, message) => { throw new PluginPackageError(code, message); };
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
function keys(value, allowed) {
  if (!isRecord(value) || Object.keys(value).some(key => forbiddenKeys.has(key) || !allowed.includes(key))) fail('invalid_structure', '插件包格式不正确，请选择完整的 .mindplugin 文件。');
}
function string(value, label, max, empty = false) {
  if (typeof value !== 'string' || value.length > max || (!empty && !value.trim()) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) fail('invalid_metadata', `${label}格式不正确，请联系插件作者更新插件包。`);
  return value;
}
function validPath(path) {
  return typeof path === 'string' && path.length <= 240 && path.split('/').every(part => /^[a-zA-Z0-9_.-]+$/.test(part) && !['.', '..'].includes(part) && !forbiddenKeys.has(part));
}

export function validatePluginPackage(value, {allowOfficial = false, expectedId, maxBytes = PLUGIN_PACKAGE_MAX_BYTES} = {}) {
  keys(value, ['manifest', 'files']);
  const manifest = value.manifest;
  keys(manifest, ['schemaVersion', 'apiVersion', 'id', 'name', 'version', 'description', 'tags', 'kind', 'entry']);
  if (manifest.schemaVersion !== 1 || (manifest.apiVersion !== undefined && manifest.apiVersion !== 1)) fail('unsupported_version', '此插件需要其他版本的知星，请更新应用或选择兼容的插件包。');
  if (typeof manifest.id !== 'string' || manifest.id.length > 64 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(manifest.id) || forbiddenKeys.has(manifest.id)) fail('invalid_id', '插件标识格式不正确，请联系插件作者。');
  if (expectedId && manifest.id !== expectedId) fail('id_mismatch', '下载的插件与所选插件不一致，请重试。');
  string(manifest.name, '插件名称', 120);
  string(manifest.version, '插件版本', 64);
  if (!/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?(?:\+[a-zA-Z0-9.-]+)?$/.test(manifest.version)) fail('invalid_version', '插件版本格式不正确，请联系插件作者。');
  string(manifest.description, '插件介绍', 1200, true);
  if (!Array.isArray(manifest.tags) || manifest.tags.length > 12 || manifest.tags.some(tag => typeof tag !== 'string' || !tag.trim() || tag.length > 32 || /[\u0000-\u001f]/.test(tag))) fail('invalid_tags', '插件标签格式不正确，请联系插件作者。');
  if (!['official', 'sandbox'].includes(manifest.kind)) fail('invalid_kind', '不支持此类插件，请选择兼容的 .mindplugin 文件。');
  if (manifest.kind === 'official' && (!allowOfficial || !OFFICIAL_PLUGIN_IDS.includes(manifest.id))) fail('reserved_identity', '官方插件请从插件市场安装，不能通过文件导入。');
  if (manifest.kind === 'sandbox' && ((!allowOfficial && manifest.id === 'mindstellar-browser') || OFFICIAL_PLUGIN_IDS.includes(manifest.id) || manifest.tags.some(tag => /官方|official/i.test(tag)))) fail('reserved_identity', '导入的插件不能使用官方插件标识或官方标签。');
  if (manifest.entry !== (manifest.kind === 'official' ? 'entry.js' : 'index.html')) fail('invalid_entry', '插件入口不正确，请联系插件作者更新插件包。');
  if (!isRecord(value.files)) fail('invalid_files', '插件包缺少文件内容，请重新获取完整文件。');
  const paths = Object.keys(value.files);
  if (!paths.length || paths.length > 64 || paths.some(path => !validPath(path))) fail('invalid_path', '插件包含不支持的文件路径，请联系插件作者。');
  if (!Object.hasOwn(value.files, manifest.entry) || typeof value.files[manifest.entry] !== 'string' || !value.files[manifest.entry].trim()) fail('missing_entry', '插件包缺少入口文件，请重新获取完整文件。');
  let bytes = encoder.encode(JSON.stringify(manifest)).byteLength;
  for (const path of paths) {
    if (typeof value.files[path] !== 'string') fail('invalid_file', '插件文件必须为文本，请联系插件作者。');
    bytes += encoder.encode(value.files[path]).byteLength;
    if (bytes > maxBytes) fail('too_large', '插件包超过 32 MB，请选择较小的文件。');
  }
  const serialized = JSON.stringify({manifest, files: value.files});
  if (encoder.encode(serialized).byteLength > maxBytes) fail('too_large', '插件包超过 32 MB，请选择较小的文件。');
  return JSON.parse(serialized);
}

export function parsePluginPackage(text, options = {}) {
  if (typeof text !== 'string') fail('invalid_json', '无法读取插件包，请重新选择 .mindplugin 文件。');
  if (encoder.encode(text).byteLength > (options.maxBytes ?? PLUGIN_PACKAGE_MAX_BYTES)) fail('too_large', '插件包超过 32 MB，请选择较小的文件。');
  let value;
  try { value = JSON.parse(text); } catch { fail('invalid_json', '插件文件不是有效的 JSON，请重新获取 .mindplugin 文件。'); }
  return validatePluginPackage(value, options);
}
export const parseValidated = parsePluginPackage;

export async function sha256Text(text) {
  if (!globalThis.crypto?.subtle) fail('crypto_unavailable', '当前环境无法校验插件，请通过 HTTPS 或本机地址打开知星。');
  return [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', encoder.encode(text)))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function checkAbort(signal) { if (signal?.aborted) throw new DOMException('安装已取消', 'AbortError'); }

export async function downloadPluginPackage(url, {signal, onProgress = () => {}, expectedSha256, expectedId, allowOfficial = true, fetch: request = globalThis.fetch, maxBytes = PLUGIN_PACKAGE_MAX_BYTES} = {}) {
  if (typeof expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedSha256)) fail('missing_integrity', '此插件缺少完整性信息，请更新插件市场后重试。');
  checkAbort(signal);
  let response;
  try { response = await request(url, {signal, cache: 'no-cache', credentials: 'same-origin'}); }
  catch (error) { if (signal?.aborted || error?.name === 'AbortError') throw error; fail('download_failed', '插件下载失败，请检查网络后重试。'); }
  if (!response.ok) fail('download_failed', '插件下载失败，请检查网络或稍后重试。');
  const length = Number(response.headers.get('content-length'));
  const total = Number.isFinite(length) && length > 0 && !response.headers.get('content-encoding') ? length : null;
  if (total > maxBytes) { await response.body?.cancel(); fail('too_large', '插件包超过 32 MB，无法安装。'); }
  let loaded = 0;
  const chunks = [];
  const report = complete => onProgress({loaded, total: complete ? loaded : total, percent: complete ? 100 : total ? Math.min(99, Math.floor(loaded / total * 100)) : null});
  report(false);
  const reader = response.body?.getReader();
  try {
    if (!reader) fail('download_failed', '当前环境不支持插件下载，请更新浏览器后重试。');
    while (true) {
      checkAbort(signal);
      const {done, value} = await reader.read();
      if (done) break;
      loaded += value.byteLength;
      if (loaded > maxBytes) fail('too_large', '插件包超过 32 MB，无法安装。');
      chunks.push(value);
      report(false);
    }
  } catch (error) {
    await reader?.cancel().catch(() => {});
    if (error instanceof PluginPackageError || signal?.aborted || error?.name === 'AbortError') throw error;
    fail('download_failed', '插件下载中断，请检查网络后重试。');
  } finally { reader?.releaseLock(); }
  checkAbort(signal);
  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let text;
  try { text = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes); }
  catch { fail('invalid_encoding', '插件文件编码不正确，请重新下载。'); }
  if (await sha256Text(text) !== expectedSha256.toLowerCase()) fail('integrity_mismatch', '插件校验失败，文件可能不完整，请重新下载。');
  checkAbort(signal);
  const result = parsePluginPackage(text, {allowOfficial, expectedId, maxBytes});
  report(true);
  return result;
}

function storageError(error) {
  if (error instanceof PluginPackageError) return error;
  return new PluginPackageError('storage_failed', error?.name === 'QuotaExceededError' ? '本地空间不足，请清理空间后重试。已有插件与数据已保留。' : '无法保存或读取插件，请检查浏览器存储权限后重试。');
}

export function createPluginPackageStore({name = 'mindstellar-plugin-packages', indexedDB = globalThis.indexedDB} = {}) {
  let pending;
  function connect() {
    if (!pending) pending = new Promise((resolve, reject) => {
      if (!indexedDB) return reject(storageError());
      let blocked = false;
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains('packages')) request.result.createObjectStore('packages', {keyPath: 'manifest.id'}); };
      request.onsuccess = () => { const db = request.result; if (blocked) { db.close(); return; } db.onversionchange = () => { db.close(); pending = undefined; }; resolve(db); };
      request.onerror = () => reject(storageError(request.error));
      request.onblocked = () => { blocked = true; reject(new PluginPackageError('storage_blocked', '插件存储正在升级，请关闭其他知星标签页后重试。')); };
    }).catch(error => { pending = undefined; throw error; });
    return pending;
  }
  async function transaction(mode, operation) {
    const db = await connect();
    return new Promise((resolve, reject) => {
      let tx, result, failure;
      try {
        tx = db.transaction('packages', mode);
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(storageError(failure || tx.error));
        tx.onerror = () => { failure ||= tx.error; };
        operation(tx.objectStore('packages'), value => { result = value; }, error => { failure = error; tx.abort(); });
      } catch (error) { try { tx?.abort(); } catch {} reject(storageError(error)); }
    });
  }
  return {
    async list() { return transaction('readonly', (table, done) => { const request = table.getAll(); request.onsuccess = () => done(request.result); }); },
    async has(id) { return transaction('readonly', (table, done) => { const request = table.count(id); request.onsuccess = () => done(request.result > 0); }); },
    async get(id) { return transaction('readonly', (table, done) => { const request = table.get(id); request.onsuccess = () => done(request.result || null); }); },
    async put(value, {createOnly = false} = {}) {
      const normalized = validatePluginPackage(value, {allowOfficial: true});
      return transaction('readwrite', (table, done, abort) => {
        const save = () => {
          const write = createOnly ? table.add(normalized) : table.put(normalized);
          write.onsuccess = () => {
            const read = table.get(normalized.manifest.id);
            read.onsuccess = () => {
              if (JSON.stringify(read.result) !== JSON.stringify(normalized)) return abort(new PluginPackageError('storage_verify_failed', '插件保存校验失败，请重试。已有插件与数据已保留。'));
              done(read.result);
            };
          };
        };
        if (!createOnly) return save();
        const cursor = table.openCursor();
        cursor.onsuccess = () => {
          const row = cursor.result;
          if (!row) return save();
          const current = row.value.manifest;
          if (current.id === normalized.manifest.id || current.name.trim() === normalized.manifest.name.trim()) {
            return abort(new PluginPackageError('plugin_exists', '本机已有同名或同标识插件，请使用其他名称和标识。'));
          }
          row.continue();
        };
      });
    },
    async remove(id) { return transaction('readwrite', (table, done) => { const request = table.delete(id); request.onsuccess = () => done(true); }); },
    async close() { const db = await pending; db?.close(); pending = undefined; },
  };
}
