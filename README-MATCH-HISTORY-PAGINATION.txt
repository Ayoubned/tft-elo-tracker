MATCH HISTORY PAGINATION

- Player profiles request 10 match IDs initially.
- The Load 10 more matches button requests the next page only when clicked.
- The API clamps each request to a maximum of 10 matches.
- Riot's match-list endpoint uses start/count pagination, so the server returns nextStart based on IDs consumed (not match details successfully decoded).
- Match details are fetched in batches of 5 and use the existing five-minute Next.js fetch cache.
- No database migration or new environment variables are required.

Install by copying the archive contents into the project root and preserving .env.local.
