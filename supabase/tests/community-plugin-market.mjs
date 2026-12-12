// Real PostgreSQL engine in memory. Never connects to Supabase production.
import {createRequire} from 'node:module';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const qa=createRequire(new URL('../../tmp/plugin-library-db-qa/package.json',import.meta.url));
const {PGlite}=qa('@electric-sql/pglite');
const db=new PGlite();
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
const sa='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sb='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const pkg=(id='study-helper')=>({manifest:{schemaVersion:1,apiVersion:1,id,name:'学习助手',version:'1.0.0',description:'公开测试插件',tags:['学习'],kind:'sandbox',entry:'index.html'},files:{'index.html':'<!doctype html><h1>学习助手</h1>'}});
const hash=text=>createHash('sha256').update(text).digest('hex');
const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const list=(mine=false,limit=50,after='')=>scalar('select public.community_plugin_catalog($1,$2,$3)',[mine,limit,after]);
const publish=(value,{expected=null,confirm=true,digest}={})=>{const text=typeof value==='string'?value:JSON.stringify(value);return scalar('select public.community_plugin_publish($1,$2,$3,$4)',[text,digest??hash(text),confirm,expected]);};
const download=(id,digest)=>scalar('select public.community_plugin_download($1,$2)',[id,digest]);
const withdraw=(id,digest=null)=>scalar('select public.community_plugin_withdraw($1,$2)',[id,digest]);
const login=async(user,session)=>{await db.exec('reset role;set role authenticated');await scalar("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:user,session_id:session})]);};
const anonymous=async()=>{await db.exec('reset role;set role anon');await scalar("select set_config('request.jwt.claims','{}',false)");};
try {
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema account_private;
 create table auth.users(id uuid primary key);create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create table public.account_profiles(id uuid primary key,lifecycle text);
 create function auth.jwt() returns jsonb stable language sql as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
 create function auth.uid() returns uuid stable language sql as $$select (auth.jwt()->>'sub')::uuid$$;
 grant usage on schema auth,account_private to authenticated;`);
 const schema=await readFile(new URL('../account-schema.sql',import.meta.url),'utf8');
 await db.exec(schema.match(/create function account_private\.can_read\(\)[\s\S]*?\$\$;/)[0]);
 await db.exec(await readFile(new URL('../migrations/20261124133258_account_plugin_library.sql',import.meta.url),'utf8'));
 const migration=(await readdir(new URL('../migrations/',import.meta.url))).filter(name=>name.endsWith('_community_plugin_market.sql'));
 assert.equal(migration.length,1,'one community migration must exist');
 await db.exec(await readFile(new URL('../migrations/'+migration[0],import.meta.url),'utf8'));
 assert.equal(await scalar("select count(*)::int from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'community_plugin_%' and p.prosecdef"),0,'exposed wrappers must be security invoker');
 assert.equal(await scalar("select has_function_privilege('anon','public.community_plugin_publish(text,text,boolean,text)','execute')"),false);
 assert.equal(await scalar("select has_function_privilege('anon','community_private.publish(text,text,boolean,text)','execute')"),false);
 assert.equal(await scalar("select has_table_privilege('authenticated','community_private.plugins','select')"),false);
 await db.query('insert into auth.users values($1),($2)',[a,b]);
 await db.query('insert into auth.sessions values($1,$2,null),($3,$4,null)',[sa,a,sb,b]);
 await db.query("insert into account_profiles values($1,'active'),($2,'active')",[a,b]);
 await login(a,sa);
 await db.query("insert into account_plugin_library values($1,'private-helper','不公开的清单','sandbox',true)",[a]);
 assert.deepEqual((await list()).items,[],'private membership is never implicitly published');
 await assert.rejects(publish(pkg(),{confirm:false}),/community_confirmation_required/);
 const first=await publish(pkg());assert.equal(first.id,'study-helper');assert.equal(first.isOwner,true);assert.equal(first.sha256,hash(JSON.stringify(pkg())));
 await anonymous();
 const publicItems=(await list()).items;assert.equal(publicItems.length,1);assert.equal(publicItems[0].isOwner,false);
 assert.doesNotMatch(JSON.stringify(publicItems),new RegExp(a+'|'+b+'|packageText|index.html|不公开'));
 const file=await download(first.id,first.sha256);assert.deepEqual(JSON.parse(file.packageText),pkg());assert.equal(hash(file.packageText),file.sha256);
 await assert.rejects(publish(pkg('anonymous')),/permission denied/);
 await assert.rejects(db.query('select * from community_private.plugins'),{code:'42501'});
 await assert.rejects(list(true),/community_login_required/);
 await login(b,sb);
 await assert.rejects(publish(pkg()),/community_identity_taken/);
 await assert.rejects(withdraw(first.id),/community_not_owner/);
 await assert.rejects(publish({...pkg(),ownerId:a}),/community_invalid_package/);
 await login(a,sb);await assert.rejects(publish(pkg('wrong-session')),/community_login_required/);
 assert.equal((await list()).items[0].isOwner,false);
 await login(a,sa);
 for(const alter of [
  value=>{value.manifest.kind='official';},value=>{value.manifest.id='ai-advisor';},
  value=>{value.manifest.id='mindstellar-browser';},value=>{value.manifest.tags=['官方'];},
  value=>{value.files['../escape']='bad';},value=>{value.files['index.html']=17;},
  value=>{value.manifest.version='latest';},value=>{value.manifest.apiVersion=2;},
  value=>{value.manifest.description='bad\u0001control';},value=>{value.manifest.extra='hidden';},
  value=>{value.files['constructor/file']='bad';},value=>{value.manifest.tags=[null];},
  value=>{value.manifest.entry='evil.html';},value=>{delete value.files['index.html'];}
  ,value=>{value.manifest.name='😀'.repeat(61);},value=>{value.manifest.tags=['😀'.repeat(17)];}
 ]){const value=pkg('invalid-case');alter(value);await assert.rejects(publish(value),/community_invalid_package/);}
 await assert.rejects(publish(pkg('bad-hash'),{digest:'0'.repeat(64)}),/community_integrity_mismatch/);
 await assert.rejects(publish('not json'),/community_invalid_package/);
 await assert.rejects(scalar("select public.community_plugin_publish(repeat('x',33554433),repeat('0',64),true,null)"),/community_package_too_large/);
 const changed=pkg();changed.manifest.version='1.1.0';changed.files['index.html']+='<p>new</p>';
 await assert.rejects(publish(changed),/community_conflict/);
 const second=await publish(changed,{expected:first.sha256});assert.notEqual(second.sha256,first.sha256);
 assert.deepEqual(await publish(changed,{expected:first.sha256}),second,'lost update response can be retried without another mutation');
 await assert.rejects(withdraw(second.id,first.sha256),/community_conflict/);
 await assert.rejects(download(second.id,first.sha256),/community_conflict/);
 await withdraw(second.id,second.sha256);assert.deepEqual((await list()).items,[]);
 await assert.rejects(publish(changed),/community_conflict/,'blind retries cannot republish a withdrawn item');
 assert.equal((await list(true)).items[0].published,false);
 await anonymous();await assert.rejects(download(second.id,second.sha256),/community_not_found/);
 await login(b,sb);await assert.rejects(publish(pkg()),/community_identity_taken/);
 await login(a,sa);await publish(changed,{expected:second.sha256});await publish(pkg('alpha-helper'));await publish(pkg('zulu-helper'));
 const page=await list(false,1);assert.equal(page.items.length,1);assert.equal(page.items[0].id,'alpha-helper');assert.equal(page.nextCursor,'alpha-helper');
 assert.equal((await list(false,1,page.nextCursor)).items[0].id,'study-helper');
 await assert.rejects(list(false,101),/community_invalid_request/);
 await db.exec('reset role');await db.query("update account_profiles set lifecycle='deleting' where id=$1",[a]);
 await login(a,sa);await assert.rejects(publish(pkg('inactive-author')),/community_login_required/);
 assert.equal((await list()).items.every(item=>item.isOwner===false),true);
 await db.exec('reset role');await db.query("update account_profiles set lifecycle='active' where id=$1",[a]);
 await db.exec('reset role');await db.query('delete from auth.users where id=$1',[a]);
 assert.equal(await scalar("select package_text is null from community_private.plugins where id='study-helper'"),true);
 await anonymous();assert.deepEqual((await list()).items,[]);
 await login(b,sb);await assert.rejects(publish(pkg()),/community_identity_taken/);
 console.log('PASS PostgreSQL community: explicit publication, public catalog/download, private membership, session/owner isolation, withdrawn identity reservation, concurrent hashes, package validation, account deletion and pagination.');
}finally{await db.close();}
