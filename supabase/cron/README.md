# Automatic rank sync

The app already exposes `GET /api/cron/sync`, protected by the `CRON_SECRET`
environment variable. Supabase Cron calls this endpoint every 30 minutes.

## Setup

1. Enable `pg_cron`, `pg_net`, and Supabase Vault in Supabase Database → Extensions.
2. Open `setup.sql`, replace `YOUR_VERCEL_APP_URL` and `YOUR_CRON_SECRET`, then run it in Supabase SQL Editor.
3. Make sure the same `CRON_SECRET` is set in Vercel Production.
4. Check Supabase Integrations → Cron → Runs after the next half-hour interval.

The job is named `tft-rank-sync`. The schedule is `*/30 * * * *` (UTC).

If you need to change the schedule, unschedule the existing job and create it again.
The Admin page's manual sync is unaffected.

Do not expose the cron secret in browser code or commit real credentials.
