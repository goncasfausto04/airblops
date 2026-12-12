# Realistic first-person gloves: design

Approved by the user on 2026-12-12.

## Why
The user dislikes the look of the first-person hands and wants them "more real and less janky". Close-ups of the M4, USP and knife showed:
- ragged, smeared edges between the tan fabric and the dark leather (the colour is stored per vertex on a 2.4 mm grid), on every gun: the worst problem;
- balloon shapes: no knuckles, tendons, creases or stitching, and sausage fingers;
- odd thumbs: the M4 support thumb rises like a post and bends sharply forward; the USP's thumb base is a long rubbery tube;
- the knuckle guard and finger pads look like melted black blocks.

## What we build
- **Shape:** real proportions: a flatter palm, visible knuckles, fingers that narrow between the joints, a proper thumb base.
- **Glove:** a fitted tactical glove (the user chose gloves over bare hands) with clean panel edges, stitched seams, fabric and leather textures, creases where the fingers bend, and a slimmer knuckle guard moulded in.
- **Grips:** each gun is held as it is now; the bad thumbs are redone and every hand is fitted again, so nothing floats or sinks in.

## Limits
- Not touched: sleeves, the watch, animations, other soldiers' hands.
- No noticeable extra loading or lag. The single-file build keeps working. three.js stays at 0.128.0.

## Approaches
1. **Improve the current modelled hand (chosen).** Keeps the fitting tools and grips, adds nothing to the download. The realism depends on our modelling.
2. **Import a ready-made hand model.** Could look more lifelike, but it makes the game bigger, needs a suitable licence and must be fitted to every gun from scratch. The fallback if 1 isn't real enough.

## Order
The M4 and USP first, with before-and-after pictures shown to the user **before the other weapons are touched**.

## Left to the builder
How panels, seams and creases are drawn (per pixel rather than per vertex), exact proportions, colours close to today's coyote and dark leather.
