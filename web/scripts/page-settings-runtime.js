(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MindStellarPageSettings = api;
}(globalThis, function () {
  const PAGE_IDS = ['timetable', 'learning-clock', 'report', 'health', 'events', 'reminders'];
  const DEFAULT_HOMEPAGE_TABS = ['learning-clock', 'timetable', 'report'];
  const PLUGIN_IDS = ['knowledge-base', 'skill-tree', 'ai-advisor'];

  function copy(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function uniquePageIds(value) {
    const seen = new Set();
    return (Array.isArray(value) ? value : []).filter((id) => {
      if (!PAGE_IDS.includes(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }

  function normalizePlugin(value) {
    const source = value && typeof value === 'object' ? value : {};
    const installed = source.status === 'installed';
    return {
      status: installed ? 'installed' : 'not-installed',
      version: installed && source.version ? String(source.version) : null,
      enabled: installed && source.enabled === true,
      visible: installed && source.visible === true,
    };
  }

  function legacyHomepageTabs(source) {
    const ordered = uniquePageIds(source.tabOrder);
    const visible = new Set(uniquePageIds(source.visibleTabs));
    const fromOrder = ordered.filter((id) => visible.has(id));
    const remaining = uniquePageIds(source.visibleTabs).filter((id) => !fromOrder.includes(id));
    return fromOrder.concat(remaining);
  }

  function normalizeSettings(value) {
    const source = value && typeof value === 'object' ? value : {};
    const requestedHome = uniquePageIds(source.homepageTabs);
    const legacyHome = legacyHomepageTabs(source);
    const homepageTabs = requestedHome.length
      ? requestedHome
      : (legacyHome.length ? legacyHome : DEFAULT_HOMEPAGE_TABS.slice());
    const requestedHidden = uniquePageIds(source.hiddenPageOrder)
      .filter((id) => !homepageTabs.includes(id));
    const hiddenPageOrder = requestedHidden.concat(
      PAGE_IDS.filter((id) => !homepageTabs.includes(id) && !requestedHidden.includes(id)),
    );
    const plugins = {};
    [...new Set([...PLUGIN_IDS,...Object.keys(source.plugins||{}).filter(id=>/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id)&&!['constructor','prototype'].includes(id))])].forEach((id) => {
      plugins[id] = normalizePlugin(source.plugins && source.plugins[id]);
    });
    const defaultPage = homepageTabs.includes(source.defaultPage)
      ? source.defaultPage
      : homepageTabs[0];
    return {
      ...(source.workspaceNavigation && typeof source.workspaceNavigation === 'object' ? {workspaceNavigation: source.workspaceNavigation} : {}),
      homepageTabs,
      hiddenPageOrder,
      defaultPage,
      plugins,
      version: '1.0',
    };
  }

  function getHomepageTabs(settings) {
    return normalizeSettings(settings).homepageTabs;
  }

  function getHiddenPageOrder(settings) {
    return normalizeSettings(settings).hiddenPageOrder;
  }

  function normalizeIndex(index, length) {
    const value = Number.isInteger(index) ? index : length;
    return Math.max(0, Math.min(value, length));
  }

  function movePage(settings, pageId, zone, index) {
    const current = normalizeSettings(settings);
    if (!PAGE_IDS.includes(pageId) || !['homepage', 'hidden'].includes(zone)) return current;
    const homepageTabs = current.homepageTabs.filter((id) => id !== pageId);
    const hiddenPageOrder = current.hiddenPageOrder.filter((id) => id !== pageId);
    if (zone === 'hidden' && current.homepageTabs.length === 1 && current.homepageTabs[0] === pageId) {
      return current;
    }
    const target = zone === 'homepage' ? homepageTabs : hiddenPageOrder;
    target.splice(normalizeIndex(index, target.length), 0, pageId);
    return normalizeSettings({
      homepageTabs,
      hiddenPageOrder,
      defaultPage: current.defaultPage === pageId && zone === 'hidden' ? homepageTabs[0] : current.defaultPage,
      plugins: current.plugins,
    });
  }

  function setDefaultPage(settings, pageId) {
    const current = normalizeSettings(settings);
    if (!current.homepageTabs.includes(pageId)) return current;
    return normalizeSettings({ ...current, defaultPage: pageId });
  }

  function setPluginStatus(settings, pluginId, status) {
    const current = normalizeSettings(settings);
    if (!PLUGIN_IDS.includes(pluginId) || !['installed', 'not-installed'].includes(status)) return current;
    const plugins = copy(current.plugins);
    plugins[pluginId] = status === 'installed'
      ? { status: 'installed', version: '1.0.0', enabled: true, visible: pluginId === 'ai-advisor' }
      : { status: 'not-installed', version: null, enabled: false, visible: false };
    return normalizeSettings({ ...current, plugins });
  }

  return {
    PAGE_IDS,
    PLUGIN_IDS,
    normalizeSettings,
    getHomepageTabs,
    getHiddenPageOrder,
    movePage,
    setDefaultPage,
    setPluginStatus,
  };
}));
