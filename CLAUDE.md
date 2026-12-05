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
   - The step-by-step setup guide is `DEPLOY.md`.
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

## Status
- **Verified:**
  - `npm run check` passes (ESLint, 27 server tests with `node:test` (1 skipped: the Postgres store test needs `TEST_DATABASE_URL`), production build); `build:single` works.
  - Round 5 in headless Firefox (production build + local server): the cold-start loading screen, sign-up validation, wrong team password, a taken username, stay logged in / log out / log in, two accounts meeting in a room under their usernames, "Stay logged in" unticked, the Postgres store (PGlite through `@electric-sql/pglite-socket`), the database-down note and 503, and a logged-in player getting in while the database is down. The Postgres store test also passed against PGlite.
  - Gun holds checked with screenshots, in first and third person, for every weapon.
  - In headless Firefox (earlier rounds): a full match from the menu; online play between two browsers through a local server (presence, avatars, a hit delivered only to its target, leave); local-tab rooms; the single-file build opened from disk.
  - In headless Firefox (round 4, production build against a local server), the password gate:
    - wrong, empty and right passwords; a remembered password on reload;
    - a password change on the server, both mid-room and on return;
    - the "waking up" wait while the server is down, then success once it is back;
    - `?server=` ignored in production; the build without a server stays locked;
    - two browsers in one room; a bot match after unlocking.
- **Not done yet:**
  - Round 5 was pushed by the user (`6b23032`, `20cc68e`). Render runs it with Supabase (`/health`: protocol 3, accounts ok), and Vercel serves the new client. The follow-up `/status` fix (the uBlock issue) still needs a commit and push. The user pushes themselves (no GitHub credentials on this machine).
  - It has not been tested inside the Google app (pointer lock may be blocked in a sandboxed iframe; drag-to-aim is the fallback; storage may be blocked, so logins wouldn't be remembered).
- **Next steps:**
  - Push the `/status` fix, then check the game loads in the user's browser with uBlock Origin on.
  - Optionally set `ALLOWED_ORIGINS` on Render.
  - Try the game in the Google app.

## Layout
- `client/src/` has one component per folder. Every file starts with a header comment describing what it owns and its API; `client/src/index.js` has the full folder map and conventions.
  - `core/`: `U` helpers, `Config` (weapons and classes), `S` shared state, `isLive()`, `Input`, and `color.js`.
  - `world/`: batching, builders, materials, environment, props, physics, navigation; `index.js` is the `World` facade.
  - `maps/bay54/`: one file per area.
  - `weapons/models/`: one file per gun.
  - `net/`: `net.js` facade, `account.js`, `server-url.js`, `remote-players.js`, `transports/{socket,local}.js`.
  - `ui/`, `player/`, `match/`, `bots/`, `effects/`, `characters/`, `assets/`, `audio/`.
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
- **Server override (dev builds only):** `?server=<url>` overrides `VITE_SERVER_URL`; `?server=` (empty) forces local mode and skips the password gate. To test a production build, build it with `VITE_SERVER_URL=http://localhost:8787` and serve it with `vite preview` (add `--bypass-lock` if another preview is already running).
- **Accounts in tests:** browser tests fill `#acc-username`, `#acc-password`, `#acc-confirm` and `#acc-team` (sign-up) and click `#login-submit`. Without `DATABASE_URL`, set `ACCOUNTS_FILE` to a scratch file. The server's test suite passes its own password through `loadConfig({ GAME_PASSWORD })` and uses the memory store. For a real Postgres, PGlite with `@electric-sql/pglite-socket` works as `TEST_DATABASE_URL`.
- **Automated tests:** previous sessions used `puppeteer-core` with the system Firefox (`browser: 'firefox'`, `executablePath: '/usr/bin/firefox'`, headless). Those harness scripts were in a temporary scratchpad and are gone, so recreate them as needed.
