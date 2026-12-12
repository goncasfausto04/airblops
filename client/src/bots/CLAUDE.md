# Bots — rules for this area

Files: `bots.js` (the AI, and mirrors of another client's bots), `sync.js` (`BotSync`: the shared-bots host). History: round 14.

- **One client runs the bots:** in a free-for-all room one client is the host (`BotSync`, role host) and the others mirror them. Every hit on a bot goes through `BotSync.hit`, never straight to `Bots.damage` (on a mirror that would kill a bot only locally). Keep `wanted()` within `MAX_SYNCED_BOTS` (`shared/protocol.js`).
- **Records count real players only:** bots never set `killerId` (see `match/CLAUDE.md`).
- The admin panel's freeze stops `Bots.update` on the client that runs them.
