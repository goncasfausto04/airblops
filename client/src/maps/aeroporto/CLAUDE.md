# Aeroporto de Lisboa — rules for this map

Files: `layout.js` (plan and numbers), `hull.js` (the A350's stations, angles and holes), `a350.js` (its skin, windows, hull colliders and slide), `doors.js` (the eight door panels, the bellows' curved sides), `airframe.js` (wings, engines and `turbofan`, gear, tail, antennas), `livery.js` (its materials and canvases), `cabin.js` (the cabin's shell, bins and ceiling), `seats.js`, `monuments.js` (galley, lavatories, exit signs), `cabin-materials.js` (its materials, canvases and night dimming), `cockpit.js`, `jetbridge.js`, `apron.js` (ground, markings, edges, floodlights), `terminal.js` (Terminal 1: gate 21's wall, the pier, the stands' jet bridges, the departures hall, the car park), `building-parts.js` (the buildings' materials and shared parts), `gse.js` (ground equipment, sandbags), `trucks.js` (stairs, catering, hydrant, fire and water trucks, bus, follow-me car), `labels.js` (the vehicles' lettering), `hangar.js`, `a321.js` (A321neos in five liveries, parked and moving), `a321-shape.js` (their numbers), `a321-livery.js` (their paint), `helicopter.js`, `military.js` (checkpoint, tents, containers, light towers, luggage), `site.js` (the site plan: where the real runway, taxiways, aprons and buildings stand), `tower.js` (the control tower and the fire station), `sheds.js` (the far hangars and Terminal 2), `scenery.js` (taxiways and runway, and calls the two before), `remote.js` (the remote stands, radar, signs, fence), `skyline.js` (what shows over the runway, with the generated `skyline-data.js`), `airlift.js` (the little that stands past the edge walls), `cover.js` (cover on the open apron), `transport.js` (the military transport), `far-props.js` (cheap vehicles for out there), `details.js` (signs, markings and fittings on the ground and walls), `city.js` (the land and houses round the airport that can be seen, from the generated `geo-data.js`), `gameplay.js`, `index.js` (`MapAeroporto`). History: rounds 17–20 and 27 (the map), 39 (the flight deck patch), 49 (the outside, the livery and the doors), 50 (the cabin, the way out through the flight deck).

## The A350
- Keep the door holes (`OPEN_DOORS`), the hull's open-door side walls (header only), the slide's 16 steps, and the stairs-truck and catering platforms overlapping the hull a little (no gap at the sill).
- The aisles (|z| 0.69..1.55 free in every class, `AC.aisle` 1.1) and the door cross-aisles are the bots' routes: a change in the cabin or at a door needs both routes walked again (`JETBRIDGE`, `CABIN`).
- Every hole (door, window, the flight deck windows' patch) lives in `hull.js` `HOLES`, with its edges on stations and angles (the flight deck's rounded windows are `COCKPIT_OUTLINES`, cut into a `loftPatch`). The skin, the linings and the glass are lofted on `HULL` / `TS` so they match, and `holeReveals` closes the gap between skin and lining.
- **Outside:** an A350-900 in Airbus's default house scheme (the user's choice; no carbon pattern), kept at 60 m so doors, vehicles and routes stay put. Four wheels per main leg (six is the -1000). `wingAt` (`layout.js`) feeds the wing's mesh, colliders and painted panels. The belly fairing's top stays under the cabin floor (4.15 m).
- **Paint is drawn in metres** (`livery.js`): the skin's canvas in (x, metres from the crown), the fin's and wing's as flat projections (`finUV`, `wingUV`). The daylight blows out light colours: keep whites near `#d2d5d9` and the wing's grey near `#9299a1`, or panel lines vanish. These canvases are clamped (repeating, the tail's blue showed on the nose's tip).
- **Doors:** `doorRect(i)` measures a door's hole on the hull where it is (the rear fuselage rises). Panels are cut from the hull's loft. Anything docked at a door (bellows, rails, posts) ends in the wall, not in the cabin: use `doorSeal` or `halfAt`.
- **The catering box's windows** stay 50 cm high, too low for a crouch-jump: the cabin is a sealed paid area in zombies.
- The cabin's mood light is painted into the emissive maps of its walls, ceiling and bins, and the map's soft light carries it to the seats, floor and people: never a real light. Other materials don't glow. A new glowing one is registered in `cabin-materials.js` (`lights`, with `userData.shine` for day and night; `userData.glow = 0` for thin strips and signs).
- **Seat shading (round 97)** travels with each cached seat kit. Keep its scalar `bakedShade` attribute through the final merge into vertex colours. Use `seatShade` at cabin floor height for the carpet under rows and suites.
- **Seats are repeated hundreds of times:** build parts with `slab` and keep `soft` at 6 mm or under for anything small (round 50's first version added 250,000 triangles).
- **The flight deck is solid to bodies from `AC.cabin.seats` forward** (one deep box, `a350.js`): players stand behind the pilots' seats only. Keep solid props out of the space behind the seats: they shove players into the walls. Run `tools/world/escape.mjs` after a change there.

## Shaped openings in a loft (`world/aircraft.js`)
- A window that isn't a rectangle in (x, angle) is a rectangle cut from the skin (a `HOLES` entry) filled again by `loftPatch` with the window's outline as a hole. Pass the rectangle's edges on the loft's own stations and angles so it meets the skin: every station of the hull (`HULL_XS`), not just `XS` (with `XS` alone the flight deck patch's edges ran 28 cm low under the nose's crown).
- `loftPatch` fills a patch with points on a hashed lattice, makes the triangles Delaunay and splits an edge while the surface stands more than 1.5 mm off it (13,000 triangles for the flight deck instead of 165,000). Points in line (a lattice row without its hash) leave slivers metres long, so keep the hash.
- `offsetOutline` steps across the outline in the skin's tangent plane (measured from the crown it was sheared by the taper). The lining behind gets the same patch at its inset, with `outlineReveal` between them.
- Anything laid on the skin (masks, frames) needs at least 5 mm and a polygon offset, or it z-fights at a distance.

## Other aircraft
- **Turbofans:** use `turbofan` from `airframe.js` for any new engine (closed rear, bladed fan, its own UVs); world-mapped materials blotch on curved cowls.
- **A321neo shape:** `a321-shape.js` is measured from Airbus's drawings, in metres aft of the nose (`d`; x is `X(d)`). Change numbers there, not in the model. `STATIONS` must run tail to nose (x ascending), or the skin faces inward and the titles mirror.
- **A321 liveries:** a new one is an entry in `LIVERIES` (`a321-livery.js`: its door layout, `body`, `fin`, `sharklet`, `nacelle`) and a `PARKED` slot (`a321.js`). Place everything in (d, y) metres from photographs; titles go through `word()` (never assume a font's width); emblems that face forward take `side`, text never mirrors. Keep the designs hand-drawn approximations, not traced logos. History: round 51.

## Site and city (round 53)
- **`site.js` is surveyed:** real bearings, distances × 0.43; +X is the real south. Positions of the airfield change there only, then run `node --test world/site.test.mjs` from `tools/`. A change to the paving or `FIELDS` needs the bake run again.
- **Never edit `geo-data.js` or `skyline-data.js` by hand:** run `node scripts/bake-airport.js <cache-folder>` (a folder of its own, not the bridge's: file names repeat), then `node scripts/bake-skyline.js <cache-folder>`, which reads the first one's land.
- **Build only what can be seen (round 64):** new land or houses go through `shown()` (`city.js`). Behind the terminal there is only `behind()` (`skyline.js`), for the results screen's high camera.
- **The blocks over the runway are taller than life** on purpose (`STOREY`, the same number in `skyline.js` and `bake-skyline.js`): at true size they can't be made out.
- The land starts at the edges of `FIELDS`, which are grid lines of the bake, so the lawn and the land meet without a gap. Keep light land colours out: the daylight blows them out.
- Map data needs its credit (`CREDIT` in `index.js`).

## Buildings (round 54)
- **Gate 21's wall is the play area's edge:** nothing on it below 4 m sticks out more than 12 cm, so it needs no collider of its own. The wall's plane and height are `TERMINAL` (`terminal.js`).
- **Materials come from `buildingMats()`** (`building-parts.js`): the world's `concPlain` and `paint` textures look grimy and blotchy on a whole building.
- The pier, the departures hall and the land side are numbers in `site.js` (`PIER`, `DEPARTURES`, `LANDSIDE`), checked by `site.test.mjs`.
- The tower, the fire station and the TAP hangar follow photographs; Terminal 1's outside is our own design (no usable photograph found).
- **A change of looks keeps the fight:** save the colliders before, compare after (`tools/world/colliders.mjs`): 0 added, 0 removed.

## Vehicles (round 55)
- **Build them from the vehicle kit** (`world/vehicle-kit.js`), after photographs, with lettering from `labels.js` (a new text is an entry in `LABELS`; no real makers' names).
- **Colliders are separate from looks:** they are cover and routes. Change a vehicle's looks inside them, then run `colliders.mjs` (0 added, 0 removed) and `slice.mjs aeroporto` (0/0/0).
- **The helicopter** has its looks in `STATIONS` and its colliders in `COLLIDE`: a wider nose or tail taper pokes out of the colliders and can be walked into. The box with `move: false` stops bullets at the flat sides' corners; widen it with the body.
- **Budget:** about 600,000 triangles a frame on the apron and 750,000 in the cabin, averaged over eight directions (round 64, `match/cost.mjs`); a vehicle costs up to about 6,600. Wheels and bevels are where they go.

## Cover and the edge walls (round 65)
- **Tent roofs (round 96)** use nested fabric colliders from the wall top to the ridge in `military.js`. Keep their width and length tied to the visible canvas. If either tent moves or changes size, update the landing and shot samples in `tools/world/routes.mjs`.
- **No open run much over 8 m on the apron:** cover is few, solid pieces in `cover.js`, about half chest-high and half over a player's head. No small clutter that protects nobody (the user's choice). The file's header lists what must stay clear.
- **The walls are 2.5 m** (the user's choice, `EDGE` in `apron.js`). A change in height changes the zombies' climb too (`top` in `zombies/places/aeroporto.js`, about 35 cm more).
- Bare concrete is `buildingMats().plain`.

## Past the edge walls (rounds 63 and 65)
- **Keep it sparse:** the user found round 63's camp, vehicles and masts too much. Don't fill it again; from the ground only what stands over the wall shows.
- **Keep it still and cheap** (the user's choice: not heavy on the PC): `far-props.js` for vehicles, `cast: false`, no lights, no colliders; `patch` grounds what casts no shadow. The full models in `trucks.js` and `gse.js` are for the arena.
- **Detail goes where the arena sees it:** nothing behind the terminal or the hangar but roofs and skyline.
- **Aircraft past 110 m** use `a321(livery, true)`. `STANDS_X` is only the stands at z -5.5 (the pier has its own jet bridges).
- **New flat pictures** (signs, ground marks) are a tile in `details.js`' sheet, not a new material. Below 4 m they stay within 12 cm of the wall.
- **Seats:** `deck` in `seats.js` hides their lower half from the ground; keep anything seen through the windows above `LAP`.

## Ground
- **Stand paint (round 97)** shares one tinted material. Keep the wear mapped in metres so chips stay the same size across different stripe lengths. Match the paired tracks in `details.js` to the gear spacing in `airframe.js`.
- **No grass under paving:** anything paved outdoors goes in `site.js` `paved()`, which `grassAround` leaves out (`scenery.js`), and paved pieces meet edge to edge. Surfaces a few centimetres apart swap places seen from afar.
- The daylight blows out light ground: keep the slab's base grey near 100.
- **Apron contact shadows (round 88)** share the alpha map and transparent batch in `ground-shadows.js`. Use its wheel and axle helpers for grounded vehicles, `solidShade` for ground-level cover only and `baseShade` for a chassis. Keep stacked objects and spare wheels from casting extra ground patches. Compare HIGH and LOW.
- **Low mist (round 115)** is `MIST` in `index.js`. By day keep the thickness near the apron low (`thick` times `most`): more lifts the blacks 30 m away and hides players. The far haze comes from distance, `high` and `most`. At night it stays under the cabin floor and matches the bridge's.
