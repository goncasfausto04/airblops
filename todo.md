# To do: feature ideas

Planned features, not built yet. Numbers are starting points, to be tuned after playing.
One step per chat: start a new one with "do the next step of the classes in todo.md". Tick a step once its round is recorded in `docs/history.md`.

Done: progression (levels, credits, class unlocks, skins, attachments, gold and diamond, rounds 76–79), iron sights per gun family and admins with everything open and off the leaderboards (round 80). The progression rules are in `shared/progress.js`, `shared/skins.js` and `shared/attachments.js`; the story in `docs/history.md`.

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
