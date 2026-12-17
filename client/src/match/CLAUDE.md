# Match — rules for this area

`match.js` runs a match: start and leave, spawning, damage between players, explosions, the scoreboard, `suicide` (the pause menu's "Kill and respawn").

- **Grenades are the thrower's:** only the thrower's client decides blast damage (`Match.explosion`); remote grenades (`owner 'remote'`) never explode by themselves. A new explosive must send `nade` throw/boom like the frag.
- **Records count real players only:** a PvP kill reaches the database only through the victim's `killfeed` with `killerId` (`Match.damagePlayer` sets it when the attacker is a peer avatar). Bots never set it.
- **Kill and respawn** (`Match.suicide`, free-for-all only; it works in god mode) is a normal self-death: no kill credit, the score penalty.
- **Maps switch only here:** `World.useMap` is called from `Match.start`/`leave`, never mid-match. `Match.start` reads `Net.server()`, which is why singleplayer leaves any server first.
- **Progress (`progress.js`, round 76):** every kill by the local player goes through `Progress.kill(gun, head, kind)` once, with what did it; a new weapon, explosive or mode needs its id in `GUNS` / its limits in `shared/progress.js`, or it earns nothing. `Progress.begin` and `end` frame a match. Run `tools/ui/progress.mjs` after a change.
- **Skins (`armoury.js`, round 77):** the server decides a purchase (`Progress.buy`) and keeps what is owned; which skin is on a gun is kept in the browser, per account. `Armoury.look(gun)` is for the local player's own gun only: avatars and bots pass no look until `state` carries it.
- **Arena 1v1 (`arena.js`, mode 'AR', round 67):** `Match` starts, ends and frames it, `Arena` runs the rounds; numbers and pure rules are in `arena-rules.js` (tested by `tools/match/arena.test.mjs`). Both players always have the same random gun, no class, no healing, no streaks: anything that gives a player something checks `G.mode` for it. `P.frozen` stops moving, `P.ceasefire` shooting; `damagePlayer` ignores hits unless `Arena.fighting()`.
- **Arena online:** the host never starts a round on its own after a wait, only in answer to the guest's `ready` (a guest drops messages from a peer it has no avatar for). Messages carry the round number; another round's are ignored. Run both `match/arena.mjs` and `match/arena-online.mjs` after a change.
