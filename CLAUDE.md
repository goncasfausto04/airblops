# Airblops — project context for Claude

Browser FPS (three.js) on an original Airbus-themed map, "Bay 54". Bots fill empty slots; colleagues join the same match with a 4-character room code. The user's company runs it inside a Google app.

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

## Status
- **Verified:**
  - `npm run check` passes (ESLint, 11 server tests with `node:test`, production build).
  - In headless Firefox: a full match from the menu; online play between two browsers through a local server (presence, avatars, a hit delivered only to its target, leave); local-tab rooms; the single-file build opened from disk.
- **Not done yet:**
  - The repo is not pushed to GitHub (no `gh` CLI on this machine).
  - Nothing has been deployed to Render or Vercel.
  - It has not been tested inside the Google app (pointer lock may be blocked in a sandboxed iframe; drag-to-aim is the fallback).
- **Next steps:**
  - Push to GitHub.
  - Render: New → Blueprint (`render.yaml`).
  - Vercel: import the repo with root `./` and set `VITE_SERVER_URL` to the Render URL.
  - Set `ALLOWED_ORIGINS` on Render.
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
- `server/src/`: `index.js` (entry), `server.js` (HTTP + WebSocket, origin check, heartbeat), `connection.js` (rate limit → parse → join/leave or validate and relay), `rooms.js`, `http.js` (`/health`), `config.js` (environment variables).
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

## Commands (repo root)
`npm run setup` · `npm run dev` (server on :8787 + Vite on :5173) · `npm run lint` · `npm test` · `npm run check` · `npm run build --prefix client` · `npm run build:single --prefix client`

## Testing in a browser
- **Debug handle:** add `?debug` to the page URL to expose `window.airblops = { S, Config, World, Bots, Net, Match, Player }`.
- **Server override:** `?server=<url>` overrides `VITE_SERVER_URL`; `?server=` (empty) forces local mode.
- **Automated tests:** previous sessions used `puppeteer-core` with the system Firefox (`browser: 'firefox'`, `executablePath: '/usr/bin/firefox'`, headless). Those harness scripts were in a temporary scratchpad and are gone, so recreate them as needed.
