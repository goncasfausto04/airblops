# Airblops — project context for Claude

Browser FPS (three.js) on two original maps in Lisbon: "Ponte 25 de Abril" (war on the bridge, with Airbus touches; free-for-all and zombies) and "Aeroporto de Lisboa" (gate 21, round an enterable A350, A321s in airline liveries in the background; free-for-all and zombies), plus a smaller one for arena 1v1 only: a two-level open-plan office on the fifth floor (two players, or one against a bot; rounds, first to 10). The menu asks Singleplayer (bots or solo zombies, no account) or Multiplayer (an account: username + password, open to anyone, then a server browser of named game servers; bots fill empty slots, never in the arena). It is the user's own project, made for fun (not an Airbus or company project), and runs as a normal web page (Vercel and Render).

## Where things are written down
- **This file:** what applies everywhere. Each area has its own `CLAUDE.md`, loaded when you work there: `client/src/` `zombies/`, `weapons/`, `player/`, `audio/`, `app/`, `world/`, `maps/` (and `maps/ponte/`, `maps/aeroporto/`; `maps/escritorio/` has none, its plan is in `layout.js`), `characters/`, `bots/`, `match/`, `net/`; `server/`; `tools/`. Read the area's file before changing it, even when you start from a file elsewhere.
- **`docs/history.md`:** every round (one request each; rounds 1 to 89 so far): what changed, why, and how it was checked. Read the round an area's rules name before reworking it. Rules here say what to do; the story behind them belongs there.
- **`todo.md`:** planned features, split into steps, one per session; the first unticked step is next. Read it before starting one; tick the step when its round is recorded, and drop a section once all its steps are done.
- **`problems.txt`:** known bugs and things nobody has checked. Read it before working on an area it names; add a bug you notice but aren't fixing (what, where, how to see it, the date); delete an entry once it is fixed. Update it in the same piece of work, and tell the user.
- **Skills (`.claude/skills/`):** `record-round` (once the user approves a piece of work: the history entry, the docs, the commits), `verify` (which checks and harnesses a change needs, and running Vite for them), `check-sound` (judging a sound without speakers), `fit-hand` (fitting a glove pose to a gun), `admin-account` (making or removing an admin).
- **Agents (`.claude/agents/`):** `scout` (searches the code and returns a short map) and `test-runner` (runs the harnesses and reports only the results). See "Keeping sessions small".
- **`.claude/settings.json`:** turns off, for this project only, the plugins and claude.ai connectors it doesn't use, and compacts at 200,000 tokens. Supabase stays on for `admin-account`. To check a deploy on Vercel or Render, use the live pages (`/status`) or ask the user.

## Keeping sessions small
Everything read stays in the conversation and is read again at every step, so bring in only what the task needs.
- **Outline before reading:** `node scripts/outline.js <files or folders> [--short]` prints what each file owns and its functions with line ranges. Then read those ranges (`sed -n '120,180p'`), not whole files, unless the file is short or you are reworking most of it.
- **Code graph (graphify):** for "who calls / where is / what imports", ask the graph before grepping: `graphify def NAME`, `graphify callers NAME` (lists the rg hits the graph misses, e.g. imports through `@shared`), `graphify importers FILE`, `graphify path A B`, `graphify query "<question>"` (wide questions; can run to ~5k tokens). The graph is local and code-only (`graphify-out/`, not committed): if it is missing, build it with `graphify extract . --code-only --no-viz` (4 s); after changing code, run `graphify update .`. Never add its hooks or an LLM pass over the docs. `/graphify` loads its large skill: only when the user asks.
- **Never read whole:** `docs/history.md` (over 240 KB; `grep -n "Round 42\." docs/history.md`, then those lines), the generated `geo-data.js` and `skyline-data.js`.
- **Subagents, standing permission from the user:** use `scout` for a question across three or more folders, and `test-runner` for several harnesses or many screenshots, without asking. They cost tokens of their own: for a known file, a grep or one short check, do it yourself. Other agents only when the user asks.
- **Long output** goes to a file in the scratchpad; print the end or the failing lines.
- **One piece of work per session:** after a round is committed, suggest `/clear`.

## Status
- **Live:** client https://airblops.vercel.app (Vercel), server https://airblops-server.onrender.com (Render, free), accounts and records in Supabase. Vercel deploys a push that touches `client/`, `shared/` or `vercel.json`; Render one that touches `server/`, `shared/` or `render.yaml`.
- **Commits:** Claude commits a change only after the user approves it; the user pushes (no GitHub credentials on this machine). The style is in the `record-round` skill. Never commit `tools/out/` or anything with secrets.
- **Not done yet:** optionally set `ALLOWED_ORIGINS` on Render.

## Layout
- `client/src/`: one component per folder (`core`, `world`, `maps`, `weapons`, `player`, `zombies`, `bots`, `match`, `net`, `audio`, `effects`, `characters`, `ui`, `app`, `assets`). Every file starts with a header comment saying what it owns and its API; `client/src/index.js` has the full folder map.
- `server/src/`: HTTP + WebSocket relay, accounts and records (see `server/CLAUDE.md`).
- `shared/protocol.js`: the single source of truth for message types, account paths and rules (`usernameProblem`, `passwordProblem`), `sanitizeGameMessage()`, `PROTOCOL_VERSION` and `SERVER_MAPS`. Both sides import it (the client through `@shared`).
- `shared/progress.js`: the rules of XP, levels, credits and class levels; the server pays by them and the client shows them.
- `shared/skins.js`: the skins, their levels and prices, and the guns that take one.
- `tools/`: browser test harnesses and the glove-fitting tools (own `package.json`, not part of the build; `tools/README.md`).
- `scripts/bake-lisbon.js`, `scripts/bake-airport.js`, `scripts/bake-skyline.js`: regenerate the bridge's and the airport's Lisbon scenery data (shared code in `scripts/lib/`). `docs/`: screenshots and `history.md`.

## Commands (repo root)
`node scripts/outline.js <path>` (what is in a file) · `npm run setup` · `npm run dev` (server on :8787 + Vite on :5173) · `npm run lint` · `npm test` · `npm run check` (lint, server tests, production build) · `npm run build --prefix client`

## Rules for everything
- **three.js is pinned to `0.128.0`** (r128 APIs such as `outputEncoding` and `sRGBEncoding`). Don't upgrade it casually; `weapons/glove-material.js` and `characters/soldier-material.js` patch r128 shader chunks.
- **Colour patch:** `import './core/color.js'` stays the first import in `client/src/index.js` (it makes `THREE.Color.setHex` treat hex colours as sRGB).
- **Conventions:** metres, +Y up, yaw 0 faces −Z.
- **Module communication:** each module exposes one namespace object (`World`, `Player`, `UI`, `Net`, …) and talks to others only through those and `S`. Circular imports exist but are only touched at runtime, never while a module is being evaluated.
- **Lint:** ESLint `no-undef` is the safety net for missing imports; run `npm run lint` after moving code. `.github/**` is ignored.
- **Multiplayer model:** gameplay is client-authoritative (the shooter decides hits). The server validates and relays; the only state it keeps is the records (kills/deaths, zombies runs) and each account's progress. Shared simulations have one host client (bots: `bots/`; the horde: `zombies/`).
- **Protocol changes:** a change to messages, `SERVER_MAPS` or anything both sides must agree on bumps `PROTOCOL_VERSION` in `shared/protocol.js`, and both Render and Vercel must be redeployed (until then joins fail with "Game and server versions differ").
- **Pause on a server doesn't stop the world:** `sharedPause()` keeps `Match.update` running whenever the player is on a server (even alone). Gameplay code that reads keys goes through `Input.held(action)` (nothing while paused) or checks `isLive()`.
- **Keys belong to the player:** never read a key code or write a key's name in gameplay code or on-screen text. Add the action to `core/keybinds.js` and use `Input.held(action)`, `ACTIONS` in `app/controls.js` and `Keybinds.name(action)`.
- **Graphics presets:** anything that costs GPU time (sky effects, particles, post-processing, lights) follows `PRESETS` (`app/renderer.js`) through `World.setGraphics`. LOW has no shadows and no flashlight, so gameplay never depends on either. Add or remove lights only there: a change in the number of lights recompiles every material.
- **No coplanar faces:** two faces in the same plane facing the same way, with different materials or colours, flicker. Keep them at least 2 mm apart or end one inside the other (same material and colour may touch).
- **Canvas text:** never assume a font's width ("Arial Narrow" is often missing): pass `fillText` a max width, as `signTex` does.
- **Fonts:** only `ui/fonts.js` loads the display face (woff2, Latin only, to keep the download small); use `var(--font-display)`, never a web font from a CDN (singleplayer must work offline).
- **Original designs:** don't recreate specific existing games' levels, characters, art or weapons; build original designs (simplified approximations of real things such as airline liveries, never traced logos).
- **Secrets:** never commit `DATABASE_URL` (it holds the Supabase password): not in `render.yaml`, docs, tests or the client. More in `server/CLAUDE.md`.
- **Never call `/health` from the page:** EasyPrivacy (on by default in uBlock Origin) blocks `||onrender.com/health`. The page uses `/status` (`STATUS_PATH`, same JSON); `/health` is only for Render's health check. Check any new endpoint the page calls against EasyList/EasyPrivacy.
- **Deploy config:** Vercel builds from the repo root with `vercel.json`. Its `ignoreCommand` skips a build only when nothing in `client/`, `shared/` or `vercel.json` changed since `VERCEL_GIT_PREVIOUS_SHA`, and must exit only 0 (skip) or 1 (build): `git diff` exits 128 when the shallow clone lacks that commit, hence `|| exit 1` (comparing with `HEAD^` once skipped every push that ended in a docs commit). Render uses no `rootDir`, so `shared/` is importable from the server.

## Testing in a browser
- **Debug handle:** `?debug` exposes `window.airblops = { S, Config, World, Bots, BotSync, Effects, Net, Match, Player, Progress, Zombies, Horde }`. Use it for live state: a harness that imports game modules (`await import('/src/zombies/horde.js')`) may get a separate instance; import only pure data such as `zombies/rules.js`.
- **Server override (dev builds only):** `?server=<url>` overrides `VITE_SERVER_URL`; `?server=` (empty) forces offline mode (singleplayer only). To test a production build, build with `VITE_SERVER_URL=http://localhost:8787` and serve with `vite preview` (`--bypass-lock` if another preview runs).
- **Ports:** for the user to try a change, start Vite yourself, without being asked, in the background: `cd client && npx vite --host 127.0.0.1 --port 5180 --strictPort`, and give `http://127.0.0.1:5180/` (`localhost` may not open for them: Vite can listen on IPv6 only). Harnesses use their own Vite on 5181 (the `verify` skill), so they never clash. Stop the review server once the user is done.
- **Harnesses:** `tools/` drives the system Firefox headless with `puppeteer-core` (`npm install --prefix tools`); see `tools/CLAUDE.md` and `tools/README.md`, and the `verify` skill for which ones a change needs.
