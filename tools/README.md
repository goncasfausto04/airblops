# Test tools

Harnesses for checking the game in a real browser and for fitting the first-person gloves. They are
not part of the game or its build; they need their own install:

```sh
npm install --prefix tools      # puppeteer-core (drives the system Firefox, headless)
```

The browser tools open an already running game: `npm run dev` (http://localhost:5173), or for
singleplayer only `npx vite` in `client/`. Set `AIRBLOPS_URL` for another address and `FIREFOX` for
another Firefox. They open `?debug&server=` (offline, with `window.airblops`) and start a
singleplayer match. Output goes to `tools/out/` (git-ignored) unless you pass a folder.

| Tool | What it does |
|---|---|
| `match/botmatch.mjs [map] [s] [players] [restarts]` | plays bot matches; kills, fps, draw calls, page errors, geometry and texture counts (must stay flat over restarts). `MODE=ZM` for zombies |
| `match/gpu.mjs [map] [quality] [json]` | the graphics card's time per frame from set places (`MOOD`, `SIZE`, `FRAMES`, `BURST`); run it alone, and compare two versions in turns |
| `match/profile.mjs [map] [s] [players] [quality]` | times a match: the update, the world and each render pass (average, p95, max), frame gaps and hitches over 25 ms, draw calls and triangles per frame including shadows and the first-person view. `MODE=ZM` for zombies |
| `match/movement.mjs` | checks strides and sounds at three frame rates, wall stops, stance clearance, jumping, landing, coming down on a rail, shot acoustics, grenade releases and bounces |
| `match/melee.mjs [map]` | the knife hits a bot in the open and misses one behind a wall, breaks a glass pane in reach (skipped on a map where it finds none: the airport), and zombies still hit a player in the open; exits 1 on a failure |
| `match/money.mjs [map] [--table]` | zombies money: a modelled run on each map (the round each thing becomes affordable, alone and with friends; what ammo costs against what its kills pay), then real shots: hits pay nothing, every gun is paid the same for a kill, a bloater more, Double Points double; exits 1 on a failure |
| `match/shotguns.mjs [json]` | what a shotgun's blast is worth at each distance, hip and aimed (average damage, one- and two-blast kills), against the automatics; fails if one is not the quickest at 3 m. The JSON tries other numbers |
| `match/zbalance.mjs [map] [--table]` | zombies balance: the round table from `zombies/rules.js` (health, horde size, kind mix, crate odds, the last round each gun kills in one shot), then real single shots that check those kills, each at a zombie of its own, alone in a frozen horde (the USP headshot in round 2 but not 3, the AWP body shot in round 4 but not 5…); exits 1 on a failure |
| `match/admin.mjs [outdir]` | the admin panel: only an admin account opens it with `?admin=0`, anyone on the dev server without it (with `SERVER=<url> ADMIN=user:pass [PLAYER=user:pass]` a real login on that server, else `Net.admin` stubbed), every switch and tool in both modes, every gun from its button; and the runners' and sprinters' cries (at most two, quiet when they walk or the match is left); exits 1 on a failure |
| `match/pistols.mjs [outdir]` | pistols beside a primary, Glock bot, legacy USP skin and magazine, aimed shots and arena pistol loadouts |
| `match/arena.mjs [outdir]` | arena 1v1 against the bot, from the menu: countdown, same gun, kills, draws, time-up, no healing, starts that vary and never see each other, the bot hunting (upstairs too), ten rounds, play again |
| `match/arena-online.mjs [outdir]` | arena 1v1 between two browsers on a server it starts itself: waiting, prone hitboxes, rounds, trades, time-up, dropped connections, rematch, leaving |
| `match/loadouts.mjs [--save]` | the parts of a loadout: six of them with every gun, perk and body, measured (health, frags, speeds, perks and blasts, against `loadouts.before.json`; `--save` writes that file again), no effect in the arena, gun game and zombies, an edited copy waits for the next spawn, each perk and body works alone, and a streak gives only the loadout's rewards |
| `match/bomb-car.mjs [outdir]` | the bomb car: alone against bots (earned, driven, walls, the camera, blown up on a bot, running out, the driver killed), then between two browsers on a server it starts itself (`CAR_PORT`, default 8801): seen, shot down, hurting the other player, joining late, leaving; exits 1 on a failure |
| `match/sticky.mjs [outdir]` | the sticky charge: alone against bots (a wall, the ground, a window that breaks, a bot, its beeps and fuse, the loadout's count, its own thrower), then between two browsers on a server it starts itself (`STICKY_PORT`, default 8803): the same place for both, the warning, the kill; exits 1 on a failure |
| `match/flash.mjs [outdir]` | the flash grenade: thrown with its key, blinding by distance, view and cover, bots losing their target, clearing on a respawn and on leaving, one in the arena and none in gun game or zombies |
| `match/flash-online.mjs [outdir]` | the flash grenade between two browsers on a server it starts itself (`FLASH_PORT`, default 8806): seen flying, blinding the other player, hurting nobody |
| `node --test match/flash.test.mjs` | the flash grenade's pure rules: strength by distance and view, how the white clears |
| `node --test match/arena.test.mjs` | the arena's pure rules: who wins a round, the gun bag |
| `match/gungame.mjs [outdir] [map] [seconds]` | gun game against bots, from the menu: the gun after each step, knife kills sending people back, bots changing gun and fighting with the knife, the win, and the longest frame while guns change |
| `match/gungame-online.mjs [outdir]` | gun game between three browsers on a server it starts itself (`GG_PORT`, default 8802): one list, places on every screen, knife kills, joining late, bots and their host leaving, knife wins, matches that overlap or begin together, time up; exits 1 on a failure |
| `node --test match/gungame.test.mjs` | gun game's pure rules: the shuffled list, moving up and back, who is ahead |
| `match/zones.mjs [map]` | zombies: whether the paid areas are really shut. Walks, crouches, crawls and jumps everywhere from the start with the doors shut, then opened one by one: every crate spot, rack, machine and entry of an open area must be reached and none of a shut one, and zombies need a way from every entry; then lists what was reached above 2.2 m. `TO=x,z` prints the way to a spot. Exits 1 on a wrong one |
| `match/highspots.mjs [map] [spots]` | zombies: is anywhere up high a safe place? Holds a pretend player on a sample of every high spot a player can get to, with six zombies near, and times the first hit. `AT="x,y,z …"` adds spots, `DOORS=open` opens the paid doors, `PLAY="x,y,z"` holds the real player there in the running game. `[spots]` 9999 tries them all (a minute a map, two with the doors open). Exits 1 if a spot is safe for 40 s |
| `match/buyback.mjs [outdir]` | co-op zombies between two browsers on a server it starts itself: a teammate bleeds out upstairs and is paid back up (too few points, too far, pressed twice), the points returned when it is too late or they leave, and the free return on a new round |
| `match/spectate.mjs [outdir]` | co-op zombies between three browsers on a server it starts itself: one bleeds out and watches the others (clicks and the wheel switch, the mouse looks round, walls, a teammate going down or dying), then is paid back |
| `match/watchcam.mjs [map\|all] [outdir]` | the camera that watches a teammate, in tight places (A350 aisles, cockpit, jet bridge, the bus, the train): one browser and a made-up teammate on set paths; how often the body is hidden, the nearest distance, sudden jumps, walls, ray casts a step; with an outdir, pictures |
| `match/guns.mjs [outdir]` | co-op zombies between two browsers on a server it starts itself: a gun dropped and taken with its rounds and overhaul, the Mk II engraving in a teammate's hands, both asking at once, the swap, going down before the answer, upstairs and against a wall, joining later; and the weapon-slot inventory with its real keys |
| `match/held.mjs [outdir]` | the weapon other players see in your hands, two browsers on a server it starts itself (`HELD_PORT`, default 8797): pistol with its suppressor, knife, stab, quick stab, sixty changes (nothing left behind, hitboxes in place, no blink) and a kill with the knife; `MODE=ar` for the arena; exits 1 on a failure |
| `match/perks.mjs [map] [quality] [perk] [outdir]` | a perk machine at night: close, across the room, from the side and handing the perk over; its price and effect; `FAR` and `SIDE` (metres) place the far picture |
| `match/overhaul.mjs [map] [quality] [gun] [outdir]` | the overhaul machine at night: close, side, across the room, and frames of it at work; its price, time and the Mk II gun back, and flicker; `SIDE`, `FAR` and `FARSIDE` (metres) place the pictures |
| `match/kinds.mjs [outdir]` | the zombie kinds: a walker, a runner, a sprinter and a bloater side by side (front and side pictures, their heights and widths), a bloater's burst (the player hurt, a walker beside it killed and counted, a second bloater bursting in turn, one 8 m off untouched, no bodies left), and runners screaming once the horde runs; exits 1 on a failure |
| `match/zlooks.mjs [outdir] [sheets]` | the zombies' bodies and movement as contact sheets: `kinds`, `faces`, `walks`, `swings`, `hits`, `falls`, `far` (near and far bodies); checks that soles stay above the ground, planted feet don't slide and the fallen lie flat; `SHEETS=0` only checks, `EXPOSURE` brightens, `QUALITY`; exits 1 on a failure |
| `audio/render.mjs [names] [outdir]` | renders game sounds (`sfx.js` `play()` types, `shot:<kind>` for shots (`shot:<kind>:sup` suppressed, or `:indoor`, `:muffled`, `:far`), `footstep:metal`, `land:wood`, `impact:fabric`, `cry` for one runner's cry as the game plays it (fading in and out), `scream` the same voice held at full level, `:shrill` the sprinter's; default the zombies set) through an offline copy of the game's audio chain: a WAV and a spectrogram PNG each, with peak and loudness |
| `audio/compare.mjs [ref] [outdir]` | guns, handling, movement, impacts, busy mixes, zombie cues and rooms at a git ref (default HEAD) or a saved absolute audio directory and now. Prints game levels and writes a loudness-matched listening page. Mix keeps full game levels. Use `ONLY=Space` for direction, walls and map reflections or `ONLY='Steps\|Movement\|Impacts\|Melee\|Frag\|Mix'` for movement and combat. Needs ffmpeg. |
| `audio/guns.mjs` | checks the live player's reload cues, casing material, automatic fire take selection and Zephyr impact timing in an offline match |
| `audio/space.mjs [outdir]` | checks the apron and cabin, rear and blocked sounds, near misses, glass, warning priority, heartbeat, delayed speech and both volume panels at 1280×720 |
| `ui/tour.mjs [outdir] [w] [h]` | a screenshot of every menu screen, panel and in-match state (HUD, aiming, scores, pause, death, results, zombies), and the loading screen after Deploy |
| `ui/boot.mjs [seconds] [w] [h]` | opening the game: when the menu shows, and every frame over 50 ms from the page's first moment; `PROFILE=1` names what ran in each; exits 1 on a page error or a slow frame once the menu is up. Run it alone: anything else running shows up in it |
| `ui/home.mjs [outdir] [w] [h] [quality]` | the play screen in the menu's own room (the hangar) with and without its panels, the loadout screen in the same room, what a frame costs, that the buttons' click is heard whole (the Armoury's first press too), and a window resized while the game loads; exits 1 on a page error, a missing mode or gun picture, a name away from the squad, a silent button or a picture of the wrong size |
| `ui/pictures.mjs [--save] [--try file.json] [name ...]` | takes the pictures of the mode tiles and the loading screen in the game (`SHOTS` in `client/src/app/photos.js`), to `tools/out/pictures` or, with `--save`, into the game; needs the dev server |
| `ui/servers.mjs [outdir] [w] [h]` | the multiplayer menus on a server it starts itself: login, the server list (empty, every mode and its maps, a full one), joining and leaving, a match on a server of one's own on the Oriente, the loadout screen opened there while dead (Deploy, and the match ending meanwhile), the saved map after a reload; exits 1 on a failure |
| `ui/armoury.mjs [outdir] [w] [h]` | the Armoury and weapon skins on a server it starts itself: every skin open to a guest and a new account, putting on and off, gold and diamond, turning the gun, every gun, the skin on the operator and in a match, a reload, each account's own picks; exits 1 on a failure |
| `match/showoff.mjs [outdir]` | what other players see of you, two browsers on a free-for-all server it starts itself: a gold skin and attachments on the other's gun, names on the scoreboard, and the skin coming off; exits 1 on a failure |
| `ui/attachments.mjs [outdir] [w] [h]` | weapon attachments on a server it starts itself (`ATTACHMENTS_PORT` defaults to 8799): every part open to a guest and a new account, every gun with all that fits (pictures), the attachment cards under a loadout's gun and its Skin card, the stats there and in the Armoury following them, a free-for-all match carrying their numbers (ACOG view, long magazine, suppressor), changing loadout and attachments while dead (the loadout key) and back into the same match, zombies without them, logging out; exits 1 on a failure |
| `ui/loadouts.mjs [outdir] [w] [h]` | the loadout screen as an offline guest: the default changed and reset, making, naming and deleting one's own, every card opening its own screen, three rewards of four, five at most, everything in reach at 720p, a reload, broken saved data, and in a match the pause menu's picker and the screen while dead; exits 1 on a failure |
| `ui/loadout-edit.mjs [outdir] [w] [h]` | the screens the loadout's cards open, as an offline guest: previewing and comparing guns, perks, bodies and rewards, putting them in, attachments, the Armoury and back, Back and Esc, that picking another map leaves it in the hangar, and over a match while dead; exits 1 on a failure |
| `ui/fullscreen.mjs [outdir]` | the Full screen setting: in and out, which buttons go in (only what starts or resumes play), the key every Back names there, Resume and Esc, kept after a reload, the pause menu's height; with `CHROME=<path>` also the keyboard lock; exits 1 on a failure |
| `ui/keys.mjs [outdir]` | the key editor (the Controls card): binding keys and mouse buttons, taken and refused keys, Reset, saving, the prompts' key names, the new keys in a match and in zombies, the typed cheat (free-for-all only), Enter and Esc on the results, and Backspace going back in the menus, the pause menu and the results; exits 1 on a failure |
| `characters/studio.mjs [shots] [outdir]` | pictures of the soldiers in a neutral studio: every side, colours, guns, gaits, deaths, the distant version; draw calls and triangles |
| `characters/holes.mjs [outdir]` | looks for holes in the soldiers: draws them from all round in ten poses, near and far versions, and finds where you see the inside of the mesh (exit 1 on any) |
| `OLD_URL=... characters/hitboxes.mjs [gun]` | compares the soldiers' hit areas with another version of the game (exit 1 if the head or body moved) |
| `match/cost.mjs [map]` | triangles and draw calls including shadows and the first-person view, looking eight ways from six places: compare before and after a change to scenery or batching |
| `world/views.mjs spec.json [outdir]` | the map from set camera positions, HUD and gun hidden, for before/after comparisons of scenery and models (spec in the file's header) |
| `world/flicker.mjs <map\|guns\|attachments\|soldiers\|zombies> [json]` | finds surfaces that flicker: two faces too close for the depth buffer to tell apart, and whether they are seen to (`lib/flicker.mjs`) |
| `world/light.mjs [outdir]` | office window sunlight, bullet blocking and first-person lighting transition on LOW |
| `world/slice.mjs [map]` | compares what you see with what blocks you over the play area: things you walk into, invisible walls, floating objects (what a map hides while the camera is low counts too; exit 1 on any not in its `ALLOW` list; `SELFTEST=1` plants one of each and checks they are found) |
| `world/colliders.mjs <map> save\|compare <file>` | proves a visual change left the play area alone: lists every collider that came, went or moved since the save (exit 1 if any) |
| `node --test world/site.test.mjs` | checks the airport's site plan (`maps/aeroporto/site.js`): paving that overlaps, buildings on it, the moving airliners' round. No browser |
| `world/routes.mjs [map]` | walks every elevated route there and back with the real movement resolver, checks spawns and patrol points are free, and tests airport tent landings and shots (exit 1 on a failure) |
| `world/spawns.mjs [map]` | for every pair of spawns: how far apart, whether one sees the other; exit 1 on a spawn or patrol point bots can't walk to. `PLAY=60` plays bots for that long instead (`[players]`, default 8) and says how near the closest enemy was at each respawn and how often one could see it |
| `world/escape.mjs [visits]` | tries to get out of the A350's flight deck with random walks, sprints, crawls and jumps through the real movement resolver (exit 1 if anyone does) |
| `viewmodel/shots.mjs [ids\|all]` | each weapon at the hip and aiming |
| `viewmodel/irons.mjs [ids] [outdir]` | each gun's own iron sights at the hip and aiming, plus a 2× crop of the sight picture with a red cross at screen centre (the AWP with its irons on); `SIGHT=holo` (or `reddot`, `acog`) puts that optic on instead; exits 1 on a page error |
| `match/stun.mjs [outdir]`, `match/stun-online.mjs [outdir]` | the stun grenade: thrown with its key, how long it dazes by distance and cover, how slowly we walk and turn, a dazed bot, the models side by side; the second, between two browsers on its own server (port 8793). `node --test match/stun.test.mjs` for the rules alone |
| `viewmodel/mk2.mjs [ids] [outdir] [quality]` | overhauled guns (default: all) by night and day, at the hip and aimed: their own finish, over skins, with attachments, and frames of each being drawn and fired; `LOOKS=own,parts` for only some looks; exits 1 if the engraving or the violet flash is missing |
| `viewmodel/zephyr.mjs [outdir] [quality] [map] [mode]` | the Zephyr alive, plain and Mk II: strips of it firing, landing a bolt, reloading and aimed; exits 1 if the fan stands still, the flash or bolt never shows, a bolt stays behind, or the tube doesn't go dark and light again in a reload |
| `viewmodel/studio.mjs spec.json` | viewmodel close-ups from any angle (see the file's header for the spec) |
| `viewmodel/glove.mjs [poses\|open] [side]` | a glove on its own from six sides on a plain background, and its meshing time; exits 1 on a page error |
| `viewmodel/compare.mjs <before url> <after url> [ids] [quality]` | the same views of two builds (the old one served from a git worktree), from one fixed spot |
| `viewmodel/states.mjs [ids] [state] [frames]` | weapons while really moving (keys held): `sprint`, `walk`, `crouch`, `prone`, `crawl`, `ads`, or one `attack`, `attack2`, `stab`, `inspect` or `reload` |
| `viewmodel/recoil.mjs` | checks first-person M4A1 recoil at the hip and aiming with 20, 25, 30, 60 and 120 FPS time steps |
| `viewmodel/phases.mjs [moves] [phases]` | the knife's moves, a gun's reload (`reload:<id>`) or the M870's and AWP's action (`pump`, `bolt`) frozen at set phases, to judge an animation frame by frame |
| `viewmodel/reloads.mjs` | partial and empty reloads, moving contacts and return to the equipped grip |
| `viewmodel/throw.mjs` | the shuriken through its throw, the draw and a sprint |
| `viewmodel/pen.mjs [ids\|all]` | how far the gloves go into each gun, in the browser (`HOLD=bolt:0.3` or `pump:0.5`: with that action frozen part way) |
| `viewmodel/bench.mjs [ids] [outdir]` | a gun alone in even light, one sheet from every side, to judge the model (`LOOK`, `WORLD=1` the soldiers' version, `BACK=0.027` slide back, `AT`/`FROM`/`SPAN` a close-up) |
| `viewmodel/calls.mjs [ids\|all]` | what each gun costs to draw: meshes (draw calls) and triangles in the hands, triangles on a soldier. Compare before and after a model change |
| `match/kar98k.mjs` | the Kar98k's one-shot chest kills against every body type, near and far, plain and suppressed |
| `viewmodel/dump.mjs [ids\|all]` | each gun's viewmodel triangles and hands spec, as JSON, for the fit tools |
| `fit/check-hand.mjs out/geo/<id>.json` | the same check as `pen.mjs`, offline and per finger, for iterating on a pose |
| `fit/close-hand.mjs fit/specs/<id>.json` | fits a hand from a spec: slides the palm to contact, closes the fingers, solves the thumb, derives the elbow (see the file's header); with `keep` it solves only the thumb of a hand already in place |
| `fit/anatomy.mjs [poses]` | whether a real hand could make each glove pose: the thumb base's angle and length, the joints' limits, left mirroring right; exits 1 on a failure |
| `fit/apply.py <pose> [<model file> <hand>]` | writes `close-hand.mjs`'s output (on stdin) into `poses.js`, and the hand spec into the model file when the fit printed one |
| `fit/star-pinch.mjs` | the shuriken pose's fit, a worked example of solving a thumb |

`fit/glove.mjs` loads the glove's distance shape from `client/src/weapons/hands.js` itself (into
`fit/.gen/`, git-ignored), so the fit tools always use the game's current glove. If `hands.js` is
reorganised, update the two markers it cuts between.

## Fitting a hand to a gun

A gun's hands are a spec in its model file (`pos`, `palm`, `fingers`, `elbow`) and a pose in
`client/src/weapons/poses.js`, both written by `fit/close-hand.mjs` from a spec in `fit/specs/`. After changing a grip,
handguard, trigger or where a hand sits:

1. `node viewmodel/dump.mjs <id>` with the game served.
2. Adjust the pose (finger curls, thumb) and the spec, and run `node fit/check-hand.mjs out/geo/<id>.json`
   until the palm touches (about 1 mm), each finger is closed to contact, and nothing goes deeper than about 2 mm.
3. Look at it: `viewmodel/shots.mjs <id>` and a `studio.mjs` spec from the sides and the front, and from the
   player's eye (`"eye": 0.55` instead of `from`: the player's own view of the part, closer).
4. Confirm in the browser with `viewmodel/pen.mjs <id>`.

For a new grip, `fit/close-hand.mjs` does step 2 from a spec (the M9's is `fit/specs/m9.json`):
`node fit/close-hand.mjs fit/specs/m9.json > out/fit_m9.txt && python3 fit/apply.py knifeR knife.js right < out/fit_m9.txt`,
then dump again before `check-hand.mjs` (it reads the hands spec from the dump).

To fix only a thumb, a `keep` spec names the hand and where the thumb's pad goes, e.g. `fit/specs/uspL.json`:
`{ "geo": "out/geo/usp.json", "keep": "left", "thumb": { "weapon": [-0.02, -0.02, -0.008], "facing": [1, 0, 0], "surface": true, "along": [0, 0, -1] } }`
(`surface` moves the point onto the gun along `facing`, `along` is the way the tip points). The solver is a
random search: if it misses by more than a few mm, or goes into the gun, try a target a few mm away.
The specs are in `fit/specs/`, named after the pose (`m4L.json`, `uspR.json`, ...; the MP5K's
support hand is a `keep` spec). Besides where
the hand sits (`palm`, `fingers`, `anchor` → `at`) and the thumb, a spec can take:

- `trigger: [x, y, z]`: the index's pad goes on that point (its curls and fan are searched), for a shooting hand;
- `with: "right"`: the other hand, as the dump has it, is solid, so a pistol's support fingers close onto the
  shooting hand's (fit and apply the shooting hand, dump again, then fit the support hand);
- `thumb.maxCurl`: how far each thumb joint may bend (default 1 rad); `thumb.minCurl`: how little;
- `thumb.bend`, `thumb.knuckle`: where the thumb's end joint and its knuckle should be, to shape how it bows;
- `curled: [a, b, c]`: start closing the fingers from these curls, for a grip they must already be round;
- `refit: true` with `keep`: start from that hand's place but fit the palm, fingers and thumb again; `shift` moves it first
  (take `shift` out once applied, or the next run moves it again);
- `thumb: false`: keep the pose's thumb (with `keep` and `trigger`, only the trigger finger is solved);
- `ext`, `dev`, `reach`: the wrist's extension and deviation (degrees; negative deviation is toward the little
  finger) and the forearm's length, which place the elbow.

`close-hand.mjs` takes one to two minutes a hand. If the thumb settles on the wrong side of the gun, give it a
`start` from a similar hand's pose (`deagleR.json` starts from the USP-S's).

Keep elbows derived from the wrist's bend (`ext` and `dev` in the spec), not typed in: about 30° of extension
and 25° of ulnar deviation is as far as a real wrist goes comfortably.

### Reload grips

Dump the gun with `node viewmodel/dump.mjs <id> out/reload-geo`. For the M870 also run
`SHELL=1 node viewmodel/dump.mjs m870 out/reload-geo` to include the shell against the loading port
(for the Kar98k it shows the clip in its guides, and writes `clip.json`).
Use `fit/close-hand.mjs` with the corresponding Load, Action or Cover spec. The pose goes in
`weapons/poses.js` and the hand in `weapons/reload-grips.js`. The optional `clearance` in a handle
spec keeps the fingers outside the receiver over the stroke. Run `node viewmodel/reloads.mjs`
for both reload types with the supported magazine and grip combinations.

### Optional vertical foregrip
Use `FOREGRIP=1 node viewmodel/dump.mjs m4a1,m249 out/foregrip` for the two fitted versions.
Run the fit steps above with `m4GripL` or `m249GripL` and use `grip` as the hand key in
`apply.py`. The standard hold still uses `left`. Set `FOREGRIP=1` for the viewmodel tools
that call `equip` (shots, studio, pen, states and phases), or for `characters/hitboxes.mjs`
to compare a gun with and without its grip. Use `node characters/studio.mjs m4a1Grip,m249Grip`
for both soldiers. `LOOK='{"skin":"desert","sight":"acog","muzzle":"suppressor"}'` puts
any skin and attachments on the gun in the same viewmodel tools.
