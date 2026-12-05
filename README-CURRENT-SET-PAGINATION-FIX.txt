CURRENT SET MATCH HISTORY / PLAYSTYLE ANALYSIS FIX

- Riot match details are checked one by one using their raw unit and trait IDs before any display-name formatting.
- Only matches containing the current Set 19 DA identifiers are returned to the profile.
- A mixed page keeps its current-set matches and discards older-set matches individually.
- Pagination remains available while the current page contains at least one current-set match and Riot returned a full page of IDs.
- When the next page contains no current-set matches, pagination stops. Older-set games are never added to match history or Playstyle Analysis.
- There is one Load 10 more current-set games button below Playstyle Analysis. The analysis count always reflects the number of current-set matches currently loaded.

No database migration or new environment variables are required. Preserve .env.local when installing.
