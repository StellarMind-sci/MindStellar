-- Apply with a recorded Supabase migration. No client write policies.
create schema if not exists account_private;
revoke all on schema account_private from public, anon, authenticated;
grant usage on schema account_private to authenticated, service_role;
create table public.account_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '' check(char_length(display_name)<=60),
 avatar_path text, revision bigint not null default 0,
 lifecycle text not null default 'active' check(lifecycle in ('active','deleting')),
 updated_at timestamptz not null default now()
);
create table account_private.uploads (
 path text primary key, uid uuid not null, state text not null check(state in ('uploading','stored','cleanup')),
 created_at timestamptz not null default now(), expected_revision bigint not null,
 last_attempt_at timestamptz
);
create table account_private.challenges (
 uid uuid primary key, sid uuid not null, id uuid not null unique default gen_random_uuid(),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '10 minutes',
 ready boolean not null default false, consumed boolean not null default false
);
create table account_private.deletions (
 uid uuid primary key, hash text not null unique, status text not null default 'pending' check(status in ('pending','completed')),
 created_at timestamptz not null default now(), completed_at timestamptz,
 lease_until timestamptz, lease_id uuid, last_attempt_at timestamptz
);
alter table public.account_profiles enable row level security;
alter table account_private.uploads enable row level security;
alter table account_private.challenges enable row level security;
alter table account_private.deletions enable row level security;
revoke all on public.account_profiles from anon, authenticated;
grant select on public.account_profiles to authenticated;
grant all on public.account_profiles to service_role;

create function account_private.can_read() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id
 join public.account_profiles p on p.id=u.id
 where u.id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid
 and (s.not_after is null or s.not_after>now()) and p.lifecycle='active');
$$;
revoke all on function account_private.can_read() from public, anon;
grant execute on function account_private.can_read() to authenticated;
create policy account_self_read on public.account_profiles for select to authenticated
 using(id=(select auth.uid()) and (select account_private.can_read()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('account-avatars','account-avatars',false,524288,array['image/webp'])
 on conflict(id) do update set public=false,file_size_limit=524288,allowed_mime_types=array['image/webp'];
create policy account_avatar_read on storage.objects for select to authenticated
 using(bucket_id='account-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text and (select account_private.can_read()));

-- Only registered, unresolved uploads may commit. Already registered uploads
-- may finish while deleting; the deletion worker waits for their ledger entry.
-- Closing an operation permanently fences retries of its immutable object path.
create function account_private.avatar_fence() returns trigger language plpgsql security definer set search_path='' as $$
declare v_uid uuid; v_state text;
begin
 if new.bucket_id<>'account-avatars' then return new; end if;
 select uid into v_uid from account_private.uploads where path=new.name;
 if v_uid is null then raise exception 'unregistered_avatar'; end if;
 select lifecycle into v_state from public.account_profiles where id=v_uid for update;
 if v_state is null then raise exception 'account_deleting'; end if;
 if not exists(select 1 from account_private.uploads where path=new.name and state='uploading') then raise exception 'upload_closed'; end if;
 return new;
end $$;
revoke all on function account_private.avatar_fence() from public,anon,authenticated;
create trigger account_avatar_fence before insert or update on storage.objects for each row execute function account_private.avatar_fence();

-- The sole service RPC is explicitly denied to every browser role.
create function public.account_service(a text,p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid; s uuid; r public.account_profiles; c account_private.challenges; j account_private.deletions;
 result jsonb; v_path text; v_lease uuid; o account_private.uploads;
 jobs jsonb; cleanup jsonb; recover jsonb;
begin
 if a='maintenance.verify' then
  if coalesce(p->>'hash','')!~'^[0-9a-f]{64}$' then return 'false'::jsonb;end if;
  return to_jsonb(exists(select 1 from vault.decrypted_secrets where name='account_maintenance_secret'
   and length(decrypted_secret)>=64 and encode(extensions.digest(decrypted_secret,'sha256'),'hex')=p->>'hash'));
 elsif a='avatar.recover' or a='avatar.recover-owner' then
  for o in select q.* from account_private.uploads q
   where q.state='uploading' and ((a='avatar.recover' and q.path=p->>'path') or (a='avatar.recover-owner' and q.uid=(p->>'uid')::uuid))
   and exists(select 1 from storage.objects so where so.bucket_id='account-avatars' and so.name=q.path)
  loop
   perform public.account_service('avatar.finish',jsonb_build_object('uid',o.uid,'path',o.path,'revision',o.expected_revision));
  end loop;
  return '{}'::jsonb;
 elsif a='avatar.abort' then
  -- Called only after a terminal Storage rejection, never after a timeout.
  perform 1 from public.account_profiles where id=(p->>'uid')::uuid for update;
  update account_private.uploads set state='cleanup' where path=p->>'path' and uid=(p->>'uid')::uuid and state='uploading';
  return '{}'::jsonb;
 elsif a='delete.lookup' then
  select * into j from account_private.deletions where hash=p->>'hash';
  if not found then return null; end if;return to_jsonb(j);
 elsif a='maintenance.list' then
  delete from account_private.deletions where completed_at<now()-interval '24 hours';
  delete from account_private.challenges where expires_at<now()-interval '1 day';
  -- Mark selection atomically so even crashed batches move behind unattempted work.
  with selected as (select uid from account_private.deletions where status='pending'
   order by last_attempt_at nulls first,created_at,uid limit 25 for update skip locked),
  touched as (update account_private.deletions d set last_attempt_at=clock_timestamp() from selected q where d.uid=q.uid returning d.*)
  select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into jobs from touched t;
  with selected as (select path from account_private.uploads where state='cleanup'
   order by last_attempt_at nulls first,created_at,path limit 100 for update skip locked),
  touched as (update account_private.uploads x set last_attempt_at=clock_timestamp() from selected q where x.path=q.path returning x.*)
  select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into cleanup from touched t;
  with selected as (select path from account_private.uploads where state='uploading'
   order by last_attempt_at nulls first,created_at,path limit 100 for update skip locked),
  touched as (update account_private.uploads x set last_attempt_at=clock_timestamp() from selected q where x.path=q.path returning x.*)
  select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into recover from touched t;
  return jsonb_build_object('jobs',jobs,'cleanup',cleanup,'recover',recover);
 elsif a='cleanup.done' then
  delete from account_private.uploads where path=p->>'path' and state='cleanup';return '{}'::jsonb;
 elsif a='delete.claim' then
  v_lease=gen_random_uuid();
  update account_private.deletions set lease_id=v_lease,lease_until=now()+interval '2 minutes'
   where hash=p->>'hash' and status='pending' and (lease_until is null or lease_until<now()) returning * into j;
  if not found then return null;end if;return to_jsonb(j);
 elsif a='delete.inspect' then
  select * into j from account_private.deletions where hash=p->>'hash' and lease_id=(p->>'lease')::uuid;
  if not found then raise exception 'lease_lost';end if;
  return jsonb_build_object('pending_upload',exists(select 1 from account_private.uploads where uid=j.uid and state='uploading'));
 elsif a='delete.complete' then
  select * into j from account_private.deletions where hash=p->>'hash' and lease_id=(p->>'lease')::uuid for update;
  if not found then raise exception 'lease_lost';end if;
  if exists(select 1 from auth.users where id=j.uid) or exists(select 1 from public.account_profiles where id=j.uid)
   or exists(select 1 from storage.objects where bucket_id='account-avatars' and (storage.foldername(name))[1]=j.uid::text)
   or exists(select 1 from account_private.uploads where uid=j.uid and state='uploading') then raise exception 'deletion_pending';end if;
  delete from account_private.uploads where uid=j.uid;
  delete from account_private.challenges where uid=j.uid;
  update account_private.deletions set status='completed',completed_at=now(),lease_until=null where uid=j.uid;
  return jsonb_build_object('status','completed');
 elsif a='delete.release' then
  update account_private.deletions set lease_until=null where hash=p->>'hash' and lease_id=(p->>'lease')::uuid;
  return '{}'::jsonb;
 end if;

 u=(p->>'uid')::uuid;s=(p->>'sid')::uuid;
 if a<>'avatar.finish' and not exists(select 1 from auth.sessions where id=s and user_id=u and (not_after is null or not_after>now())) then raise exception 'unauthorized';end if;
 if a<>'avatar.finish' then
 insert into public.account_profiles(id,display_name)
  select id,left(trim(coalesce(raw_user_meta_data->>'display_name','')),60) from auth.users where id=u on conflict(id) do nothing;
 end if;
 select * into r from public.account_profiles where id=u for update;
 if not found then raise exception 'unauthorized';end if;
 -- Upload completion must resolve its own ledger even after deletion was requested.
 if a='avatar.finish' then
  if r.avatar_path=p->>'path' and exists(select 1 from account_private.uploads where path=p->>'path' and uid=u and state='stored') then
   return to_jsonb(r)||jsonb_build_object('email',(select email from auth.users where id=u));
  end if;
  if not exists(select 1 from storage.objects where bucket_id='account-avatars' and name=p->>'path') then raise exception 'unavailable';end if;
  update account_private.uploads set state='cleanup' where path=p->>'path' and uid=u and state='uploading';
  if not found then return jsonb_build_object('conflict','revision_conflict');end if;
  if r.lifecycle<>'active' then return jsonb_build_object('conflict','deleting');end if;
  if r.revision<>(p->>'revision')::bigint then return jsonb_build_object('conflict','revision_conflict');end if;
  if r.avatar_path is not null then update account_private.uploads set state='cleanup' where path=r.avatar_path;end if;
  update account_private.uploads set state='stored' where path=p->>'path';
  update public.account_profiles set avatar_path=p->>'path',revision=revision+1,updated_at=now() where id=u returning * into r;
 elsif r.lifecycle<>'active' then raise exception 'deleting';
 elsif a='session.check' then return jsonb_build_object('valid',true);
 elsif a='profile.save' or a='avatar.remove' or a='avatar.begin' then
  if r.revision<>(p->>'revision')::bigint then raise exception 'revision_conflict';end if;
  if a='profile.save' then
   update public.account_profiles set display_name=p->>'name',revision=revision+1,updated_at=now() where id=u returning * into r;
  elsif a='avatar.remove' then
   update account_private.uploads set state='cleanup' where path=r.avatar_path;
   update public.account_profiles set avatar_path=null,revision=revision+1,updated_at=now() where id=u returning * into r;
  else
   if (select count(*) from account_private.uploads where uid=u and state='uploading')>=3 then raise exception 'rate_limited';end if;
   v_path=u::text||'/'||(p->>'key')||'.webp';
   insert into account_private.uploads(path,uid,state,expected_revision) values(v_path,u,'uploading',r.revision);return jsonb_build_object('path',v_path);
  end if;
 elsif a='challenge.reserve' then
  select * into c from account_private.challenges where uid=u;
  if found and c.created_at>now()-interval '60 seconds' then raise exception 'rate_limited';end if;
  insert into account_private.challenges(uid,sid) values(u,s) on conflict(uid) do update set
   sid=s,id=gen_random_uuid(),created_at=now(),expires_at=now()+interval '10 minutes',ready=false,consumed=false returning * into c;
  return jsonb_build_object('challenge_id',c.id);
 elsif a='challenge.activate' or a='challenge.check' or a='delete.begin' then
  select * into c from account_private.challenges where uid=u and sid=s and id=(p->>'id')::uuid for update;
  if not found or c.consumed or c.expires_at<=now() then raise exception 'challenge_expired';end if;
  if a='challenge.activate' then
   update account_private.challenges set ready=true where uid=u;
   return jsonb_build_object('challenge_id',c.id,'expires_at',c.expires_at,'resend_at',c.created_at+interval '60 seconds');
  end if;
  if not c.ready then raise exception 'challenge_expired';end if;
  if a='challenge.check' then return '{}'::jsonb;end if;
  update account_private.challenges set consumed=true where uid=u;
  insert into account_private.deletions(uid,hash) values(u,p->>'hash') returning * into j;
  update public.account_profiles set lifecycle='deleting',updated_at=now() where id=u;
  return to_jsonb(j);
 elsif a<>'profile.get' then raise exception 'invalid_request';
 end if;
 select to_jsonb(r)||jsonb_build_object('email',email) into result from auth.users where id=u;
 return result;
end $$;
revoke all on function public.account_service(text,jsonb) from public,anon,authenticated;
grant execute on function public.account_service(text,jsonb) to service_role;
