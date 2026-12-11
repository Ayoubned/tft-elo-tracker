# TFT Friends Ladder

A small Next.js + Supabase app for a private Teamfight Tactics ranked leaderboard.

## Stack

- Next.js App Router + TypeScript
- Tailwind CSS
- Supabase PostgreSQL
- Riot Games API
- Supabase Cron scheduler (30-minute schedule)

## 1. Create the Supabase database

1. Create a Supabase project.
2. Open **SQL Editor**.
3. Run `supabase/schema.sql`.
4. Copy the Project URL and `service_role` key from Project Settings → API.

The service-role key bypasses RLS. It is used only in server routes. Never prefix it with `NEXT_PUBLIC_`.

## 2. Configure Riot API

1. Sign in at https://developer.riotgames.com/.
2. Create/register this private TFT leaderboard project and request the appropriate API key.
3. Copy the key into `RIOT_API_KEY`.
4. This starter assumes EUW ranked accounts (`euw1`) and the Europe account routing cluster.

Riot development keys expire every 24 hours. A personal key is more suitable for a small private community, subject to Riot approval and policy. Register the product as required by Riot's TFT policy.

## 3. Run locally

```bash
npm install
cp .env.example .env.local
# Fill in every required value in .env.local
npm run dev
```

Open http://localhost:3000.

## 4. Admin session and player management

Open **Admin** on the leaderboard and enter `ADMIN_SECRET` once. The server creates an 8-hour admin session in a signed, `HttpOnly`, `Secure` (in production), `SameSite=Strict` cookie. The secret is not stored in browser storage and is not sent again for each admin action.

Use **End session** when finished. Add-player, remove-player, and manual-sync API routes require a valid admin session. The scheduled cron route remains separately protected by `CRON_SECRET`.

## 5. Configure automatic sync with Supabase Cron

Automatic rank sync is scheduled by Supabase, not GitHub Actions. Supabase Cron calls the existing protected Vercel endpoint every 30 minutes. This keeps the scheduler independent from whether anyone has the website open.

1. In Supabase, open **Database → Extensions** and enable `pg_cron`, `pg_net`, and `supabase_vault` (Vault may already be enabled).
2. Open **SQL Editor** and use `supabase/cron/setup.sql`.
3. Replace the two placeholder values in that file before running it:
   - `YOUR_VERCEL_APP_URL`: the production URL, without a trailing slash.
   - `YOUR_CRON_SECRET`: exactly the same value as `CRON_SECRET` in Vercel.
4. Confirm `CRON_SECRET` is configured in Vercel Project Settings → Environment Variables for Production, then redeploy if you changed it.
5. In Supabase, open **Integrations → Cron** (or inspect `cron.job`) and confirm `tft-rank-sync` is scheduled with `*/30 * * * *`.
6. Check **Cron → Runs** after the next interval. The job calls `/api/cron/sync`; the endpoint returns the sync result.

The secret is stored in Supabase Vault, not in the SQL job definition. Do not put the secret in frontend code or commit it to Git.

The Admin page's manual sync remains available. No GitHub Actions repository secrets or scheduled workflow are required.

## 6. Deploy to Vercel

1. Push this project to a private GitHub repository.
2. Import the repository into Vercel.
3. Add all variables from `.env.example` in Vercel Project Settings → Environment Variables.
4. Deploy. Then add `APP_URL` and `CRON_SECRET` to GitHub Actions secrets as described above.

## Environment variables

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (safe to expose) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only database key |
| `RIOT_API_KEY` | Server-only Riot API key |
| `RIOT_PLATFORM_ROUTING` | `euw1` for EUW |
| `RIOT_REGIONAL_ROUTING` | `europe` for Riot ID lookup |
| `CRON_SECRET` | Protects scheduled sync route; store securely in Supabase Vault for scheduled sync |
| `ADMIN_SECRET` | Admin sign-in code and signing key for the 8-hour session cookie |
| `NEXT_PUBLIC_COMPETITION_NAME` | Display name |

## Current MVP scope / known follow-ups

- Public read-only leaderboard; admin-only add-player API.
- No player login or user accounts.
- Rank snapshots are stored only when the ranked entry changes.
- Unranked players are not shown until Riot returns a ranked entry.
- Admin actions use a shared sign-in code and an 8-hour signed browser session. There are no individual admin accounts or audit trail.
- Add a sync lock if multiple workflow executions can overlap, plus a persistent sync-status table and richer retry/backoff handling.
- Set name is seeded as a placeholder; update it in Supabase for the current live TFT set.
- Riot API response schemas and endpoint availability should be verified against the current Developer Portal when activating the API key.


## Pick’ems setup

Pick’ems adds separate email/password accounts. Riot player accounts remain separate; linking one is optional. The feature uses Supabase Auth and the existing server-only service-role client. The service-role key must never be exposed to the browser.

1. In Supabase SQL Editor, run `supabase/migrations/202611270001_add_pickems.sql` after the existing schema and migrations.
2. Run `supabase/migrations/202611280001_add_pickem_question_suggestions.sql` to enable community question suggestions.
3. In Vercel, add `NEXT_PUBLIC_SUPABASE_ANON_KEY` using the project's anon/publishable key. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only.
4. In Supabase Authentication settings, enable Email provider and configure the site URL plus allowed redirect URLs for the deployed app. Email confirmation is recommended.
5. Redeploy the app. Visit `/pickems` to register, set a public display name, optionally link a Riot player, and save picks.

The pick lock is **2 December 2026 at 00:00 Europe/Paris** (`2026-12-01T23:00:00Z`). It is enforced by the API, not only by the page UI. The race itself stays open until an admin closes it.

Automatic scoring covers final 1st/2nd/3rd, first observed Challenger snapshot since the competition start, and whether anyone finishes in Challenger. The first-Challenger result is based on the earliest stored Challenger snapshot, not a Riot match-level event timestamp. The “dark horse” question is resolved manually by an admin. Admin controls appear on `/pickems` while the existing admin session is active.

### Community question suggestions

After creating a Pick’ems profile, friends can submit a question idea, choose whether its answer is a player or yes/no, and add optional details. Submitted suggestions are private: the public Pick’ems API does not return them, and the suggestions table has RLS enabled without client read policies. The admin-only endpoint checks the existing signed admin session before returning any submissions.

Admins can approve or deny pending suggestions from the **Community question suggestions** panel on `/pickems`. Approval adds the suggestion as a new Pick’ems question worth 50 points, with manual result resolution. Approval is disabled after the pick lock; pending suggestions can still be denied. Apply `supabase/migrations/202611280001_add_pickem_question_suggestions.sql` after the previous Pick’ems migration.

The app includes a custom gold crest favicon (`app/icon.svg`). It is not the official Riot/TFT logo.

Scores are computed from resolved questions: exact answer = full question points, otherwise zero. Unresolved questions do not award points. The race close action resolves automatic questions and closes further pick submissions; manual questions can still be resolved afterward.


## Pick'ems question management update (29 Nov 2026)

Apply `supabase/migrations/202611290001_add_pickem_question_management.sql` in the Supabase SQL Editor. The admin panel then allows editing question text, description/rules, point value, and available answer choices. Player questions can be limited to selected competition players; Yes/No questions can have either or both options enabled. Delete archives a question instead of hard-deleting it, preserving historical answers. Editing/deleting is blocked after the pick lock, after race closure, or once a question has been resolved.

## Application navigation and pages

The app is organized into separate public, account, Pick'ems, and admin areas:

- `/` — public ranked leaderboard (landing page).
- `/pickems` — Pick'ems overview and links to the dedicated sections.
- `/pickems/picks` — user profile and prediction form.
- `/pickems/rankings` — Pick'ems points leaderboard.
- `/pickems/suggest` — submit a private question suggestion.
- `/signin` and `/signup` — separate player account screens (Supabase Auth).
- `/admin/signin` — separate admin-code sign-in (existing 8-hour admin session).
- `/admin` — admin area index.
- `/admin/players` — add/remove competition players and manual sync.
- `/admin/pickems` — review suggestions, manage questions, close the race, and resolve manual results.

No database migration is needed for this navigation/UI reorganization. Existing API routes, Supabase tables, admin session cookies, and Pick'ems account authentication are reused. The service-role key remains server-side and must not be prefixed with `NEXT_PUBLIC_`.

### TFT match history on player profiles

Player profile pages now show the latest 10 TFT matches using Riot's TFT Match API. The server uses the existing `RIOT_API_KEY`, `RIOT_REGIONAL_ROUTING` (`europe` for EUW accounts), and the player's stored PUUID. No new environment variable or database migration is required. Match responses are cached for five minutes to limit Riot API requests. Match history includes placement, mode, duration, level, augments, active traits, board units, player damage, and eliminations when Riot provides those fields.


### Match history update

Player profiles request up to 100 recent TFT matches from Riot. Riot returns fewer if fewer are available. Match details are fetched in batches of five to avoid sending a burst of 100 requests. The Riot match-list endpoint limits each request to 100 match IDs.

### Match history champion and trait artwork

Match history now resolves unit portraits and trait icons from the current TFT Data Dragon static data. The server caches the version and champion/trait manifests for one day, then includes the matching image URLs in each match response. The profile shows champion portraits and trait icons instead of relying on plain text labels. If Riot's static data does not contain an asset, the UI keeps a small text fallback. No new environment variables or database migration are required.


## Migrate stored Riot PUUIDs to a new API key

Riot PUUIDs are encrypted per Riot developer application. If the database contains PUUIDs fetched with an older Development API key, they may return `400 Exception decrypting` when used with a different Personal API key.

The migration script resolves each existing player's Riot ID again through Account-V1 using the currently configured `RIOT_API_KEY`, then updates only that player's `players.puuid` value. It does **not** delete or recreate players and does not change player IDs, Riot IDs, regions, competition memberships, rank snapshots, or Pick'ems data.

1. Update `RIOT_API_KEY` in your local `.env.local` to the new Personal API key. Keep the Supabase URL and service-role key configured too.
2. Open a terminal in the project folder and run a dry run:

   ```bash
   npm install
   npm run migrate:puuids
   ```

3. Review the output. `WOULD UPDATE` means the script resolved a new PUUID but did not write it. `FAILED` identifies Riot IDs or API requests that need attention.
4. If the results look correct, apply the updates:

   ```bash
   npm run migrate:puuids -- --apply
   ```

5. After it completes, redeploy the app with the same Personal API key. Run a manual sync from Admin.

The script processes every row in `players`, including players no longer in the active competition, so their profile and historical records remain usable. It waits between requests to stay below the Personal API rate limit. It is safe to rerun: already-migrated PUUIDs are left unchanged, and failed rows are not modified.

**Important:** Do not upload or commit `.env.local`. The script reads it locally and does not print API keys or full PUUIDs.
