-- Keep the official timer extension ID exclusive to signed catalog packages.
alter table community_private.plugins
  add constraint community_plugins_reserved_flow_focus check (id <> 'flow-focus');
