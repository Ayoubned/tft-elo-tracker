# TFT Ladder — Admin session update

This package is the complete source tree based on the latest `tft-project-review2.zip`, with the admin-session feature included.

## What you should see

- The top-right button now says **Admin sign in** when logged out.
- Clicking it opens the sign-in panel below the leaderboard.
- Enter `ADMIN_SECRET` once to open an 8-hour admin session.
- The button changes to **Admin session** after login.
- The admin panel then shows Add player, Sync now, Remove controls, and End session.
- Clicking End session closes the session.

## Required environment variable

Set `ADMIN_SECRET` in your local `.env.local` and in Vercel Environment Variables. Use a long random value, different from `CRON_SECRET`. Do not commit `.env.local`.

Example generation in PowerShell:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Keep `CRON_SECRET` for GitHub Actions scheduled sync. It is separate from `ADMIN_SECRET`.

## Files implementing the session

- `lib/admin-auth.ts` — signs and validates the HttpOnly session cookie.
- `app/api/admin/login/route.ts` — checks the admin code and sets the cookie.
- `app/api/admin/session/route.ts` — reports whether the current browser has a valid session.
- `app/api/admin/logout/route.ts` — clears the cookie.
- `app/api/admin/players/route.ts` — requires a valid session for add/delete.
- `app/api/admin/sync/route.ts` — requires a valid session for manual sync.
- `components/leaderboard.tsx` — sign-in panel and session-aware admin controls.

The scheduled endpoint `app/api/cron/sync/route.ts` remains protected by `CRON_SECRET`; it does not use the browser admin session.

## Apply

This is a complete project source ZIP. Extract it to a new folder or compare/merge it with your existing project. Preserve your private `.env.local` separately. Then run `npm install` if needed and `npm run build` locally. This package was not built or tested as requested.
