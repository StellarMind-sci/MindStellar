-- Requires account-schema.sql (the existing active account/session check).
create table public.account_plugin_library (
  user_id uuid not null references auth.users(id) on delete cascade,
  plugin_id text not null check (length(plugin_id) <= 64 and plugin_id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$'
    and plugin_id not in ('constructor', 'prototype')),
  name text not null check (length(btrim(name)) > 0 and length(name) <= 120),
  kind text not null check (kind in ('official', 'sandbox', 'external-browser')),
  enabled boolean not null default true,
  primary key (user_id, plugin_id)
);

create table public.account_plugin_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  auto_restore boolean not null default false
);

alter table public.account_plugin_library enable row level security;
alter table public.account_plugin_preferences enable row level security;
revoke all on public.account_plugin_library, public.account_plugin_preferences from public, anon, authenticated;
grant select, insert, delete on public.account_plugin_library to authenticated;
grant update (enabled) on public.account_plugin_library to authenticated;
grant select, insert, update on public.account_plugin_preferences to authenticated;

create policy account_plugin_membership_owner on public.account_plugin_library
  for all to authenticated
  using (user_id = (select auth.uid()) and (select account_private.can_read()))
  with check (user_id = (select auth.uid()) and (select account_private.can_read()));
create policy account_plugin_preferences_owner on public.account_plugin_preferences
  for all to authenticated
  using (user_id = (select auth.uid()) and (select account_private.can_read()))
  with check (user_id = (select auth.uid()) and (select account_private.can_read()));
