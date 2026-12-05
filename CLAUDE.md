# Airblops — project context for Claude

Browser FPS (three.js) on an original Airbus-themed map, "Bay 54". Bots fill empty slots; colleagues join the same match with a 4-character room code. Everyone plays under their own account (username + password); creating one needs the team password. The user's company runs it inside a Google app.

## How we got here
1. **Gemini original.** The game started as a single self-contained HTML file in another repo (`~/Documents/GitHub/Goncas-Repository/airblops_airbus_tactical_arena.html`), first written by Gemini.
2. **Round 1.** Claude rebuilt the models, guns, effects and map, still as one file.
3. **Round 2.**
   - The user asked for Nuketown "but Airbus themed". Claude does not recreate specific existing game levels, so it built **Bay 54** instead: an original compact symmetric arena with the same kind of flow. It has two mirrored two-storey ops buildings and an A320 fuselage section in the middle (walkable cabin, end stairs), plus a cargo yard and a tug lane.
   - Also in this round: a flat, non-"vibe-coded" UI; characters' hands fixed on the gun grips using IK; the code cleaned up into documented modules.
4. **Round 3 (this repo).** The single file was split into `client/` (Vite, deployed to Vercel), `server/` (Node WebSocket room server, deployed to Render) and `shared/protocol.js`.
   - The code was moved by line range with a script, not rewritten.
   - Before this round, multiplayer only worked between tabs of one browser (BroadcastChannel). Now it works across machines through the server.
   - Initial commit: `b1f21b7`. The old file in Goncas-Repository is superseded.
5. **Round 4.** The user asked for a game password for everyone, online play that works right after deploying, and a setup guide.
   - The server requires `GAME_PASSWORD` and won't start without it. The password is checked on `POST /auth` and again on every join (`server/src/auth.js`), with a limit on wrong guesses per address.
   - The client shows a password gate before the menu (`app/gate.js`, `net/password.js`), so bot matches need it too. A password that worked is remembered in `localStorage`. The protocol is now v2.
   - On Vercel, a build fails if `VITE_SERVER_URL` is missing. The `?server=` override only works in dev builds. A production build without a server stays locked.
   - The actual password is kept out of every committed file. On Render it's set as an env var (`sync: false` in `render.yaml`); locally it's in `server/.env`, which is git-ignored.
   - The user deployed this version themselves: Render server at `https://airblops-server.onrender.com`, client on Vercel (Application Preset "Other").
6. **Round 5.** The user asked for a loading screen while the server wakes up, accounts (username, password, confirm; stay logged in), and a better way of holding the guns.
   - **Accounts** (the user chose Supabase, and the team password only at sign-up). Routes `POST /account/signup|login|session` in `server/src/http.js`, rules in `accounts.js`, scrypt hashes in `passwords.js`, signed 30-day tokens in `sessions.js` (no server-side session table).
     - Stores: `store/postgres.js` (`pg`, table `airblops_accounts`, created on start, row-level security on), `store/local.js` (JSON file `server/.data/accounts.json`, or memory in tests).
     - On Render (`RENDER` set), the server refuses to start without `DATABASE_URL`. A database that is down gives 503 on account routes, but logged-in players keep playing.
     - The session key is `SESSION_SECRET`, or derived from `GAME_PASSWORD` + `DATABASE_URL`: changing either logs everyone out.
     - Protocol v3: `join` carries `token` instead of name + password; the server sets the name from the session and stamps `state.name`. Error `bad-session`.
   - **Client.** `net/account.js` (wake-up polling, sign-up, login, session in localStorage or sessionStorage; not a cookie, because Render and Vercel are different sites). `app/loading.js` (the `#boot` screen, whose markup and CSS are inline in `index.html` so it shows before JS runs) and `app/login.js` (Create account / Log in). `Net.wake()` starts at the very beginning of boot. The lobby callsign is the username, with a Log out button. `gate.js` and `password.js` were removed.
   - **Gun holds.** Third person (`characters.js`): `HOLDS` by `info.hold` (`rifle` default, `pistol` two-handed at eye level, `knife` low ready with a free guard hand); per-hold head tilt; longer arms and the left shoulder forward so the support hand reaches. First person: long guns grip under the handguard (palm up), pistol forearms run back along the hand line, the MP5K hand wraps its vertical grip, closed arm cylinders, knife raised into view.
   - Deployed by the user (Supabase project in eu-central-1, `DATABASE_URL` on Render). After the deploy, uBlock Origin blocked `/health` (see the gotcha below), so the page now polls `/status`. The user confirmed it works.
7. **Round 6.** A cleanup the user asked for: a code review, unused code removed, unused docs removed, and a README that presents the project ("a fun project for me and my colleagues at Airbus, built with the great help of Claude").
   - Removed: `U.pick`, `Characters.SKINS` (still used internally), `World.colliders` / `World.walkable`, `Player.state/fire/melee` and `Match.explosion` from the public namespaces (still used internally); the unused gun materials `wood` (with its boot-time texture) and `gloveTan`; the `flat` hand pose; the weapon `sight` field; exports in `protocol.js` used only inside it; and the unused ESLint global `__APP_VERSION__`.
   - Stale "password screen", `gate.js` and DEPLOY.md references fixed. `DEPLOY.md` was deleted; its essentials (deploy steps, configuration, troubleshooting) are in `README.md`.
   - The "can't reach the game server" detection (`net/account.js`) treats an attempt as blocked only when it fails fast *and* a follow-up `no-cors` request also fails. Render answers a cold start with its own loading page, which has no CORS headers; that must still read as "waking up". Tested with a stand-in server returning that kind of page.
   - Measured: game logic is about 0.09 ms per frame with bots, around 90 draw calls, the page is ready in about 0.5 s, and the bundle is 706 kB (198 kB gzipped, mostly three.js). No hot-path rewrite was needed.
8. **Round 7.** The user asked to fix the map (nothing blocking doorways, nothing floating), make it "more allusive to Nuketown" without infringing, add the 25 de Abril bridge and an A380 to the scenery, make it post-apocalyptic ("nuclear warfare Portugal"), and add main-menu music.
   - **Nuketown:** Bay 54's own layout was kept. Only genre-level touches were added: two facing bases across an open centre, a nuclear post-war setting, radiation and fallout-shelter signs, a mushroom cloud. Deliberately left out: mannequins, its houses, the bus, its signs, the end-of-match nuke.
   - **Map fixes,** checked with a script that records every batched mesh and collider (a temporary hook in `addGeo`, removed afterwards). It reports pieces floating above the ground or other geometry, colliders inside doorway and stair-foot corridors, and spawns inside colliders; all three lists ended empty. Fixes included a workbench and crates moved off doorways, GPUs out of the lane under the fuselage, a ULD off a spawn, and grounded cradle rails, belt-loader struts and cart wheels.
   - **Setting** (Lisbon, on the Tagus, after a nuclear strike):
     - Sky shader: an ash-brown sky, a dimmed sun, six leaning smoke columns and a mushroom cloud at `BOMB_DIR`. `world/ash.js` adds falling ash (one `Points` draw call, motion in the vertex shader).
     - Weathered textures, cracked sooty glass, dead ground. Ruined far hangars, a gutted control tower, burnt airliner wrecks, the ruins of Lisbon and Almada on the headlands across the river.
     - In play: sandbags (replacing the jersey barriers), rubble against the fences, torn fence bays, scorch marks, Portuguese signs (`maps/bay54/dressing.js`: PERIGO RADIAÇÃO, ABRIGO NUCLEAR over each rear door, ZONA CONTAMINADA).
     - `maps/bay54/bridge.js`: the 25 de Abril bridge (south, scaled down so the main span fits the view), with part of the main span fallen into the river.
     - `maps/bay54/a380.js`: a burnt A380 kneeling on its nose north of the bay, one engine fallen off, slides out, with a painted contact shadow (it is beyond the shadow camera).
   - Engine changes: `B.group(object3D, o)` batches a posed three.js group; `World.update(dt, camera)` takes the camera (ash needs the FOV); the map builds its own ground.
   - **Menu music:** `audio/music.js`, an original D-minor theme synthesised live (drone and wind, pads, bass, an echoing arpeggio, a heartbeat kick, two lead lines, Geiger ticks). It plays through the Sfx master bus (`Sfx.bus()`), so the volume setting applies. `main.js` starts it on the menu and results screens and fades it out in a match or a hidden tab. The first click or key press anywhere unlocks audio. A lobby **Music on/off** button saves `Config.settings.music`.
   - Removed the unused chain-link `props.fence` (with its texture and material) and `T.epoxy`, `T.hatch`.
   - Measured after the changes: 86 draw calls, about 70k triangles, game logic 0.09 ms per frame with 5 bots.

## Status
- **Live:** client https://airblops.vercel.app (Vercel), server https://airblops-server.onrender.com (Render, free), accounts in Supabase. The user commits and pushes themselves (no GitHub credentials on this machine); commit only when asked.
- **Verified:**
  - `npm run check` passes (ESLint, 27 server tests with `node:test`, 1 skipped: the Postgres store test needs `TEST_DATABASE_URL`; production build). `build:single` works.
  - Headless Firefox, round 5 (production build + local server): the cold-start loading screen, sign-up validation, wrong team password, taken username, stay logged in / log out / log in, two accounts in one room under their usernames, the Postgres store (PGlite), the database-down note and 503, and a logged-in player getting in while the database is down. The loading screen polls only `/status`, and shows the "can't reach" message for a request that fails at once.
  - Gun holds checked with screenshots, in first and third person, for every weapon. A full bot match runs without page errors.
  - Round 7 (dev build, headless Firefox): the map check is clean (no floating pieces, no doorway or spawn obstructions), screenshots of every area and the scenery, menu music starts on the first click, follows the Music toggle, stops in a match and resumes on leaving, without page errors.
- **Not done yet:** it has not been tested inside the Google app (pointer lock may be blocked in a sandboxed iframe, with drag-to-aim as the fallback; storage may be blocked, so logins wouldn't be remembered). Optionally set `ALLOWED_ORIGINS` on Render.

## Layout
- `client/src/` has one component per folder. Every file starts with a header comment describing what it owns and its API; `client/src/index.js` has the full folder map and conventions.
  - `core/`: `U` helpers, `Config` (weapons and classes), `S` shared state, `isLive()`, `Input`, and `color.js`.
  - `world/`: batching, builders, materials, environment (sky, lights, fog), `ash.js`, props, physics, navigation; `index.js` is the `World` facade.
  - `maps/bay54/`: one file per area, plus `dressing.js` (post-war signs, rubble, scorch), `backdrop.js`, `bridge.js` and `a380.js` (scenery).
  - `weapons/models/`: one file per gun.
  - `net/`: `net.js` facade, `account.js`, `server-url.js`, `remote-players.js`, `transports/{socket,local}.js`.
  - `audio/`: `sfx.js` (procedural sound effects, master bus) and `music.js` (menu theme).
  - `ui/`, `player/`, `match/`, `bots/`, `effects/`, `characters/`, `assets/`.
  - `app/`: renderer, controls, menu, `loading.js`, `login.js`, and `main.js` (boot and frame loop).
- `server/src/`: `index.js` (entry; exits if `GAME_PASSWORD` is unset, or on Render without `DATABASE_URL`), `server.js` (HTTP + WebSocket, origin check, heartbeat), `connection.js` (rate limit → parse → join with session check / leave, or validate and relay), `rooms.js`, `http.js` (`/status` and `/health` with database status, account routes), `accounts.js`, `passwords.js`, `sessions.js`, `auth.js` (`sameSecret`, wrong-attempt limiter, `clientAddress`), `store/` (`index.js`, `postgres.js`, `local.js`), `config.js` (environment variables).
- `shared/protocol.js` is the single source of truth for message types, account paths and rules (`usernameProblem`, `passwordProblem`), and `sanitizeGameMessage()`. Both sides import it; the client uses the `@shared` alias.

## Rules and gotchas
- **Single-file build:** `npm run build:single --prefix client` must keep working, because the Google app may only accept one HTML file.
- **three.js version:** three is pinned to `0.128.0` (r128 APIs such as `outputEncoding` and `sRGBEncoding`). Don't upgrade it casually.
- **Colour patch:** `import './core/color.js'` must stay the first import in `client/src/index.js`. It patches `THREE.Color.setHex` so that hex colours are treated as sRGB.
- **Conventions:**
  - Units are metres. +Y is up.
  - Yaw 0 faces -Z.
  - Gun models have their origin at the trigger, with the bore along -Z.
  - Each weapon's `grips` (third-person hand targets for IK), `hold` (third-person stance) and `hands` (viewmodel) live in its model file.
  - Viewmodel hands: the wrist is the hand's origin, so a forearm (wrist → elbow) should continue roughly along the hand's axis. Otherwise the glove cuff shows end-on as a dark disc. The viewmodel camera is 58° vertical with near 0.01.
- **Shadows and scenery:** the sun's shadow camera covers about ±42 m around the map, so scenery outside it is built with `cast: false` (a big caster there costs shadow-map time and casts nothing visible). The A380 fakes its shadow with a painted decal.
- **Module communication:** modules expose one namespace object (`World`, `Player`, `UI`, `Net`, …) and talk only through those objects and `S`. Circular imports exist, but they are only touched at runtime, never while a module is being evaluated.
- **Lint:** ESLint `no-undef` is the safety net for missing imports. Run `npm run lint` after moving code.
- **Deploy config:** Vercel builds from the repo root using `vercel.json`. Render uses no `rootDir`, so `shared/` is importable from the server.
- **Multiplayer model:** gameplay is client-authoritative (the shooter decides hits). The server only validates and relays messages and keeps no state.
- **Map designs:** don't recreate specific existing games' levels or assets. Build original designs.
- **Team password:** never commit the real password: not in `render.yaml`, docs, tests or the client. Only the server knows it (`GAME_PASSWORD`); the client sends what the player typed to `/account/signup`. `npm run dev` reads `server/.env` and refuses to run without `GAME_PASSWORD`.
- **Never call `/health` from the page:** EasyPrivacy (on by default in uBlock Origin) has `||onrender.com/health`, so browsers with it can't reach that address on any Render site. The page uses `STATUS_PATH` (`/status`, same JSON); `/health` is only for Render's health check. Found after the round-5 deploy, when the user's own uBlock left the loading screen stuck. Before adding a new endpoint the page calls, check it against EasyList/EasyPrivacy.
- **Database URL:** never commit `DATABASE_URL` either (it contains the Supabase database password). It is `sync: false` in `render.yaml`. New `sync: false` variables on an existing Blueprint must be added in the Render dashboard by hand.

## Commands (repo root)
`npm run setup` · `npm run dev` (server on :8787 + Vite on :5173) · `npm run lint` · `npm test` · `npm run check` · `npm run build --prefix client` · `npm run build:single --prefix client`

## Testing in a browser
- **Debug handle:** add `?debug` to the page URL to expose `window.airblops = { S, Config, World, Bots, Net, Match, Player }`.
- **Server override (dev builds only):** `?server=<url>` overrides `VITE_SERVER_URL`; `?server=` (empty) forces local mode and skips accounts. To test a production build, build it with `VITE_SERVER_URL=http://localhost:8787` and serve it with `vite preview` (add `--bypass-lock` if another preview is already running).
- **Accounts in tests:** browser tests fill `#acc-username`, `#acc-password`, `#acc-confirm` and `#acc-team` (sign-up) and click `#login-submit`. Without `DATABASE_URL`, set `ACCOUNTS_FILE` to a scratch file. The server's test suite passes its own password through `loadConfig({ GAME_PASSWORD })` and uses the memory store. For a real Postgres, PGlite with `@electric-sql/pglite-socket` works as `TEST_DATABASE_URL`.
- **Automated tests:** previous sessions used `puppeteer-core` with the system Firefox (`browser: 'firefox'`, `executablePath: '/usr/bin/firefox'`, headless). Those harness scripts were in a temporary scratchpad and are gone, so recreate them as needed.
