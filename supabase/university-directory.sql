-- Re-runnable migration. Apply with the project SQL migration runner as owner.
begin;
create table if not exists public.university_directory (
 school_code text primary key check (school_code ~ '^[0-9]{10}$'),
 name text not null,
 aliases text[] not null default '{}',
 province text not null,
 level text not null,
 category text not null check (category in ('regular','adult')),
 identity_source text not null,
 identity_date date not null,
 identity_verified_at timestamptz not null,
 manual_confirmed boolean not null default false
);
create table if not exists public.university_directory_entries (
 id text primary key,
 school_code text not null references public.university_directory(school_code),
 kind text not null check(kind in ('academic_office','login')),
 url text not null check(url ~ '^https?://'),
 label text not null,
 system_family text not null,
 sources jsonb not null,
 source_checked_at timestamptz not null,
 verification_status text not null check(verification_status in ('source_recorded','official_navigation','manual_verified','rejected')),
 verified_at timestamptz,
 manual_confirmed boolean not null default false,
 attemptable boolean not null default false,
 tested boolean not null default false,
 unique(school_code,kind,url)
);
create index if not exists university_directory_province_level on public.university_directory(province,level);
create index if not exists university_directory_entries_school on public.university_directory_entries(school_code);
alter table public.university_directory_entries add column if not exists reachability text not null default 'unchecked' check(reachability in ('unchecked','accessible','unavailable'));
alter table public.university_directory_entries add column if not exists reachable_at timestamptz;
alter table public.university_directory_entries add column if not exists reachability_checked_at timestamptz;
alter table public.university_directory_entries add column if not exists last_http_status integer;
alter table public.university_directory enable row level security;
alter table public.university_directory_entries enable row level security;
drop policy if exists university_directory_read on public.university_directory;
create policy university_directory_read on public.university_directory for select to anon,authenticated using(true);
drop policy if exists university_directory_entries_read on public.university_directory_entries;
create policy university_directory_entries_read on public.university_directory_entries for select to anon,authenticated using(verification_status <> 'rejected');
revoke all on public.university_directory,public.university_directory_entries from anon,authenticated;
grant select on public.university_directory,public.university_directory_entries to anon,authenticated;
grant all on public.university_directory,public.university_directory_entries to service_role;

create or replace function public.import_university_directory(payload jsonb) returns integer
language plpgsql security invoker set search_path=public as $$
declare school jsonb; entry jsonb; count_imported integer:=0;
begin
 for school in select value from jsonb_array_elements(payload->'schools') loop
  insert into public.university_directory(school_code,name,aliases,province,level,category,identity_source,identity_date,identity_verified_at,manual_confirmed)
  values(school->>'code',school->>'name',array(select jsonb_array_elements_text(school->'aliases')),school->>'province',school->>'level',school->>'category',school->>'identitySource',(school->>'identityDate')::date,(school->>'identityVerifiedAt')::timestamptz,coalesce((school->>'manualConfirmed')::boolean,false))
  on conflict(school_code) do update set name=excluded.name, aliases=excluded.aliases, province=excluded.province, level=excluded.level,category=excluded.category,identity_source=excluded.identity_source,identity_date=excluded.identity_date,identity_verified_at=excluded.identity_verified_at where not university_directory.manual_confirmed;
  for entry in select value from jsonb_array_elements(school->'endpoints') loop
   insert into public.university_directory_entries(id,school_code,kind,url,label,system_family,sources,source_checked_at,verification_status,verified_at,attemptable,tested,manual_confirmed,reachability,reachable_at,reachability_checked_at,last_http_status)
   values(entry->>'id',school->>'code',entry->>'kind',entry->>'url',entry->>'label',entry->>'systemFamily',entry->'sources',(entry->>'sourceCheckedAt')::timestamptz,entry->>'verificationStatus',(entry->>'verifiedAt')::timestamptz,(entry->>'attemptable')::boolean,false,coalesce((entry->>'manualConfirmed')::boolean,false),coalesce(entry->>'reachability','unchecked'),(entry->>'reachableAt')::timestamptz,(entry->>'reachabilityCheckedAt')::timestamptz,(entry->>'lastHttpStatus')::integer)
   on conflict(id) do update set url=excluded.url,label=excluded.label,system_family=excluded.system_family,sources=excluded.sources,source_checked_at=excluded.source_checked_at,verification_status=excluded.verification_status,verified_at=excluded.verified_at,attemptable=excluded.attemptable,reachability=excluded.reachability,reachable_at=excluded.reachable_at,reachability_checked_at=excluded.reachability_checked_at,last_http_status=excluded.last_http_status where not university_directory_entries.manual_confirmed;
  end loop;
  count_imported:=count_imported+1;
 end loop;
 return count_imported;
end $$;
revoke all on function public.import_university_directory(jsonb) from public,anon,authenticated;
grant execute on function public.import_university_directory(jsonb) to service_role;
commit;
