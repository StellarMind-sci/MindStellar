// Public packages and the author's publications have separate pages and cache lifetimes.
export function createCommunityDirectory({service, owner, changed}) {
  let pages = new Map();
  const page = scope => {
    if (!pages.has(scope)) pages.set(scope, {rows:new Map(), status:'idle', after:null, request:0});
    return pages.get(scope);
  };
  async function load(scope, {reload=false, more=false}={}) {
    const state = page(scope), source = service();
    if (!source || (scope === 'personal' && !owner())) return;
    if (state.status === 'loading' && !reload) return;
    if (!reload && !more && state.status !== 'idle') return;
    if (more && !state.after) return;
    const request = ++state.request, after = more ? state.after : '';
    state.status = 'loading';
    changed();
    try {
      const result = await source.list({mine:scope === 'personal', after, limit:50});
      if (request !== state.request || page(scope) !== state) return;
      if (!after) state.rows.clear();
      for (const item of result.items) state.rows.set(item.id, item);
      state.after = result.nextCursor;
      state.status = 'ready';
    } catch {
      if (request === state.request && page(scope) === state) state.status = 'error';
    }
    if (page(scope) === state) changed();
  }
  return {page,load,reset(){pages = new Map();}};
}
