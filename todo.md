# Airblops to do

Do one checkbox per session, from the top unless told otherwise. Bugs go in [problems.txt](problems.txt). Finished work is in [the round history](docs/history.md).

Items marked *(playtest)* came from friends on 2026-12-22.

## First: zombies gun balance

Small changes to the damage numbers. Run `tools/match/zbalance.mjs` after each, and check both guns again once the new zombies layouts can be played.

- [ ] **Nerf the AWP.** *(playtest)* It is far too strong in zombies (`ZOMBIE_DAMAGE` in `zombies/rules.js`). This revisits the earlier request for one-shot body kills to round 6.
- [ ] **Buff the shotgun.** *(playtest)* The M870 is terrible in zombies.

## Graphics and gameplay realism

**Improve the graphics without losing performance. Aim for a speedup wherever possible.** Keep LOW playable and enemies easy to see. Review one or two examples before rolling out a visual change. Compare the same views and workloads with `tools/match/profile.mjs` and `tools/match/cost.mjs`. Check slow frames as well as averages.

### Full graphics revamp

Asked for on 2026-12-23: more realistic, no flickering, and as fast as before or faster. Compare every step with the version before (`tools/match/gpu.mjs`, `tools/world/flicker.mjs`).

- [x] **1. Light, sky and surfaces**, with the crates and the cars (round 107).
- [ ] **2. The rest of the vehicles and cover.** The bus, trucks and army truck are still boxy. First fix the A350's dark smudges and the dark crates at night (`problems.txt`).
- [ ] **3. Soldiers and zombies.** The zombies look blocky.
- [ ] **4. The remaining guns** (the last pass below), with the pistol grip's fold and the MP5K's charging handle from `problems.txt`.
- [ ] **5. Airport and office detail pass.**

### Guns and combat

- [x] **Slimmer pistol iron sights.** For the USP, Glock 17 and Desert Eagle; the Zephyr shares `ironSights`. They are too big and bulky: the rear block is about 22 to 24 mm wide, nearly the whole slide, and 9 to 11 mm tall, so it hides the target's body when aiming.
  - Try one pistol first and show it aimed, before and after. Aim for a rear block about two thirds as wide and 6 to 7 mm tall, with sloped shoulders and a rounded top edge, a thinner front post and smaller dots.
  - A lower sight means a lower `sightY` in `core/config.js`. Check the small red dot too (`sightY(gun, 'reddot')`), and that the slide's top and the hammer stay under the line of sight.
  - If the back of the slide still fills the view, move the eye back a little (`ironZ`, now about 13 cm behind the notch) before shrinking the sight further.
  - Keep the post's tip on the point of aim and a little over half as wide as the notch looks. Check with `tools/viewmodel/irons.mjs` on bright and dark backgrounds.
- [ ] **Refine the other guns**, one per session, to the level of round 101. Start from `tools/viewmodel/bench.mjs` pictures, keep every surface a glove touches (or refit with `fit-hand`), and keep the soldiers' copies under about 1,900 triangles with no gaps at the joins.
  - [x] **USP and Glock 17** (together: they share `models/pistol.js`). They look like the same gun. Give each its own slide shape, a real ejection port with the barrel in it, proper serrations and slide release, and fill the odd web in the trigger guard. Recheck the Zephyr after a frame change.
  - [x] **AUG.** The receiver is a plain box, the stock is flat, and the rear sight is a tall slab that covers much of the view. Add a port, seams, a moulded stock and grip guard, and a slimmer rear sight.
  - [x] **MP5K.** Sights were done in round 90. The receiver, handguard and grip are still plain: add the pressed ribs, the port with its bolt, welds, pins and grip texture.
  - [ ] **Last pass on the M4A1, M249, M9 and Zephyr.** Compare them with the rebuilt guns and fix only what looks plain beside them.
- [ ] **Wallbangs through selected walls.** Explicitly mark penetrable panels. Start with a thin wooden partition and test reduced damage behind it. Keep solid cover bulletproof by default. Check shots from both sides, a second solid wall behind the first, existing glass behaviour and multiplayer hits. Keep movement, vision and melee blocking unchanged.
- [ ] **Weapon handling.** Tune weight, breathing, wall clearance and sprint recovery while preserving aim and fire rates.

### Movement, bots and multiplayer

- [ ] **Class speeds.** *(playtest)* The SMG class (A220 Recon) is too fast: it has the highest class speed (1.12), a faster sprint (1.5x against 1.42x) and a light gun (`moveMult` 1.06). Consider lowering every class's speed and shrinking the SMG's advantage.
- [ ] **Bots.** Use cover during reloads, investigate last known positions, reposition and fire in bursts. Make missed shots visibly miss.
- [ ] **Multiplayer.** Show recoil on remote players and smooth their movement without shifting hitboxes. Check whether bots react equally to hosts and guests.

## Zombies

### Teamwork and looks

- [ ] **Buy back dead teammates.** *(playtest)* Let players pay to bring back a teammate who has died. Today they wait for the next round.
- [ ] **Drop weapons.** *(playtest)* Let players drop their guns in zombies, and let teammates pick them up. Both sides need a new event, so bump `PROTOCOL_VERSION`.
- [ ] **Mini inventory.** *(playtest)* Let players change which slot each weapon is in.
- [ ] **Perk machines.** Give each perk a distinctive cabinet, readable sign and recognizable dispensing mechanism. Show one example up close and from across the room at night before reworking the rest. Check both maps on LOW and keep prices and effects unchanged.
- [ ] **Zombie movement.** Vary gait, timing, hit reactions, staggering and falls.

### Start small and win ground

Like the zombies in Call of Duty: start shut in a small place, hold and repair its barricades, and pay to open more of the map as the rounds go on. The airport starts inside the A350 and the bridge inside one of the houses. Use our own layouts, names and barricades, never a copy of an existing map.

Today players start in the open with most of the map free, and the A350, the houses' upper floors and the bus's upper deck are the paid areas. The places are in `zombies/places/`; debris doors already exist in `zombies/stations.js`.

Do the steps in order, and leave the final balance (the next section) until the new layouts can be played.

- [ ] **1. Agree the zones.** Sketch both maps: start, zones, what opens what, prices, barricades, and where the guns, perks, crate and overhaul bench go. Decide whether this replaces the current zombies mode (suggested, so there is only one to balance) or sits beside it. First idea to discuss:
  - **Aeroporto:** A350 cabin → jet bridge → apron → hangar. The cabin's four open doors (jet bridge, slide, stairs truck, catering truck) become the first barricades. The bench and Armour Plating move out of the cabin, to somewhere players must earn.
  - **Ponte:** Casa Alfa's ground floor → its upper floor and the nearby deck → the middle of the bridge and the bus → Casa Bravo. The first house's windows and doors become the first barricades.
- [ ] **2. Zones.** Give each map zones in its places file, opened by paid doors. Zombies come in only through entries that lead to open zones. Closed zones must be sealed: no jumping, squeezing or climbing round them, for players or zombies. Sync open zones to players who join late.
- [ ] **3. Barricades.** Zombies stop at a barricade, tear it off piece by piece, then climb through. Players hold the use key to repair it for points, with a limit per round. The host decides the state; send it as events, sync newcomers and bump `PROTOCOL_VERSION`. Try it on one A350 door first.
- [ ] **4. Aeroporto.** Build the agreed layout, starting in the A350. Check that four players and a horde fit in the aisles.
- [ ] **5. Ponte.** Build the agreed layout, starting in the house. Keep the houses' free-for-all cover and routes unchanged.
- [ ] **6. Pacing and balance.** Tune prices, repair points, spawn rate and early rounds so the first door opens after a few rounds and the whole map isn't open too soon. Play it solo and with friends. Update the briefing and round 1 texts.

### Balance, once the new layouts can be played

- [ ] **Scale the difficulty with the number of players.** *(playtest)* It doesn't feel harder with more people in the lobby. Today only the number of zombies grows (+50% per extra player, `zombiesInRound`); health, spawn delay and the limit of 24 alive stay the same.
- [ ] **Spawn zombies in hordes.** *(playtest)* They should mostly arrive in groups instead of one at a time.

## Sound and atmosphere

Follow the [audio review and plan](docs/audio-plan.md). Compare each change at matched loudness on headphones and laptop speakers. Keep synthesis available offline and check performance in busy matches.

- [x] **Balance blast peaks and group rapid kill tones.** Round 102 also spaced out horde cries and added nearby climbing and rising sounds.
- [ ] **Keep nearby warnings audible.** Prioritize threats over debris, distant deaths and crate ticks when the mix is busy.
- [ ] **Make zombies scarier.** Add directional breathing, distinct footsteps and missed swings. Keep cries low and soft. Try one runner at the A350 and a crowd by the bridge bus in solo and co-op.
- [ ] **Give each map its own sound.** Try the transition from apron to cabin first. Vary background noise, reflections and muffling across the airport, bridge and office. Keep footsteps clear.
- [ ] **Refine combat and movement.** Vary reloads by weapon and casing drops, slides and impacts by surface. Give grenade throws their own sound. Check sustained fire, near misses, melee and hit feedback for repetition.
- [ ] **Polish music, prompts and announcements.** Reduce repetition in the menu, round cues, crate and purchases. Leave room for speech over power-ups. Check transitions and mute, and add separate ambience and announcer controls.

## Performance ideas

Test these when profiling shows a bottleneck.

- **Rendering.** Try simpler shadow casters, skip unseen zombie geometry and hide idle effects. Preserve off-screen shadows and hit detection.
- **Simulation.** Index nearby colliders and skip redundant bot sight checks.
- **Automatic quality.** Test weaker GPUs, starting with the airport (never tried on one), and late waves. Check whether lowering resolution actually improves frame pacing.
