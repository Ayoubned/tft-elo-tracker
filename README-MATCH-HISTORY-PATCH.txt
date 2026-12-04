TFT MATCH HISTORY PATCH

Added:
- Latest 100 TFT matches on each player profile.
- Placement, match mode, duration, level, set number, augments, traits, board units, damage and eliminations.
- Server-side Riot Match API calls. The Riot API key is never sent to the browser.
- Five-minute Next.js fetch caching; match details are fetched in batches of five to reduce request bursts for Riot match data.
- Active-competition membership check before serving a player's match history.
- Friendly error messages for invalid Riot API keys and rate limits.

Files added:
- app/api/players/[playerId]/matches/route.ts

Files updated:
- lib/riot.ts
- app/players/[playerId]/page.tsx
- README.md

Setup:
- No SQL migration.
- No new environment variables.
- Reuse the existing RIOT_API_KEY and RIOT_REGIONAL_ROUTING=europe.

If the match history section shows a Riot API error, check that RIOT_API_KEY is active and that the deployed Vercel environment has the same valid key used by the rank sync.
