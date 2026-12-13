# Airport Buildings and Props (steps 3 and 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Terminal 1, the hangars and the tower look like real airport buildings, and the vehicles and equipment on the apron look like the machines they are.

**Architecture:** Looks change, the fight doesn't: every collider in the play area stays as it is, and a new tool proves it. Buildings move out of `apron.js` and `scenery.js` into files of their own; vehicles share one kit of parts (wheels, lamps, glass, painted metal).

**Tech Stack:** three.js 0.128.0, the map builders in `client/src/world/`, the Firefox harnesses in `tools/`.

**Spec:** `docs/superpowers/specs/2026-12-12-airport-site-design.md` (steps 3 and 4). Steps 1 and 2: `2026-12-12-airport-site-steps-1-2.md`.

## Global Constraints
- `BOUNDS`, cover, spawns, bot routes, zombies' places and the A350 don't change. Step 4 keeps every collider and every prop's place and size.
- No new lights; scenery outside the play area is `cast: false`; texture sides are powers of two; no coplanar faces (2 mm apart at least).
- Original designs: simplified from photographs, no traced logos, no real airline's or maker's name besides those already there.
- Triangles per frame at most 757,000 (the old map's 689,000 + 10%; now about 620,000); render time at most 0.5 ms over the old map's.
- `npm run build:single --prefix client` works; no protocol change.
- Nothing is committed until the user has seen the step and said yes. Step 3 first, then step 4.

## Review Focus
- A player standing against the terminal, a hangar door or a vehicle: no gap to see through, nothing to walk into that looks like air.
- New glass and lamps at night and on LOW (no shadows, no flashlight): readable, not glowing white.
- The results screen's camera orbit (`ORBIT`, 24 m up) and the menu's zombies camera: nothing new blocks them.
- Doors and stairs at the A350: a rebuilt stairs or catering truck still meets the sill without a step or a gap.
- The bridge map, which shares `car`, `armyTruck`, `rampTruck` (`ponte/vehicles.js`) and `props.vehicle`: still clean after they change.

---

## Step 3: buildings

### Task 1: Prove that colliders don't change
**Files:** create `tools/world/colliders.mjs`; modify `tools/README.md`.
**Interfaces:** `node world/colliders.mjs <map> save <file>` writes `World.colliders` as sorted lines (centre, size, turn, rounded to 1 mm; surface and flags); `... compare <file>` prints added and removed lines and exits 1 if there are any.
- [ ] Save both maps, compare straight away. Expected: 0 added, 0 removed
- [ ] Move one crate by 5 cm, compare. Expected: 1 added, 1 removed, exit 1; put it back
- [ ] Keep the baselines (commit 490edc6) in the scratch folder for every later task

### Task 2: Terminal 1
**Files:** create `client/src/maps/aeroporto/terminal.js`; modify `apron.js` (facade out), `scenery.js` (wings and stand bridges out), `index.js`, `site.js` (the pier and the land side), `site.test.mjs`.
**Interfaces:** `terminal(B, M)`; `TERMINAL` moves there with the same values (`z: -33.7, h: 14`).
- [ ] Look at photographs of the real building first (the apron face and the land side); note what is used in the file's header
- [ ] Site test first: the pier (x 216 to 330, its front stepping back from z −34 to −60) and the departures building (behind, z −75 to −112) overlap no paving and stay inside `FIELDS`. Expected: fails, then passes
- [ ] Apron face: recessed baggage-hall doors, columns, pipes and wall lamps below; the lounge's glass with depth (mullions, a ceiling line, seats and screens painted behind it); a projecting roof edge. The whole length uses it, not only gate 21's part
- [ ] Roof: skylights, air plant, stairheads. Land side: departures building, canopy, road ramp, car parks
- [ ] Stand bridges like the playable one: rotunda, two telescoping sections, wheeled column, cab at the aircraft's door; numbers on the stands (22 to 25)
- [ ] `colliders.mjs compare`: 0 and 0; `slice.mjs`: 0/0/0

### Task 3: Hangars, workshops, Terminal 2
**Files:** create `client/src/maps/aeroporto/sheds.js`; modify `hangar.js` (looks only), `scenery.js`.
**Interfaces:** `shed(B, M, { x0, x1, z0, z1, h, doors })` for every entry of `BUILDINGS` but `t2`, and for the long shed behind the playable bay; `terminal2(B, M, box)`.
- [ ] Playable hangar: door leaves with ribs, windows and wicket doors; lattice trusses instead of plain beams; wall ribs, pipes, switchboards and a painted floor with bay lines
- [ ] Sheds: clad walls on a concrete plinth, sliding doors in leaves with a window band, gutters, roof vents
- [ ] Terminal 2: low clad building with a canopy, gate doors and bus lanes
- [ ] `colliders.mjs compare`: 0 and 0; `routes.mjs`: no fails

### Task 4: Control tower
**Files:** create `client/src/maps/aeroporto/tower.js`; modify `scenery.js`.
**Interfaces:** `tower(B, M)` at `TOWER`, still 33 m to the cab's roof.
- [ ] From photographs: a slim shaft on a low base building, the cab with outward-leaning glass, gallery rail, antennas and a red lamp (emissive)
- [ ] Readable from (−30, 1.7, 30) and from the cabin's door 4

### Task 5: Check and show step 3
- [ ] `views.mjs specs/aeroporto.json` by day, night and LOW, and the menu's and results screen's cameras; look at every picture
- [ ] Profile against the budget (five alternating runs); `botmatch.mjs` on the airport, FFA and ZM; `routes.mjs`; `slice.mjs`; site tests; `npm run check`; `build:single`
- [ ] **Show the user before/after pictures and the link. Wait for their yes, then record the round and commit**

## Step 4: vehicles and equipment, worst first

### Task 6: The kit
**Files:** create `client/src/maps/aeroporto/vehicle-kit.js`.
**Interfaces:** functions on a frame `f` (`B.frame`): `wheel(f, M, x, z, r, w)` (tyre with a shoulder, rim, hub), `arch`, `lamps`, `beacon`, `cabGlass`, `mirror`, `grille`, `plate`; `bodyPaint()`, a smooth painted-metal material (the shared `M.paint` looks like concrete on big white panels).
- [ ] One test view with every part, by day and night. A wheel is at most 350 triangles, a whole vehicle at most 5,000

### Task 7: The five worst
**Files:** modify `gse.js`.
- [ ] Pushback tug, fire tender, hydrant truck, ground power unit, cargo loader: own silhouettes from photographs inside the same collider boxes
- [ ] After each: before/after picture, `colliders.mjs compare` (0 and 0), `slice.mjs` (0/0/0: the new shape still fills its collider)

### Task 8: The rest of the ground equipment
**Files:** create `client/src/maps/aeroporto/trucks.js` (the stairs and catering trucks, out of `gse.js`); modify `gse.js`, `military.js` (the water truck).
- [ ] Baggage tractor, carts, containers on dollies, apron bus, water truck, stairs truck, catering truck
- [ ] Stairs and catering trucks: walk `CABIN` both ways (`routes.mjs`), and `escape.mjs` finds no way out of the cabin
- [ ] Checks as in Task 7

### Task 9: Cars, army and the belt loader (shared with the bridge)
**Files:** modify `ponte/vehicles.js`, `world/props.js`, `military.js`.
- [ ] The kit moves to `world/vehicle-kit.js`, since both maps use it now
- [ ] Cars, army trucks, belt loader; helicopter (rotor head, landing gear, cabin frames), containers (corner posts, door bars), tents, luggage
- [ ] `colliders.mjs compare`, `slice.mjs` and `botmatch.mjs` on **both** maps; look at the bridge's vehicles and the menu's pictures

### Task 10: Check and show step 4
- [ ] As Task 5, with the bridge's profile and views too
- [ ] **Show the user before/after pictures and the link. Wait for their yes, then record the round and commit**
- [ ] Review the whole branch; list every `Ruling:` in the ledger for the user; ask how to bring the branch into `main`
