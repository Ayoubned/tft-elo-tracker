TFT icons + leaderboard position fix

This is a narrow patch based on the uploaded tft-project-review.zip.

It changes ONLY:
- app/api/leaderboard/route.ts
- components/leaderboard.tsx
- app/players/[playerId]/page.tsx

Important:
- Preserves the uploaded manual sync and delete-player implementation.
- Preserves scheduled cron sync and player add route.
- Does not change lib/ranking.ts, database schema, migrations, or environment variables.
- Fixes the shared async position variable: each player's position is captured before awaiting the Data Dragon icon URL. Previously, all callbacks could read the final position (e.g. 4).
- Displays the stored Riot profile icon on leaderboard and profile; falls back to the player's initial/avatar placeholder.

Apply by extracting into the project root and overwriting these three files only.
Then run: npm run build
