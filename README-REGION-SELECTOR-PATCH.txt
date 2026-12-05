Region selector patch
=====================

What changed:
- The admin Add Player form now has a Riot region selector. EUW is the default.
- The selected platform is stored in players.platform (the column already exists in supabase/schema.sql).
- Riot account lookup uses the selected region's regional routing cluster.
- Ranked data and profile icon lookups use each player's platform routing value.
- Match history and match details use each player's regional routing cluster.
- Both scheduled cron sync and manual admin sync use each player's saved platform.
- All players remain in the same active competition and leaderboard.

No Supabase migration is required for this ZIP because the existing schema already defines
players.platform with a default of euw1. If your live Supabase database was created from a
schema that does not contain this column, add it with:

  alter table public.players add column if not exists platform text not null default 'euw1';

Supported choices in the selector: EUW, EUNE, NA, BR, LAN, LAS, KR, JP, OCE, TR, RU.

The local .env.local file is intentionally not included in the ZIP. Keep your own copy locally.
