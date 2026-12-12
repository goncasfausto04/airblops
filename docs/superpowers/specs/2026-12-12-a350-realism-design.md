# The A350 at gate 21, closer to the real one: design and plan

Approved by the user on 2026-12-12 ("keep the livery airbus default").

## Why
The outside should look like a real A350-900 and the cabin as close as a playable map allows.

## Approaches
1. **Rebuild the parts in place, at today's 60 m (chosen).** Doors, jet bridge, vehicles and bot routes stay put.
2. Full 66.8 m: true to scale, but every door, vehicle and route moves and the tail reaches the hangar.

## Outside (step 1, shown to the user before step 2)
- Wing: one smooth loft, swept further outboard, curving up into the blended wingtip; panel lines, flaps, slats.
- Engines: larger, a bright lip, panel lines, separate fan and core nozzles, a strake.
- Main gear: four-wheel bogies (the -900; six wheels is the -1000), white rims, links and doors.
- Flight deck: one continuous black mask; thin dark window frames.
- Cabin windows with rounded corners; doors, cargo doors, probes, antennas, satcom radome, lights.
- Livery: Airbus's house scheme (white, pale blue title under the windows, blue fin and rear body), simplified. No carbon pattern.

## Inside (step 2)
Curved ceiling with soft coloured light, rounded bins with doors and latches, moulded wall panels, contoured seats, shaped
business suites, better galley, lavatories and door areas, smaller oxygen masks, the flight deck against photos.

## Limits
Aisles, cover heights, door holes, the slide's 16 steps and the ways in don't change. three.js stays 0.128.0. No new lights.
Everything in the walking space keeps a collider. Frame cost checked with `match/profile.mjs` before and after.

## Plan (outside)
1. `world/aircraft.js`: `wingLoft(sections, { n, vertical, uv })`, smooth across sections, with canted sections.
2. `livery.js` (new): the airliner's materials and canvases. `airframe.js` (new): wing, engines, gear, tail, details
   (moved out of `a350.js`, which keeps the hull, its windows, colliders, doors and the slide).
3. Before/after views, both routes walked, bot match and zombies, profile, `npm run check`, single-file build.
4. The user looks at it; only then commit.
