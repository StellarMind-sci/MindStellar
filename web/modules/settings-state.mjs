const BASE_TABS = ['timetable', 'learning-clock', 'report', 'settings'];
const OPTIONAL_TABS = ['health', 'events', 'reminders', 'tree'];
const PLUGIN_ID = 'knowledge-base';

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function unique(values) {
  return [...new Set(values)];
}

function normalizePlugin(input = {}) {
  const status = input.status === 'installed' ? 'installed' : 'not-installed';
  const installed = status === 'installed';
  return {
    status,
    version: installed && input.version ? String(input.version) : null,
    enabled: installed && input.enabled === true,
    visible: installed && input.visible === true,
  };
}

export function normalizeSettings(value = {}) {
  const source = value && typeof value === 'object' ? value : {};
  const enabledModules = unique(Array.isArray(source.enabledModules) ? source.enabledModules : [])
    .filter(module => OPTIONAL_TABS.includes(module));
  const plugins = {
    [PLUGIN_ID]: normalizePlugin(source.plugins?.[PLUGIN_ID]),
    'ai-advisor':normalizePlugin(source.plugins?.['ai-advisor']),
    'skill-tree':normalizePlugin(source.plugins?.['skill-tree']),
  };
  for(const [id,plugin] of Object.entries(source.plugins||{}))if(!Object.hasOwn(plugins,id)&&/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id)&&!['constructor','prototype'].includes(id))plugins[id]=normalizePlugin(plugin);
  const requestedVisible = unique(Array.isArray(source.visibleTabs) ? source.visibleTabs : []);
  const visibleTabs = BASE_TABS.concat(
    OPTIONAL_TABS.filter(module => enabledModules.includes(module) && requestedVisible.includes(module)),
  );
  if (plugins[PLUGIN_ID].status === 'installed'
    && plugins[PLUGIN_ID].enabled
    && plugins[PLUGIN_ID].visible
    && requestedVisible.includes(PLUGIN_ID)) {
    visibleTabs.push(PLUGIN_ID);
  }
  const requestedOrder = unique(Array.isArray(source.tabOrder) ? source.tabOrder : []);
  const tabOrder = requestedOrder
    .filter(tab => visibleTabs.includes(tab))
    .concat(visibleTabs.filter(tab => !requestedOrder.includes(tab)));
  const defaultPage = tabOrder.includes(source.defaultPage) ? source.defaultPage : 'learning-clock';
  return {
    defaultPage,
    enabledModules,
    visibleTabs,
    tabOrder,
    plugins,
    version: '1.0',
  };
}

export function getVisibleTabs(settings) {
  const normalized = normalizeSettings(settings);
  return normalized.tabOrder.filter(tab => normalized.visibleTabs.includes(tab));
}

export { BASE_TABS, OPTIONAL_TABS, PLUGIN_ID };
