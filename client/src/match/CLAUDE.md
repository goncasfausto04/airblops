# Match — rules for this area

`match.js` runs a match: start and leave, spawning, damage between players, explosions, the scoreboard, `suicide` (the pause menu's "Kill and respawn").

- **Grenades are the thrower's:** only the thrower's client decides blast damage (`Match.explosion`); remote grenades (`owner 'remote'`) never explode by themselves. A new explosive must send `nade` throw/boom like the frag.
- **Records count real players only:** a PvP kill reaches the database only through the victim's `killfeed` with `killerId` (`Match.damagePlayer` sets it when the attacker is a peer avatar). Bots never set it.
- **Kill and respawn** (`Match.suicide`, free-for-all only; it works in god mode) is a normal self-death: no kill credit, the score penalty.
- **Maps switch only here:** `World.useMap` is called from `Match.start`/`leave`, never mid-match. `Match.start` reads `Net.server()`, which is why singleplayer leaves any server first.
