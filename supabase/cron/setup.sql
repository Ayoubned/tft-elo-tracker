-- TFT Friends Ladder: automatic rank sync every 30 minutes.
--
-- Before running:
-- 1. Enable pg_cron, pg_net, and Supabase Vault in Database -> Extensions.
-- 2. Replace both placeholders below.
-- 3. CRON_SECRET must exactly match the Production CRON_SECRET in Vercel.
--
-- This stores credentials in Vault and schedules a call to the existing
-- protected endpoint. Do not commit real secrets to Git.

select vault.create_secret(
  'https://tft-elo-tracker.vercel.app/',
  'riot_sync_app_url',
  'Production URL for the TFT Friends Ladder Vercel app'
);

select vault.create_secret(
  'TFTCron@set19',
  'riot_sync_cron_secret',
  'Bearer secret used by the protected TFT rank sync endpoint'
);

-- Remove an earlier job with the same name if this setup is being repeated.
select cron.unschedule(jobid)
from cron.job
where jobname = 'tft-rank-sync';

-- Run every 30 minutes. Supabase Cron uses UTC.
select cron.schedule(
  'tft-rank-sync',
  '*/30 * * * *',
  $$
    select net.http_get(
      url := (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'riot_sync_app_url'
      ) || '/api/cron/sync',
      headers := jsonb_build_object(
        'Authorization',
        'Bearer ' || (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'riot_sync_cron_secret'
        )
      ),
      timeout_milliseconds := 60000
    );
  $$
);
