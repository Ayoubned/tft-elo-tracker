MATCH PLACEMENT GRID

Added a compact Last 20 Games placement grid to each player profile, directly above LP History.
It reuses the already-loaded match history; it does not make additional Riot API requests.
The grid initially shows the 10 matches already loaded. Use Load 10 more to populate up to 20.
Selecting a placement jumps to the corresponding detailed match card below.

No database migration or new environment variables are required.
