# To do: feature ideas

Pick a section and take its first open step, one step per chat. Tick a step once its round is recorded in `docs/history.md`. Class numbers are starting points to tune after playing.

Done: progression (levels, credits, class unlocks, skins, attachments, gold and diamond, rounds 76–79), iron sights per gun family and admins with everything open and off the leaderboards (round 80). The progression rules are in `shared/progress.js`, `shared/skins.js` and `shared/attachments.js`; the story in `docs/history.md`.

## Graphics and gameplay realism

**The goal is better graphics with no performance loss, and faster gameplay rendering wherever possible.** Keep LOW playable, preserve offline singleplayer and check that enemies stay readable. Try one or two examples and review them before rolling out a visual change.

### Implemented and tested

- [x] **Rendering and recoil (round 87).** Draw the sky after opaque scenery, cull off-screen static batches that cast no shadows, count shadows and the first-person view together, and keep visual recoil stable from 20 to 120 FPS. Regression test in `tools/viewmodel/recoil.mjs`.
- [x] **Airport ground shadows (round 88).** The A350 gear, vehicles, equipment and cover share one shadow texture and batch. Five matched views added 1,382 triangles with no extra draw calls. All 737 colliders stayed unchanged. Use `client/src/maps/aeroporto/ground-shadows.js` as a reference.

### Visual priorities

- [ ] **Fix gun models and iron sights, starting with the MP5K** (`mp5k`, the MP5). Review proportions, receiver, barrel, stock or rear cap, grip and hand fit. Check the rear aperture, front post, sight height and visibility against light and dark targets. Keep the point of aim centred. Compare hip fire, aiming, reloads, attachments and third-person views. Use `tools/viewmodel/irons.mjs`, `shots.mjs` and `pen.mjs`. Review the MP5K before moving to the other guns.
- [ ] **Airport materials and weathering.** Try varied concrete slabs, tyre marks, oil stains and worn paint. Add subtle grime around landing gear and access panels, and distinguish brushed aluminium from painted metal.
- [ ] **Bridge materials and weathering.** Worn asphalt and markings, weathered red paint, restrained rust, water streaks, dirt at barriers and variation on damaged buildings.
- [ ] **Office materials.** Wear along walking routes, carpet and flooring variation, glass and metal roughness, brighter areas near windows.
- [ ] **Contact shadows and ambient occlusion beyond the apron.** Try baked shading between cabin seats, at wall and floor joints, under desks, and around bridge vehicles, crates and sandbags. Prefer existing vertex colours and textures. Check LOW and night views.
- [ ] **Lighting and atmosphere.** Balance warm sun and cooler shade, soften indoor/outdoor transitions, paint indirect light near windows and improve how hands and guns respond to shade. Review haze, distant scenery and zombies at night. Reuse the cabin's emissive texture approach where appropriate.
- [ ] **Impacts.** Vary dust, chips and sparks by surface using pooled particles and preset limits.

### Performance opportunities

- [ ] **Shadow cost.** Test simpler shadow geometry for airport vehicles, aircraft equipment and buildings. Keep visible silhouettes, moving shadows and off-screen casters intact.
- [ ] **Physics and visibility.** Try a spatial grid for movement, raycasts and line of sight. Preserve hit order, glass, barricades, elevated routes and low ceilings. Skip bot sight rays when the candidate cannot beat the best visible target.
- [ ] **Crowds and effects.** Skip packing unseen zombies after updating their hit spheres. Account for shadow casters on MEDIUM and HIGH. Hide empty particle and bullet-hole draws and avoid unchanged buffer uploads.
- [ ] **Automatic quality and final tuning.** Improve frame pacing and resolution recovery. Check whether slow frames come from simulation or rendering before reducing resolution. Test weak integrated graphics and crowded late waves.

### Gameplay and animation

- [ ] **Weapon handling.** Tune inertia, settling, weight, wall clearance, sprint-to-fire, breathing and mechanical reloads. Preserve sight alignment, fire rates and balance while evaluating animation.
- [ ] **Movement.** Drive footsteps, camera bob and weapon bob from actual ground travel after collisions. Test pushing into walls. Refine acceleration, braking, crouch transitions, turning and directional landing feedback by impact speed.
- [ ] **Sound.** Use the supporting surface for footsteps and landings. Vary impacts, equipment sounds, near and distant shots, indoor reflections and muffling through cover. Preserve quiet movement and class perks.
- [ ] **Bots.** Seek cover or crouch during reloads, investigate sounds and last known positions, reposition after firing, use bursts at range and make misses visibly pass beside the target. Recheck office stair pursuit.
- [ ] **Soldiers and multiplayer.** Reuse bot gun kick for remote shots. Smooth aiming, crouching, turning and movement while preserving bone and hitbox alignment. Review host and peer parity for sprint sounds, slides and jumps separately if new messages are needed.
- [ ] **Zombies.** Vary gait and animation timing, add hit-location reactions, staggering and falls, and check navigation around the A350 wings and engines.

### How to judge each step

Compare identical cameras, presets, resolutions and workloads before and after. Use `tools/match/profile.mjs` for frame times, p95/p99 and hitches, `tools/match/cost.mjs` for triangles and draw calls including shadows, and matched screenshots for appearance. Check free-for-all, zombies and arena as relevant. A capped 60 FPS or fewer triangles alone cannot establish a speedup. Investigate repeatable regressions before expanding a change.

Defer expensive full-screen ambient occlusion, reflections, volumetrics, dynamic lights, global illumination, motion blur, depth of field and blanket geometry or texture upgrades unless measurements show room.

## Classes: a more real line-up

Today two guns differ from others only by a built-in suppressor (the M4A1-S next to the M4A1, the USP-S), which round 78's suppressor attachment now covers. Each class's guns should be clearly different, each a real gun, simplified (no copied game art or names).

- [x] **1–3.** The line-up decided (round 81), progress carried over (`m4a1s` merged into `m4a1`, `usps` renamed `usp`, round 82), the AUG built (round 85).
- [ ] **4. The USP and suppressors as attachments.** The USP without its can (its model, grip refit if it changes), the suppressor in its muzzle slot (`FITS`), `suppressed` gone from both guns' configs. Check `ui/attachments.mjs`, `ui/armoury.mjs`, `match/showoff.mjs`.
- [ ] **5. The Glock.** A Glock 17-style 9mm: model (polymer frame, squared slide, the pistol irons of round 80), skins, mounts, hands fitted, its own lighter `shot:` sound, world model, `Config.WEAPONS`; into the Rusher and Sniper classes, the bots' and the arena's lists.

### The line-up

| Class | Role | Primary | Secondary |
|---|---|---|---|
| A320 Striker | Rifleman | M4A1 | USP |
| A350 Marksman | Sniper | AWP | Glock 17 |
| A220 Recon | Rusher | MP5K | Glock 17 |
| A380 Heavy | Gunner | M249 | Desert Eagle |
| A330 Breacher | Entry | M870 | Desert Eagle |
| Beluga Ghost | Infiltrator | AUG | USP |

Any gun can take the suppressor (25 kills with it); no gun has one built in.

### The new and changed guns (starting numbers, tuned after playing)

| Gun (id) | Category | Role | Damage (min) | Range m | Rate s | Mag (ext.) | Reload s | Spread hip / ADS / move | Recoil kick / side | ADS s | Move | Bars dmg/rate/range/mob |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AUG (`aug`) | Bullpup rifle | Accurate, low recoil, slow reload | 31 (23) | 22–50 | 0.088 | 30 (42) | 2.3 / 2.8 | 0.032 / 0.0012 / 0.030 | 0.0085 / 0.0040 | 0.22 | 0.96 | 60 / 72 / 74 / 70 |
| USP (`usp`, was `usps`) | Pistol | All-round sidearm | 34 (26) | 17–42 | 0.14 | 12 (18) | 1.55 / 1.85 | 0.018 / 0.0022 / 0.014 | 0.018 / 0.006 | 0.13 | 1.06 | 54 / 56 / 58 / 92 |
| Glock 17 (`glock`) | Light pistol | Fast, many rounds, weak | 26 (18) | 12–30 | 0.11 | 17 (33) | 1.4 / 1.7 | 0.020 / 0.0028 / 0.012 | 0.014 / 0.006 | 0.12 | 1.08 | 44 / 70 / 40 / 96 |

The others keep today's numbers. The AUG's head multiplier is 1.8, the USP's 2.1 and the Glock's 2.0. The USP's range is the USP-S's without the suppressor's ×0.8 and ×0.9. The AUG takes iron, red dot, holo and ACOG plus the muzzle devices. The USP and the Glock take iron and red dot plus the muzzle devices.

## Later
- Foregrips as attachments. Each one means refitting the support hand to that gun.
