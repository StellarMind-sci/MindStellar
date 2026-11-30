import { readImportBackup } from './timetable-importers.mjs';
import { createLocalDirectoryService, directoryError, stateFingerprint } from './local-directory-service.mjs';
import { createDirectoryManager } from './local-directory-adapters.mjs';

// These browser-only records deliberately live outside the application backup.
export const AUTOMATIC_BACKUP_KEY = 'mindstellar.data-management.auto.v1';
export const RESTORE_GUARD_KEY = 'mindstellar.data-management.before-restore.v1';
export const RAW_PROTECTION_SCHEMA = 'mindstellar.raw-protection.v1';
const RETENTION = 7;
const MAX_BACKUP_FILE_BYTES = 30 * 1024 * 1024;
const clone = value => JSON.parse(JSON.stringify(value));
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const messageOf = error => String(error?.message || error);

function withDefaults(defaults, value) {
  if (!object(defaults) || !object(value)) return clone(value);
  // Object.fromEntries treats __proto__ as data, never as a prototype setter.
  return Object.fromEntries([...new Set([...Object.keys(defaults), ...Object.keys(value)])].map(key =>
    [key, Object.hasOwn(value, key)
      ? withDefaults(defaults[key], value[key]) : clone(defaults[key])],
  ));
}

export function previewDataBackup(text) {
  const parsed = readImportBackup(text);
  if (!parsed.data) throw new Error('这是单独的课表或计划备份，请前往「课表」导入；数据管理只恢复完整备份。');
  const data = parsed.data;
  return {
    data,
    summary: {
      tasks: data.tasks.length, sessions: data.sessions.length, events: data.events.length,
      plans: parsed.plans.length, sleepRecords: data.sleepRecords?.length || 0,
      exerciseRecords: data.exerciseRecords?.length || 0,
    },
  };
}

/**
 * Pure browser-storage service. `storage` may be a Storage-compatible object or
 * a getter (so denied localStorage access is handled at the actual operation).
 * api.replace must persist transactionally and roll back on rejection. This
 * module never mutates getState() or tries a second, unsafe rollback write.
 * File bridges return {status: saved|downloaded|shared|cancelled|failed|unsupported}.
 */
export function createDataManagementService(api, { storage = () => globalThis.localStorage } = {}) {
  let restoring = false;
  const native = () => Boolean(api.isNative?.());
  const store = () => {
    const value = typeof storage === 'function' ? storage() : storage;
    if (!value?.getItem || !value?.setItem) throw new Error('浏览器存储不可用。');
    return value;
  };
  const today = () => {
    const date = api.today();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('本地日期无效。');
    return date;
  };
  const validateSnapshot = (value, {allowRaw = false} = {}) => {
    if (!object(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value.date)
      || typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt))) throw new Error('本地副本信息损坏。');
    if (value.kind === 'raw-protection') {
      if (!allowRaw || !object(value.data) || typeof value.validationError !== 'string' || !value.validationError
        || Object.keys(value).some(key => !['date','createdAt','kind','validationError','data'].includes(key))) throw new Error('原始保护副本信息无效，未将其作为可恢复备份读取。');
    } else {
      if (value.kind !== undefined && value.kind !== 'validated-backup') throw new Error('本地副本类型无效。');
      previewDataBackup(JSON.stringify(value.data));
    }
    return value;
  };
  function readJSON(key) {
    const raw = store().getItem(key);
    if (raw === null) return null;
    try {
      const value = JSON.parse(raw);
      if (!object(value)) throw new Error('invalid record');
      return value;
    }
    catch { throw new Error('本地副本记录损坏，未覆盖原记录。'); }
  }
  function readArchive() {
    const value = readJSON(AUTOMATIC_BACKUP_KEY);
    if (value === null) return { version: 1, enabled: false, snapshots: [] };
    if (value.version !== 1 || typeof value.enabled !== 'boolean' || !Array.isArray(value.snapshots)
      || value.snapshots.length > RETENTION) throw new Error('本地副本记录损坏，未覆盖原记录。');
    value.snapshots.forEach(validateSnapshot);
    if (new Set(value.snapshots.map(s => s.date)).size !== value.snapshots.length) throw new Error('本地副本日期重复，未覆盖原记录。');
    return value;
  }
  const write = (key, value) => store().setItem(key, JSON.stringify(value));
  const capture = ({allowRaw = false} = {}) => {
    // Serialize once before validation: the guard preserves exactly the current JSON,
    // including unknown fields. It is never silently normalized into a restore target.
    const serialized = JSON.stringify(api.getState());
    const snapshot = {date: today(), createdAt: new Date().toISOString()};
    try { return {...snapshot, data: previewDataBackup(serialized).data}; }
    catch (error) {
      if (!allowRaw) throw error;
      const data = JSON.parse(serialized);
      if (!object(data)) throw new Error('当前数据无法保存为原始保护副本，未更改数据。');
      return {...snapshot, kind:'raw-protection', validationError:messageOf(error), data};
    }
  };

  async function sendFile(data, filename, share = false, raw = false) {
    let result;
    try {
      const bridge = share ? api.shareFile : api.saveFile;
      result = bridge ? await bridge({ blob: new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), filename })
        : { status: 'unsupported' };
    } catch (error) {
      result = { status: error?.name === 'AbortError' ? 'cancelled' : 'failed', message: messageOf(error) };
    }
    const messages = {
      saved: raw ? '原始保护副本已保存，不能直接恢复。' : '备份文件已保存。', downloaded: raw ? '已请求下载原始保护副本；请在下载列表确认，文件不能直接恢复。' : '已请求浏览器下载；请在下载列表中确认文件。',
      shared: '已交给系统分享；请在目标应用中确认。', cancelled: '已取消，未确认文件保存或分享。',
      failed: '文件操作失败。', unsupported: '当前环境不支持此文件操作。',
    };
    const status = result?.status;
    if (!Object.hasOwn(messages, status)) result = { status: 'unconfirmed' };
    api.toast?.((messages[result.status] || '未收到文件操作完成确认，请检查保存或分享结果。')
      + (result.status === 'failed' && result.message ? ' ' + result.message : ''));
    return result;
  }
  function getStatus() {
    if (native()) return { available: false, enabled: false, retention: RETENTION, snapshots: [] };
    const archive = readArchive();
    return { available: true, ...archive, retention: RETENTION, snapshots: archive.snapshots.slice().sort((a, b) => b.date.localeCompare(a.date)) };
  }
  function setAutomaticBackupEnabled(enabled) {
    if (native()) throw new Error('原生端主数据不在浏览器中，请使用已有原生备份功能。');
    if (typeof enabled !== 'boolean') throw new Error('自动副本开关无效。');
    const archive = readArchive();
    write(AUTOMATIC_BACKUP_KEY, { ...archive, enabled });
  }
  async function checkAutomaticBackup() {
    if (native()) return { status: 'native' };
    if (restoring) return { status: 'busy' };
    const archive = readArchive();
    if (!archive.enabled) return { status: 'disabled' };
    if (archive.snapshots.some(s => s.date === today())) return { status: 'exists' };
    const snapshot = capture();
    const snapshots = [snapshot, ...archive.snapshots].sort((a, b) => b.date.localeCompare(a.date)).slice(0, RETENTION);
    // setItem replaces one complete envelope atomically. Never remove old keys
    // or prune the old archive before the replacement has been accepted.
    write(AUTOMATIC_BACKUP_KEY, { ...archive, snapshots });
    return { status: 'created', snapshot };
  }
  function getSnapshot(date) {
    const snapshot = readArchive().snapshots.find(s => s.date === date);
    if (!snapshot) throw new Error('本地副本不存在或已超出保留范围，请刷新列表。');
    return snapshot;
  }
  function getGuard() {
    const guard = readJSON(RESTORE_GUARD_KEY);
    return guard === null ? null : validateSnapshot(guard, {allowRaw:true});
  }
  async function restoreBackup(text, {expectedState} = {}) {
    if (restoring) throw new Error('数据恢复进行中，请等待完成。');
    const preview = previewDataBackup(text);
    if (typeof api.replace !== 'function') throw new Error('当前环境未提供事务式完整恢复接口，未更改数据。');
    restoring = true;
    try {
      const next = withDefaults(api.getDefaults?.() || {}, preview.data);
      const guard = capture({allowRaw:true});
      if (expectedState !== undefined && JSON.stringify(guard.data) !== JSON.stringify(expectedState)) {
        throw new Error('读取目录期间当前数据已更新，请查看历史版本后选择恢复。');
      }
      try { write(RESTORE_GUARD_KEY, guard); }
      catch (error) { throw new Error('无法保存恢复前保护副本，未更改当前数据。请释放浏览器存储空间或允许本地存储后重试。', {cause:error}); }
      const result = await api.replace(next, {expectedState:guard.data});
      if (result === false || result?.ok === false || result?.status === 'failed') throw new Error('持久化未完成，恢复失败。');
      const warning = [result?.warning, guard.kind === 'raw-protection' ? '恢复前数据未通过校验，已保留原始保护副本；该副本仅供导出排查，不能直接恢复。' : ''].filter(Boolean).join(' ');
      api.toast?.(warning ? '完整数据已恢复；' + warning : '完整数据已恢复；恢复前保护副本仍可导出。');
      return { status: 'restored', ...(warning ? { warning } : {}) };
    } finally { restoring = false; }
  }
  return {
    getStatus, getSnapshot, getGuard, setAutomaticBackupEnabled, checkAutomaticBackup,
    previewBackup: previewDataBackup, restoreBackup,
    exportBackup: () => sendFile(capture().data, `mindstellar-backup-${today()}.json`),
    shareBackup: () => sendFile(capture().data, `mindstellar-backup-${today()}.json`, true),
    exportSnapshot: date => sendFile(getSnapshot(date).data, `mindstellar-local-snapshot-${date}.json`),
    exportGuard: () => {
      const guard = getGuard();
      if (!guard) throw new Error('还没有恢复前保护副本。');
      return guard.kind === 'raw-protection'
        ? sendFile({schema:RAW_PROTECTION_SCHEMA, ...guard}, `mindstellar-before-restore-raw-${guard.date}.json`, false, true)
        : sendFile(guard.data, `mindstellar-before-restore-${guard.date}.json`);
    },
  };
}

const STYLES = `
.msdm,.msdm-dialog{--dm-ink:var(--text);--dm-muted:var(--text-muted);--dm-line:var(--border);--dm-paper:var(--bg-card);color:var(--dm-ink);font:calc(14px * var(--appearance-font-scale, 1))/1.6 var(--sans);box-sizing:border-box;text-align:left}
.msdm *,.msdm-dialog *{box-sizing:border-box}
.msdm{background:var(--dm-paper);border:1px solid var(--dm-line);border-radius:24px;padding:clamp(16px,3vw,28px);max-width:1040px;margin:0 auto}
.msdm h2,.msdm h3,.msdm-dialog h2,.msdm-dialog h3{color:var(--dm-ink);margin:0 0 8px;font-weight:650}
.msdm h2,.msdm-dialog h2{font-size:calc(22px * var(--appearance-font-scale, 1))}.msdm h3,.msdm-dialog h3{font-size:calc(17px * var(--appearance-font-scale, 1))}
.msdm p,.msdm-dialog p{margin:6px 0 14px}.msdm-muted{color:var(--dm-muted)}
.msdm-heading,.msdm-row,.msdm-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.msdm-heading{margin-bottom:22px}.msdm-heading>div{flex:1;min-width:0}
.msdm-icon{background:var(--accent-soft);border-radius:17px;display:inline-flex;padding:12px;color:var(--accent-ink)}
.msdm-card h3{display:flex;align-items:center;gap:8px}.msdm-icon{display:inline-flex;flex-shrink:0}.msdm-icon svg,.msdm-button svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
.msdm-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.msdm-card{background:var(--bg-card);border:1px solid var(--dm-line);border-radius:20px;padding:20px;min-width:0}
.msdm-card-wide{grid-column:1/-1}.msdm-row{justify-content:space-between}.msdm-actions{margin-top:14px}
.msdm .msdm-button,.msdm-dialog .msdm-button{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:7px;background:var(--bg-card);border:1px solid var(--border);border-radius:13px;color:var(--accent-ink);font:inherit;padding:10px 15px;min-height:44px;cursor:pointer;white-space:normal}
.msdm .msdm-primary{background:var(--accent-soft);border-color:var(--border)}.msdm .msdm-blue{background:var(--bg-card);border-color:var(--border);color:var(--text-muted)}
.msdm-dialog .msdm-warm{background:var(--accent-soft);border-color:var(--border);color:var(--text-muted)}
.msdm-button:disabled{opacity:.5;cursor:wait}.msdm-button:focus-visible,.msdm-toggle input:focus-visible,.msdm-dialog input:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.msdm-toggle{display:flex;align-items:center;gap:10px;cursor:pointer;min-height:44px}.msdm-toggle input{appearance:auto;width:20px;height:20px;accent-color:#638066;flex-shrink:0}
.msdm-notice{background:var(--accent-soft);color:var(--text-muted);border-radius:13px;padding:12px 14px}.msdm-status{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:12px;color:var(--text-muted)}
.msdm-list{padding:0;margin:14px 0 0;list-style:none}.msdm-list li{border-top:1px solid var(--dm-line);padding:14px 0;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
.msdm-list .msdm-actions{margin:0}.msdm-empty{border:1px dashed var(--border);border-radius:14px;padding:20px;margin-top:14px;color:var(--dm-muted)}
.msdm-dialog{position:fixed;inset:0;border:1px solid var(--dm-line);border-radius:24px;padding:24px;background:var(--dm-paper);width:min(600px,calc(100vw - 28px));max-height:calc(100dvh - 40px);overflow:auto;margin:auto;box-shadow:0 20px 90px color-mix(in srgb, var(--accent) 15%, transparent)}
.msdm-dialog::backdrop{background:color-mix(in srgb, var(--accent) 40%, transparent);backdrop-filter:blur(3px)}
.msdm-file{display:block;width:100%;padding:12px;background:var(--bg-card);border:1px solid var(--dm-line);border-radius:12px;color:var(--dm-ink);margin:12px 0}
.msdm-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}.msdm-summary div{background:var(--bg-card);border-radius:12px;padding:12px}.msdm-summary dt{color:var(--dm-muted);font-size:calc(12px * var(--appearance-font-scale, 1))}.msdm-summary dd{margin:0;font-size:calc(22px * var(--appearance-font-scale, 1));font-weight:600}
.msdm-confirm{margin-top:16px;border:1px solid var(--border);border-radius:14px;background:var(--bg-card);padding:16px}.msdm-filename{overflow-wrap:anywhere}
@media(max-width:560px){.msdm-grid{grid-template-columns:1fr}.msdm-card{padding:16px}.msdm-dialog{padding:18px}.msdm-actions{gap:8px}.msdm-summary{grid-template-columns:repeat(2,minmax(0,1fr))}}

@media(max-width:700px){.msdm-summary{grid-template-columns:1fr}.msdm-actions{flex-wrap:wrap}}
`;
const instances = new WeakMap();

/** Call after DOM ready; render(host) belongs inside main's settings panel.
 * Daily browser archives check on focus/visibility; directory backups respond to
 * successful state changes with bounded debounce. No timer-tick writes.
 */
export function initializeDataManagement(api) {
  if (instances.has(api)) return instances.get(api);
  const service = createDataManagementService(api);
  const directoryManager = createDirectoryManager();
  const directory = createLocalDirectoryService({
    getState:api.getState,validate:previewDataBackup,
    restore:(text,expectedState)=>service.restoreBackup(text,{expectedState}),
    isPristine:async state=>{
      if(api.isDirectoryPrimaryPristine?.(state))return true;
      const defaults=api.getDirectoryStartupState ? api.getDirectoryStartupState() : api.getDefaults?.();
      return Boolean(defaults)&&await stateFingerprint(state)===await stateFingerprint(defaults);
    },
    persist:adapter=>directoryManager.persist(adapter),onStatus:()=>redraw()
  });
  let host = null, dialog = null, checking = null, notice = '', actionBusy = false;
  const doc = globalThis.document;
  const esc = value => api.escape ? api.escape(String(value)) : String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = name => `<span aria-hidden="true" class="msdm-icon">${api.icon?.(name) || '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="5"/><path d="M8 12h8M12 8v8"/></svg>'}</span>`;
  const button = (action, label, extra = '') => `<button type="button" class="msdm-button ${extra}" data-dm-action="${action}">${icon(({export:'download',share:'share',import:'upload',check:'refresh','directory-choose':'folder','directory-retry':'refresh','directory-history':'history','directory-recover':'folder','directory-confirm-current':'check','directory-clean-confirm':'trash','snapshot-export':'download','snapshot-preview':'file','guard-export':'download','guard-preview':'shield',restore:'restore','confirm-restore':'check','cancel-confirm':'arrowLeft',close:'close'})[action]||'file')}${label}</button>`;
  function ensureStyle() {
    if (doc && !doc.querySelector('style[data-mindstellar-data-management]')) {
      const style = doc.createElement('style');
      style.dataset.mindstellarDataManagement = '';
      style.textContent = STYLES;
      doc.head.append(style);
    }
  }
  function displayError(error) {
    notice = '操作未完成：' + messageOf(error);
    api.toast?.(notice);
    redraw();
  }
  function summaryHTML(summary) {
    const labels = { tasks: '任务', sessions: '学习记录', events: '事务', plans: '课表计划', sleepRecords: '睡眠记录', exerciseRecords: '运动记录' };
    return `<dl class="msdm-summary">${Object.entries(labels).map(([key, label]) => `<div><dt>${label}</dt><dd>${summary[key]}</dd></div>`).join('')}</dl>`;
  }
  function redraw() {
    if (!host) return;
    const focusedAction=host.contains(doc.activeElement)?doc.activeElement?.dataset.dmAction:null;
    let status, storageError = '', guard = null, guardError = '';
    try { status = service.getStatus(); } catch (error) { storageError = messageOf(error); }
    try { guard = service.getGuard(); } catch (error) { guardError = messageOf(error); }
    const native = status?.available === false;
    const dir=directory.status();
    const dirLabel={unconfigured:'尚未选择目录',checking:'正在检查目录',ready:'等待首次备份',saving:'正在更新备份',pending:'备份待更新',updated:'备份已更新',different:'目录备份与当前数据不同，可查看历史版本',error:'备份未更新'}[dir.phase];
    host.innerHTML = `<section class="msdm" aria-label="数据管理">
      <div class="msdm-heading">${icon('database')}<div><h2>数据管理</h2><p class="msdm-muted">留一份安心的副本，让学习记录妥善保存。</p></div></div>
      <div class="msdm-grid">
        <section class="msdm-card msdm-card-wide" aria-label="本地数据目录"><h3>${icon('folder')}本地数据目录</h3>
          <p class="msdm-status">${esc(dir.directory||'未选择目录')}</p><p class="msdm-muted" role="status">${esc(dir.dataSaved?'数据已保存 · '+new Date(dir.dataSaved).toLocaleTimeString():'主数据保存在当前设备')} · ${esc(dirLabel)}</p>
          ${dir.lastSuccess?`<p class="msdm-muted">上次成功：${esc(new Date(dir.lastSuccess).toLocaleString())} · 保留当前版和上一版</p>`:''}
          ${dir.error?`<p class="msdm-notice" role="alert">${esc(dir.error)}</p>`:''}
          <div class="msdm-actions">${button('directory-choose',dir.directory?'更换目录':'选择目录','msdm-primary')}${dir.directory?button('directory-retry',dir.phase==='different'?'保留当前数据':dir.phase==='error'?'重试备份':'立即备份')+button('directory-history','历史版本'):''}${button('directory-recover','从目录恢复')}</div>
        </section>
        <section class="msdm-card"><h3>${icon('database')}完整数据备份</h3><p class="msdm-muted">导出当前任务、学习记录、课表、提醒、重要事件与设置。浏览器本地副本不包含在文件中。</p><div class="msdm-actions">${button('export', '导出备份', 'msdm-primary')}${button('share', '系统分享', 'msdm-blue')}</div></section>
        <section class="msdm-card"><h3>${icon('upload')}从文件恢复</h3><p class="msdm-muted">先校验并预览，再确认替换全部数据。单独的课表或计划请到课表页导入。</p><div class="msdm-actions">${button('import', '选择备份文件')}</div></section>
        <section class="msdm-card msdm-card-wide"><div class="msdm-row"><div><h3>${icon('calendar')}浏览器每日自动副本</h3><p class="msdm-muted">${native ? '原生主存储已启用：此处不可用，请使用已有原生备份功能。' : `保留最近 ${RETENTION} 份每日副本 · 当前 ${status?.snapshots.length ?? '—'} 份`}</p></div>
          <label class="msdm-toggle"><input type="checkbox" data-dm-auto ${status?.enabled ? 'checked' : ''} ${native || storageError ? 'disabled' : ''}>启用每日副本</label></div>
          <p class="msdm-notice">仅在打开页面或返回页面时检查，每个本地日期最多保存一次。页面关闭后不会运行。这是浏览器数据，不是磁盘备份；清理浏览器数据或更换设备会丢失，请另行导出文件。</p>
          ${storageError ? `<p class="msdm-status" role="alert">浏览器存储不可用：${esc(storageError)}；未覆盖已有副本。</p>` : ''}
          ${!native && status ? (status.snapshots.length ? `<ul class="msdm-list">${status.snapshots.map(snapshot => `<li data-dm-snapshot="${esc(snapshot.date)}"><div><strong>${esc(snapshot.date)}</strong><div class="msdm-muted">${esc(snapshot.createdAt)} · ${snapshot.data.tasks.length} 个任务 / ${snapshot.data.sessions.length} 条学习记录</div></div><div class="msdm-actions">${button('snapshot-export', '导出文件')}${button('snapshot-preview', '预览恢复')}</div></li>`).join('')}</ul>` : '<div class="msdm-empty">还没有本地副本。启用后将在页面检查时保存；关闭开关不会删除已有副本。</div>') : ''}
          ${!native ? `<div class="msdm-actions">${button('check', '立即检查')}</div>` : ''}
        </section>
        <section class="msdm-card msdm-card-wide"><h3>${icon('shield')}恢复前保护副本</h3><p class="msdm-muted">每次确认恢复前，先保存当时的完整数据；这里只保留最近一次保护副本，不占每日 7 份名额。它也属于浏览器数据。</p>
          ${guard ? `<p>${esc(guard.date)} · ${esc(guard.createdAt)}</p><div class="msdm-actions">${button('guard-export', '导出保护副本')}${guard.kind === 'raw-protection' ? '<span class="msdm-muted">原始保护副本 · 未通过校验，仅供排查，不能直接恢复</span>' : button('guard-preview', '预览保护副本')}</div>` : `<p class="msdm-muted">${esc(guardError || '尚未执行数据恢复，没有保护副本。')}</p>`}
        </section>
      </div><p class="msdm-status" role="status" aria-live="polite">${esc(notice)}</p>
    </section>`;
    host.querySelector('[data-dm-auto]').addEventListener('change', async event => {
      event.target.disabled = true;
      try {
        service.setAutomaticBackupEnabled(event.target.checked);
        notice = event.target.checked ? '每日自动副本已启用。' : '每日自动副本已关闭，已有副本仍保留。';
        await checkAutomaticBackup();
      } catch (error) { displayError(error); }
      redraw();
    });
    host.querySelectorAll('[data-dm-action]').forEach(element => element.addEventListener('click', async () => {
      if (actionBusy) return;
      actionBusy = true; element.disabled = true;
      try {
        const action = element.dataset.dmAction;
        const date = element.closest('[data-dm-snapshot]')?.dataset.dmSnapshot;
        if (action === 'export') await service.exportBackup();
        if (action === 'share') await service.shareBackup();
        if (action === 'import') openImport();
        if (action === 'check') await checkAutomaticBackup();
        if (action === 'snapshot-export') await service.exportSnapshot(date);
        if (action === 'guard-export') await service.exportGuard();
        if (action === 'snapshot-preview') openPreview(JSON.stringify(service.getSnapshot(date).data), `本地副本 · ${date}`);
        if (action === 'guard-preview') openPreview(JSON.stringify(service.getGuard().data), '恢复前保护副本');
        if (action === 'directory-choose') {const selected=await directoryManager.pick();if(selected)await directory.switchDirectory(selected);}
        if (action === 'directory-retry') {await directory.authorize();if(directory.status().phase==='different')openDirectoryConflict();else await directory.flush();}
        if (action === 'directory-history') await openDirectoryHistory();
        if (action === 'directory-recover') {const selected=await directoryManager.pick();if(selected)await openDirectoryHistory(selected);}
      } catch (error) { displayError(element.dataset.dmAction.startsWith('directory-')?directoryError(error):error); }
      finally { actionBusy = false; element.disabled = false; redraw(); }
    }));
    host.querySelectorAll('[data-dm-action]').forEach(element=>{element.disabled=actionBusy;});
    if(focusedAction)host.querySelector(`[data-dm-action="${focusedAction}"]`)?.focus({preventScroll:true});
  }
  function createDialog(title, fileInput) {
    if (!doc) throw new Error('恢复预览需要浏览器页面。');
    if (dialog?.open) { dialog.focus(); return null; }
    ensureStyle();
    dialog = doc.createElement('dialog');
    const current = dialog;
    current.className = 'msdm-dialog';
    current.setAttribute('aria-label', title);
    current.innerHTML = `<div class="msdm-row"><h2>${esc(title)}</h2>${button('close', '关闭')}</div>
      ${fileInput ? '<label>选择完整备份 JSON<input class="msdm-file" type="file" accept=".json,application/json" data-dm-file></label>' : ''}
      <p class="msdm-status" role="status" aria-live="polite" data-dm-import-status></p><div data-dm-preview></div>`;
    current.querySelector('[data-dm-action=close]').addEventListener('click', () => current.close());
    current.addEventListener('close', () => { current.remove(); if (dialog === current) dialog = null; });
    doc.body.append(current); current.showModal();
    return current;
  }
  function fillPreview(current, text, name, {resolveDirectory=false}={}) {
    const previewHost = current.querySelector('[data-dm-preview]');
    const status = current.querySelector('[data-dm-import-status]');
    previewHost.replaceChildren(); status.textContent = '';
    let preview;
    try { preview = service.previewBackup(text); }
    catch (error) { status.textContent = messageOf(error); return; }
    previewHost.innerHTML = `<h3>完整数据预览</h3><p class="msdm-filename">${esc(name)}</p><p class="msdm-muted">文件格式版本 ${preview.data.version} · 尚未更改当前数据</p>${summaryHTML(preview.summary)}<p>恢复会替换全部任务、学习记录、课表及设置，不是合并。</p>${button('restore', '恢复全部数据', 'msdm-warm')}<div data-dm-confirm></div>`;
    const restore = previewHost.querySelector('[data-dm-action=restore]');
    const confirmHost = previewHost.querySelector('[data-dm-confirm]');
    restore.addEventListener('click', () => {
      restore.disabled = true;
      confirmHost.innerHTML = `<section class="msdm-confirm" aria-label="二次确认"><h3>确认替换当前全部数据？</h3><p>将先写入恢复前保护副本；保护副本或数据保存失败时，不继续恢复。</p><div class="msdm-actions">${button('cancel-confirm', '返回预览')}${button('confirm-restore', '确认替换全部数据', 'msdm-warm')}</div></section>`;
      const cancel = confirmHost.querySelector('[data-dm-action=cancel-confirm]');
      cancel.focus();
      cancel.addEventListener('click', () => { confirmHost.replaceChildren(); restore.disabled = false; restore.focus(); });
      confirmHost.querySelector('[data-dm-action=confirm-restore]').addEventListener('click', async () => {
        current.querySelectorAll('button,input').forEach(el => { el.disabled = true; });
        const preventCancel = event => event.preventDefault();
        current.addEventListener('cancel', preventCancel);
        status.textContent = '正在保存保护副本并恢复，请稍候…';
        try {
          const result = await service.restoreBackup(text);
          notice = result.warning || '完整数据已恢复；可导出恢复前保护副本。';
          try {await directory.flush({resolveConflict:resolveDirectory});} catch(error) {notice='完整数据已恢复；'+directoryError(error).message;}
          current.close();
        } catch (error) {
          status.textContent = '恢复未完成，原数据已保留：' + messageOf(error);
          confirmHost.replaceChildren();
        } finally {
          current.removeEventListener('cancel', preventCancel);
          current.querySelectorAll('button,input').forEach(el => { el.disabled = false; });
          redraw();
        }
      });
    });
  }
  function openImport() {
    const current = createDialog('导入完整备份', true);
    if (!current) return;
    let revision = 0;
    current.querySelector('[data-dm-file]').addEventListener('change', async event => {
      const ticket = ++revision;
      current.querySelector('[data-dm-preview]').replaceChildren();
      const status = current.querySelector('[data-dm-import-status]');
      status.textContent = '';
      const file = event.target.files?.[0];
      if (!file) return;
      if (file.size > MAX_BACKUP_FILE_BYTES) {
        status.textContent = '备份文件超过 30 MB，未读取文件；请使用不超过 30 MB 的完整备份。';
        return;
      }
      status.textContent = '正在读取并校验备份…';
      try {
        const text = await file.text();
        if (ticket !== revision || !current.open) return;
        fillPreview(current, text, file.name);
      } catch (error) { if (ticket === revision && current.open) status.textContent = '文件读取失败：' + messageOf(error); }
    });
  }
  function openPreview(text, name) {
    const current = createDialog('恢复副本', false);
    if (current) fillPreview(current, text, name);
  }
  function openDirectoryConflict() {
    const current=createDialog('保留当前数据',false);
    if(!current)return;
    const preview=current.querySelector('[data-dm-preview]');
    preview.innerHTML='<p>当前设备数据将写入目录，原目录数据将保留为上一版。</p><p role="alert"></p>'+button('directory-confirm-current','确认写入当前数据','msdm-warm');
    const confirm=preview.querySelector('button');
    confirm.addEventListener('click',async()=>{
      confirm.disabled=true;
      const message=preview.querySelector('[role=alert]');
      try {
        await directory.flush({resolveConflict:true});
        if(directory.status().phase==='different') {
          message.textContent='目录已有更新，请查看最新历史版本后重新确认。';
          confirm.disabled=false;
          return;
        }
        current.close();
      }catch(error){confirm.disabled=false;message.textContent=directoryError(error).message;}
    });
  }
  async function openDirectoryHistory(target) {
    const [history,legacy]=await Promise.all([directory.history(target),target?null:directory.legacyPreview()]);
    const current=createDialog('目录历史版本',false);if(!current)return;
    const preview=current.querySelector('[data-dm-preview]');
    if(!history.length){preview.textContent='此目录没有通过校验的完整备份，请选择原备份目录。';return;}
    const list=doc.createElement('ul');list.className='msdm-list';preview.append(list);
    for(const [index,item] of history.entries()) {
      const row=doc.createElement('li'),label=doc.createElement('span');label.textContent=(index===0?'最新状态 · ':'历史版本 · ')+new Date(item.createdAt).toLocaleString();
      const action=doc.createElement('button');action.type='button';action.className='msdm-button';action.innerHTML=icon('restore')+'预览恢复';
      action.addEventListener('click',()=>fillPreview(current,item.text,label.textContent,{resolveDirectory:!target&&index===0}));row.append(label,action);list.append(row);
    }
    if(legacy?.items.length) {
      const details=doc.createElement('details'),summary=doc.createElement('summary'),filenames=doc.createElement('ul');
      summary.textContent='清理旧目录文件';
      details.append(summary,filenames);
      for(const name of new Set(legacy.items.flatMap(item=>[item.index,item.revision]))) {
        const row=doc.createElement('li');
        row.textContent=name;
        filenames.append(row);
      }
      const actions=doc.createElement('div');
      actions.innerHTML='<p role="alert"></p>'+button('directory-clean-confirm','确认删除所列文件','msdm-warm');
      const confirm=actions.querySelector('button');
      confirm.addEventListener('click',async()=>{
        confirm.disabled=true;
        try {
          await directory.cleanLegacy(legacy);
          current.close();
          notice='所列旧目录文件已清理。';
          redraw();
        }catch(error) {
          confirm.disabled=false;
          actions.querySelector('[role=alert]').textContent=directoryError(error).message;
        }
      });
      details.append(actions);
      preview.append(details);
    }
  }
  function checkAutomaticBackup() {
    if (checking) return checking;
    checking = service.checkAutomaticBackup().then(result => {
      if (result.status === 'created') notice = '今日浏览器副本已保存；它不是磁盘备份。';
      if (result.status === 'exists') notice = '今天已有浏览器副本，不重复保存。';
      if (result.status === 'disabled') notice = '每日自动副本未启用；已有副本不会删除。';
      redraw(); return result;
    }).catch(error => { displayError(error); return { status: 'failed', error: messageOf(error) }; })
      .finally(() => { checking = null; });
    return checking;
  }
  function render(target) {
    if (!target?.querySelector || !target?.append) throw new Error('数据管理需要有效的 DOM 容器。');
    host = target; ensureStyle(); redraw();
    return checkAutomaticBackup();
  }
  const result = { render, exportBackup: service.exportBackup, openImport, checkAutomaticBackup, directory };
  instances.set(api, result);
  if (doc) {
    void (async()=>{
      await globalThis.__mindstellarNativeBridgeReady;
      await globalThis.__mindstellarNativeStorageBootstrap;
      const adapter=await directoryManager.load();
      if(adapter)await directory.connect(adapter);
    })().catch(error=>{notice=directoryError(error).message;redraw();});
    globalThis.addEventListener?.('mindstellar-state-changed',event=>{if(event.detail?.kind!=='timer-checkpoint')directory.changed();});
    doc.addEventListener('visibilitychange',()=>{if(doc.visibilityState==='hidden'&&directory.status().phase==='pending')void directory.flush({automatic:true}).catch(()=>{});});
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') void checkAutomaticBackup(); });
    globalThis.addEventListener?.('focus', () => { void checkAutomaticBackup(); });
    globalThis.addEventListener?.('pageshow', () => { void checkAutomaticBackup(); });
    void checkAutomaticBackup();
  }
  return result;
}
