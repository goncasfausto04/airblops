---
name: verify
description: Use before calling an Airblops change done, or when asked to test or check one: picks the checks and browser harnesses the change needs, and runs Vite and the harnesses safely.
---

# Verify a change

## Always
- `npm run check` from the repo root: ESLint, the server tests (98 pass, 4 skipped without `TEST_DATABASE_URL`), the production build. Read the counts; don't trust the exit code alone.

## Running the browser harnesses
- `npm install --prefix tools` once. The harnesses need a running game: start Vite yourself on 5181, unless the review server (5180) or the user's `npm run dev` (5173) is running. Vite refuses a second dev server for the same project ("Found another Vite dev process"): then point `AIRBLOPS_URL` at the running one (`http://127.0.0.1:5180`) and leave it running. Otherwise:
  `cd client && npx vite --port 5181 --strictPort` (in the background), then `AIRBLOPS_URL=http://localhost:5181 node <harness>` from `tools/`.
- Stop only the Vite you started. `pkill -f "vite --port 5181"` also matches the shell running it and kills your own command; use `pkill -f "[v]ite --port 5181"` (the brackets stop it matching itself), or stop the background task by its id.
- Don't edit client files while a harness runs (Vite reloads and the run dies).
- **Who runs them:** one short harness, run it yourself and keep only the end of its output (`| tail -20`). Two or more harnesses, a long one, or many screenshots to look at: hand them to the `test-runner` agent (the user has agreed to this; no need to ask).
- Save outputs to the scratchpad or `tools/out/`, and look at the screenshots you take: a passing exit code doesn't show a model looks right.
- **Pictures are costly and stay in the context:** open one sheet, at most 1400 px wide, not each full-size file: `magick montage a.png b.png c.png d.png -tile 2x -geometry 690x+4+4 <scratchpad>/sheet.png`. Open a single picture at full size only for a detail the sheet can't show.

## Which harnesses (in `tools/`; details in `tools/README.md`)
| Change | Run |
|---|---|
| The soldiers (`characters/`) | `characters/studio.mjs` and look at the pictures; `characters/holes.mjs` (40 cases ok) if a mesh changed; `characters/hitboxes.mjs` against the version before if the rig or `motion.js` changed |
| Anything in a match | `match/botmatch.mjs ponte` and `aeroporto` (no page errors; draw calls); `MODE=ZM` for zombies |
| Zombies health, damage, kinds' mix | `match/zbalance.mjs` (every case ok; a "no zombie in a clear line" miss: rerun once) |
| What zombies pay, zombies prices, ammo | `match/money.mjs` (when things are affordable, every gun paid the same) |
| Zombie kinds, bloaters, cries | `match/kinds.mjs` (pictures of the four kinds, the burst, the cries) |
| How zombies look, walk, swing, react to hits or fall | `match/zlooks.mjs` (look at the sheets), then `match/kinds.mjs` and `match/melee.mjs`; if the bodies changed, `match/flicker.mjs zombies` and `ui/pictures.mjs --save` for the pictures with zombies |
| Zombies zones, doors, racks, crate spots, entries, or cover near them | `match/zones.mjs <map>` (every area sealed until its door is bought; exits 1 on a wrong place) |
| How zombies climb or follow a player up high (`climbSpot`, `routePlan`, `stepUp`, `leap`, routes), or something new players can stand on | `match/highspots.mjs <map>`, doors shut and `DOORS=open` (safe spots: only the ones `problems.txt` lists) |
| Zombies perk machines | `match/perks.mjs <map> <quality> <perk>` on both maps (price, effect, flicker; look at the pictures) |
| The overhaul machine | `match/overhaul.mjs <map> <quality> <gun>` on both maps, with a long and a short gun (price, time, flicker; look at the pictures) |
| Buying back a dead teammate, zombies events | `match/buyback.mjs` (two browsers, its own server) |
| Watching teammates while dead (`zombies/spectate.js`) | `match/spectate.mjs` (three browsers, its own server); `match/watchcam.mjs all` for where the camera sits |
| What others see in a player's hands (`net/remote-players.js`, `sendState`) | `match/held.mjs` (and `MODE=ar`), `match/showoff.mjs` |
| Dropped guns, the weapon-slot inventory | `match/guns.mjs` (two browsers, its own server) |
| Admin panel, admin tools, guns | `match/admin.mjs` (40 checks stubbed; 42 with a real local server: `SERVER`, `ADMIN`, `PLAYER`) |
| Arena 1v1 (`match/arena*.js`, `maps/escritorio/`) | `node --test match/arena.test.mjs`; `match/arena.mjs` (against the bot); `match/arena-online.mjs` if the rounds or the net code changed; `world/slice.mjs escritorio` after moving cover |
| Gun game (`match/gungame*.js`), a bot changing gun, bots with the knife | `node --test match/gungame.test.mjs`; `match/gungame.mjs` (against bots); `match/gungame-online.mjs` if the places, the net code or the bot host changed |
| Loadouts, perks, body types, which rewards a loadout has (`core/loadouts.js`, `match/my-loadouts.js`, `app/loadouts.js`) | `match/loadouts.mjs` (what each part does, an edited copy); `ui/loadouts.mjs` (the screen, saving, the picker); `ui/loadout-edit.mjs` (the Edit screen); `ui/attachments.mjs` for the chips |
| The bomb car, or how a drive takes over the camera and keys | `match/bomb-car.mjs` (alone, then two browsers on its own server) |
| The sticky charge | `match/sticky.mjs` (alone, then two browsers on its own server) |
| Melee, walls, swipes | `match/melee.mjs` |
| A sound | the `check-sound` skill |
| A gun model, grip or hand pose | the `fit-hand` skill; `viewmodel/bench.mjs` (the model alone), `viewmodel/shots.mjs`, `viewmodel/pen.mjs` |
| A viewmodel animation or pose | `viewmodel/states.mjs` (real keys), `viewmodel/phases.mjs` (frozen frames) |
| The Zephyr's look, flash, bolt or burst | `viewmodel/zephyr.mjs`, on HIGH and LOW (look at the pictures) |
| Scenery, a map, props | `world/views.mjs` before and after; the area's AGENTS.md for walk-through and slice checks; walk changed routes (`world/routes.mjs`); moved spawns or cover, `world/spawns.mjs`; after a change to the A350's flight deck or `world/physics.js`, `world/escape.mjs` |
| Menu, HUD, panels | `ui/tour.mjs` at 1280×720 (and larger); `ui/home.mjs` for the menu's room and the mode pictures (`ui/pictures.mjs` takes those and the loading screen's again, after a change to a map they show); `ui/servers.mjs` for the login, the server list or joining; `ui/progress.mjs` for levels, credits or anything that earns; `ui/armoury.mjs` for the Armoury, skins or buying |
| Keys, mouse buttons, the Controls card | `ui/keys.mjs` (31 checks) |
| Full screen, the keyboard lock | `ui/fullscreen.mjs` in Firefox (12 checks), and with `CHROME` set (13) |
| The boot, the menu's background work, a map's `build`, a big texture | `ui/boot.mjs` on dev and on a production build, three times each (no menu frame over 50 ms; now and then one at 51 to 58) |
| Performance | `match/profile.mjs` (time), `match/cost.mjs` (triangles and draw calls by direction), `match/gpu.mjs` (the graphics card's time: alone, old and new in turns) |
| Light, surfaces, layered panels or decals | `world/flicker.mjs <map>` (0 seen to flicker; also `guns`, `soldiers`, `zombies`), `world/light.mjs` |
| Accounts, server, protocol | `npm test`; a local server (`npm run dev`, or the server with `ACCOUNTS_FILE` set to a scratch file) and a real login |

## Report
Say what ran and what it showed, with numbers, and what you didn't check. A flaky failure is reported as such after a rerun, never hidden.
