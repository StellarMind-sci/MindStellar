import { normalizeState, rowsToState, stateToRows } from './state-codec.mjs';

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS entities (
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection, id)
);
CREATE INDEX IF NOT EXISTS idx_entities_updatedAt ON entities(updatedAt);
CREATE TABLE IF NOT EXISTS app_meta (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value_json TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_app_meta_updatedAt ON app_meta(updatedAt);
`;

function currentIso(now) {
  return typeof now === 'function' ? now() : new Date().toISOString();
}

function values(result) {
  return Array.isArray(result?.values) ? result.values : [];
}

export function createRepository({ sqlite, defaults, now = () => new Date().toISOString(), onError = () => {} }) {
  const db = sqlite?.db || sqlite;
  let initialized = false;
  let cachedRows = { entities: [], meta: [] };
  let queue = Promise.resolve();

  async function readRows() {
    const entityResult = await db.query('SELECT collection,id,payload_json,createdAt,updatedAt,position FROM entities');
    const metaResult = await db.query('SELECT id,key,value_json,createdAt,updatedAt FROM app_meta');
    cachedRows = { entities: values(entityResult), meta: values(metaResult) };
    return cachedRows;
  }

  async function init() {
    if (initialized) return;
    if (typeof db.open === 'function') await db.open();
    await db.execute(SCHEMA_SQL);
    await readRows();
    initialized = true;
  }

  async function loadState() {
    await init();
    return rowsToState(cachedRows, defaults, currentIso(now));
  }

  async function transaction(work) {
    let began = false;
    try {
      if (typeof db.beginTransaction === 'function') {
        await db.beginTransaction();
        began = true;
      }
      const result = await work(began);
      if (began) await db.commitTransaction();
      return result;
    } catch (error) {
      if (began && typeof db.rollbackTransaction === 'function') {
        try { await db.rollbackTransaction(); } catch {}
      }
      throw error;
    }
  }

  async function persist(snapshot, replace = false) {
    await init();
    const stamp = currentIso(now);
    const next = stateToRows(normalizeState(snapshot, defaults, stamp), stamp, cachedRows);
    await transaction(async managed => {
      // Capacitor run() starts its own transaction by default. The outer
      // snapshot transaction owns commit/rollback for all these statements.
      const run=(statement,parameters=[])=>db.run(statement,parameters,!managed);
      if (replace) {
        await run('DELETE FROM entities');
        await run('DELETE FROM app_meta');
      } else {
        const nextEntities = new Set(next.entities.map(row => `${row.collection}:${row.id}`));
        for (const row of cachedRows.entities) {
          if (!nextEntities.has(`${row.collection}:${row.id}`)) {
            await run('DELETE FROM entities WHERE collection=? AND id=?', [row.collection, row.id]);
          }
        }
        const nextMeta = new Set(next.meta.map(row => row.key));
        for (const row of cachedRows.meta) {
          if (!nextMeta.has(row.key)) await run('DELETE FROM app_meta WHERE key=?', [row.key]);
        }
      }
      for (const row of next.entities) {
        await run(
          'INSERT OR REPLACE INTO entities (collection,id,payload_json,createdAt,updatedAt,position) VALUES (?,?,?,?,?,?)',
          [row.collection, row.id, row.payload_json, row.createdAt, row.updatedAt, row.position]
        );
      }
      for (const row of next.meta) {
        await run(
          'INSERT OR REPLACE INTO app_meta (id,key,value_json,createdAt,updatedAt) VALUES (?,?,?,?,?)',
          [row.id, row.key, row.value_json, row.createdAt, row.updatedAt]
        );
      }
    });
    cachedRows = next;
    return rowsToState(next, defaults, stamp);
  }

  function enqueue(operation) {
    const next = queue.then(operation);
    queue = next.catch(error => {
      onError(error);
    });
    return next;
  }

  function saveState(snapshot) {
    const copy = structuredClone(snapshot);
    return enqueue(() => persist(copy));
  }

  function replaceState(snapshot) {
    const copy = structuredClone(snapshot);
    return enqueue(() => persist(copy, true));
  }

  function flush() {
    return queue;
  }

  function getMeta(key) {
    return init().then(() => cachedRows.meta.find(row => row.key === key)?.value_json)
      .then(value => value == null ? undefined : JSON.parse(value));
  }

  function setMeta(key, value) {
    return enqueue(async () => {
      await init();
      const nowValue = currentIso(now);
      const previous = cachedRows.meta.find(row => row.key === key);
      const row = {
        id: key,
        key,
        value_json: JSON.stringify(value),
        createdAt: previous?.createdAt || nowValue,
        updatedAt: nowValue,
        position: previous?.position || 0
      };
      await db.run(
        'INSERT OR REPLACE INTO app_meta (id,key,value_json,createdAt,updatedAt) VALUES (?,?,?,?,?)',
          [row.id, row.key, row.value_json, row.createdAt, row.updatedAt]
      );
      cachedRows.meta = [...cachedRows.meta.filter(item => item.key !== key), row];
    });
  }

  function hasData() {
    return init().then(() => cachedRows.entities.length > 0 || cachedRows.meta.length > 0);
  }

  return { init, loadState, saveState, replaceState, flush, getMeta, setMeta, hasData };
}


