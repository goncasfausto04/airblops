# Airblops to do

Work on one checkbox per session. Keep bugs in [problems.txt](problems.txt) and move finished work to [the round history](docs/history.md).

## Graphics and gameplay realism

**Improve the graphics without losing performance. Aim for a speedup wherever possible.** Keep LOW playable and enemies easy to see. Review one or two examples before rolling out a visual change. Compare the same views and workloads with `tools/match/profile.mjs` and `cost.mjs`. Check slow frames as well as averages.

### Guns and combat

- [x] **Fix the MP5K model and iron sights.** Check proportions, hand fit and how much of the target the hood and post obscure. Keep the point of aim centred. Compare hip fire, aiming and reloads against bright and dark backgrounds.
- [x] **Foregrips.** Fit the support hand to the optional vertical grip on the M4A1 and M249 (round 93).
- [x] **Redo reload animations and fix the hands.** Make each reload look realistic. Keep the hands in contact with the parts they move, avoid clipping and wrist twists, and return the support hand to the right hold with or without a foregrip. Check partial and empty reloads.
- [x] **Review the other guns** one at a time for model, sight and attachment issues, in first and third person, and make them more realistic and detailed. Done: M4A1 (round 91), M249 (round 100), M870, AWP and Desert Eagle (round 101).
- [ ] **Slimmer pistol iron sights** (USP, Glock 17, Desert Eagle; the Zephyr shares `ironSights`). They are too big and bulky: the rear block is about 22 to 24 mm wide, nearly the whole slide, and 9 to 11 mm tall, so it hides the target's body when aiming.
  - Try one pistol first and show it aimed, before and after. Aim for a rear block about two thirds as wide and 6 to 7 mm tall, with sloped shoulders and a rounded top edge, a thinner front post and smaller dots.
  - A lower sight means a lower `sightY` in `core/config.js`. Check the small red dot too (`sightY(gun, 'reddot')`), and that the slide's top and the hammer stay under the line of sight.
  - If the back of the slide still fills the view, move the eye back a little (`ironZ`, now about 13 cm behind the notch) before shrinking the sight further.
  - Keep the post's tip on the point of aim and a little over half as wide as the notch looks. Check with `viewmodel/irons.mjs` on bright and dark backgrounds.
- [ ] **Refine the other guns**, one per session, to the level of round 101. Start from `viewmodel/bench.mjs` pictures, keep every surface a glove touches (or refit with `fit-hand`), and keep the soldiers' copies under about 1,900 triangles with no gaps at the joins.
  - [ ] **USP and Glock 17** (together: they share `models/pistol.js`). They look like the same gun. Give each its own slide shape, a real ejection port with the barrel in it, proper serrations and slide release, and fill the odd web in the trigger guard. Recheck the Zephyr after a frame change.
  - [ ] **AUG.** The receiver is a plain box, the stock is flat, and the rear sight is a tall slab that covers much of the view. Add a port, seams, a moulded stock and grip guard, and a slimmer rear sight.
  - [ ] **MP5K.** Sights were done in round 90. The receiver, handguard and grip are still plain: add the pressed ribs, the port with its bolt, welds, pins and grip texture.
  - [ ] **Last pass on the M4A1, M249, M9 and Zephyr.** Compare them with the rebuilt guns and fix only what looks plain beside them.
- [ ] **Add wallbangs through selected walls.** Explicitly mark penetrable panels. Start with a thin wooden partition and test reduced damage behind it. Keep solid cover bulletproof by default. Check shots from both sides, a second solid wall behind the first, existing glass behaviour and multiplayer hits. Keep movement, vision and melee blocking unchanged.

### Movement, sound and AI

- [x] **Movement.** Tie footsteps and camera and weapon bob to actual ground travel. Stop them when blocked. Refine crouching, turning and landings. Add Proning
- [ ] **Weapon handling.** Tune weight, breathing, wall clearance and sprint recovery while preserving aim and fire rates.
- [x] **Sound and impacts.** Match footsteps, landings, debris and hit sounds to surfaces. Distinguish indoor, distant and muffled shots.
- [ ] **Bots.** Use cover during reloads, investigate last known positions, reposition and fire in bursts. Make missed shots visibly miss.
- [ ] **Multiplayer.** Show recoil on remote players and smooth their movement without shifting hitboxes. Check whether bots react equally to hosts and guests.
- [ ] **Zombies.** Vary gait, timing, hit reactions, staggering and falls.
- [ ] **Perk machines.** Give each perk a distinctive cabinet, readable sign and recognizable dispensing mechanism. Show one example up close and from across the room at night before reworking the rest. Check both maps on LOW and keep prices and effects unchanged.

## Sound and atmosphere

Follow the [audio review and plan](docs/audio-plan.md). Compare each change at matched loudness on headphones and laptop speakers. Keep synthesis available offline and check performance in busy matches.

- [x] **Balance blast peaks and group rapid kill tones.** Round 102 also spaced out horde cries and added nearby climbing and rising sounds.
- [ ] **Keep nearby warnings audible.** Prioritize threats over debris, distant deaths and crate ticks when the mix is busy.
- [ ] **Make zombies scarier.** Add directional breathing, distinct footsteps and missed swings. Keep cries low and soft. Try one runner at the A350 and a crowd by the bridge bus in solo and co-op.
- [ ] **Give each map its own sound.** Try the transition from apron to cabin first. Vary background noise, reflections and muffling across the airport, bridge and office. Keep footsteps clear.
- [ ] **Refine combat and movement.** Vary reloads by weapon and casing drops, slides and impacts by surface. Give grenade throws their own sound. Check sustained fire, near misses, melee and hit feedback for repetition.
- [ ] **Polish music, prompts and announcements.** Reduce repetition in the menu, round cues, crate and purchases. Leave room for speech over power-ups. Check transitions and mute, and add separate ambience and announcer controls.

## Performance ideas to test when profiling shows a bottleneck

- **Rendering.** Try simpler shadow casters, skip unseen zombie geometry and hide idle effects. Preserve off-screen shadows and hit detection.
- **Simulation.** Index nearby colliders and skip redundant bot sight checks.
- **Automatic quality.** Test weaker GPUs and late waves. Check whether lowering resolution actually improves frame pacing.
