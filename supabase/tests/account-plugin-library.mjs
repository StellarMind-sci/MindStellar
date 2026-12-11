// Run against a new in-memory PostgreSQL instance. Never connects to a hosted database.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const qa = createRequire(new URL('../../tmp/plugin-library-db-qa/package.json', import.meta.url));
const {PGlite} = qa('@electric-sql/pglite');
const db = new PGlite();
const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222';
const sidA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sidB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const secondDevice = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const script = file => readFile(new URL(file, import.meta.url), 'utf8');
try {
  // Minimal auth catalog for exercising the application's real session/lifecycle predicate.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema account_private;
    create table auth.users(id uuid primary key);
    create table auth.sessions(id uuid primary key, user_id uuid, not_after timestamptz);
    create table public.account_profiles(id uuid primary key, lifecycle text);
    create function auth.jwt() returns jsonb stable language sql as
      $$select current_setting('request.jwt.claims')::jsonb$$;
    create function auth.uid() returns uuid stable language sql as
      $$select (auth.jwt()->>'sub')::uuid$$;
    grant usage on schema auth, account_private to authenticated;
  `);
  const schema = await script('../account-schema.sql');
  await db.exec(schema.match(/create function account_private\.can_read\(\)[\s\S]*?\$\$;/)[0]);
  await db.exec(await script('../migrations/20261124133258_account_plugin_library.sql'));
  await db.query('insert into auth.users values ($1),($2)', [a,b]);
  await db.query('insert into auth.sessions values ($1,$2,null),($3,$4,null)', [sidA,a,sidB,b]);
  await db.query('insert into auth.sessions values ($1,$2,null)', [secondDevice,a]);
  await db.query("insert into account_profiles values ($1,'active'),($2,'active')", [a,b]);
  await db.exec('set role authenticated');
  async function selectAccount(sub, session_id) {
    await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({sub, session_id})]);
  }
  const entries = () => db.query('select * from account_plugin_library').then(r => r.rows);
  const prefs = () => db.query('select * from account_plugin_preferences').then(r => r.rows);
  const add = (user, enabled) => db.query(`insert into account_plugin_library values
    ($1,'ai-advisor','AI 顾问','official',$2) on conflict (user_id,plugin_id) do nothing`, [user, enabled]);
  await selectAccount(a, sidA);
  await add(a, false);
  await add(a, true);
  assert.equal((await entries()).length, 1);
  assert.equal((await entries())[0].enabled, false);
  await db.query('insert into account_plugin_preferences values ($1, true)', [a]);
  await selectAccount(a, secondDevice);
  assert.equal((await entries())[0].plugin_id, 'ai-advisor');
  assert.equal((await prefs())[0].auto_restore, true);
  await selectAccount(b, sidB);
  assert.deepEqual(await entries(), []);
  assert.deepEqual(await prefs(), []);
  await assert.rejects(add(a, true), {code:'42501'});
  await assert.rejects(db.query('insert into account_plugin_preferences values ($1,false)', [a]), {code:'42501'});
  assert.equal((await db.query('update account_plugin_library set enabled=true where user_id=$1 returning enabled', [a])).rows.length, 0);
  assert.equal((await db.query('delete from account_plugin_library where user_id=$1 returning plugin_id', [a])).rows.length, 0);
  await add(b, true);
  await selectAccount(a, sidB);
  assert.deepEqual(await entries(), []);
  await selectAccount(a, sidA);
  assert.equal((await prefs())[0].auto_restore, true);
  assert.equal((await entries())[0].enabled, false);
  await db.exec('update account_plugin_library set enabled=true');
  assert.equal((await entries())[0].enabled, true);
  await db.exec('reset role; set role anon');
  await assert.rejects(entries(), {code:'42501'});
  await assert.rejects(prefs(), {code:'42501'});
  console.log('PASS PostgreSQL: same owner, duplicate membership, preferences, other owner read/insert/update/delete, wrong session and anonymous role.');
} finally {
  await db.close();
}
