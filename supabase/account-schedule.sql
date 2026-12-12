-- Run as a separate recorded migration AFTER deploying account-service.
-- The maintenance credential is generated and remains entirely inside Vault.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
do $$ begin
 if not exists(select 1 from vault.secrets where name='account_maintenance_secret') then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'account_maintenance_secret','Account service cron credential');
 end if;
 if not exists(select 1 from vault.secrets where name='account_service_url') then
  perform vault.create_secret('https://kizoeudcpkfwyjtgicfn.supabase.co/functions/v1/account-service','account_service_url','Account service URL');
 end if;
end $$;
select cron.schedule('account-service-maintenance','* * * * *',
 $schedule$
 select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name='account_service_url' limit 1),
  headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='account_maintenance_secret' limit 1)),
  body := '{"action":"maintenance"}'::jsonb,
  timeout_milliseconds := 10000
 );
 $schedule$);
