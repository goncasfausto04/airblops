# Net — rules for this area

Files: `net.js` (the `Net` facade: rooms, peers, game messages, `Net.admin()`), `account.js` (sign-up, login, session checks), `server-url.js`, `remote-players.js` (other players' avatars), `transports/socket.js` (the only transport). Message types and rules come from `shared/protocol.js`.

- **Shuriken over the network:** a `SHOOT` with `kind: 'knife'` is a thrown shuriken (`remoteStar`). The M9 bayonet is melee and never sends `SHOOT`, so there's no clash.
- **What others see of you (round 79):** `state` carries the gun's look (`skin`, `sight`, `muzzle`, `mag`) and `lvl`; `showing()` caches them for 2 s (never read local storage at 20 Hz). A received look is checked (`avatarLook`: a known skin, parts that `fits` the gun) before it reaches `Characters.create`. The level is drawn in the name tag (rebuilt on a name, level or mode change) and on the scoreboard (`level` on each row). Something new in the look goes in `state`, its sanitizer, `lookKey` and a protocol bump; `tools/match/showoff.mjs` checks it.
- **Avatars are rebuilt** when a peer's `state.weaponId` or look (`lookKey`) changes: anything that keeps a reference to a peer's group or hit meshes must read `p.group` / `p.hitMeshes` at use time. Remove avatars with `Characters.dispose`.
- **Admin:** the server answers `admin` at login and on every session check; the client keeps it in memory only (`Net.admin()`), never in browser storage. On the dev server `Net.admin()` is always true (`?admin=0` for the account's own flag).
- **Status, not health:** the page polls `/status`, never `/health` (blocked by EasyPrivacy on Render sites).
