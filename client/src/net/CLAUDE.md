# Net — rules for this area

Files: `net.js` (the `Net` facade: rooms, peers, game messages, `Net.admin()`), `account.js` (sign-up, login, session checks), `server-url.js`, `remote-players.js` (other players' avatars), `transports/socket.js` (the only transport). Message types and rules come from `shared/protocol.js`.

- **Shuriken over the network:** a `SHOOT` with `kind: 'knife'` is a thrown shuriken (`remoteStar`). The M9 bayonet is melee and never sends `SHOOT`, so there's no clash.
- **Avatars are rebuilt** when a peer's `state.weaponId` changes: anything that keeps a reference to a peer's group or hit meshes must read `p.group` / `p.hitMeshes` at use time. Remove avatars with `Characters.dispose`.
- **Admin:** the server answers `admin` at login and on every session check; the client keeps it in memory only (`Net.admin()`), never in browser storage. On the dev server `Net.admin()` is always true (`?admin=0` for the account's own flag).
- **Status, not health:** the page polls `/status`, never `/health` (blocked by EasyPrivacy on Render sites).
