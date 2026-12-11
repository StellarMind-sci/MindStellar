import {openBrowserInstall,initializeBrowserConnection,browserConnection,isAndroid} from './browser-install.mjs';
import {experienceIcon, escapeExperience as escape} from './experience-ui.mjs';
import {parsePluginPackage, PluginPackageError, PLUGIN_PACKAGE_MAX_BYTES} from './plugin-packages.mjs';
import {installPluginMarketplaceStyles} from './plugin-marketplace-styles.mjs';
import {captureListMotion,dismissInteractionLayer} from './interaction-motion.mjs';

export function filterPluginCatalog(items, {search = '', tag = '', status = 'all'} = {}) {
  const query = search.trim().toLocaleLowerCase();
  return items.filter(item => (!query || [item.name, item.description, ...item.tags].join(' ').toLocaleLowerCase().includes(query)) && (!tag || item.tags.includes(tag)) && (status === 'all' || (status === 'installed' ? item.installed : !item.installed)));
}
const byteLabel = bytes => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
export function pluginMarketplaceError(error) {
  if (error?.name === 'AbortError') return '安装已取消。';
  if (error instanceof PluginPackageError) return error.message;
  if (/插件校验失败/.test(error?.message || '')) return '插件校验失败，请重新安装。已有数据会保留。';
  if (/请先安装并启用插件/.test(error?.message || '')) return '插件已停用，请在功能设置中启用后再打开。';
  if (/插件状态未保存/.test(error?.message || '')) return '插件状态未保存，请检查本地存储空间后重试。';
  if (/插件包不在本机/.test(error?.message || '')) return '本机缺少插件文件，请重新导入。已有数据会保留。';
  if (/无法安全撤销凭据/.test(error?.message || '')) return '未能撤销连接凭据，请恢复应用连接后重试卸载。';
  return '操作未完成，请检查网络或本地存储后重试。';
}
const userError = pluginMarketplaceError;

export function initializePluginMarketplace(api, {catalog = [], store, install, uninstall, setEnabled, open, importPackage}) {
  const document = api.document || globalThis.document;
  const window = document.defaultView || globalThis.window;
  const icon = experienceIcon;
  initializeBrowserConnection(window);
  let host, root, list, banner, dialog, disposed = false, packages = [], loaded = false, generation = 0;
  let search = '', tag = '', status = 'all', error = '';
  const busy = new Map();
  const errors = new Map();
  const signalListener = () => { refresh(); };
  window?.addEventListener('mindstellar-state-changed', signalListener);
  window?.addEventListener('mindstellar-browser-connection', signalListener);

  function items() {
    const installed = new Map(packages.map(pkg => [pkg.manifest.id, pkg]));
    const result = catalog.map(item => ({...item, tags: [...new Set(['官方', ...(item.tags || [])])], kind: 'official', installed: installed.has(item.id)}));
    if(!isAndroid(window))result.push({id:'mindstellar-browser',name:'知星Browser',version:'1.0.0',description:'教务课表读取与心流浏览辅助',tags:['浏览器扩展','教务','心流'],kind:'external-browser',installed:browserConnection(window)==='connected'});
    for (const pkg of packages) if (!result.some(item => item.id === pkg.manifest.id)) result.push({...pkg.manifest, icon: 'shield', installed: true});
    return result;
  }
  function showError(message) { error = message; paintBanner(); }
  function paintBanner() {
    if (!banner) return;
    banner.hidden = !error;
    banner.querySelector('[data-market-message]').textContent = error;
  }
  function operationLabel(id) {
    const operation = busy.get(id);
    if (!operation) return '';
    if (operation.kind !== 'install') return operation.kind === 'uninstall' ? '正在卸载…' : operation.kind==='toggle'?'正在更新…':'正在打开…';
    if (!operation.progress) return '准备下载…';
    const {loaded, total, percent} = operation.progress;
    if (percent === 100) return '正在校验与保存…';
    return `${byteLabel(loaded)}${total ? ` / ${byteLabel(total)}` : ''}${percent !== null && percent !== undefined ? ` · ${percent}%` : ''}`;
  }
  function progressMarkup(id) {
    const progress = busy.get(id)?.progress;
    return `<div class="plugin-market-progress"><span data-progress-label>${escape(operationLabel(id))}</span><progress max="100" ${progress?.percent != null ? `value="${progress.percent}"` : ''} aria-label="插件下载进度"></progress></div>`;
  }
  function tagsMarkup(tags) { return tags.map(value => `<span class="plugin-market-tag${value === '官方' ? ' is-official' : ''}">${escape(value)}</span>`).join(''); }
  function paintFilters() {
    if (!root) return;
    const focusedTag = document.activeElement?.getAttribute('data-tag');
    const tags = [...new Set(items().flatMap(item => item.tags))];
    if (tag && !tags.includes(tag)) tag = '';
    root.querySelector('[data-market-tags]').innerHTML = [['', '全部标签'], ...tags.map(value => [value, value])].map(([value, title]) => `<button type="button" data-tag="${escape(value)}" aria-pressed="${tag === value}">${escape(title)}</button>`).join('');
    if (focusedTag !== null) [...root.querySelectorAll('[data-tag]')].find(button => button.dataset.tag === focusedTag)?.focus({preventScroll: true});
  }
  function paintList() {
    if (!list || disposed) return;
    const finishMotion=captureListMotion(list,'[data-plugin-id]','data-plugin-id');
    const active = document.activeElement;
    const focusAction = list.contains(active) ? {action: active.dataset.action, id: active.dataset.id} : null;
    const shown = filterPluginCatalog(items(), {search, tag, status});
    const state = api.getState?.()?.settings?.plugins || {};
    list.innerHTML = !loaded ? '<p class="plugin-market-empty" role="status">正在读取插件…</p>' : shown.map(item => {
      if(item.kind==='external-browser')return `<article class="plugin-market-card" data-plugin-id="mindstellar-browser"><div class="plugin-market-card-heading"><div class="plugin-market-glyph">${icon('shield')}</div><div><h3>知星Browser</h3><span class="plugin-market-version">外部浏览器扩展 · ${item.installed?'已连接':'未确认连接'}</span></div></div><p class="plugin-market-description">${item.description}</p><div class="plugin-market-tags">${tagsMarkup(item.tags)}</div><p>外部商店尚未上架</p><div class="plugin-market-actions"><button data-action="browser-install" class="plugin-market-primary">${icon('download')}安装</button></div></article>`;
      const operation = busy.get(item.id);
      const installed = item.installed;
      const runtime = state[item.id];
      const toggle=setEnabled?`<button type="button" data-action="toggle" data-id="${escape(item.id)}" title="${runtime?.enabled===false?'启用':'停用'}${escape(item.name)}" aria-label="${runtime?.enabled===false?'启用':'停用'}${escape(item.name)}">${icon(runtime?.enabled===false?'play':'pause')}${runtime?.enabled===false?'启用':'停用'}</button>`:'';
      const stateLabel = installed ? runtime?.enabled === false ? '已停用' : '已安装' : runtime?.status === 'installed' ? '待重新安装' : '未安装';
      const repair = installed && item.kind === 'official' && errors.has(item.id) ? `<button type="button" data-action="install" data-id="${escape(item.id)}" title="重新安装，保留已有数据">${icon('refresh')}重新安装</button>` : '';
      return `<article class="plugin-market-card" data-plugin-id="${escape(item.id)}"><div class="plugin-market-card-heading"><div class="plugin-market-glyph">${icon(item.icon || 'shield')}</div><div><h3>${escape(item.name)}</h3><span class="plugin-market-version">v${escape(item.version)} · ${stateLabel}</span></div></div><p class="plugin-market-description">${escape(item.description)}</p><div class="plugin-market-tags">${tagsMarkup(item.tags)}${item.kind === 'sandbox' ? '<span class="plugin-market-tag">第三方</span>' : ''}</div>${errors.has(item.id) ? `<p class="plugin-market-error" role="alert">${escape(errors.get(item.id))}</p>` : ''}<div class="plugin-market-actions">${operation ? `${operation.kind === 'install' ? progressMarkup(item.id) : `<span role="status" class="plugin-market-muted">${operationLabel(item.id)}</span>`}${operation.kind === 'install' ? `<button type="button" data-action="cancel" data-id="${escape(item.id)}" title="取消安装">${icon('close')}取消</button>` : ''}` : installed ? `<button type="button" class="plugin-market-icon" data-action="uninstall" data-id="${escape(item.id)}" title="卸载${escape(item.name)}" aria-label="卸载${escape(item.name)}">${icon('trash')}</button>${repair}${toggle}<button type="button" class="plugin-market-primary" ${runtime?.enabled===false?'disabled':''} data-action="open" data-id="${escape(item.id)}">${icon('play')}打开</button>` : `<button type="button" class="plugin-market-primary" data-action="install" data-id="${escape(item.id)}">${icon('download')}安装</button>`}</div></article>`;
    }).join('') || '<p class="plugin-market-empty">没有匹配的插件，试试其他关键词或标签。</p>';
    root.querySelector('[data-market-count]').textContent = loaded ? `${shown.length} 个插件` : '';
    if (focusAction?.action) [...list.querySelectorAll('[data-action]')].find(button => button.dataset.action === focusAction.action && button.dataset.id === focusAction.id)?.focus({preventScroll: true});
    finishMotion();
  }
  async function refresh() {
    if (disposed) return;
    const ticket = ++generation;
    try {
      const next = await store.list();
      if (disposed || ticket !== generation) return;
      packages = next;
      loaded = true;
      paintFilters(); paintList();
    } catch (failure) { if (!disposed && ticket === generation) { loaded = true; showError(userError(failure)); paintList(); } }
  }
  function reportProgress(id, progress) {
    const operation = busy.get(id);
    if (!operation) return;
    operation.progress = progress;
    if (!list || disposed) return;
    const card = [...list.querySelectorAll('[data-plugin-id]')].find(card => card.dataset.pluginId === id);
    if (!card) return;
    const label = card.querySelector('[data-progress-label]');
    if (label) label.textContent = operationLabel(id);
    const meter = card.querySelector('progress');
    if (meter && progress.percent != null) meter.value = progress.percent;
    else meter?.removeAttribute('value');
  }
  async function run(id, kind, callback) {
    if (busy.has(id)) return;
    const controller = new AbortController();
    busy.set(id, {kind, controller}); errors.delete(id); paintList();
    try { await callback(controller); }
    catch (failure) { errors.set(id, userError(failure)); }
    finally { busy.delete(id); await refresh(); }
  }
  function closeDialog() { if (dialog) { const node=dialog;dialog=undefined;dismissInteractionLayer(node); } }
  function makeDialog(title, content, confirmTitle, confirmIcon, onConfirm) {
    closeDialog();
    document.querySelectorAll('dialog[data-motion-exit]').forEach(node=>node.remove());
    const previousFocus = document.activeElement;
    const node = document.createElement('dialog');
    dialog = node; node.className = 'plugin-market-dialog';
    node.setAttribute('aria-labelledby', 'plugin-market-dialog-title');
    node.innerHTML = `<header><h3 id="plugin-market-dialog-title">${escape(title)}</h3><button type="button" class="plugin-market-icon" data-dialog-close title="关闭" aria-label="关闭">${icon('close')}</button></header>${content}<p class="plugin-market-error" data-dialog-error role="alert"></p><footer><button type="button" data-dialog-cancel>${icon('close')}取消</button><button type="button" class="plugin-market-primary" data-dialog-confirm>${icon(confirmIcon)}${escape(confirmTitle)}</button></footer>`;
    node.querySelector('[data-dialog-close]').onclick = closeDialog;
    node.querySelector('[data-dialog-cancel]').onclick = closeDialog;
    node.addEventListener('cancel',event=>{event.preventDefault();closeDialog();});
    node.addEventListener('close', () => { if(node.dataset.motionExit===undefined)dismissInteractionLayer(node);if (dialog === node) dialog = undefined; if (!dialog && previousFocus?.isConnected) previousFocus.focus({preventScroll: true}); }, {once: true});
    node.addEventListener('click', event => { if (event.target === node) { const box = node.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeDialog(); } });
    node.querySelector('[data-dialog-confirm]').onclick = async () => {
      const button = node.querySelector('[data-dialog-confirm]');
      if (button.disabled) return;
      button.disabled = true;
      node.querySelector('[data-dialog-error]').textContent = '';
      try { await onConfirm(); if (dialog === node) closeDialog(); }
      catch (failure) { node.querySelector('[data-dialog-error]').textContent = userError(failure); }
      finally { button.disabled = false; }
    };
    document.body.append(node); node.showModal(); node.querySelector('[data-dialog-cancel]').focus();
  }
  function confirmUninstall(id) {
    const item = items().find(item => item.id === id);
    if (!item || busy.has(id)) return;
    const consequence = id === 'ai-advisor' ? '保存的连接凭据会撤销，定时任务和自主行动会停止。聊天、自定义设置和学习数据保留。' : '已有学习记录和插件数据会保留，重新安装后可继续使用。';
    makeDialog(`卸载${item.name}`, `<p>删除此设备上的插件代码。${consequence}</p>`, '卸载', 'trash', async () => {
      busy.set(id, {kind: 'uninstall'}); errors.delete(id); paintList();
      try { await uninstall(id); }
      finally { busy.delete(id); await refresh(); }
    });
  }
  async function previewFile(file) {
    if (!file) return;
    try {
      if (!/\.mindplugin$/i.test(file.name)) throw new PluginPackageError('invalid_extension', '请选择 .mindplugin 插件文件。');
      if (file.size > PLUGIN_PACKAGE_MAX_BYTES) throw new PluginPackageError('too_large', '插件包超过 32 MB，请选择较小的文件。');
      const text = await file.text();
      const {manifest} = parsePluginPackage(text);
      if (disposed) return;
      const exists = packages.some(pkg => pkg.manifest.id === manifest.id);
      makeDialog(exists ? '更新第三方插件' : '导入第三方插件', `<h3>${escape(manifest.name)}</h3><dl><dt>版本</dt><dd>${escape(manifest.version)}</dd><dt>来源</dt><dd>本地文件 · 第三方</dd><dt>大小</dt><dd>${byteLabel(file.size)}</dd></dl><p>${escape(manifest.description)}</p><div class="plugin-market-tags">${tagsMarkup(manifest.tags)}</div><p class="plugin-market-muted">此插件将在隔离窗口中运行，只能保存自己的数据，不能读取学习记录或其他插件数据。请仅安装你信任的来源。${exists ? '同名插件的代码将被替换，已有数据会保留。' : ''}</p>`, exists ? '更新插件' : '安装插件', 'download', async () => {
        await importPackage(text); await refresh();
      });
    } catch (failure) { showError(userError(failure)); }
  }
  function render(target) {
    if (disposed || !target) return;
    host = target;
    installPluginMarketplaceStyles(document);
    if (root?.parentElement !== host) {
      host.innerHTML = `<section class="plugin-marketplace" aria-label="插件市场"><header class="plugin-market-heading"><h2>插件市场</h2><button type="button" data-market-import title="导入 .mindplugin 插件">${icon('upload')}导入插件</button><input type="file" data-market-file accept=".mindplugin" hidden></header><div class="plugin-market-tools"><label class="plugin-market-search">${icon('search')}<input type="search" data-market-search aria-label="搜索插件名称、介绍或标签" placeholder="搜索插件或标签" value="${escape(search)}"></label><div class="plugin-market-filters" data-market-status role="group" aria-label="安装状态">${[['all', '全部'], ['installed', '已安装']].map(([value, label]) => `<button type="button" data-status="${value}" aria-pressed="${status === value}">${label}</button>`).join('')}</div></div><div class="plugin-market-filters" data-market-tags role="group" aria-label="插件标签"></div><div class="plugin-market-banner" hidden role="alert"><p class="plugin-market-error" data-market-message></p><button type="button" data-market-dismiss class="plugin-market-icon" aria-label="关闭提示" title="关闭提示">${icon('close')}</button></div><span class="plugin-market-muted" data-market-count aria-live="polite"></span><div class="plugin-market-list" data-market-list></div></section>`;
      root = host.querySelector('.plugin-marketplace'); list = root.querySelector('[data-market-list]'); banner = root.querySelector('.plugin-market-banner');
      root.querySelector('[data-market-search]').oninput = event => { search = event.target.value; paintList(); };
      root.querySelector('[data-market-import]').onclick = () => root.querySelector('[data-market-file]').click();
      root.querySelector('[data-market-file]').onchange = event => { const file = event.target.files[0]; event.target.value = ''; previewFile(file); };
      root.querySelector('[data-market-dismiss]').onclick = () => showError('');
      root.onclick = event => {
        const button = event.target.closest('button');
        if (!button || !root.contains(button)) return;
        if (button.hasAttribute('data-tag')) { tag = button.dataset.tag; paintFilters(); paintList(); }
        if (button.hasAttribute('data-status')) { status = button.dataset.status; root.querySelectorAll('[data-status]').forEach(control => control.setAttribute('aria-pressed', control.dataset.status === status)); paintList(); }
        const {action, id} = button.dataset;
        if(action==='browser-install')openBrowserInstall(window);
        if (action === 'install') run(id, 'install', controller => install(id, {signal: controller.signal, onProgress: progress => reportProgress(id, progress)}));
        if (action === 'cancel') busy.get(id)?.controller?.abort();
        if (action === 'open') run(id, 'open', () => open(id));
        if (action === 'uninstall') confirmUninstall(id);
        if (action === 'toggle' && setEnabled) run(id,'toggle',()=>setEnabled(id,api.getState().settings.plugins[id]?.enabled===false));
      };
    }
    paintFilters(); paintBanner(); paintList();
    return refresh();
  }
  function dispose() {
    disposed = true; generation++;
    window?.removeEventListener('mindstellar-state-changed', signalListener);
    window?.removeEventListener('mindstellar-browser-connection', signalListener);
    for (const operation of busy.values()) operation.controller?.abort();
    busy.clear(); closeDialog(); root?.remove(); host = root = list = banner = undefined;
  }
  return {render, refresh, dispose};
}
