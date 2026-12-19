# Airblops to do

Work on one checkbox per session. Keep bugs in [problems.txt](problems.txt) and move finished work to [the round history](docs/history.md).

## Graphics and gameplay realism

**Improve the graphics without losing performance. Aim for a speedup wherever possible.** Keep LOW playable and enemies easy to see. Review one or two examples before rolling out a visual change. Compare the same views and workloads with `tools/match/profile.mjs` and `cost.mjs`. Check slow frames as well as averages.

### Guns and combat

- [x] **Fix the MP5K model and iron sights.** Check proportions, hand fit and how much of the target the hood and post obscure. Keep the point of aim centred. Compare hip fire, aiming and reloads against bright and dark backgrounds.
- [ ] **Review the other guns** one at a time for model, sight and attachment issues. Check both first- and third-person views, and also make them look more realistic and detailed. Done: M4A1 (round 91).
- [ ] **Add wallbangs through selected walls.** Explicitly mark penetrable panels. Start with a thin wooden partition and test reduced damage behind it. Keep solid cover bulletproof by default. Check shots from both sides, a second solid wall behind the first, existing glass behaviour and multiplayer hits. Keep movement, vision and melee blocking unchanged.

### Maps and lighting

- [ ] **Airport.** Add wear to apron markings, tyre tracks and weathering on aircraft panels. Try baked shading between cabin seats.
- [ ] **Ponte.** Weather the asphalt, paint and steel. Add contact shadows under vehicles and cover, and remove the explosion holes on the road.
- [ ] **Office.** Improve glass, metal and worn flooring. Shade furniture and wall joints.
- [ ] **Lighting.** Soften transitions between sunlight and interiors, including on hands and guns. Check window light, distant haze and night visibility in zombies.

### Movement, sound and AI

- [ ] **Movement.** Tie footsteps and camera and weapon bob to actual ground travel. Stop them when blocked. Refine crouching, turning and landings.
- [ ] **Weapon handling.** Tune weight, breathing, wall clearance, sprint recovery and reloads while preserving aim and fire rates.
- [ ] **Sound and impacts.** Match footsteps, landings, debris and hit sounds to surfaces. Distinguish indoor, distant and muffled shots.
- [ ] **Bots.** Use cover during reloads, investigate last known positions, reposition and fire in bursts. Make missed shots visibly miss.
- [ ] **Multiplayer.** Show recoil on remote players and smooth their movement without shifting hitboxes. Check whether bots react equally to hosts and guests.
- [ ] **Zombies.** Vary gait, timing, hit reactions, staggering and falls.

## Classes and attachments

- [ ] **USP.** Remove the built-in suppressor and make it a muzzle attachment. Keep existing progress and check hand fit, skins and unlocks.
- [ ] **Glock 17.** Give the Rusher and Sniper a fast, lower-damage sidearm. Include sights, attachments, skins, sound, hands, bots and arena loadouts. Leave other class pairings unchanged.
- [ ] **Foregrips.** Refit the support hand for each compatible gun.

<details>
<summary>Starting values for the two pistols</summary>

| Stat | USP | Glock 17 |
|---|---|---|
| Damage / minimum / head multiplier | 34 / 26 / 2.1× | 26 / 18 / 2× |
| Falloff range | 17–42 m | 12–30 m |
| Shot interval | 0.14 s | 0.11 s |
| Standard / extended magazine | 12 / 18 | 17 / 33 |
| Reload / empty reload | 1.55 / 1.85 s | 1.4 / 1.7 s |
| Spread at hip / aimed / moving | 0.018 / 0.0022 / 0.014 | 0.020 / 0.0028 / 0.012 |
| Vertical / sideways kick | 0.018 / 0.006 | 0.014 / 0.006 |
| Aim time / movement multiplier | 0.13 s / 1.06× | 0.12 s / 1.08× |
| Damage / rate / range / mobility bars | 54 / 56 / 58 / 92 | 44 / 70 / 40 / 96 |

Both take iron sights, a red dot and muzzle devices. Tune after playtesting.

</details>

## Performance ideas to test when profiling shows a bottleneck

- **Rendering.** Try simpler shadow casters, skip unseen zombie geometry and hide idle effects. Preserve off-screen shadows and hit detection.
- **Simulation.** Index nearby colliders and skip redundant bot sight checks.
- **Automatic quality.** Test weaker GPUs and late waves. Check whether lowering resolution actually improves frame pacing.
