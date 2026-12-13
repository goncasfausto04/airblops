# The airport map, closer to Lisbon's real one: design

Approved by the user on 2026-12-12 (option A: "real layout, squeezed distances", in four steps, each shown to them).

## Why
Objects on the airport look buggy or odd, and the surroundings don't look like Lisbon's airport: gate 21 is a concrete
island on a huge lawn, with loose houses scattered round it. The fighting itself is fine.

## Approaches
- **A. Real layout, one scale for the airfield (chosen).** True directions, distances × 0.43. Aircraft stay big enough to enjoy.
- B. True scale: most accurate, but aircraft on the runway (770 m away) look tiny.
- C. Today's layout, better looks: quickest, still not Lisbon.

## Goals, by step (the user checks each before the next)
1. **Bugs:** grass showing through concrete and asphalt, the blown-out apron, the patchwork barriers; then a scan for floating
   objects, flicker, walk-through props and invisible walls.
2. **Location:** continuous aprons and taxiways, the runway about twice as far, the tower, Terminal 2 and the hangars in their
   real places, dense districts of Lisbon, the Tagus behind the terminal.
3. **Buildings:** a proper Terminal 1 with piers and jet bridges; a better hangar and tower.
4. **Props:** vehicles and ground equipment rebuilt, worst first, at the same size.

## Non-goals and limits
- The play area (`BOUNDS`), cover, spawns, bot routes, zombies' places and the A350 don't change. Step 4 keeps every collider.
- No gate 21 in the real survey's stands: the number and the A350 parked along the terminal stay (the real ones park nose-in).
- The real south pier is being built (per the survey): left out.
- three.js 0.128.0, no new lights, the single-file build works, scenery is `cast: false`. No protocol change.

## The real airport (OpenStreetMap, read 2026-12-12)
Game axes: −Z is the real east-south-east (behind Terminal 1), +Z the runway side, +X south (the city centre), −X north.
Metres from the middle of Terminal 1's west face, at (38.7721, −9.1312); × 0.43 gives the game's metres.

| | Real X | Real Z | Game X | Game Z |
|---|---|---|---|---|
| Runway 02/20, 45 m wide (centre line) | −2110..1009 | 771 | −2110..1009 (length kept) | 331 |
| Parallel taxiway (U1 to U5) | −1314..1089 | 588 | −565..468 | 253 |
| Terminal 2 | 946..1098 | −19..197 | 407..472 | −8..85 |
| Control tower (33 m tall) | −872 | 444 | −375 | 191 |
| Hangar 5 (TAP) | −489..−393 | −116..−25 | −210..−169 | −50..−11 |
| Hangar 4 (TAP) | −341..−244 | −184..−97 | −147..−105 | −79..−42 |
| Large hangar, north | −933..−578 | −69..124 | −401..−249 | −30..53 |
| TAP Maintenance & Engineering | −769..−700 | 302..372 | −331..−301 | 130..160 |
| Military apron (Figo Maduro) | north end, past the tower | | | |

Hangar 4 overlaps the playable hangar's long shed (x −48 to −113): the shed stands for it, and only the others are added.
The runway keeps its real length so the take-off roll fits; its ends are in the haze.

City: true bearings; distance r (real metres) becomes 0.43 r up to 1,200 m, then 516 + 1300 ln(1 + 0.43 (r − 1200) / 1300),
so 8 km is about 2,050 m (the camera sees 2,400).

## Builder's calls
- The airport gets its own baked data file, like the bridge's, and the same map-data credit in the menu (the licence asks for it).
- The terminal hides most of the Tagus from the ground: a plain river surface is enough, no detailed bank.
- Steps 3 and 4 get their own plans once step 2 is approved.
