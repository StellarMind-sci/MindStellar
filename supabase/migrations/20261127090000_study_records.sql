-- Only the signed-in owner may read or modify a learning record.
create table public.study_sync_records (
  owner_id uuid not null references auth.users(id) on delete cascade,
  record_key text not null check (length(record_key) between 1 and 350),
  stamp text collate "C" not null check (stamp ~ '^[0-9]{13}-[0-9a-f-]{36}$'),
  payload jsonb,
  primary key(owner_id,record_key)
);
alter table public.study_sync_records enable row level security;
revoke all on public.study_sync_records from public, anon, authenticated;
grant select, insert, update on public.study_sync_records to authenticated;
create policy study_owner on public.study_sync_records for all to authenticated
using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));

create function public.merge_study_records(entries jsonb) returns void
language plpgsql security invoker set search_path='' as $$
begin
  if auth.uid() is null or jsonb_typeof(entries) <> 'array' or jsonb_array_length(entries)>200 then
    raise exception 'invalid learning batch';
  end if;
  insert into public.study_sync_records(owner_id,record_key,stamp,payload)
  select auth.uid(), e->>'key', e->>'stamp', e->'value'
  from jsonb_array_elements(entries) as e
  on conflict(owner_id,record_key) do update set stamp=excluded.stamp,payload=excluded.payload
  where public.study_sync_records.stamp < excluded.stamp;
end $$;
revoke all on function public.merge_study_records(jsonb) from public,anon;
grant execute on function public.merge_study_records(jsonb) to authenticated;
