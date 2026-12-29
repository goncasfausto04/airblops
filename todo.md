# Airblops to do

Start at the top unless told otherwise. Bugs go in [problems.txt](problems.txt), finished work in [the round history](docs/history.md). *(playtest)* means friends asked for it on 2026-12-22; *(friends)* means they suggested it later, added on 2026-12-26.

| | Section | What it is |
|---|---|---|
| 1 | [Graphics](#1-graphics) | Vehicles, characters, maps and light effects. **Next up** |
| 2 | [Guns](#2-guns) | Models, handling and wallbangs |
| 3 | [Zombies](#3-zombies) | Co-op, new layouts, difficulty and looks |
| 4 | [Bots and multiplayer](#4-bots-and-multiplayer) | Smarter bots, smoother players |
| 5 | [Sound](#5-sound) | Every sound redone, one family at a time |
| 6 | [Performance ideas](#6-performance-ideas) | Only when a measurement shows the need |
| 7 | [New map and patch notes](#7-new-map-and-patch-notes) | Estação do Oriente, and what changed in each update |

## 1. Graphics

More realistic, no flickering, and as fast as before or faster. Keep LOW playable and enemies easy to see. Show one or two examples before rolling a look out. Compare every step with the version before: `tools/match/gpu.mjs` (time), `tools/match/profile.mjs` and `tools/match/cost.mjs` (slow frames and draw calls), `tools/world/flicker.mjs`.

### Models and maps

- [ ] **1. The rest of the vehicles and cover.** The bus, trucks and army truck are still boxy. First fix the A350's dark smudges and the dark crates at night (`problems.txt`).
- [ ] **2. Soldiers and zombies.** The zombies look blocky.
- [ ] **3. Airport and office detail pass.**

Not planned: full-screen bloom, screen-space ambient occlusion, mirrored reflections, water caustics and rim light. They cost too much or wouldn't show here. The tone curve stays our own, not ACES, to keep shaded places readable.

## 2. Guns

### Looks

- [ ] **Last pass on the M4A1, M249 and M9**, one per session, to the level of round 101. Compare them with the rebuilt guns and fix only what looks plain beside them. Start from `tools/viewmodel/bench.mjs` pictures, keep every surface a glove touches (or refit with `fit-hand`), and keep the soldiers' copies under about 1,900 triangles with no gaps at the joins.
- [ ] **Two gun bugs from `problems.txt`:** the fold in the pistols' grip and the MP5K's charging handle.

### How they play

- [ ] **Weapon handling.** Tune weight, breathing, wall clearance and sprint recovery while preserving aim and fire rates.
- [ ] **Wallbangs through selected walls.** Explicitly mark penetrable panels. Start with a thin wooden partition and test reduced damage behind it. Keep solid cover bulletproof by default. Check shots from both sides, a second solid wall behind the first, existing glass behaviour and multiplayer hits. Keep movement, vision and melee blocking unchanged.

## 3. Zombies

### Start small and win ground

Like the zombies in Call of Duty: start shut in a small place, hold and repair its barricades, and pay to open more of the map as the rounds go on. The airport starts inside the A350 and the bridge inside one of the houses. Use our own layouts, names and barricades, never a copy of an existing map.

Today players start in the open with most of the map free, and the A350, the houses' upper floors and the bus's upper deck are the paid areas. The places are in `zombies/places/`; debris doors already exist in `zombies/stations.js`.

Do the steps in order, and leave the final balance ("Difficulty" below) until the new layouts can be played.

- [ ] **1. Agree the zones.** Sketch both maps: start, zones, what opens what, prices, barricades, and where the guns, perks, crate and overhaul bench go. Decide whether this replaces the current zombies mode (suggested, so there is only one to balance) or sits beside it. First idea to discuss:
  - **Aeroporto:** A350 cabin → jet bridge → apron → hangar. The cabin's four open doors (jet bridge, slide, stairs truck, catering truck) become the first barricades. The bench and Armour Plating move out of the cabin, to somewhere players must earn.
  - **Ponte:** Casa Alfa's ground floor → its upper floor and the nearby deck → the middle of the bridge and the bus → Casa Bravo. The first house's windows and doors become the first barricades.
- [ ] **2. Zones.** Give each map zones in its places file, opened by paid doors. Zombies come in only through entries that lead to open zones. Closed zones must be sealed: no jumping, squeezing or climbing round them, for players or zombies. Sync open zones to players who join late.
- [ ] **3. Barricades.** Zombies stop at a barricade, tear it off piece by piece, then climb through. Players hold the use key to repair it for points, with a limit per round. The host decides the state; send it as events, sync newcomers and bump `PROTOCOL_VERSION`. Try it on one A350 door first.
- [ ] **4. Aeroporto.** Build the agreed layout, starting in the A350. Check that four players and a horde fit in the aisles.
- [ ] **5. Ponte.** Build the agreed layout, starting in the house. Keep the houses' free-for-all cover and routes unchanged.
- [ ] **6. Pacing and balance.** Tune prices, repair points, spawn rate and early rounds so the first door opens after a few rounds and the whole map isn't open too soon. Play it solo and with friends. Update the briefing and round 1 texts.

### Difficulty, once the new layouts can be played

- [ ] **Check the AWP and M870 again.** Round 109 weakened the AWP and strengthened the shotgun (`ZOMBIE_DAMAGE`); see how they feel on the new layouts.
- [ ] **Scale the difficulty with the number of players.** *(playtest)* It doesn't feel harder with more people in the lobby. Today only the number of zombies grows (+50% per extra player, `zombiesInRound`); health, spawn delay and the limit of 24 alive stay the same.
- [ ] **Spawn zombies in hordes.** *(playtest)* They should mostly arrive in groups instead of one at a time.

### Looks

- [x] **Perk machines.** Give each perk a distinctive cabinet, readable sign and recognizable dispensing mechanism. Show one example up close and from across the room at night before reworking the rest. Check both maps on LOW and keep prices and effects unchanged.
- [ ] **Overhaul machine and Mk II guns.** Asked for on 2026-12-27: a real machine with a nice animation of the gun in it, and overhauled guns that look cooler, not only hit harder. One step per session. Price, time (3.2 s), offer (14 s) and effect stay the same.
  - [x] **1. The machine.** Replace the plain bench (`buildBench` in `zombies/stations.js`) with a purple gunsmith's machine and a big lit OVERHAUL sign, readable across the room, built with the helpers in `zombies/machines.js`. The gun slides in, clamps close, tools work on it with sparks on the seven beats of the `overhaul` sound, then it rises out glowing. It must fit both spots (bus upper deck, A350 cabin) without blocking the way. No added lights. Check both maps on HIGH and LOW.
  - [x] **2. Agree the Mk II look.** Today the gun model doesn't change: only the tracer is purple and the name gains "Mk II". Try one or two guns first. First idea: dark metal with engraved violet lines that glow and slowly move, and a small "II" mark. Show them in hand, aimed and at night, with a skin and attachments on.
  - [x] **3. All the guns.** Roll out the agreed look (round 117: one row per gun in `MK2` in `weapons/skins.js`; the Zephyr takes no paint yet, so it needs a row in `GUNS` too), with a matching muzzle flash and a small touch when drawing the gun. Keep the sights readable and the frame rate unchanged. Then show the finished gun coming out of the machine.
  - [ ] **4. Teammates see it.** Put the look on the soldiers' guns too. First confirm what is sent today; a new player-state field means bumping `PROTOCOL_VERSION`.
- [ ] **Zombie movement.** Vary gait, timing, hit reactions, staggering and falls.

## 4. Bots and multiplayer

- [ ] **Bots.** Use cover during reloads, investigate last known positions, reposition and fire in bursts. Make missed shots visibly miss.
- [ ] **Multiplayer.** Show recoil on remote players and smooth their movement without shifting hitboxes. Check whether bots react equally to hosts and guests.

## 5. Sound

Asked for on 2026-12-23: redo all the game's sound, one family per step. The [audio review and plan](docs/audio-plan.md) has the measurements and details; where they differ, this list wins.

For every step, render two or three versions at matched loudness and let the user pick on headphones and laptop speakers (`check-sound`). Sound must work offline, and busy matches must run as fast as before. Keep what the user already chose unless they reopen it: the suppressed shots, no falling tone in gunshots, and low, soft zombie cries.

Done before the revamp: blast peaks balanced and rapid kill tones grouped (round 102).

- [ ] **1. Agree the direction.** List every sound and have the user mark each one keep, improve or replace, with reference clips where they have them. Decide whether everything stays synthesised or free-licence (CC0) recordings are allowed too. Recordings could sound more real, but add download size and must be bundled for offline play. Compare one gunshot, one footstep and one zombie groan made both ways before deciding.
- [ ] **2. Mix and space.** Do this before the sounds themselves, since it changes how they all sound. Keep nearby threats audible over debris, distant deaths and crate ticks when the mix is busy. Tell front from behind. Give the airport, bridge and office their own reflections and muffling, trying the apron to the A350 cabin first. Add separate ambience and announcer volumes.
- [ ] **3. Guns.** Shots near, far and indoors, then reloads by weapon, dry clicks, casings by surface and a new Zephyr sound, to fit its new look (rounds 119 and 120). Check sustained fire for repetition.
- [ ] **4. Movement, impacts and explosions.** Footsteps, slides and landings by surface; bullet hits, near misses, glass, melee and grenades, with a throw sound of their own. Keep enemy footsteps clear.
- [ ] **5. Zombies.** Make them scarier through timing: directional breathing, distinct footsteps for each kind and swings you hear even when they miss. Try one runner at the A350 and a crowd by the bridge bus, in solo and co-op.
- [ ] **6. Ambience.** A quiet background for each map, day and night, that varies and never sounds like a false threat.
- [ ] **7. Music, prompts and announcer.** Menu theme, round cues, crate, purchases, power-ups, hit and kill feedback and interface clicks. Reduce repetition and leave room for speech. Check transitions and mute.
- [ ] **8. Final mix.** Play whole matches in every mode and ten minutes of late zombies rounds. Fix anything tiring, masked or too loud, check for stuck sounds after pausing, dying and leaving, and measure performance against the version before the revamp.

## 6. Performance ideas

Test these when profiling shows a bottleneck.

- **Rendering.** Try simpler shadow casters, skip unseen zombie geometry and hide idle effects. Preserve off-screen shadows and hit detection.
- **Simulation.** Index nearby colliders and skip redundant bot sight checks.
- **Automatic quality.** Test weaker GPUs, starting with the airport (never tried on one), and late waves. Check whether lowering resolution actually improves frame pacing.

## 7. New map and patch notes

- [ ] **Estação do Oriente map.** *(friends)* Agreed on 2026-12-28. The fight is on three platforms under the glass trees, with two trains you can run through, a footbridge 4.3 m up and a small room on each outer platform. The hall below is only seen. 68 × 51 m, for 4 to 8 players. Free-for-all first, zombies later, no arena. The numbers are in `client/src/maps/oriente/layout.js`. One step per session.
  - [x] **1. Grey boxes.** The whole layout in plain shapes, playable with bots, to fix the size, cover and spawns before any art. Give the footbridge its route (`World.routes`). Put the Airbus office and AURA in as grey blocks too, so the view is right from the start. Keep the map out of the live menu until step 6: a saved map is only restored if it is `'aeroporto'` (`core/config.js`), and `MAP_IDS` also feeds the zombies pickers, where a map with no places silently becomes `ponte`.
  - [x] **2. Roof and platforms.** One steel tree first, then the rest, with the light and shadow through the glass. The real roof is 23 m high.
  - [x] **3. Trains.** One carriage first, then both trains (CP Lisbo:, regional, intercidades and alfa pendular), the evacuation train and the wagons. Simple liveries, no copied logos.
  - [x] **4. Rooms and details.** Café, command post, footbridge, escalators with the hall below, boards and signs.
  - [x] **5. Lisbon outside.** The mall, the twin towers, the river, the bus station and the blocks around, baked from map data like the other two maps.
    - The real Airbus office must be visible, as it is from the real station: the LUMNIA building, about 220 m down the tracks and to the right, with the taller red-brown AURA partly in front. Position and look are in `AIRBUS` and `AURA` in `layout.js`. Build it in more detail than its neighbours and show it on its own first.
    - The wall at that end of the map stays low, with mesh above it. A full-height one hides the office from most of the map. Check the view from the right-hand end of all three platforms and from the footbridge, on LOW too.
  - [x] **6. Free-for-all release.** Menu picture and texts, speed on LOW, then the server list (`SERVER_MAPS`, `PROTOCOL_VERSION`) and out of `DRAFTS` (`maps/index.js`). Let `core/config.js` restore it as the saved map. Vercel and Render go out together.
  - [ ] **7. Zombies.** After the zones and barricades in section 3, so it isn't built twice. South platform (start) → burnt intercity → centre platform → suburban train or footbridge → north platform, with the overhaul machine in the café. The roof's glass is unlit (`oriente/tree.js`), so give it a night colour. The city outside is a black outline at night: a few lit windows or fires would help (`oriente/city.js`).
- [x] **Patch notes.** *(friends)* Show players what changed in each update, based on the git history. Decide where they appear, and turn the commits into short notes written for players. They must work offline too.
