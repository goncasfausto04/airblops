# Airport Site, Steps 1 and 2: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (the user didn't ask for subagents). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the airport map's visible bugs, then lay the airfield and the city out like the real Lisbon airport.

**Architecture:** Step 1 repairs what is there and adds a scan harness that compares what you see with what blocks you. Step 2 puts every site position in one module (`site.js`) that the scenery and the moving A321s read, and bakes the real city into a data file as the bridge map does.

**Tech Stack:** three.js 0.128.0, Node bake script (Overpass, OpenTopoData), puppeteer-core harnesses.

**Spec:** `docs/superpowers/specs/2026-12-12-airport-site-design.md`

## Global Constraints
- `BOUNDS`, cover, spawns, routes, zombies' places and the A350 don't change.
- three.js stays 0.128.0; no new lights; scenery `cast: false`; `npm run build:single --prefix client` works; no protocol change.
- No coplanar faces (2 mm apart at least). Textures stored at powers of two.
- Budget, against a profile taken before Task 1 (`node match/profile.mjs aeroporto 20 8 HIGH`): render time up by 0.5 ms at most, triangles by 10% at most; baked data 60 kB at most.
- **Stop after Task 3 and after Task 6 and show the user. Commit only what they approved, by path; never push.**
- Check `git status` and the running sessions before each task: other sessions share this folder.

## Review Focus
- Grass or asphalt flickering from the cabin's height or while moving, not only in a still from the ground: Task 1 takes pairs of shots 5 cm apart.
- A barrier or ground recolour that reads well by day but vanishes at night or on LOW: Tasks 1 and 6 shoot both.
- A prop fix that blocks a bot route or a zombies path: Task 3 runs `routes.mjs` and a zombies match.
- The taxiing A321 or the take-off crossing a building, the tower or another aircraft: Task 4's test checks their paths against every site box.
- City blocks standing on the runway, a taxiway or the river: Task 5's bake check fails on any.

---

## Step 1: bugs

### Task 1: Ground, glare and barriers
**Files:** modify `client/src/maps/aeroporto/apron.js`, `scenery.js`; create `tools/world/specs/aeroporto.json` (the 16 views of 2026-12-12, plus night).
**Interfaces:** produces `grassAround(B, M, rects)` in `apron.js`, `rects` = `[x0, x1, z0, z1][]` in metres: the 7,000 m lawn as pieces that leave the paved rectangles out.
- [ ] Save "before" shots of all views and the profile's numbers
- [ ] Confirm the cause of the grass showing through: move the lawn down 1 m in a scratch copy and shoot `01_aerial_sw` and `04_high_wide`; concrete and runway must show whole. If they don't, find the cause before going on
- [ ] Replace the lawn plane with `grassAround`, leaving out the apron, runway, taxiway and links (no grass under paving)
- [ ] Darken the slab so a sunlit patch stays below 235 of 255 in `06_apron_east` with its joints visible (measure the pixels)
- [ ] Barriers: one concrete colour, varied only in lightness (±6%), instead of `0xc9b48a` / `0xd2cfc6`
- [ ] Shoot again, day, night and LOW, with pairs 5 cm apart at eye heights 1.7 m, 5.7 m and 60 m: no patch may swap between grass and paving

### Task 2: A scan for what you see against what blocks you
**Files:** create `tools/world/slice.mjs`; modify `tools/README.md`.
**Interfaces:** `node world/slice.mjs [map]` prints `walkThrough`, `invisible` and `floating` lists (`{ x, z, y, size }`), and exits 1 if any is not empty. An `ALLOW` list in the file names intended cases, each with its reason.
- [ ] Cut the opaque static meshes and the move colliders at 0.9 m and 1.5 m on a 0.1 m grid inside `World` bounds; report patches over 0.3 m across in one but not the other
- [ ] Floating: prop colliders below 3 m whose underside has no mesh or collider within 5 cm beneath it
- [ ] Prove it: in the page, add a box mesh without a collider and a collider without a mesh; the scan must report both, then run on the real map

### Task 3: Fix what the scan and a close look find
**Files:** those the findings name, in `client/src/maps/aeroporto/` (`gse.js`, `military.js`, `hangar.js`, `jetbridge.js`); not `a350.js` or the cabin.
- [ ] Shoot every prop within 4 m from two sides; list each defect (hovering, sunk, cut into a neighbour, flickering) with its position
- [ ] Fix each; looks only where a collider is already right
- [ ] `slice.mjs aeroporto` exits 0; `routes.mjs aeroporto` passes; `botmatch.mjs aeroporto` in FFA and `MODE=ZM` without page errors; `npm run check`; `build:single`
- [ ] **Show the user before and after pictures, the defect list and a 127.0.0.1 link. Wait for their yes, then record the round and commit**

---

## Step 2: location

### Task 4: The airfield in its real layout
**Files:** create `client/src/maps/aeroporto/site.js`, `tools/world/site.test.mjs`; modify `scenery.js`, `a321.js` (placement and motion only).
**Interfaces:** `site.js` is pure data, no imports. It exports `SCALE` 0.43; `RUNWAY` `{ z: 331, x0: -2110, x1: 1009, w: 45 }`; `TAXIWAY` `{ z: 253, x0: -565, x1: 468, w: 23 }`; `LINKS` and `APRONS` (`[x0, x1, z0, z1][]`); `BUILDINGS` (`{ id, x0, x1, z0, z1, h }[]`: `t2`, `hangar5`, `hangarNorth`, `tapMaintenance`, at the spec's game positions); `TOWER` `{ x: -375, z: 191, h: 33 }`; `paved()`, every paved rectangle, for `grassAround`. `RUNWAY_Z` and `TAXIWAY_Z` leave `a321.js`.
- [ ] Write the failing test (`node --test`): every `BUILDINGS` box and the tower is clear of the runway strip (±75 m), the taxiway (±25 m), `BOUNDS` and each other; the A321s' taxi path and take-off roll touch no building; the apron, links, taxiway and runway join without a gap
- [ ] Write `site.js` until it passes
- [ ] Draw it: aprons joined to the taxiway, centre lines, hold lines at the runway, edge lights; buildings as today's plain style (step 3 improves them)
- [ ] Move the taxiing and departing A321s onto it, and the parked Iberia onto a remote apron; the taxiing one must enter and leave out of sight
- [ ] Shoot the views: from the south barrier a taxiing A321 must still be easy to recognise. If not, tell the user rather than change the scale quietly

### Task 5: Bake the real surroundings
**Files:** create `scripts/bake-airport.js`, `client/src/maps/aeroporto/geo-data.js` (generated); move what both scripts need from `scripts/bake-lisbon.js` to `scripts/lib/geo-fetch.js`.
**Interfaces:** `geo-data.js` exports `GEO` with a polar or square grid of cells: land class (the bridge map's `CLS` numbers), building density, storeys and height above the airfield; plus the Tagus outline and the main roads (Segunda Circular among them), all in game metres with the spec's projection.
- [ ] Check the projection first: the runway ends, Terminal 2 and the tower land within 5 m of the spec's table, and bearings are kept to 0.5°
- [ ] Fetch to a cache folder outside the repo, with retries (Overpass was overloaded on the first try on 2026-12-12); send no personal details
- [ ] The bake fails if a built cell lies on paving, in `BOUNDS` or in the river, or if the file is over 60 kB
- [ ] Running `bake-lisbon.js` again gives the bridge's data file byte for byte

### Task 6: Lisbon round the airport
**Files:** create `client/src/maps/aeroporto/city.js`; modify `scenery.js` (drop `town`), `index.js` (`CREDIT`, the bridge's text), `README.md` (the airport's scenery too), `maps/aeroporto/CLAUDE.md`.
**Interfaces:** `airportCity(B)`, using `townMaterials`, `houseRoof` and `storeyHeight` from `ponte/city.js`.
- [ ] Ground from the baked heights, the river surface, the main roads, trees in parks
- [ ] Buildings per cell at the real density and height, in rows along streets, no loose houses on grass; districts start at the airport's fence
- [ ] Shoot all views, day, night and LOW, and the menu's and results screen's cameras
- [ ] Profile against the budget; `botmatch.mjs` both maps; `routes.mjs`; `slice.mjs`; `npm run check`; `build:single`
- [ ] **Show the user pictures and a link. Wait for their yes, then record the round and commit. Then write the plan for steps 3 and 4**
