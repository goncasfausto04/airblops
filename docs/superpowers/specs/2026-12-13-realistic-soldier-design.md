# Realistic soldier (third-person player model): design

Approved by the user on 2026-12-13 (in conversation).

## Why
The soldier that other players and bots see (and the class screen's) should be "as good as we can". Rendered close up it was boxes and tubes: pipe legs, a box pelvis with a gap under the vest, joints that overlap instead of bending, a ball head whose goggles were sunk into the helmet (a bug), lumps for hands, feet without ankles.

## What we build
- **Body:** a modern special-forces soldier, an original design, with real proportions, in one continuous skin that bends at the joints; folded trousers and sleeves.
- **Gear:** a fitted plate carrier with straps and magazine pouches, a belt, a detailed helmet with headset and visible goggles, a balaclava, knee pads, laced boots.
- **Hands:** the first-person gloves, on the same fitted grips.
- **Looks:** the five colour schemes stay; the armband is smaller and less neon.
- **Movement:** feet that plant and roll, a better walk, run and crouch, breathing when still, looser deaths.

## Limits
- Same hit areas, height and stance: no change to fairness, the protocol or the bots.
- A simpler version for distant soldiers; no noticeable extra loading or lag; LOW graphics still fine.
- three.js stays at 0.128.0, no downloads.

## Approaches
1. **Model it in code (chosen).** Small, original, and it fits every gun. The realism depends on our modelling.
2. **Import a ready-made model.** A more lifelike face and folds, but a bigger download, a licence to check, and a refit to every gun.

## Order
One soldier with the M4 first, before and after shown to the user **before the other colours and guns are finished**.
