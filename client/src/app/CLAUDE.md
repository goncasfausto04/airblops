# App — rules for this area

Files: `main.js` (boot and frame loop), `renderer.js` (renderer, `PRESETS`, `frameInfo`), `controls.js` (key and button presses, pointer lock, the pause menu), `keys.js` (the Controls card, where players change their keys), `menu.js` (menu screens and navigation), `servers.js` (server browser), `backdrop.js` (the menu's 3D backdrop and camera), `menu-art.js` (mode tile pictures), `loading.js` (`serverWait()`), `login.js`, `admin.js` (the admin panel). The panel's and menu's markup is in `client/index.html`, styles in `client/src/styles/`.

## Keys
The player can change them (round 59): `core/keybinds.js` has the list of actions and defaults, and a new action goes there. A key belongs to one action at a time; Esc, Backspace, ` and the mouse wheel stay fixed. Saved settings hold only what differs from the defaults, so a default can change later. `tools/ui/keys.mjs` checks it all.

Defaults: Q/E lean, Z last weapon, F quick melee (in zombies, the use/revive key wherever a prompt shows: `Zombies.interact()` returns true), V knife inspect, ` the admin panel (admins only). Don't bind E to an action. The pause menu's "Kill and respawn" (`Match.suicide`, free-for-all only; it works in god mode) is a normal self-death: no kill credit, the score penalty.

## Menu
- The screens are `start` → `modes` → `servers` (multiplayer only) → `mp` (class), `zm` or `ar` (briefings). Keep anything new for a mode on its screen and account things on start; use the `.sp-only` / `.mp-only` / `.ffa-only` / `.zm-only` / `.ar-only` / `.no-ar` classes rather than new show/hide code.
- Server list (round 71): one click on a row joins (no select-then-join step), and only one button is highlighted: "Open and join" only when there is nothing to join. A control that disconnects says so ("Leave server"). `tools/ui/servers.mjs` checks it.
- Singleplayer never needs an account or the network, and leaves any server (`pickPlay('sp')` calls `Net.leave()`), because `Match.start` reads `Net.server()`.
- Whatever the backdrop adds to the scene is hidden or removed in `syncBackdrop()` once a match starts, and a menu camera change leaves the match's FOV and exposure alone (`syncBackdrop` resets both).
- The start, mode and server screens, the idle operators and the tile pictures are placed for the bridge (`MENU_MAP`); the class screen and the zombies briefing move to the chosen map (the server's, online), at its `MENU_SPOT` and `ZM_MENU` (the bridge's are the defaults in `backdrop.js`). The tile pictures come from the scene: if the bridge changes around (−8, 17) or (12, 16), check `SHOTS` in `menu-art.js` again (`window.__menuArt` in dev).
- The arena tile's picture is taken in the office, which isn't built at boot: `paintArenaTile` (from `main.js`, after `World.buildPending`), through `onEmptyMap` so nothing of the menu is in it.
- **Settings:** the controls live once, in the pause menu (`#settings-fields`); the top bar's Settings panel borrows them while it is open (`setSettings`). A new setting goes there, in `Config.settings` (defaults and the checks in its loader) and in `syncSettings`.

## Admin panel (round 43)
- It opens only for an account the server says is an admin (`Net.admin()`, from the `admin` column; see the `admin-account` skill). There is no typed code in the game any more; don't add one back. The one exception is the Vite dev server, where everyone is an admin, logged in or not (`LOCAL_ADMIN` in `net/net.js`, behind `import.meta.env.DEV`, so production builds don't have it); `?admin=0` turns it off to test as a normal player. It isn't tamper-proof (gameplay is client-authoritative), it only keeps the tools out of other players' way.
- Tools: god mode, noclip, infinite ammo, freeze AI, slow motion (singleplayer only), a stats line, the gun spawner (`Player.adminGive`), killing every bot, and zombies' tools (`Zombies.admin`). Switches live in `S.admin` and reset when a match starts. A new tool belongs in `admin.js` and the panel's markup (a zombies one in `Zombies.admin`), marks a zombies run cheated, and works only for the host if it changes a shared game. `tools/match/admin.mjs` checks every tool.
