# Airblops to do

Work on one checkbox per session. Keep bugs in [problems.txt](problems.txt) and move finished work to [the round history](docs/history.md).

## Graphics and gameplay realism

**Improve the graphics without losing performance. Aim for a speedup wherever possible.** Keep LOW playable and enemies easy to see. Review one or two examples before rolling out a visual change. Compare the same views and workloads with `tools/match/profile.mjs` and `cost.mjs`. Check slow frames as well as averages.

### Guns and combat

- [x] **Fix the MP5K model and iron sights.** Check proportions, hand fit and how much of the target the hood and post obscure. Keep the point of aim centred. Compare hip fire, aiming and reloads against bright and dark backgrounds.
- [x] **Foregrips.** Fit the support hand to the optional vertical grip on the M4A1 and M249 (round 93).
- [ ] **Redo reload animations and fix the hands.** Make each reload look realistic. Keep the hands in contact with the parts they move, avoid clipping and wrist twists, and return the support hand to the right hold with or without a foregrip. Check partial and empty reloads.
- [ ] **Review the other guns** one at a time for model, sight and attachment issues. Check both first- and third-person views, and also make them look more realistic and detailed. Done: M4A1 (round 91).
- [ ] **Add wallbangs through selected walls.** Explicitly mark penetrable panels. Start with a thin wooden partition and test reduced damage behind it. Keep solid cover bulletproof by default. Check shots from both sides, a second solid wall behind the first, existing glass behaviour and multiplayer hits. Keep movement, vision and melee blocking unchanged.

### Maps and lighting

- [ ] **Airport.** Add wear to apron markings, tyre tracks and weathering on aircraft panels. Try baked shading between cabin seats.
- [ ] **Ponte.** Weather the asphalt, paint and steel. Add contact shadows under vehicles and cover, and remove the explosion holes on the road.
- [ ] **Office.** Improve glass, metal and worn flooring. Shade furniture and wall joints.
- [ ] **Lighting.** Soften transitions between sunlight and interiors, including on hands and guns. Check window light, distant haze and night visibility in zombies.

### Movement, sound and AI

- [x] **Movement.** Tie footsteps and camera and weapon bob to actual ground travel. Stop them when blocked. Refine crouching, turning and landings. Add Proning
- [ ] **Weapon handling.** Tune weight, breathing, wall clearance and sprint recovery while preserving aim and fire rates.
- [x] **Sound and impacts.** Match footsteps, landings, debris and hit sounds to surfaces. Distinguish indoor, distant and muffled shots.
- [ ] **Bots.** Use cover during reloads, investigate last known positions, reposition and fire in bursts. Make missed shots visibly miss.
- [ ] **Multiplayer.** Show recoil on remote players and smooth their movement without shifting hitboxes. Check whether bots react equally to hosts and guests.
- [ ] **Zombies.** Vary gait, timing, hit reactions, staggering and falls.

## Performance ideas to test when profiling shows a bottleneck

- **Rendering.** Try simpler shadow casters, skip unseen zombie geometry and hide idle effects. Preserve off-screen shadows and hit detection.
- **Simulation.** Index nearby colliders and skip redundant bot sight checks.
- **Automatic quality.** Test weaker GPUs and late waves. Check whether lowering resolution actually improves frame pacing.
