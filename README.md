# Airblops

A close-quarters arena shooter set on an Airbus line-maintenance bay, playable in the browser. Bots fill the empty slots, and colleagues can join the same match with a 4-character room code. Everyone plays under their own account; creating one needs the team password.

**To put it online, follow [DEPLOY.md](DEPLOY.md)** (Supabase + Render + Vercel, step by step).

| Part | What it is | Hosted on |
|---|---|---|
| [`client/`](client/) | The game: three.js r128 + plain ES modules, built with Vite into a static site | Vercel |
| [`server/`](server/) | A small server: accounts (sign-up, login) and a room relay for multiplayer messages | Render |
| [`shared/`](shared/) | The protocol (account rules, message types, validation), imported by both | — |
| Accounts database | PostgreSQL: one table of usernames and password hashes | Supabase |

```
 Browser ──HTTPS──▶ Vercel (static files: index.html, JS, CSS)
    │
    ├── GET /status (wake-up) ─────────▶ Render: airblops-server ──▶ Supabase Postgres
    ├── POST /account/signup|login ────▶   accounts, team password,     (airblops_accounts)
    └── WebSocket (wss://…/ws) ────────▶   signed sessions; rooms of up
                                           to 8 players, validates and
                                           relays messages
```

The server keeps no game state. The game runs entirely in each browser; the server handles accounts and passes messages between players in the same room. The database holds only accounts.

**Accounts.** The first screen is **Create account**: a username (3–16 letters, digits, `_` or `-`), a password typed twice (6+ characters) and the team password (`GAME_PASSWORD` on the server). After that, players **log in** with username and password. The server stores scrypt hashes, never passwords, and answers with a signed session token that lasts 30 days. With "Stay logged in" ticked, the token is kept in `localStorage`; otherwise in `sessionStorage`, which forgets it when the tab closes. It isn't a cookie because the server and the game are on different sites, and browsers block cookies across sites. Every room join carries the token, and the server takes the player's name from it, so nobody can play under someone else's name. The team password never appears in the client build, and the server refuses to start without one.

**Loading screen.** A free Render server sleeps after 15 minutes without players, and waking it takes about a minute. The page shows *Waking up the game server…* with a timer from the first frame, wakes the server while the map is still building, and moves on by itself once it answers. It polls `GET /status`, never `/health`: EasyPrivacy, a list uBlock Origin enables by default, blocks `||onrender.com/health` on every Render site. `/health` stays for Render's own health check. If the requests fail at once, which means the browser never sent them (an ad blocker, a company filter, or no connection), the screen says so.

---

## Run it locally

Requirements: Node.js 20.19+ or 22.13+.

```bash
npm run setup                            # installs root tooling, client and server dependencies
cp server/.env.example server/.env       # then set GAME_PASSWORD in server/.env (git-ignored)
npm run dev                              # server on :8787 + game on http://localhost:5173, wired together
```

Without `DATABASE_URL`, accounts are saved to `server/.data/accounts.json` (git-ignored). Open http://localhost:5173 in two different browsers (or a normal and a private window: tabs of one browser share the login), create an account in each, press **Host** in one, and enter the code in the other. In development, `?server=` (empty) in the page URL skips the server: there are no accounts, and rooms connect only tabs of the same browser.

Other commands (from the repository root):

| Command | What it does |
|---|---|
| `npm run lint` | ESLint over everything. `no-undef` catches any missing import. |
| `npm test` | Server tests: protocol validation, accounts and sessions, and end-to-end tests over real HTTP and WebSockets. The PostgreSQL store test runs only when `TEST_DATABASE_URL` points to a disposable database. |
| `npm run check` | Lint, then test, then a production build. Run it before pushing. |
| `npm run build --prefix client` | Static site in `client/dist/`. |
| `npm run build:single --prefix client` | The whole game in one file, `client/dist-single/index.html` (see below). |

---

## Deploy

**[DEPLOY.md](DEPLOY.md)** walks through it step by step, with troubleshooting. In short:

1. Push the repository to GitHub.
2. **Supabase:** create a project and copy its **Session pooler** connection string (with the real database password).
3. **Render:** New → Blueprint → this repository ([`render.yaml`](render.yaml)). Enter `GAME_PASSWORD` (the team password) and `DATABASE_URL` when asked, and leave `ALLOWED_ORIGINS` empty. Copy the service URL.
4. **Vercel:** import the repository (Root Directory `./`; [`vercel.json`](vercel.json) holds the build settings) with `VITE_SERVER_URL` = the Render URL. A Vercel build without that variable fails on purpose.
5. Optional: set `ALLOWED_ORIGINS` on Render to the Vercel address.

**Single-file build** (for places that take one HTML file, like a Google app):
`VITE_SERVER_URL=https://<service>.onrender.com npm run build:single --prefix client` produces `client/dist-single/index.html` (about 720 kB, everything inlined).

---

## Configuration reference

**Client** (build time, set in Vercel or in `client/.env`; see [`client/.env.example`](client/.env.example))

| Variable | Meaning |
|---|---|
| `VITE_SERVER_URL` | Server URL (`https://…`; a missing scheme means https, and any path is ignored). Builds meant for players need it: without it the loading screen stays locked, and a Vercel build fails. In development only, `?server=<url>` in the page URL overrides it, and `?server=` forces local mode. |

**Server** (runtime, set in Render)

| Variable | Default | Meaning |
|---|---|---|
| `GAME_PASSWORD` | **required** | The team password, asked when someone creates an account. The server refuses to start without it. For local development, put it in `server/.env`. |
| `DATABASE_URL` | — | PostgreSQL connection string for accounts (Supabase: the Session pooler URI). **Required on Render**, whose disk is wiped whenever the server sleeps. Without it (locally), accounts go to `ACCOUNTS_FILE`. |
| `DATABASE_CA_CERT` | — | Optional: the database's root certificate (PEM). Without it, the connection is encrypted but the certificate isn't checked. |
| `SESSION_SECRET` | derived | Optional: key that signs login sessions. By default it is derived from `GAME_PASSWORD` and `DATABASE_URL`, so changing either logs everyone out (accounts are kept). |
| `ACCOUNTS_FILE` | `server/.data/accounts.json` | Account file used when there is no `DATABASE_URL`. |
| `PORT` | 8080 | Set by Render automatically. |
| `ALLOWED_ORIGINS` | any | Browser origins allowed to connect and use the account routes (comma-separated, `*` = one host-name label). |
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
    net/                multiplayer rooms: net.js (facade), account.js (wake-up, sign-up, login, saved session), remote players, transports/ (socket, local)
    ui/                 HUD, menus, scoreboard, minimap
    player/             local player and first-person viewmodel
    match/              match flow, scoring, spawns, killstreaks
    app/                renderer, input & pointer lock, loading screen, login / sign-up, menu wiring, boot & frame loop
    styles/             CSS split by screen (tokens, base, controls, panels, menu, hud, overlays)
server/
  src/
    index.js            entry point (listen + graceful shutdown)
    server.js           HTTP + WebSocket assembly, origin check, heartbeat
    connection.js       one socket: rate limit → parse → join (session check) / leave, or validate and relay
    rooms.js            room membership, broadcast, direct delivery
    http.js             /status and /health (with database status), /account/signup|login|session and /
    accounts.js         sign-up and login rules (team password, unique usernames, errors)
    passwords.js        scrypt password hashing
    sessions.js         signed, expiring login tokens
    auth.js             constant-time secret check, wrong-attempt limit per address
    store/              where accounts live: postgres.js (Supabase), local.js (file / memory)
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

- **Accounts:** `POST /account/signup` `{ username, password, teamPassword }` and `POST /account/login` `{ username, password }` answer `{ token, username }`. `POST /account/session` `{ token }` checks a saved login. Errors are `{ error, message }` with 400 (invalid username or password), 401 (wrong team password or login), 409 (username taken), 429 (20 wrong attempts in 10 minutes from that address) or 503 (database not responding). Usernames are unique ignoring letter case.
- **Joining:** a client sends `join` with a room code and its session token (protocol version 3). The server takes the player's name from the token and stamps it on every `state` message. An expired or forged token gets `bad-session` and the socket is closed. The server answers `welcome` with the client's id and who is already there, then announces `peer-join` and `peer-leave` as people come and go.
- **Game messages:** during a match each client sends `state` 20 times a second, plus `shoot`, `hit` and `killfeed`. The server rebuilds each one with `sanitizeGameMessage()` (types checked, numbers clamped, strings cut) and stamps it with the sender's id. `hit` goes only to its target; everything else goes to the rest of the room.
- **Limits:** messages are capped at 2 kB, each connection gets a rate limit (60/s, bursts of 120), and rooms hold up to 8 players.

Hits are decided by the shooter's browser (client-authoritative). That keeps the server tiny and is fine for friendly matches, but it is not cheat-proof.

## Extending

- **New weapon:** add an entry to `Config.WEAPONS` in `client/src/core/config.js`, write a builder in `client/src/weapons/models/`, and add it to `createModel` in `weapons/index.js`. The builder returns `grips` (where the third-person hands go), `hold` (third-person stance: `'rifle'` by default, `'pistol'` or `'knife'`) and `hands` (first-person hands).
- **New class:** add an entry to `Config.CLASSES`.
- **New map:** copy the structure of `client/src/maps/bay54/`. Build with the `World.B` helpers and fill `spawns`, `pois` and `routes`.
- **New message type:** add it to `MSG` and `GAME_MESSAGES` in `shared/protocol.js`, handle it in `client/src/net/net.js`, and add a test in `server/test/protocol.test.js`.

## Known limits

- Mouse capture (pointer lock) can be blocked when the game is embedded in a sandboxed iframe. Holding a mouse button and dragging still aims.
- Free Render instances sleep after about 15 minutes with nobody playing and take up to a minute to wake. The loading screen shows this while it waits. Free Supabase projects pause after about a week without use and must be restored from the Supabase dashboard.
- The server enforces accounts for everything online. Bot-only matches are guarded by the login screen in the page, so someone who edits the game's code could skip it. That's fine for keeping a team game to the team, but it is not protection for anything sensitive.
- If the server is down, nobody can get past the loading screen, not even for bot matches. If only the database is down (a paused Supabase project), people who are already logged in can still play.
- There is no password reset by email. Delete the person's row in the `airblops_accounts` table so they can sign up again.
- Login sessions can't be revoked one by one. Changing `SESSION_SECRET` (or `GAME_PASSWORD`) logs everyone out.

three.js is © its authors, MIT License.
