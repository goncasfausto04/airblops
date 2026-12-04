# Airblops

A close-quarters arena shooter set on an Airbus line-maintenance bay, playable in the browser. Bots fill the empty slots, and colleagues can join the same match with a 4-character room code. Everyone enters a shared game password first.

**To put it online, follow [DEPLOY.md](DEPLOY.md)** (Render + Vercel, step by step).

| Part | What it is | Hosted on |
|---|---|---|
| [`client/`](client/) | The game: three.js r128 + plain ES modules, built with Vite into a static site | Vercel |
| [`server/`](server/) | A small room server: checks the game password and relays multiplayer messages | Render |
| [`shared/`](shared/) | The multiplayer protocol (message types + validation), imported by both | — |

```
 Browser ──HTTPS──▶ Vercel (static files: index.html, JS, CSS)
    │
    ├──── POST /auth (game password) ──▶ Render: airblops-server
    └──── WebSocket (wss://…/ws) ──────▶   checks GAME_PASSWORD,
                                           rooms of up to 8 players,
                                           validates and relays messages
```

The server keeps no game state and has no database. The game runs entirely in each browser, and the server only checks the password and passes messages between players in the same room.

**Game password.** The first screen asks for the password. The server checks it against `GAME_PASSWORD`, and it is sent again with every room join. The password is never part of the client build, and the server refuses to start without one. A password that worked is remembered in that browser, and everyone is asked again after it changes.

---

## Run it locally

Requirements: Node.js 20.19+ or 22.13+.

```bash
npm run setup                            # installs root tooling, client and server dependencies
cp server/.env.example server/.env       # then set GAME_PASSWORD in server/.env (git-ignored)
npm run dev                              # server on :8787 + game on http://localhost:5173, wired together
```

Open http://localhost:5173 in two browser windows, enter the password in both, press **Host** in one, and enter the code in the other. In development, `?server=` (empty) in the page URL skips the server: there is no password screen, and rooms connect only tabs of the same browser.

Other commands (from the repository root):

| Command | What it does |
|---|---|
| `npm run lint` | ESLint over everything. `no-undef` catches any missing import. |
| `npm test` | Server tests: protocol validation and end-to-end room tests with real WebSockets. |
| `npm run check` | Lint, then test, then a production build. Run it before pushing. |
| `npm run build --prefix client` | Static site in `client/dist/`. |
| `npm run build:single --prefix client` | The whole game in one file, `client/dist-single/index.html` (see below). |

---

## Deploy

**[DEPLOY.md](DEPLOY.md)** walks through it step by step, with troubleshooting. In short:

1. Push the repository to GitHub.
2. **Render:** New → Blueprint → this repository ([`render.yaml`](render.yaml)). Enter `GAME_PASSWORD` when asked and leave `ALLOWED_ORIGINS` empty. Copy the service URL.
3. **Vercel:** import the repository (Root Directory `./`; [`vercel.json`](vercel.json) holds the build settings) with `VITE_SERVER_URL` = the Render URL. A Vercel build without that variable fails on purpose.
4. Optional: set `ALLOWED_ORIGINS` on Render to the Vercel address.

**Single-file build** (for places that take one HTML file, like a Google app):
`VITE_SERVER_URL=https://<service>.onrender.com npm run build:single --prefix client` produces `client/dist-single/index.html` (about 720 kB, everything inlined).

---

## Configuration reference

**Client** (build time, set in Vercel or in `client/.env`; see [`client/.env.example`](client/.env.example))

| Variable | Meaning |
|---|---|
| `VITE_SERVER_URL` | Server URL (`https://…`; a missing scheme means https, and any path is ignored). Builds meant for players need it: without it the password screen stays locked, and a Vercel build fails. In development only, `?server=<url>` in the page URL overrides it, and `?server=` forces local mode. |

**Server** (runtime, set in Render)

| Variable | Default | Meaning |
|---|---|---|
| `GAME_PASSWORD` | **required** | The password every player must enter. The server refuses to start without it. For local development, put it in `server/.env`. |
| `PORT` | 8080 | Set by Render automatically. |
| `ALLOWED_ORIGINS` | any | Browser origins allowed to connect and check the password (comma-separated, `*` = one host-name label). |
| `MAX_ROOMS` | 200 | Rooms open at once. |
| `MAX_CONNECTIONS` | 400 | Simultaneous WebSocket connections. |

---

## Repository layout

```
client/
  index.html            markup for every screen (menu, HUD, overlays)
  vite.config.js        build settings (+ single-file mode)
  src/
    index.js            entry point; folder map and coding conventions
    core/               U helpers, Config (settings, weapons, classes), S (shared state), Input, colour patch
    audio/              procedural Web Audio
    assets/             geometry kit, procedural textures, gun materials, effect sprites
    weapons/            gun builder kit, optics, hands, muzzle flash, models/ (one file per gun)
    characters/         operator models (arms posed with IK on each gun's grip points) and animation
    world/              batching, colliders & builders, materials, sky/lighting, props, physics, navigation
    maps/bay54/         the map, one file per area (site, ops buildings, fuselage, cover, backdrop, gameplay data)
    effects/            pooled tracers, impacts, decals, explosions, grenades
    bots/               bot AI
    net/                multiplayer rooms: net.js (facade), password check, remote players, transports/ (socket, local)
    ui/                 HUD, menus, scoreboard, minimap
    player/             local player and first-person viewmodel
    match/              match flow, scoring, spawns, killstreaks
    app/                renderer, input & pointer lock, password gate, menu wiring, boot & frame loop
    styles/             CSS split by screen (tokens, base, controls, panels, menu, hud, overlays)
server/
  src/
    index.js            entry point (listen + graceful shutdown)
    server.js           HTTP + WebSocket assembly, origin check, heartbeat
    connection.js       one socket: rate limit → parse → join/leave or validate and relay
    rooms.js            room membership, broadcast, direct delivery
    http.js             /health, /auth (password check) and /
    auth.js             GAME_PASSWORD check + limit on wrong guesses per address
    config.js           environment variables
    origins.js, rate-limit.js, log.js
  test/                 node:test suites (run with npm test)
  .env.example          copy to server/.env for local development
shared/
  protocol.js           message types, room codes, validation used by both sides
DEPLOY.md               step-by-step guide: Render + Vercel
render.yaml             Render Blueprint (server)
vercel.json             Vercel build settings (client)
eslint.config.js        lint rules for the whole repository
scripts/dev.js          runs server + client together for development
```

Every source file starts with a comment that says what it owns and, for modules, its public API. Modules expose one namespace object (`World`, `Player`, `UI`, `Net`, …) and talk to each other only through those objects and the shared state `S`.

## Multiplayer protocol

[`shared/protocol.js`](shared/protocol.js) is the single source of truth. In short:

- **Password:** the client first checks the game password with `POST /auth` (204 right, 401 wrong, 429 too many wrong guesses from that address). After 20 wrong guesses in 10 minutes, an address is blocked until the window ends.
- **Joining:** a client sends `join` with a room code, a callsign and the password. A wrong password gets `bad-password` and the socket is closed. The server answers `welcome` with the client's id and who is already there, then announces `peer-join` and `peer-leave` as people come and go.
- **Game messages:** during a match each client sends `state` 20 times a second, plus `shoot`, `hit` and `killfeed`. The server rebuilds each one with `sanitizeGameMessage()` (types checked, numbers clamped, strings cut) and stamps it with the sender's id. `hit` goes only to its target; everything else goes to the rest of the room.
- **Limits:** messages are capped at 2 kB, each connection gets a rate limit (60/s, bursts of 120), and rooms hold up to 8 players.

Hits are decided by the shooter's browser (client-authoritative). That keeps the server tiny and is fine for friendly matches, but it is not cheat-proof.

## Extending

- **New weapon:** add an entry to `Config.WEAPONS` in `client/src/core/config.js`, write a builder in `client/src/weapons/models/`, and add it to `createModel` in `weapons/index.js`. The builder returns `grips` (where the hands go) and `hands` (first-person hands).
- **New class:** add an entry to `Config.CLASSES`.
- **New map:** copy the structure of `client/src/maps/bay54/`. Build with the `World.B` helpers and fill `spawns`, `pois` and `routes`.
- **New message type:** add it to `MSG` and `GAME_MESSAGES` in `shared/protocol.js`, handle it in `client/src/net/net.js`, and add a test in `server/test/protocol.test.js`.

## Known limits

- Mouse capture (pointer lock) can be blocked when the game is embedded in a sandboxed iframe. Holding a mouse button and dragging still aims.
- Free Render instances sleep after about 15 minutes with nobody playing and take up to a minute to wake. The password screen shows this while it waits.
- The server enforces the password for everything online. Bot-only matches are guarded by the password screen in the page, so someone who edits the game's code could skip it. That's fine for keeping a team game to the team, but it is not protection for anything sensitive.
- If the server is down, nobody can get past the password screen, not even for bot matches.

three.js is © its authors, MIT License.
