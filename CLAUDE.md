# Airblops — project context for Claude

Browser FPS (three.js) on an original Airbus-themed map, "Bay 54". Bots fill empty slots; colleagues join the same match with a 4-character room code. Everyone must enter a shared game password first. The user's company runs it inside a Google app.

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

## Status
- **Verified:**
  - `npm run check` passes (ESLint, 18 server tests with `node:test`, production build).
  - In headless Firefox (earlier rounds): a full match from the menu; online play between two browsers through a local server (presence, avatars, a hit delivered only to its target, leave); local-tab rooms; the single-file build opened from disk.
  - In headless Firefox (round 4, production build against a local server), the password gate:
    - wrong, empty and right passwords; a remembered password on reload;
    - a password change on the server, both mid-room and on return;
    - the "waking up" wait while the server is down, then success once it is back;
    - `?server=` ignored in production; the build without a server stays locked;
    - two browsers in one room; a bot match after unlocking.
- **Not done yet:**
  - The repo is not pushed to GitHub (no `gh` CLI on this machine).
  - Nothing has been deployed to Render or Vercel.
  - It has not been tested inside the Google app (pointer lock may be blocked in a sandboxed iframe; drag-to-aim is the fallback).
- **Next steps:**
  - Follow `DEPLOY.md`: push to GitHub, then a Render Blueprint (enter `GAME_PASSWORD`), then Vercel with `VITE_SERVER_URL`.
  - Optionally set `ALLOWED_ORIGINS` on Render.
  - Try the game in the Google app.

## Layout
- `client/src/` has one component per folder. Every file starts with a header comment describing what it owns and its API; `client/src/index.js` has the full folder map and conventions.
  - `core/`: `U` helpers, `Config` (weapons and classes), `S` shared state, `isLive()`, `Input`, and `color.js`.
  - `world/`: batching, builders, materials, environment, props, physics, navigation; `index.js` is the `World` facade.
  - `maps/bay54/`: one file per area.
  - `weapons/models/`: one file per gun.
  - `net/`: `net.js` facade, `remote-players.js`, `transports/{socket,local}.js`.
  - `ui/`, `player/`, `match/`, `bots/`, `effects/`, `characters/`, `assets/`, `audio/`.
  - `app/`: renderer, controls, menu, and `main.js` (boot and frame loop).
- `server/src/`: `index.js` (entry; exits if `GAME_PASSWORD` is unset), `server.js` (HTTP + WebSocket, origin check, heartbeat), `connection.js` (rate limit → parse → join with password check / leave, or validate and relay), `rooms.js`, `http.js` (`/health`, `POST /auth`), `auth.js` (password check + wrong-guess limit), `config.js` (environment variables).
- `shared/protocol.js` is the single source of truth for message types and `sanitizeGameMessage()`. Both sides import it; the client uses the `@shared` alias.

## Rules and gotchas
- **Single-file build:** `npm run build:single --prefix client` must keep working, because the Google app may only accept one HTML file.
- **three.js version:** three is pinned to `0.128.0` (r128 APIs such as `outputEncoding` and `sRGBEncoding`). Don't upgrade it casually.
- **Colour patch:** `import './core/color.js'` must stay the first import in `client/src/index.js`. It patches `THREE.Color.setHex` so that hex colours are treated as sRGB.
- **Conventions:**
  - Units are metres. +Y is up.
  - Yaw 0 faces -Z.
  - Gun models have their origin at the trigger, with the bore along -Z.
  - Each weapon's `grips` (third-person hand targets for IK) and `hands` (viewmodel) live in its model file.
- **Module communication:** modules expose one namespace object (`World`, `Player`, `UI`, `Net`, …) and talk only through those objects and `S`. Circular imports exist, but they are only touched at runtime, never while a module is being evaluated.
- **Lint:** ESLint `no-undef` is the safety net for missing imports. Run `npm run lint` after moving code.
- **Deploy config:** Vercel builds from the repo root using `vercel.json`. Render uses no `rootDir`, so `shared/` is importable from the server.
- **Multiplayer model:** gameplay is client-authoritative (the shooter decides hits). The server only validates and relays messages and keeps no state.
- **Map designs:** don't recreate specific existing games' levels or assets. Build original designs.
- **Game password:** never commit the real password: not in `render.yaml`, docs, tests or the client. Only the server knows it (`GAME_PASSWORD`); the client asks the server through `/auth`. `npm run dev` reads `server/.env` and refuses to run without `GAME_PASSWORD`.

## Commands (repo root)
`npm run setup` · `npm run dev` (server on :8787 + Vite on :5173) · `npm run lint` · `npm test` · `npm run check` · `npm run build --prefix client` · `npm run build:single --prefix client`

## Testing in a browser
- **Debug handle:** add `?debug` to the page URL to expose `window.airblops = { S, Config, World, Bots, Net, Match, Player }`.
- **Server override (dev builds only):** `?server=<url>` overrides `VITE_SERVER_URL`; `?server=` (empty) forces local mode and skips the password gate. To test a production build, build it with `VITE_SERVER_URL=http://localhost:8787` and serve it with `vite preview` (add `--bypass-lock` if another preview is already running).
- **Password in tests:** browser tests must type the password into `#gate-password` (or use a browser that already has it saved). The server's test suite passes its own password through `loadConfig({ GAME_PASSWORD })`.
- **Automated tests:** previous sessions used `puppeteer-core` with the system Firefox (`browser: 'firefox'`, `executablePath: '/usr/bin/firefox'`, headless). Those harness scripts were in a temporary scratchpad and are gone, so recreate them as needed.
