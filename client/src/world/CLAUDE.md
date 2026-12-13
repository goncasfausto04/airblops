# World — rules for this area

Files: `index.js` (the `World` facade and the map slots), `batching.js` (static batches, `addMesh` for loose meshes such as terrain), `builders.js` (walls, stairs, boxes with colliders), `materials.js`, `textures.js` (`signTex`), `environment.js` (sky, lights, fog), `glass.js` (breakable panes), `props.js`, `vehicle-kit.js` (parts for both maps' vehicles, looks only), `aircraft.js` (fuselage and airfoil lofts, `loftPatch`, lathes), `physics.js` (`resolveMovement`, raycasts, `lineClear`), `navigation.js` (nav grid, flow fields, routes), `ash.js`. The maps themselves are in `maps/` (see `maps/CLAUDE.md`).

- **Glass panes are not batched:** they live in `glass.js` as one mesh whose triangles collapse when a pane breaks. A wall opening with glass goes through `addPane` (`builders.js` does this for `glass` wall pieces). Glass colliders have `shot: false`, so bullets pass and break them. The panes merge non-indexed (`mergeGeometries(items, false, false)`), since each pane owns a fixed run of 36 vertices.
- **Stairs colliders are slabs:** keep `stairs()` steps as riser-deep slabs and the side guards per step. Columns from the ground make an invisible wall under the stairs (the round-9 bug).
- **Step-ups need headroom:** `resolveMovement` snaps up onto a higher floor only when the body fits above it, and colliders under 5 cm thick (`thin`) are never floors. Without that, the push-out can eject a player through walls.
- **Ceilings stop a jump, they don't push:** a box the head rose into this frame is skipped by `resolveMovement`'s sideways push and left to the vertical clamp. Without that, jumping indoors shoved players through walls (round 50).
- **`lineClear`** is what melee and zombie swipes use to stay on their side of a wall (see `player/` and `zombies/`).
- **Lofts:** the rules for openings cut in a loft and patched with `loftPatch` are in `maps/aeroporto/CLAUDE.md` (the A350 is their user).
- **Maps are slots:** everything a map builds lives in its slot; game code reads the active map through `World`. Switch maps only with `World.useMap` (never mid-match outside `Match.start`/`leave`).
