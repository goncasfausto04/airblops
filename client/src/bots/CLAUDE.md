# Bots — rules for this area

Files: `bots.js` (the AI, and mirrors of another client's bots), `sync.js` (`BotSync`: the shared-bots host), `knife.js` (the numbers and pure rules of a knife fight). History: round 14.

- **One client runs the bots:** in a free-for-all room one client is the host (`BotSync`, role host) and the others mirror them. Every hit on a bot goes through `BotSync.hit`, never straight to `Bots.damage` (on a mirror that would kill a bot only locally). Keep `wanted()` within `MAX_SYNCED_BOTS` (`shared/protocol.js`).
- **Records count real players only:** bots never set `killerId` (see `match/CLAUDE.md`).
- For a missed shot on the host or a mirror, pass the actual tracer endpoints to `Sfx.passBy`. A ray continued past the wall makes blocked bullets whistle by the player.
- **Arena 1v1** has one bot, singleplayer only: `Bots.duel`, run by `match/arena.js` with BotSync off and `ctx.noRespawn`. `ctx.climb` sends it up the nearest route after someone on an upper level (paths are only on the ground); other modes leave it off.
- **Changing a bot's gun (gun game, round 146):** only through `Bots.setWeapon`, which waits for the bot's next turn or respawn. It makes a new soldier (`Characters.rearm`), so read `b.group` and the hit meshes at use time. The knife chases: it needs a way to give up (`chase` in `knife.js`), or a bot stands forever under someone it can't reach.
- The admin panel's freeze stops `Bots.update` on the client that runs them.
