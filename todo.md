# Airblops to do

Start at the top unless told otherwise. Bugs go in [problems.txt](problems.txt), finished work in [the round history](docs/history.md). *(playtest)* means friends asked for it on 2026-12-22; *(friends)* means they suggested it later, added on 2026-12-26.

| | Section | What it is |
|---|---|---|
| 1 | [Opening the game](#1-opening-the-game) | The first screen freezes. **Next up** |
| 2 | [Graphics](#2-graphics) | Vehicles, characters, maps and light effects |
| 3 | [Guns](#3-guns) | Models, the Zephyr, handling and wallbangs |
| 4 | [Zombies](#4-zombies) | Co-op, new layouts, difficulty and looks |
| 5 | [Bots and multiplayer](#5-bots-and-multiplayer) | Smarter bots, smoother players |
| 6 | [Sound](#6-sound) | Every sound redone, one family at a time |
| 7 | [Performance ideas](#7-performance-ideas) | Only when a measurement shows the need |
| 8 | [New map and patch notes](#8-new-map-and-patch-notes) | Estação do Oriente, and what changed in each update |

## 1. Opening the game

Asked for on 2026-12-25. Measured that day in headless Firefox (dev build, a fast PC, 1920x1080), the same on every load. Everything runs on the page's one thread, so nothing moves or clicks meanwhile, and a slower PC waits longer.

| When | How long | What |
|---|---|---|
| Before the menu | about 3 s | `World.init` 0.7 s, `placeMenuOperators` 0.7 to 0.8 s, `Player.loadout` 0.8 to 0.9 s, the hangar and its light 0.4 s, the first frame 0.3 s |
| Half a second after the menu shows | 2.3 to 2.6 s | **the freeze you notice:** the airport is built in one go (`buildNext` in `app/main.js`, `World.prepare`). `groundEquipment` 0.9 s, `apron` 0.5 to 0.6 s, `a350` 0.4 s, `finish` 0.3 s |
| The next 7 s | 0.1 to 0.5 s each | the bridge (0.5 s) and the office (0.2 s) being built, and the mode pictures |

- [ ] **1. Measure and find the cause.** Add a harness, `tools/ui/boot.mjs`, that lists every frame over 50 ms from opening the page, with what ran in it, on the dev and production builds. Then profile the slow parts above. Look first at pictures drawn pixel by pixel (canvas textures, noise, `Assets.relief`), a guess not yet checked: `groundEquipment` has too little geometry for 0.9 s.
- [ ] **2. Build the maps in small turns.** Let a map's `build` pause between its parts and `finish` between its batches, so no turn on the menu takes over about 30 ms. The half-built map stays hidden, and the menu's own map must stay the active one between turns (`buildMap` swaps shared state). Choosing a map or starting a match early finishes the rest at once, behind the loading screen.
- [ ] **3. Make the slow parts cheaper.** Draw heavy textures smaller, once and shared, or in a worker. This helps a match that starts early as well.
- [ ] **4. Show the menu sooner.** Put off what the first screen doesn't need, and keep the loading screen moving until the menu is ready to use.

Done when no frame on the menu is over 50 ms on this PC, the menu shows sooner than today, and `ui/home.mjs`, `world/routes.mjs` and a bot match on each map still pass.

## 2. Graphics

More realistic, no flickering, and as fast as before or faster. Keep LOW playable and enemies easy to see. Show one or two examples before rolling a look out. Compare every step with the version before: `tools/match/gpu.mjs` (time), `tools/match/profile.mjs` and `tools/match/cost.mjs` (slow frames and draw calls), `tools/world/flicker.mjs`.

### Models and maps

- [ ] **1. The rest of the vehicles and cover.** The bus, trucks and army truck are still boxy. First fix the A350's dark smudges and the dark crates at night (`problems.txt`).
- [ ] **2. Soldiers and zombies.** The zombies look blocky.
- [ ] **3. Airport and office detail pass.**

### Light effects

Each must cost next to nothing. Show before/after pictures by day and at night.

- [ ] **1. Low mist at the airport.** Only a `MIST` in `maps/aeroporto/index.js`: thin over the far runway by day, low on the apron at night. Look inside the terminal, the hangar and the cabin too: the mist doesn't know about walls. Players across the apron must stay easy to see.
- [x] **2. Glow on lights.** A soft halo on lit lamps, headlights, fires and zombies' eyes, mostly at night.
  - One mesh per map for all the still halos (one draw call), its places taken from the parts already queued with `lamp`, plus one instanced mesh for the zombies' eyes. No new lights and no full-screen pass.
  - Halos face the camera, hide behind walls, shrink close up so they never fill the screen, and use `fog: false` or fade with distance themselves. Fade them where they cut into a wall, or keep them just in front of the lamp.
  - They must not give away a player or zombie that is out of sight. Decide what LOW gets: fewer or none.
  - Try one street lamp and one car on the bridge first, then show it before the rest.
- [ ] **3. Light through thin things.** Flags, bunting, awnings, leaves and tent canvas light up when the sun is behind them.
  - A flag on the material that adds a share of the sun's light from the far side, in `world/light-shaders.js`, still blocked by the sun's shadow. Only those materials get the extra shader code. Today a surface turned away from the sun skips it completely, shadow lookup included, so these need their own path.
  - Try the bunting and the awnings on the bridge first, then the airport's tent and flags, then the trees.

Not planned: full-screen bloom, screen-space ambient occlusion, mirrored reflections, water caustics and rim light. They cost too much or wouldn't show here. The tone curve stays our own, not ACES, to keep shaded places readable.

## 3. Guns

### Looks

- [ ] **Last pass on the M4A1, M249 and M9**, one per session, to the level of round 101. Compare them with the rebuilt guns and fix only what looks plain beside them. Start from `tools/viewmodel/bench.mjs` pictures, keep every surface a glove touches (or refit with `fit-hand`), and keep the soldiers' copies under about 1,900 triangles with no gaps at the joins.
- [ ] **Two gun bugs from `problems.txt`:** the fold in the pistols' grip and the MP5K's charging handle.
- [ ] **Redo the Zephyr.** Asked for on 2026-12-23: it looks bad. A new design, not a touch-up. One step per session.
  - [ ] **1. Agree the look.** Wait for the user's reference images before designing. Take shapes, materials and mood from them, but keep the design and name our own, unlike Call of Duty's ray gun. Agree whether the red enamel, chrome and green glow stay, then show one rough model on the bench, in hand and aimed.
  - [ ] **2. Build the model** (`weapons/models/zephyr.js`) to the level of the rebuilt guns. Decide first whether it keeps the USP's grip, guard and trigger, so the fitted hands still hold it, or gets its own and a `fit-hand` refit. Include the sights, the power cell and the soldiers' copy (under about 1,900 triangles).
  - [ ] **3. Bring it to life.** Match the reload, glow, muzzle flash, bolt and burst to the new look. Check it in the crate, on other players, as a Mk II, at night and on LOW. Keep damage and bolt speed unchanged. Its new sound belongs to step 3 of the sound section.

### How they play

- [ ] **Weapon handling.** Tune weight, breathing, wall clearance and sprint recovery while preserving aim and fire rates.
- [ ] **Wallbangs through selected walls.** Explicitly mark penetrable panels. Start with a thin wooden partition and test reduced damage behind it. Keep solid cover bulletproof by default. Check shots from both sides, a second solid wall behind the first, existing glass behaviour and multiplayer hits. Keep movement, vision and melee blocking unchanged.

## 4. Zombies

### Co-op and inventory

- [x] **Buy back dead teammates.** *(playtest)* Let players pay to bring back a teammate who has died. Today they wait for the next round.
- [ ] **Spectator mode for dead players.** *(friends)* While they wait to come back in zombies, let them watch their living teammates and switch between them.
- [ ] **Drop weapons.** *(playtest)* Let players drop their guns in zombies, and let teammates pick them up. Both sides need a new event, so bump `PROTOCOL_VERSION`.
- [ ] **Mini inventory.** *(playtest)* Let players change which slot each weapon is in.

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
  - [ ] **2. Agree the Mk II look.** Today the gun model doesn't change: only the tracer is purple and the name gains "Mk II". Try one or two guns first. First idea: dark metal with engraved violet lines that glow and slowly move, and a small "II" mark. Show them in hand, aimed and at night, with a skin and attachments on.
  - [ ] **3. All the guns.** Roll out the agreed look, with a matching muzzle flash and a small touch when drawing the gun. Keep the sights readable and the frame rate unchanged. Then show the finished gun coming out of the machine.
  - [ ] **4. Teammates see it.** Put the look on the soldiers' guns too. First confirm what is sent today; a new player-state field means bumping `PROTOCOL_VERSION`.
- [ ] **Zombie movement.** Vary gait, timing, hit reactions, staggering and falls.

## 5. Bots and multiplayer

- [ ] **Bots.** Use cover during reloads, investigate last known positions, reposition and fire in bursts. Make missed shots visibly miss.
- [ ] **Multiplayer.** Show recoil on remote players and smooth their movement without shifting hitboxes. Check whether bots react equally to hosts and guests.

## 6. Sound

Asked for on 2026-12-23: redo all the game's sound, one family per step. The [audio review and plan](docs/audio-plan.md) has the measurements and details; where they differ, this list wins.

For every step, render two or three versions at matched loudness and let the user pick on headphones and laptop speakers (`check-sound`). Sound must work offline, and busy matches must run as fast as before. Keep what the user already chose unless they reopen it: the suppressed shots, no falling tone in gunshots, and low, soft zombie cries.

Done before the revamp: blast peaks balanced and rapid kill tones grouped (round 102).

- [ ] **1. Agree the direction.** List every sound and have the user mark each one keep, improve or replace, with reference clips where they have them. Decide whether everything stays synthesised or free-licence (CC0) recordings are allowed too. Recordings could sound more real, but add download size and must be bundled for offline play. Compare one gunshot, one footstep and one zombie groan made both ways before deciding.
- [ ] **2. Mix and space.** Do this before the sounds themselves, since it changes how they all sound. Keep nearby threats audible over debris, distant deaths and crate ticks when the mix is busy. Tell front from behind. Give the airport, bridge and office their own reflections and muffling, trying the apron to the A350 cabin first. Add separate ambience and announcer volumes.
- [ ] **3. Guns.** Shots near, far and indoors, then reloads by weapon, dry clicks, casings by surface and a new Zephyr sound, after its redo. Check sustained fire for repetition.
- [ ] **4. Movement, impacts and explosions.** Footsteps, slides and landings by surface; bullet hits, near misses, glass, melee and grenades, with a throw sound of their own. Keep enemy footsteps clear.
- [ ] **5. Zombies.** Make them scarier through timing: directional breathing, distinct footsteps for each kind and swings you hear even when they miss. Try one runner at the A350 and a crowd by the bridge bus, in solo and co-op.
- [ ] **6. Ambience.** A quiet background for each map, day and night, that varies and never sounds like a false threat.
- [ ] **7. Music, prompts and announcer.** Menu theme, round cues, crate, purchases, power-ups, hit and kill feedback and interface clicks. Reduce repetition and leave room for speech. Check transitions and mute.
- [ ] **8. Final mix.** Play whole matches in every mode and ten minutes of late zombies rounds. Fix anything tiring, masked or too loud, check for stuck sounds after pausing, dying and leaving, and measure performance against the version before the revamp.

## 7. Performance ideas

Test these when profiling shows a bottleneck.

- **Rendering.** Try simpler shadow casters, skip unseen zombie geometry and hide idle effects. Preserve off-screen shadows and hit detection.
- **Simulation.** Index nearby colliders and skip redundant bot sight checks.
- **Automatic quality.** Test weaker GPUs, starting with the airport (never tried on one), and late waves. Check whether lowering resolution actually improves frame pacing.

## 8. New map and patch notes

- [ ] **Estação do Oriente map.** *(friends)* A new map at Lisbon's Oriente station. Agree the layout, size and modes first, then split the build into steps.
- [x] **Patch notes.** *(friends)* Show players what changed in each update, based on the git history. Decide where they appear, and turn the commits into short notes written for players. They must work offline too.
