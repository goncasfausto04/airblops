<div align="center">

# ✈️ Airblops

**A little browser shooter set in Lisbon, made for fun by me**<br>
*built with the great help of [Claude](https://claude.ai)* 💛

### [▶ Play now](https://airblops.vercel.app)
Nothing to install: open the link and go.

<img src="docs/ponte.jpg" width="32.5%" alt="The bridge map: show houses turned strongholds, a double-decker bus, a tank and the 25 de Abril bridge over the Tagus">
<img src="docs/aeroporto.jpg" width="32.5%" alt="The airport map: an A350 at the gate, a helicopter, a fire truck, the TAP hangar and the terminal">
<img src="docs/oriente.jpg" width="32.5%" alt="The Oriente station map: platforms under a glass roof held up by steel trees, with trains on both sides">
<img src="docs/cabin.jpg" width="49%" alt="Inside the A350: economy seats with their screens on, under blue mood lighting">
<img src="docs/cockpit.jpg" width="49%" alt="The A350 flight deck, with a TAP A321 through the windows">

</div>

## 🗺️ Three maps
- 🌉 **Ponte 25 de Abril:** fight on the bridge, 35 m over the Tagus, round a burnt-out double-decker bus. Real Lisbon is all around (built from OpenStreetMap), with Cristo Rei past the end and an A380 ditched in the river.
- 🛫 **Aeroporto de Lisboa:** gate 21, round and *inside* an A350. Walk the aisles, hide in business class, slide down the evacuation slide, visit the flight deck. Round it are the terminal, the TAP hangar, a helicopter and a ramp full of airport trucks. A321neos in five liveries park, taxi and take off beyond the fence, on the airport's real layout with the real Lisbon around it (from OpenStreetMap, distances squeezed).
- 🚆 **Estação do Oriente:** three platforms under the station's steel trees. Run through two trains, cross the tracks on a footbridge, and take cover behind wagons, a café and a command post. The mall, the towers and the offices round the real station stand outside.

## 🎮 What you can play
- 🎯 **Free-for-all** against bots and friends: make up to five loadouts of your own (guns, grenades, perk, body type, killstreak rewards), 17 guns and a knife, a bomb car to drive at 7 kills in a row and an A400M airstrike at 9.
- 🔫 **Gun game** against bots and friends: everyone climbs the same list of nine guns, picked at random every match. Two kills give you the next one, and the first kill with the knife at the end wins. Get knifed and you go back a gun.
- 🥊 **Arena 1v1** in a two-level fifth-floor office over Lisbon: one life a round, the same random gun for both, first to 10. Against a friend online, or a bot.
- 🧟 **Zombies**, on any of the three maps, at night: co-op rounds of glowing-eyed ground crew who climb up to wherever you hide. Walkers come first, then runners, screaming sprinters and bloaters that burst when they die. Buy guns off the wall, roll the loot crate (it may hold the Zephyr, an ion pistol you won't find anywhere else), grab perks and power-ups, clear the debris to reach the upper floors, the jet bridge, the A350 or the station's other platforms, and revive your mates.
- 🏆 **Records:** your best zombies run and your K/D, with leaderboards. Only real players count.
- 🎵 An original menu tune made live in your browser, and windows you can shoot out.

**Singleplayer** needs nothing. **Multiplayer** needs an account (free: a username and a password), then you open a server or join one.

## ⌨️ Controls
These are the defaults. To change them, open **Controls** (in the menu, or from the pause menu), click a key, then press the new key or mouse button. Each action can have two, and your browser remembers them.

| | |
|---|---|
| **WASD** · Shift · Space | move · sprint · jump |
| **C** | crouch (slide while sprinting) |
| **Z** | toggle prone · sprint to get up or hold crouch to rise into a crouch |
| **Mouse** | aim and fire · wheel switches weapon · Shift steadies the scope |
| **Q · E** | lean |
| **R · B · 1–3** | reload · last weapon · pick a weapon |
| **F · G · Y · N · X** | quick melee · lethal grenade · flash or stun · bomb car · airstrike |
| **V · Tab · Esc** | inspect knife · scoreboard · pause / change loadout |
| **M** (when dead, free-for-all) | change loadout and attachments |

In zombies, the melee key (**F**) also buys and revives wherever a prompt shows. Esc and the mouse wheel can't be changed.

💻 **Older laptop?** Press Esc and look at **Graphics**. *Auto* picks a setting for your graphics card and lowers the resolution when a match runs slow. *Low* turns off people's shadows, the smoke on the horizon, the falling dust and the zombies flashlight (the night is a little brighter instead).

## 🥷 Psst…
Type **`ninja`** during a free-for-all match: unlimited shurikens on key 4, and each one kills in one hit.

## 🛠️ Run it yourself
You need Node.js 20.19+ or 22.13+.

```bash
npm run setup                          # install everything
npm run dev                            # server on :8787, game on http://localhost:5173 (you are always an admin there)
```

Add `?server=` to the page URL for singleplayer with no server. To try multiplayer, use two different browsers (tabs of one browser share a login). Run `npm run check` (lint, tests, build) before pushing.

<details>
<summary><b>How it's built</b></summary>

| Part | What it is | Runs on |
|---|---|---|
| [`client/`](client/) | The game: three.js r128 and plain ES modules, built with Vite | Vercel |
| [`server/`](server/) | Small Node server: accounts, records, progress, the server list, a WebSocket relay | Render (free) |
| [`shared/`](shared/) | The protocol and the progress rules both sides import | — |
| Database | Accounts (scrypt hashes), records and progress | Supabase (free) |

The game runs in each player's browser: the server only checks accounts and relays messages. One player's browser runs the bots, or the horde in zombies, and another takes over if they leave. `client/src/index.js` has the full folder map, and every file starts with a comment on what it does.

Also here: [`tools/`](tools/) (tests that play the game in a real browser), [`docs/history.md`](docs/history.md) (every change and why) and [`problems.txt`](problems.txt) (known bugs).

</details>

<details>
<summary><b>Deploying</b></summary>

1. **Supabase:** create a project in Frankfurt (database password: letters and digits only; untick **Enable Data API**). Under **Connect → Direct → Session pooler**, copy the URI and put your password in it. The server creates its tables itself.
2. **Render:** **New → Blueprint**, pick this repo ([`render.yaml`](render.yaml)), and set `DATABASE_URL` (the URI). `<server URL>/status` should then show `"protocol":10` and `"accounts":"ok"`.
3. **Vercel:** import the repo with the preset **Other**, and set `VITE_SERVER_URL` to the Render URL (a build without it fails on purpose).

After that, every push redeploys by itself.

Optional on Render:
- `ALLOWED_ORIGINS`: the sites allowed to use the server.
- `SESSION_SECRET`: signs logins. By default it comes from `DATABASE_URL`, so changing that logs everyone out (accounts are kept).
- `DATABASE_CA_CERT`, `MAX_ROOMS`, `MAX_CONNECTIONS`.

Optional, a Discord bot that posts the patch notes and takes `/bug` and `/pedido` (a [Supabase Edge Function](supabase/functions/discord/)):
1. Run [the reports table's SQL](supabase/migrations/20261228170000_airblops_reports.sql) and deploy the function as `discord`, with JWT verification off.
2. Create an app in the [Discord Developer Portal](https://discord.com/developers/applications), and copy its token from the **Bot** page. A channel's id: turn on **Developer Mode** in Discord, right-click the channel, **Copy Channel ID**.
3. In Supabase, under **Edge Functions → Secrets**, set `DISCORD_PUBLIC_KEY` (the app's Public Key), `DISCORD_BOT_TOKEN` and `DISCORD_REPORTS_CHANNEL` (the channel's id).
4. On GitHub, under **Settings → Secrets and variables → Actions**, set `DISCORD_BOT_TOKEN` and `DISCORD_PATCH_NOTES_CHANNEL` (the channel's id). New patch notes are then posted after each push ([`patch-notes.yml`](.github/workflows/patch-notes.yml)); without these that workflow fails, and nothing else is affected.
5. Put the function's URL in the app's **Interactions Endpoint URL**.
6. Run `node scripts/register-discord-commands.js`, and open the link it prints to add the bot to your server.

New secret variables on an existing Blueprint go in by hand, under **Environment**.

| If you see… | Do this |
|---|---|
| *Can't reach the game server* | An ad blocker or company filter is blocking it: allow the site. |
| *The account database is not responding* | The free Supabase project paused: **Restore project**. |
| *Game and server versions differ* | Wait until both deploys finish, then reload. |
| Someone forgot their password | Delete their row in `airblops_accounts` (Supabase → Table Editor), and they sign up again. |

The free Render server sleeps after 15 minutes, so the first visit waits about a minute while it wakes. The page polls `/status`, never `/health`, because uBlock Origin blocks `onrender.com/health`.

</details>

## 💛 Credits
*An unofficial fan project: not an Airbus product, and not affiliated with TAP Air Portugal, the other airlines shown, or Lisbon airport.*

three.js © its authors (MIT). Menu typeface: Barlow Condensed by Jeremy Tribby (SIL Open Font License 1.1, via @fontsource/barlow-condensed). Lisbon scenery from map data © OpenStreetMap contributors, under the Open Database License (openstreetmap.org/copyright), and SRTM elevation data (NASA, public domain) served by OpenTopoData.
