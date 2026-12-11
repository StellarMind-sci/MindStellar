-- Public packages are separate from private account membership. Run after account-schema.sql.
create schema community_private;
revoke all on schema community_private from public, anon, authenticated;
grant usage on schema community_private to anon, authenticated;

create table community_private.plugins (
 id text primary key,
 owner_id uuid references auth.users(id) on delete set null,
 name text not null, version text not null, description text not null, tags jsonb not null,
 package_text text, sha256 text not null, bytes integer not null,
 published boolean not null default true,
 published_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table community_private.plugins enable row level security;
revoke all on community_private.plugins from public, anon, authenticated;
create index community_plugins_owner on community_private.plugins(owner_id);

-- Match JavaScript string limits, including supplementary Unicode characters.
create function community_private.utf16_length(value text) returns integer
language sql immutable set search_path='' as $$
 select length(value)+length(regexp_replace(value,'[\u0001-\uFFFF]','','g'));
$$;

create function community_private.remove_deleted_author() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.owner_id is null then new.package_text=null; new.published=false; new.updated_at=now(); end if;
 return new;
end $$;
create trigger community_deleted_author before update of owner_id on community_private.plugins
for each row execute function community_private.remove_deleted_author();

create function community_private.item(p community_private.plugins, viewer uuid) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('id',p.id,'name',p.name,'version',p.version,'description',p.description,
 'tags',p.tags,'sha256',p.sha256,'bytes',p.bytes,'publishedAt',p.published_at,'updatedAt',p.updated_at,
 'isOwner',coalesce(p.owner_id=viewer,false),'published',p.published);
$$;

create function community_private.catalog(p_mine boolean,p_limit integer,p_after text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare viewer uuid; result jsonb; cursor_id text;
begin
 if account_private.can_read() then viewer=auth.uid(); end if;
 if p_mine and viewer is null then raise exception 'community_login_required'; end if;
 if p_mine is null or p_limit is null or p_limit<1 or p_limit>100 or p_after is null or length(p_after)>64 then
  raise exception 'community_invalid_request'; end if;
 select coalesce(jsonb_agg(community_private.item(t,viewer) order by t.id),'[]'::jsonb) into result
 from (select p.* from community_private.plugins p where p.id>p_after
 and (case when p_mine then p.owner_id=viewer else p.published and p.owner_id is not null end)
 order by p.id limit p_limit) t;
 if jsonb_array_length(result)=p_limit then
  cursor_id=result->(p_limit-1)->>'id';
  if not exists(select 1 from community_private.plugins p where p.id>cursor_id and
   (case when p_mine then p.owner_id=viewer else p.published and p.owner_id is not null end)) then cursor_id=null; end if;
 end if;
 return jsonb_build_object('items',result,'nextCursor',coalesce(cursor_id,''));
end $$;

create function community_private.publish(p_package_text text,p_sha256 text,p_confirm_public boolean,p_expected_sha256 text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare viewer uuid; package jsonb; m jsonb; f jsonb; tag jsonb; path text; contents jsonb;
 id_value text; digest_value text; existing community_private.plugins; saved community_private.plugins;
begin
 if not account_private.can_read() then raise exception 'community_login_required'; end if;
 viewer=auth.uid();
 if p_confirm_public is distinct from true then raise exception 'community_confirmation_required'; end if;
 if p_package_text is null then raise exception 'community_invalid_package'; end if;
 if octet_length(p_package_text)>33554432 then raise exception 'community_package_too_large'; end if;
 begin package=p_package_text::jsonb; exception when others then raise exception 'community_invalid_package'; end;
 if jsonb_typeof(package) is distinct from 'object' or package-'manifest'-'files'<>'{}'::jsonb then raise exception 'community_invalid_package'; end if;
 m=package->'manifest'; f=package->'files';
 if jsonb_typeof(m) is distinct from 'object' or jsonb_typeof(f) is distinct from 'object' then raise exception 'community_invalid_package'; end if;
 if m-'schemaVersion'-'apiVersion'-'id'-'name'-'version'-'description'-'tags'-'kind'-'entry'<>'{}'::jsonb
 or m->'schemaVersion' is distinct from '1'::jsonb or (m?'apiVersion' and m->'apiVersion'<>'1'::jsonb)
 or m->>'kind' is distinct from 'sandbox' or m->>'entry' is distinct from 'index.html' then raise exception 'community_invalid_package'; end if;
 foreach path in array array['id','name','version','description','kind','entry'] loop
  if jsonb_typeof(m->path) is distinct from 'string' or (m->>path) ~ '[\x01-\x08\x0B\x0C\x0E-\x1F]' then raise exception 'community_invalid_package'; end if;
 end loop;
 id_value=m->>'id';
 if length(id_value)>64 or id_value !~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$'
 or id_value in ('constructor','prototype','ai-advisor','knowledge-base','skill-tree','theme-appearance','mindstellar-browser')
 or length(btrim(m->>'name'))=0 or community_private.utf16_length(m->>'name')>120 or length(m->>'version')>64
 or m->>'version' !~ '^[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.-]+)?(\+[a-zA-Z0-9.-]+)?$'
 or community_private.utf16_length(m->>'description')>1200 or jsonb_typeof(m->'tags') is distinct from 'array' then raise exception 'community_invalid_package'; end if;
 if jsonb_array_length(m->'tags')>12 then raise exception 'community_invalid_package'; end if;
 for tag in select value from jsonb_array_elements(m->'tags') loop
  if jsonb_typeof(tag) is distinct from 'string' or length(btrim(tag#>>'{}'))=0 or community_private.utf16_length(tag#>>'{}')>32
  or (tag#>>'{}') ~ '[\x01-\x1F]' or (tag#>>'{}') ~* '官方|official' then raise exception 'community_invalid_package'; end if;
 end loop;
 if (select count(*) from jsonb_object_keys(f)) not between 1 and 64
 or jsonb_typeof(f->'index.html') is distinct from 'string' or length(btrim(f->>'index.html'))=0 then raise exception 'community_invalid_package'; end if;
 for path,contents in select key,value from jsonb_each(f) loop
  if length(path)>240 or path !~ '^[a-zA-Z0-9_.-]+(/[a-zA-Z0-9_.-]+)*$'
  or exists(select 1 from unnest(string_to_array(path,'/')) part where part in ('.','..','__proto__','prototype','constructor'))
  or jsonb_typeof(contents) is distinct from 'string' then raise exception 'community_invalid_package'; end if;
 end loop;
 digest_value=encode(sha256(convert_to(p_package_text,'UTF8')),'hex');
 if digest_value is distinct from p_sha256 then raise exception 'community_integrity_mismatch'; end if;
 -- Serialize all publications by one author (quota) and all claims of one ID (ownership).
 perform pg_advisory_xact_lock(hashtextextended('community-author:'||viewer::text,0));
 perform pg_advisory_xact_lock(hashtextextended('community-id:'||id_value,0));
 select * into existing from community_private.plugins where id=id_value for update;
 if found then
  if existing.owner_id is distinct from viewer then raise exception 'community_identity_taken'; end if;
  -- Retrying the same successfully published bytes is harmless, including a lost update response.
  if existing.published and digest_value=existing.sha256 then return community_private.item(existing,viewer); end if;
  if p_expected_sha256 is not null and p_expected_sha256<>existing.sha256 then raise exception 'community_conflict'; end if;
  if p_expected_sha256 is null then raise exception 'community_conflict'; end if;
 elsif p_expected_sha256 is not null then raise exception 'community_conflict';
 end if;
 if (select count(*) from community_private.plugins where owner_id=viewer and id<>id_value)>=50
 or (select coalesce(sum(bytes),0) from community_private.plugins where owner_id=viewer and id<>id_value)+octet_length(p_package_text)>134217728
 then raise exception 'community_quota_exceeded'; end if;
 insert into community_private.plugins(id,owner_id,name,version,description,tags,package_text,sha256,bytes)
 values(id_value,viewer,m->>'name',m->>'version',m->>'description',m->'tags',p_package_text,digest_value,octet_length(p_package_text))
 on conflict(id) do update set name=excluded.name,version=excluded.version,description=excluded.description,tags=excluded.tags,
 package_text=excluded.package_text,sha256=excluded.sha256,bytes=excluded.bytes,published=true,updated_at=now()
 returning * into saved;
 return community_private.item(saved,viewer);
end $$;

create function community_private.withdraw(p_id text,p_expected_sha256 text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare saved community_private.plugins;
begin
 if not account_private.can_read() then raise exception 'community_login_required'; end if;
 select * into saved from community_private.plugins where id=p_id for update;
 if not found then raise exception 'community_not_found'; end if;
 if saved.owner_id is distinct from auth.uid() then raise exception 'community_not_owner'; end if;
 if p_expected_sha256 is null or p_expected_sha256<>saved.sha256 then raise exception 'community_conflict'; end if;
 update community_private.plugins set published=false,updated_at=now() where id=p_id returning * into saved;
 return community_private.item(saved,auth.uid());
end $$;

create function community_private.download(p_id text,p_expected_sha256 text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare saved community_private.plugins;
begin
 select * into saved from community_private.plugins where id=p_id and published and owner_id is not null;
 if not found then raise exception 'community_not_found'; end if;
 if p_expected_sha256 is null or p_expected_sha256<>saved.sha256 then raise exception 'community_conflict'; end if;
 return jsonb_build_object('packageText',saved.package_text,'sha256',saved.sha256);
end $$;

-- Invoker wrappers expose only the reviewed operations; the table has no client grants.
create function public.community_plugin_catalog(p_mine boolean default false,p_limit integer default 50,p_after text default '') returns jsonb
language sql stable security invoker set search_path='' as $$ select community_private.catalog(p_mine,p_limit,p_after) $$;
create function public.community_plugin_publish(p_package_text text,p_sha256 text,p_confirm_public boolean,p_expected_sha256 text default null) returns jsonb
language sql security invoker set search_path='' as $$ select community_private.publish(p_package_text,p_sha256,p_confirm_public,p_expected_sha256) $$;
create function public.community_plugin_withdraw(p_id text,p_expected_sha256 text) returns jsonb
language sql security invoker set search_path='' as $$ select community_private.withdraw(p_id,p_expected_sha256) $$;
create function public.community_plugin_download(p_id text,p_expected_sha256 text) returns jsonb
language sql stable security invoker set search_path='' as $$ select community_private.download(p_id,p_expected_sha256) $$;
revoke all on all functions in schema community_private from public,anon,authenticated;
revoke all on function public.community_plugin_catalog(boolean,integer,text),public.community_plugin_publish(text,text,boolean,text),
 public.community_plugin_withdraw(text,text),public.community_plugin_download(text,text) from public,anon,authenticated;
grant execute on function community_private.catalog(boolean,integer,text),community_private.download(text,text),
 public.community_plugin_catalog(boolean,integer,text),public.community_plugin_download(text,text) to anon,authenticated;
grant execute on function community_private.publish(text,text,boolean,text),community_private.withdraw(text,text),
 public.community_plugin_publish(text,text,boolean,text),public.community_plugin_withdraw(text,text) to authenticated;
