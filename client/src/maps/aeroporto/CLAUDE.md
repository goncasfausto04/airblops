# Aeroporto de Lisboa — rules for this map

Files: `layout.js` (plan and numbers), `hull.js` (the A350's stations, angles and holes), `a350.js` (its skin, colliders, outside and `turbofan`), `cabin.js`, `cockpit.js`, `jetbridge.js`, `apron.js` (ground, markings, terminal facade, edges, floodlights), `gse.js` (ground equipment, trucks, sandbags), `hangar.js`, `a321.js` (A321neos in five liveries, parked and moving), `military.js` (helicopter, checkpoint, tents, containers, light towers, luggage), `scenery.js` (terminal wings, taxiway and runway, tower, city), `gameplay.js`, `index.js` (`MapAeroporto`). History: rounds 17–20 and 27 (the map), 39 (the flight deck patch).

## The A350
- Keep the door holes (`OPEN_DOORS`), the hull's open-door side walls (header only), the slide's 16 steps, and the stairs-truck and catering platforms overlapping the hull a little (no gap at the sill).
- The aisles (|z| 0.69..1.55 free in every class, `AC.aisle` 1.1) and the door cross-aisles are the bots' routes: a change in the cabin or at a door needs both routes walked again (`JETBRIDGE`, `CABIN`).
- Every hole (door, window, the flight deck windows' patch) lives in `hull.js` `HOLES`, with its edges on stations and angles (the flight deck's rounded windows are `COCKPIT_OUTLINES`, cut into a `loftPatch`). The skin, the linings and the glass are lofted on `HULL` / `TS` so they match, and `holeReveals` closes the gap between skin and lining.
- Interior materials glow rather than take the sky's light (the hemisphere's brown ground colour tints every ceiling).

## Shaped openings in a loft (`world/aircraft.js`)
- A window that isn't a rectangle in (x, angle) is a rectangle cut from the skin (a `HOLES` entry) filled again by `loftPatch` with the window's outline as a hole. Pass the rectangle's edges on the loft's own stations and angles so it meets the skin: every station of the hull (`HULL_XS`), not just `XS` (with `XS` alone the flight deck patch's edges ran 28 cm low under the nose's crown).
- `loftPatch` fills a patch with points on a hashed lattice, makes the triangles Delaunay and splits an edge while the surface stands more than 1.5 mm off it (13,000 triangles for the flight deck instead of 165,000). Points in line (a lattice row without its hash) leave slivers metres long, so keep the hash.
- `offsetOutline` steps across the outline in the skin's tangent plane (measured from the crown it was sheared by the taper). The lining behind gets the same patch at its inset, with `outlineReveal` between them.
- Anything laid on the skin (masks, frames) needs at least 5 mm and a polygon offset, or it z-fights at a distance.

## Other aircraft
- **Turbofans:** use `turbofan` from `a350.js` for any new engine (closed rear, bladed fan, its own UVs); world-mapped materials blotch on curved cowls.
- **A321 liveries:** a new one is an entry in `LIVERIES` (`a321.js`) and a `PARKED` slot. Draw fin art through `P(x, y)` in metres (forward is +canvas x on the +Z half, −x on the −Z half, so mirror emblems with `fwd` and never mirror text), and pass every `fillText` a max width. Keep the designs simplified approximations, not traced logos.
