# Airblops — shared project guide for Claude and Codex

Browser FPS (three.js) on three original maps in Lisbon: "Ponte 25 de Abril" (war on the bridge, with Airbus touches; free-for-all and zombies), "Aeroporto de Lisboa" (gate 21, round an enterable A350, A321s in airline liveries in the background; free-for-all and zombies) and "Estação do Oriente" (three platforms under the steel trees; free-for-all and zombies), plus a smaller one for arena 1v1 only: a two-level open-plan office on the fifth floor (two players, or one against a bot; rounds, first to 10). The menu asks Singleplayer (bots or solo zombies, no account) or Multiplayer (an account: username + password, open to anyone, then a server browser of named game servers; bots fill empty slots, never in the arena). It is the user's own project, made for fun (not an Airbus or company project), and runs as a normal web page (Vercel and Render).

## Working together
- Keep one shared copy of each project rule and memory for Claude and Codex. If separate copies are necessary, update both in the same change. Otherwise merge any unique content into the shared copy before retiring the duplicate and restoring any missing symlink.
- `AGENTS.md` is a relative symlink to `CLAUDE.md` here and in each area. Read each guide once. Edit and stage the real `CLAUDE.md` so both tools keep the same rules. Pair new area guides the same way.
- Both tools use Claude's existing Airblops project memory. From the repo root, locate it with `memory="$HOME/.claude/projects/$(git rev-parse --show-toplevel | tr '/' '-')/memory"`. At the start of a session, read `$memory/MEMORY.md` if present and not already loaded, then open only relevant notes. Keep durable user preferences there, with a short index entry. Keep private notes outside Git. If that directory is absent, use this guide.
- When working in parallel, check `git status --short` before editing. Preserve the other session's work. Re-read shared files just before updating them, including the memory index and the latest round number. Merge only your changes and stage only approved work. Use separate ports and output files for simultaneous reviews or tests. Stop only servers you started.
- Explore the relevant code, share a short plan, implement, verify and show the result. Wait for the user's approval before committing anything, including plans and branch work. Then use `record-round` for the history and commits. The user pushes.
- For visual changes, give the review link and one compact picture sheet. Try one or two examples first when a design spans many items. If the intended look is unclear, ask for a reference image.
- This is a solo project for the user and friends. Use “me” and “friends” in their voice. Older references to a Google app and `build:single` are historical. Target Vercel and Render and preserve offline singleplayer.

## Where things are written down
- **This file:** what applies everywhere. Each area has its own `CLAUDE.md`, loaded when you work there: `client/src/` `zombies/`, `weapons/`, `player/`, `audio/`, `app/`, `world/`, `maps/` (and `maps/ponte/`, `maps/aeroporto/`; `maps/escritorio/` and `maps/oriente/` have none, their plans are in `layout.js`), `characters/`, `bots/`, `match/`, `net/`; `server/`; `tools/`. Read the area's file before changing it, even when you start from a file elsewhere.
- **`docs/history.md`:** every round (one request each; rounds 1 to 145 so far): what changed, why, and how it was checked. Read the round an area's rules name before reworking it. Rules here say what to do; the story behind them belongs there.
- **`todo.md`:** planned features, split into steps, one per session; the first unticked step is next. Read it before starting one; tick the step when its round is recorded, and drop a section once all its steps are done.
- **`problems.txt`:** known bugs and things nobody has checked. Read it before working on an area it names; add a bug you notice but aren't fixing (what, where, how to see it, the date); delete an entry once it is fixed. Update it in the same piece of work, and tell the user.
- **Skills** (Claude in `.claude/skills/`, Codex in `.agents/skills/`) — `record-round` (once the user approves a piece of work: the history entry, the docs, the commits), `verify` (which checks and harnesses a change needs, and running Vite for them), `check-sound` (judging a sound without speakers), `fit-hand` (fitting a glove pose to a gun), `admin-account` (making or removing an admin), `discord-reports` (reading what friends send with `/bug` and `/pedido`).
- **Agents** (Claude in `.claude/agents/`, Codex in `.codex/agents/`) — `scout` (searches the code and returns a short map) and `test-runner` (runs the harnesses and reports only the results). See "Keeping sessions small".
- **`.claude/settings.json`:** turns off, for this project only, the plugins and claude.ai connectors it doesn't use, and compacts at 200,000 tokens. Supabase stays on for `admin-account` and `discord-reports`. To check a deploy on Vercel or Render, use the live pages (`/status`) or ask the user.

## Keeping sessions small
Reuse current findings. Use `verify` to choose checks for affected behaviour. Avoid rerunning unchanged checks or repeating the project survey. Keep unrelated integrations off.
- **Outline before reading:** `node scripts/outline.js <files or folders> [--short]` prints what each file owns and its functions with line ranges. Then read those ranges (`sed -n '120,180p'`), not whole files, unless the file is short or you are reworking most of it.
- **Code graph (graphify):** for "who calls / where is / what imports", ask the graph before grepping: `graphify def NAME`, `graphify callers NAME` (lists the rg hits the graph misses, e.g. imports through `@shared`), `graphify importers FILE`, `graphify path A B`, `graphify query "<question>"` (wide questions; can run to ~5k tokens). The graph is local and code-only (`graphify-out/`, not committed): build or refresh it only right before a lookup: `graphify extract . --code-only --no-viz` if it is missing (4 s), `graphify update .` if code changed since it was built; never rebuild it just because you edited code. Never add its hooks or an LLM pass over the docs. `/graphify` loads its large skill: only when the user asks.
- **Never read whole:** `docs/history.md` (over 240 KB; `grep -n "Round 42\." docs/history.md`, then those lines), the generated `geo-data.js`, `skyline-data.js` and `city-data.js`.
- **Subagents, standing permission from the user:** use `scout` for a question across three or more folders, and `test-runner` for several harnesses or many screenshots, without asking. They cost tokens of their own: for a known file, a grep or one short check, do it yourself. Other agents only when the user asks.
- **Long output** goes to a file in the scratchpad; print the end or the failing lines.
- **One piece of work per session:** after a round is committed, suggest `/clear`.

## Status
- **Live:** client https://airblops.vercel.app (Vercel), server https://airblops-server.onrender.com (Render, free), accounts and records in Supabase. Vercel deploys a push that touches `client/`, `shared/` or `vercel.json`; Render one that touches `server/`, `shared/` or `render.yaml`.
- **Commits:** Never commit `tools/out/` or anything with secrets.
- **Not done yet:** optionally set `ALLOWED_ORIGINS` on Render.

## Layout
- `client/src/`: one component per folder (`core`, `world`, `maps`, `weapons`, `player`, `zombies`, `bots`, `match`, `net`, `audio`, `effects`, `characters`, `ui`, `app`, `assets`). Every file starts with a header comment saying what it owns and its API; `client/src/index.js` has the full folder map.
- `app/main.js` drives `match/match.js` and rendering. Match dispatches free-for-all, zombies and arena. Keep changes to shared state (`core/state.js`) and player updates scoped to the modes they affect.
- Map colliders feed movement and navigation. Bots and zombies share movement physics but use different pathfinding. Check elevated routes separately when changing geometry.
- `server/src/`: HTTP + WebSocket relay, accounts and records (see `server/CLAUDE.md`).
- `shared/protocol.js`: the single source of truth for message types, account paths and rules (`usernameProblem`, `passwordProblem`), `sanitizeGameMessage()`, `PROTOCOL_VERSION` and which maps each mode has (`SERVER_MAPS`, `ZOMBIES_MAPS`, `mapsFor`, `mapIn`). Both sides import it (the client through `@shared`).
- `shared/zombies.js`: horde sizes, health, spawn gaps and breaks; the game plays by them and the server checks runs with them (the rest of the rules are in `client/src/zombies/rules.js`).
- `shared/progress.js`: the rules of XP, levels, credits and class levels; the server pays by them and the client shows them.
- `shared/attachments.js` defines compatibility and stat effects. For a gun change, trace the affected parts through config, loadouts, first- and third-person models, poses and sound.
- `shared/skins.js`: the skins, their levels and prices, and the guns that take one.
- `tools/`: browser test harnesses and the glove-fitting tools (own `package.json`, not part of the build; `tools/README.md`).
- `supabase/functions/discord/`: the `/bug` and `/pedido` commands, an Edge Function deployed by hand (a push doesn't; see the `discord-reports` skill). `scripts/post-patch-notes.js` posts the patch notes. Both post as the bot Blopino.
- `scripts/bake-lisbon.js`, `scripts/bake-airport.js`, `scripts/bake-skyline.js`, `scripts/bake-oriente.js`: regenerate the maps' Lisbon scenery data (shared code in `scripts/lib/`). `docs/`: screenshots and `history.md`.

## Commands (repo root)
`node scripts/outline.js <path>` (what is in a file) · `npm run setup` · `npm run dev` (server on :8787 + Vite on :5173) · `npm run lint` · `npm test` · `npm run check` (lint, server tests, production build) · `npm run build --prefix client`

## Rules for everything
- **three.js is pinned to `0.128.0`** (r128 APIs such as `outputEncoding` and `sRGBEncoding`). Don't upgrade it casually; `weapons/glove-material.js` and `characters/soldier-material.js` patch r128 shader chunks.
- **Colour patch:** `import './core/color.js'` stays the first import in `client/src/index.js` (it makes `THREE.Color.setHex` treat hex colours as sRGB).
- **Conventions:** metres, +Y up, yaw 0 faces −Z.
- **Module communication:** each module exposes one namespace object (`World`, `Player`, `UI`, `Net`, …) and talks to others only through those and `S`. Circular imports exist but are only touched at runtime, never while a module is being evaluated.
- **Lint:** ESLint `no-undef` is the safety net for missing imports; run `npm run lint` after moving code. `.github/**` is ignored.
- **Multiplayer model:** gameplay is client-authoritative (the shooter decides hits). The server validates and relays, and drops hits, kills and zombies runs that no honest player could have made (`server/src/referee.js`; its weapon limits follow `client/src/core/config.js`). It stores only the records (kills/deaths, zombies runs) and each account's progress. Shared simulations have one host client (bots: `bots/`; the horde: `zombies/`).
- **Protocol changes:** a change to messages, `SERVER_MAPS` or anything both sides must agree on bumps `PROTOCOL_VERSION` in `shared/protocol.js`, and both Render and Vercel must be redeployed (until then joins fail with "Game and server versions differ").
- **Pause on a server doesn't stop the world:** `sharedPause()` keeps `Match.update` running whenever the player is on a server (even alone). Gameplay code that reads keys goes through `Input.held(action)` (nothing while paused) or checks `isLive()`.
- **Keys belong to the player:** never read a key code or write a key's name in gameplay code or on-screen text. Add the action to `core/keybinds.js` and use `Input.held(action)`, `ACTIONS` in `app/controls.js` and `Keybinds.name(action)`.
- **Graphics presets:** anything that costs GPU time (sky effects, particles, post-processing, lights) follows `PRESETS` (`app/renderer.js`) through `World.setGraphics`. On LOW people cast no shadow and there is no flashlight, so gameplay never depends on either. Add or remove lights only there: a change in the number of lights recompiles every material.
- **No coplanar faces:** two faces in the same plane facing the same way, with different materials or colours, flicker. Keep them at least 2 mm apart or end one inside the other (same material and colour may touch).
- **Canvas text:** never assume a font's width ("Arial Narrow" is often missing): pass `fillText` a max width, as `signTex` does.
- **Fonts:** only `ui/fonts.js` loads the display face (woff2, Latin only, to keep the download small); use `var(--font-display)`, never a web font from a CDN (singleplayer must work offline).
- **Original designs:** don't recreate specific existing games' levels, characters, art or weapons; build original designs (simplified approximations of real things such as airline liveries, never traced logos).
- **Secrets:** never commit `DATABASE_URL` (it holds the Supabase password): not in `render.yaml`, docs, tests or the client. More in `server/CLAUDE.md`.
- **Never call `/health` from the page:** EasyPrivacy (on by default in uBlock Origin) blocks `||onrender.com/health`. The page uses `/status` (`STATUS_PATH`, same JSON); `/health` is only for Render's health check. Check any new endpoint the page calls against EasyList/EasyPrivacy.
- **Deploy config:** Vercel builds from the repo root with `vercel.json`. Its `ignoreCommand` skips a build only when nothing in `client/`, `shared/` or `vercel.json` changed since `VERCEL_GIT_PREVIOUS_SHA`, and must exit only 0 (skip) or 1 (build): `git diff` exits 128 when the shallow clone lacks that commit, hence `|| exit 1` (comparing with `HEAD^` once skipped every push that ended in a docs commit). Render uses no `rootDir`, so `shared/` is importable from the server.

## Testing in a browser
- **Debug handle:** `?debug` exposes `window.airblops = { S, Config, World, Bots, BotSync, Effects, Net, Match, Player, Progress, Zombies, Horde, Sfx, Announcer }`. Use it for live state: a harness that imports game modules (`await import('/src/zombies/horde.js')`) may get a separate instance; import only pure data such as `zombies/rules.js`.
- **Server override (dev builds only):** `?server=<url>` overrides `VITE_SERVER_URL`; `?server=` (empty) forces offline mode (singleplayer only). To test a production build, build with `VITE_SERVER_URL=http://localhost:8787` and serve with `vite preview` (`--bypass-lock` if another preview runs).
- **Ports:** for the user to try a change, start Vite yourself, without being asked, in the background: `cd client && npx vite --host 127.0.0.1 --port 5180 --strictPort`, and give `http://127.0.0.1:5180/` (`localhost` may not open for them: Vite can listen on IPv6 only). Vite refuses a second dev server for the same project, so while the review server runs, harnesses use it (`AIRBLOPS_URL=http://127.0.0.1:5180`); with none running they start their own on 5181 (the `verify` skill). Stop the review server once the user is done.
- **Harnesses:** `tools/` drives the system Firefox headless with `puppeteer-core` (`npm install --prefix tools`); see `tools/CLAUDE.md` and `tools/README.md`, and the `verify` skill for which ones a change needs.
