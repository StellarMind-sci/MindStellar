// Requests use the existing account slot's SDK client and the database's owner policies.
// Only portable membership fields cross the boundary. Packages and device grants stay local.
const columns = 'plugin_id,name,kind,enabled';
const membership = 'account_plugin_library';
const preferences = 'account_plugin_preferences';
const check = result => {
  if (result.error) throw result.error;
  return result.data;
};

export async function requestPluginLibrary(client, owner, action, payload, assertOwner) {
  assertOwner();
  const session = check(await client.auth.getSession())?.session;
  if (!session || session.user?.id !== owner) throw new Error('请重新选择账号。');
  assertOwner();
  const owned = table => client.from(table).select(table === membership ? columns : 'auto_restore').eq('user_id', owner);
  if (action === 'list') {
    const readItems = async () => {
      const items = [];
      let after = null;
      for (;;) {
        assertOwner();
        let query = owned(membership).order('plugin_id').limit(200);
        if (after !== null) query = query.gt('plugin_id', after);
        const rows = check(await query);
        for (const row of rows) items.push({id: row.plugin_id, name: row.name, kind: row.kind, enabled: row.enabled});
        if (rows.length < 200) return items;
        after = rows.at(-1).plugin_id;
      }
    };
    const [items, prefs] = await Promise.all([readItems(), owned(preferences).maybeSingle().then(check)]);
    assertOwner();
    return {items, autoRestore: prefs?.auto_restore === true};
  }
  let result;
  switch (action) {
    case 'add':
      result = await client.from(membership).upsert({
        user_id: owner, plugin_id: payload.id, name: payload.name, kind: payload.kind, enabled: payload.enabled
      }, {onConflict: 'user_id,plugin_id', ignoreDuplicates: true});
      break;
    case 'enabled':
      result = await client.from(membership).update({enabled: payload.enabled})
        .eq('user_id', owner).eq('plugin_id', payload.id).select('plugin_id').single();
      break;
    case 'remove':
      result = await client.from(membership).delete().eq('user_id', owner).eq('plugin_id', payload.id);
      break;
    case 'autoRestore':
      result = await client.from(preferences).upsert({user_id: owner, auto_restore: payload.enabled}, {onConflict: 'user_id'});
      break;
    default:
      throw new Error('不支持的插件清单操作。');
  }
  check(result);
  assertOwner();
}
