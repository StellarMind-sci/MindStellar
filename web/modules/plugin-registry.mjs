function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function ensurePlugin(plugins, id) {
  const plugin = plugins.get(id);
  if (!plugin) throw new Error('未找到插件：' + id);
  return plugin;
}

export function createPluginRegistry(catalog = []) {
  const plugins = new Map(catalog.map(item => [item.id, {
    ...clone(item),
    status: 'not-installed',
    enabled: false,
    visible: false,
  }]));

  return {
    get(id) {
      return clone(ensurePlugin(plugins, id));
    },
    install(id) {
      const plugin = ensurePlugin(plugins, id);
      plugin.status = 'installed';
      plugin.enabled = false;
      plugin.visible = false;
      return clone(plugin);
    },
    uninstall(id) {
      const plugin = ensurePlugin(plugins, id);
      plugin.status = 'not-installed';
      plugin.enabled = false;
      plugin.visible = false;
      return clone(plugin);
    },
    enable(id) {
      const plugin = ensurePlugin(plugins, id);
      if (plugin.status !== 'installed') throw new Error('请先安装插件：' + plugin.name);
      plugin.enabled = true;
      return clone(plugin);
    },
    setVisible(id, visible) {
      const plugin = ensurePlugin(plugins, id);
      if (plugin.status !== 'installed') throw new Error('请先安装插件：' + plugin.name);
      if (visible && !plugin.enabled) throw new Error('请先启用插件：' + plugin.name);
      plugin.visible = Boolean(visible);
      return clone(plugin);
    },
  };
}
