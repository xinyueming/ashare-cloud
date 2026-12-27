-- Run this after `supabase functions deploy api tick` and after setting secrets.
-- It requires pg_cron, pg_net and Vault (all available on Supabase).
--
-- Replace <PROJECT_REF> and create the Vault secret first:
--   select vault.create_secret('a-long-random-string', 'ashare_cron_secret');
--
-- Asia/Shanghai is UTC+8 (no DST). Monitor runs every minute during
-- 14:00-15:00 China time on weekdays: 06:00-06:59 UTC.
-- Market sync runs at 15:05 China time: 07:05 UTC.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'ashare-monitor-tick',
  '* 6 * * 1-5',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ashare_cron_secret')
    ),
    body := '{"job":"monitor"}'::jsonb
  );
  $$
);

select cron.schedule(
  'ashare-market-sync',
  '5 7 * * 1-5',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ashare_cron_secret')
    ),
    body := '{"job":"sync","maxAdd":60}'::jsonb
  );
  $$
);

-- Review-only times. The initial review is at 09:16 China time; the second at
-- 10:30. The 14:15 review is covered by the monitor cron above, which runs
-- every minute during 14:00-15:00 and calls both monitor and review
-- sequentially in one invocation.
select cron.schedule(
  'ashare-review-0916',
  '16 1 * * 1-5',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ashare_cron_secret')
    ),
    body := '{"job":"monitor"}'::jsonb
  );
  $$
);

select cron.schedule(
  'ashare-review-1030',
  '30 2 * * 1-5',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ashare_cron_secret')
    ),
    body := '{"job":"monitor"}'::jsonb
  );
  $$
);
