# Airblops

A fun project for me and my colleagues at Airbus, built with the great help of [Claude](https://claude.ai).

Airblops is a fast arena shooter that runs in the browser, on two maps in Lisbon after a nuclear war. On the **25 de Abril bridge** you fight in the middle of the main span, 35 m over the Tagus: two military command posts dug in at either end, a burnt-out double-decker bus in the middle (climb to its top deck), a convoy lane with an A320 wing stranded on its trailer and a wreck lane with a dead tank. At **Lisbon airport** you fight round gate 21, through an A350 left at the jet bridge, under its wings and in the TAP hangar, while TAP A321s taxi and take off beyond the fence. Play free-for-all against bots and colleagues, or hold out together against rounds of zombies. Play alone straight away, or open a server for your colleagues to join. Nothing to install: open the link and play.

**Play:** https://airblops.vercel.app. Singleplayer needs no account. Multiplayer does, and you need the team password once, to create it.

*An unofficial fan project: not an Airbus product, and not affiliated with TAP Air Portugal or Lisbon airport.*

## What's in it

- **Menus:** the main screen offers Multiplayer or Zombies on two big tiles (their pictures are rendered from the game itself when it loads). Multiplayer leads to the class screen: an operator carrying the chosen class's gun stands on the chosen map between the class list and the weapon stats. Zombies leads to a short briefing with the horde behind it. Keys: 1 / 2 pick a mode, Esc goes back, Enter deploys.
- **Six classes named after aircraft:** A320 Striker (rifleman), A350 Marksman (sniper), A220 Recon (rusher), A380 Heavy (gunner), A330 Breacher (shotgun) and Beluga Ghost (suppressed infiltrator). Each has its own weapons, health, speed and perk.
- **Nine weapons:** M4A1, M4A1-S, MP5K, M249, AWP, M870, Desert Eagle, USP-S and a butterfly knife (plus a secret tenth, see below). All have first-person animations: reloads, bolt and pump actions, knife flips.
- **Modes:** free-for-all, with bots filling the empty slots (a 7-kill streak calls in an A400M airstrike), and **Zombies** (below).
- **Zombies:** co-op survival in rounds. Every round more zombies climb over the torn railings or up through the blast holes in the road, and they get tougher and faster. Alone in singleplayer, or together on a zombies server.
  - **Points:** 10 per hit, more per kill (most for headshots and the knife).
  - **What points buy:** guns and ammo from wall racks; rolls of the **loot crate** (950, a random gun; after a few rolls it flies off to another spot); four perks (Armour Plating, Fast Hands, Twin Feed, Second Wind); an **overhaul** at the bench on the bus's top deck (5000: double damage, a bigger magazine); and clearing the debris that blocks the command posts' upper floors and the bus's stairs.
  - **Power-ups:** zombies sometimes drop Max Ammo, Insta-Kill, Kaboom or Double Points, for the whole team, each with its own sound and a spoken announcement.
  - **Going down:** a teammate can revive you (hold F) before you bleed out. Alone, Second Wind gets you back up once. The game ends when nobody is left standing.
- **Records:** each account keeps its best zombies run (highest round, then points) and its kills, deaths and K/D in multiplayer. Only kills between real players count; killing bots or dying to them never does. The main menu shows your records and the leaderboards.
- **Changing class mid-match:** pause (Esc) → **Change class**. As in the classic shooters, the new class is equipped when you next spawn, never on the spot; the death card shows what you'll spawn as.
- **Two maps:** free-for-all is played on either; zombies is on the bridge.
- **Ponte 25 de Abril:** real Lisbon around the bridge, built from OpenStreetMap and elevation data. Over the north railing, up the river: downtown (Praça do Comércio, the castle, the Sé), Cacilhas and Lisnave, and an A380 that ditched in the river. Over the south railing, down the river: Belém and Jerónimos. The bridge's towers and cables rise over the play area; past the Almada end the deck has fallen into the river, and Cristo Rei stands above it. A mushroom cloud far up the estuary, radiation and civil-protection signs in Portuguese, sandbags and container barricades.
- **Aeroporto de Lisboa:** the army holds the airport. At gate 21 an Airbus A350 is still docked at the jet bridge: go in by the jet bridge (stairs up to its rotunda), by the stairs truck at the back door, or up the evacuation slide over the wing. Inside it's laid out like a long-haul A350: business suites, premium economy and 3-3-3 economy along two aisles, galleys and lavatories, oxygen masks hanging down, and real windows you can see out of (and in through). Walk into the flight deck: six displays, the sidesticks, the overhead panel, and the windscreen looking out over the apron. Under the aircraft, the ground equipment is cover: baggage trains, loaders, the pushback tug, the fire tender, an army helicopter, a HESCO checkpoint, a field hospital tent, containers and the luggage the evacuees left behind. The jet bridge has glass sides, and the TAP hangar's open bay is the indoor fight. Beyond the fence, TAP A321neos in the airline's colours stand at the next gates, one taxis past and another takes off every minute and a half, with the city all round.
- **Breakable glass:** shots, grenades and airstrikes break the windows. A crouch-jump gets you through a broken one.
- **Menu music:** an original theme generated live in the browser (no audio files). It plays everywhere except during a match. Turn it off with the **Music** button in the menu's top bar.
- **A cheat:** type `ninja` during a match to get shurikens (key 4): unlimited, and each one kills in one hit.
- **Singleplayer or multiplayer:** the main menu asks first, then the mode. Singleplayer is you against bots (pick the map on the class screen), or you alone against the horde, with no account. Multiplayer opens a server browser for that mode: join one of the open servers, or open your own (a name, and for free-for-all the map, how many players bots fill up to and how good they are). Up to 8 people per server; a server closes when its last player leaves. Everyone on a free-for-all server fights the same bots (one player's game runs them; if that player leaves, another takes over), and grenades and airstrikes hit real players too. On a server the match never stops: pausing, even alone, just opens the menu over it.
- **Accounts (multiplayer only):** create one with a username, a password and the team password; after that just log in. "Stay logged in" keeps you in for 30 days, and your username is your in-game name.

## Controls

| Keys | Action |
|---|---|
| W A S D | Move (Shift sprint, Space jump) |
| C / Ctrl | Crouch, or slide while sprinting |
| Mouse | Fire and aim (Shift steadies the sniper scope) |
| Q · E | Lean left · lean right (hold) |
| R · Z · 1–3 | Reload · last weapon · select weapon |
| F · G · V | Quick melee · grenade · inspect knife |
| X · Tab | Airstrike · scoreboard |
| F (zombies, at a prompt) | Buy, clear debris, take a weapon; hold next to a downed teammate to revive |
| Esc | Pause; **Change class** there applies on your next spawn |

## How it works

| Part | What it is | Runs on |
|---|---|---|
| [`client/`](client/) | The game: three.js r128 and plain ES modules, built with Vite into a static site | Vercel |
| [`server/`](server/) | A small Node server: accounts, records, the server list and a WebSocket relay for game servers | Render (free) |
| [`shared/`](shared/) | The protocol both sides import: messages, validation, account rules | — |
| Database | Two PostgreSQL tables: accounts (usernames and password hashes) and records | Supabase (free) |

- **The game runs in each browser.** The server never simulates anything. It checks accounts, keeps the list of open game servers and relays messages between the players on each one, after validating every message. Each player's own browser decides their hits, which is fine between colleagues but not cheat-proof.
- **In zombies, one player's browser runs the horde** (the first one in the game) and sends it to the others ten times a second. If that player leaves, another takes over where things stand.
- **Records:** when you die to another player, your browser names the killer and the server counts the kill and the death on both accounts. Zombies runs are sent at the end of a game.
- **Passwords are stored only as scrypt hashes.** A login returns a signed token that the browser keeps in local storage.
- **Every server join carries that token,** and the server takes the player's name from it.
- **The free Render server sleeps** after 15 minutes without players. The game opens on a "Waking up the game server…" screen and carries on by itself once the server answers, which takes about a minute.

## Run it locally

You need Node.js 20.19+ or 22.13+.

```bash
npm run setup                          # install everything (root, client, server)
cp server/.env.example server/.env     # then set GAME_PASSWORD in server/.env
npm run dev                            # server on :8787 + game on http://localhost:5173
```

Without `DATABASE_URL`, local accounts are saved in `server/.data/accounts.json`. To try multiplayer, use two different browsers, or a normal and a private window: tabs of the same browser share one login. Add `?server=` to the page URL to skip the server entirely (singleplayer only).

| Command (repo root) | What it does |
|---|---|
| `npm run lint` | ESLint over everything (`no-undef` catches missing imports) |
| `npm test` | Server tests: protocol, accounts, sessions, end-to-end over HTTP and WebSockets |
| `npm run check` | Lint, then tests, then a production build. Run it before pushing. |
| `npm run build:single --prefix client` | The whole game as one HTML file (`client/dist-single/index.html`) |

## Deploying

All three services are free. Set them up in this order:

1. **Supabase:** create a project in Frankfurt.
   - Use a database password made of letters and digits only.
   - Untick **Enable Data API**, then create the project.
   - Click **Connect → Direct**, choose **Session pooler**, and copy the URI.
   - Put your password in place of `[YOUR-PASSWORD]`.
   - The server creates its table itself.
2. **Render:** click **New → Blueprint** and pick this repository ([`render.yaml`](render.yaml)).
   - Enter `GAME_PASSWORD` (the team password) and `DATABASE_URL` (the Supabase URI). Leave `ALLOWED_ORIGINS` empty.
   - When it's live, open `<server URL>/status`. It should show `"protocol":7` and `"accounts":"ok"`.
3. **Vercel:** import the repository with the preset **Other**.
   - Set `VITE_SERVER_URL` to the Render URL. A build without it fails on purpose.
   - [`vercel.json`](vercel.json) holds the rest of the settings.

After that, every `git push` redeploys by itself: Render when `server/` or `shared/` change, Vercel when `client/` or `shared/` change.

**Single file (for a Google app):** `VITE_SERVER_URL=https://<service>.onrender.com npm run build:single --prefix client`. If you set `ALLOWED_ORIGINS`, add the page that hosts the file.

### Configuration

| Variable | Where | Meaning |
|---|---|---|
| `VITE_SERVER_URL` | Vercel (build time) | The Render server's URL. |
| `GAME_PASSWORD` | Render | **Required.** Team password, asked once when creating an account. |
| `DATABASE_URL` | Render | **Required on Render** (its disk is wiped when it sleeps). The Supabase Session pooler URI. |
| `ALLOWED_ORIGINS` | Render | Optional. Sites allowed to use the server, comma-separated, such as `https://airblops.vercel.app`. |
| `SESSION_SECRET` | Render | Optional. Signs logins. By default it is derived from `GAME_PASSWORD` + `DATABASE_URL`, so changing either logs everyone out (accounts are kept). |
| `DATABASE_CA_CERT` | Render | Optional. The database's root certificate (PEM), to verify TLS. |
| `MAX_ROOMS`, `MAX_CONNECTIONS` | Render | Limits (200 open game servers, 400 connections by default). |

`render.yaml` marks the secret variables with `sync: false`. Render only asks for them when the Blueprint is created; add any new ones later under **Environment**.

### Troubleshooting

| What you see | Fix |
|---|---|
| Loading screen: *Can't reach the game server* | The browser blocks the request: an ad blocker (turn it off for the site) or a company filter. |
| *The account database is not responding* | The free Supabase project paused after a week unused: **Restore project** in Supabase. Otherwise check `DATABASE_URL`. |
| Render deploy fails: *… is not set* | Add the missing variable under the service's **Environment**. |
| Vercel build fails: *VITE_SERVER_URL is not set* | Add it in Vercel → Settings → Environment Variables, then redeploy. |
| A redeploy is *Canceled by Ignored Build Step* | Untick **Use project's Ignore Build Step** in the Redeploy dialog. |
| Everyone was logged out | `GAME_PASSWORD` or `DATABASE_URL` changed. Accounts are kept, so everyone just logs in again. |
| Someone forgot their password | Delete their row in Supabase → Table Editor → `airblops_accounts`, and they can sign up again. |
| *Game and server versions differ* when joining a server | The game and the server were deployed at different times. Wait for both deploys to finish, then reload. |

The game polls `/status`, never `/health`. EasyPrivacy, a list uBlock Origin enables by default, blocks `onrender.com/health`. `/health` is only for Render's own check.

## Project layout

```
client/            the game (Vite)
  index.html       every screen's markup; the loading screen is inline so it shows first
  src/index.js     entry point, with the full folder map and coding conventions
  src/             core, app, net, ui, player, bots, match, zombies, world, maps (ponte,
                   aeroporto), weapons, characters, effects, audio, assets, styles
server/            accounts + game servers relay (Node, ws, pg)
  src/             index, server, http, connection, rooms, accounts, stats (records),
                   sessions, passwords, auth, store/ (postgres, local file), config
  test/            node:test suites
shared/protocol.js message types, validation and account rules used by both sides
scripts/bake-lisbon.js  rebuilds the Lisbon scenery data (OpenStreetMap + SRTM)
render.yaml        Render Blueprint · vercel.json  Vercel settings
CLAUDE.md          project notes that Claude Code reads at the start of each session
```

Every source file starts with a comment describing what it owns and its API. Modules expose one namespace object (`World`, `Player`, `UI`, `Net`…) and talk to each other only through those objects and the shared state `S`.

three.js is © its authors, MIT License. The menu typeface is Barlow Condensed by Jeremy Tribby, SIL Open Font License 1.1 (bundled from @fontsource/barlow-condensed). The Lisbon scenery is built from map data © OpenStreetMap contributors, available under the Open Database License (openstreetmap.org/copyright), and SRTM elevation data (NASA, public domain) served by OpenTopoData. `scripts/bake-lisbon.js` turns them into `client/src/maps/ponte/geo-data.js`.
