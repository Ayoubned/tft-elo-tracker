RANK HISTORY TIMELINE UPDATE

- Replaces the LP score line with a rank-tier timeline.
- Default period is Current Set, filtered to the active competition's starts_at.
- Last 30 days is also bounded by the current competition start date.
- All includes snapshots across competitions, for optional historical context.
- Hovering a point shows rank emblem, division, LP, date, set, and wins/losses since the prior snapshot when available.
- Rank emblems are loaded from CommunityDragon's extracted Riot game assets (16.2 ranked-emblem PNGs).
- Win/loss activity bars are derived from deltas in saved rank snapshots; no match-history API requests are made.
- No database migration or environment variable changes are required.

Note: A missing Dec 2 snapshot cannot be recreated. The current-set timeline begins at the earliest snapshot actually stored on or after the active competition start time.


Timeline zoom: use the + and − controls for centered zoom, Reset to restore the full range, or drag the handles on the lower brush to select a custom time window. At ranges of 48 hours or less, the horizontal axis displays Paris-local date and hour/minute labels. Zooming only filters already-loaded snapshots; it does not make additional API requests.
