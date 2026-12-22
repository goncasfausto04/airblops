# Tools — rules for this area

Test harnesses and the glove-fitting tools, driving the system Firefox headless with `puppeteer-core` (`npm install --prefix tools`). What each one checks and how to run it is in `tools/README.md`; which ones a change needs is in the `verify` skill. Output goes to `tools/out/` (never committed).

- **New harnesses go here** (not in a scratchpad, which is cleared between sessions), each with a header comment saying what it checks and how to run it, and a line in `tools/README.md`. Exit 1 on a failure, and report page errors.
- **`lib/game.mjs`:** `openGame({ mode, map, players, quality, start, server })` opens the game with `?debug` (offline unless `server` is given) and starts a match; `AIRBLOPS_URL` points it at a Vite dev server (default `http://localhost:5173`). `outDir(name, arg)` gives the output folder (create it before writing screenshots).
- **Use the debug handle for live state** (`window.airblops`): a harness that imports game modules may get a separate instance. Import only pure data such as `zombies/rules.js`.
- **Don't edit client files while a harness runs:** Vite reloads the page and the run fails with a detached frame.
- **Background tabs are throttled** in headless Firefox, so co-op tests need separate browsers, not two tabs.
- **Accounts:** browser tests fill `#acc-username`, `#acc-password` and `#acc-confirm` (sign-up) and click `#login-submit`, against a local server with `ACCOUNTS_FILE` set to a scratch file. `match/admin.mjs` logs in for real with `SERVER`, `ADMIN` and `PLAYER`, or stubs `Net.admin`.
- **Harness gotchas:** the game ignores Escape within 450 ms of losing pointer lock (wait before pausing again); god mode on right after `openGame`, or a bot may kill the player first; only the first 32 zombies get hit spheres, so take spawned extras off `Horde.list`; a zombie crowding the player inside a harness's minimum distance can leave it with no target (rerun before blaming the game).
- **Elevated cover** needs landing and shot checks in addition to `world/slice.mjs`, which only compares movement at body height. See the airport tent cases in `world/routes.mjs`.
- **Reloads** use `viewmodel/reloads.mjs` for moving contacts, ammo and return to the fitted hold. Inspect clearance separately in `viewmodel/phases.mjs`. Use `reload!:<id>` for an empty reload and `FOREGRIP=1` for optional grips. `LOOK='{"skin":"desert","sight":"acog"}'` sets a whole look (round 100).
- **Sounds:** `audio/render.mjs` renders sounds offline (OfflineAudioContext) to WAVs and spectrograms; the `check-sound` skill says how to judge one.
- Run `world/light.mjs` after changing first-person lighting or office glazing. Keep its two camera positions in shade and direct window light respectively.
