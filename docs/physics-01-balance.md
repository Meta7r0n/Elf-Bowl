# EB PHYS V.01 — earn the strike

**Base:** `EB-ANIM-V.01` (`0664fce`), including the approved late-shift elf artwork and two-second mooning beat.

## What was too easy

Both the ball and a knocked-down elf could trigger falls with generous center-to-center proximity checks. The old elf-to-elf test used a radius of 0.58 against 0.62 lateral rack spacing. It didn't require closing motion and gave the next elf a fixed extra kick, without taking momentum out of the moving one. Repeated transfers could amplify a small impact into a chain across the entire rack. The ball also retained its forward speed through impacts.

## Changes

The contact distances are in the same world space as the sprites, not screen pixels.

| Contact | Previous | PHYS V.01 |
| --- | ---: | ---: |
| Ball to elf | 0.56 | 0.44 |
| Elf to elf | 0.58 | 0.41 |

- Swept circle contacts find the first actual impact even between fixed-step samples, so the smaller footprint does not cause fast balls to pass through a pin.
- Contact must be closing, with sufficient normal impulse to knock the target down. A weak collision rocks its target in place without counting it as down.
- A heavy ball slows and deflects when it hits an elf; a fallen elf loses exactly the impulse passed to the next elf. Drag and damped walls limit carry. Newly fallen elves begin moving on the next fixed step, not immediately through an array-ordered chain.
- There is no score handicap or random strike gate. Small angular scatter retains the arcade variety, while angle, offset, and power drive the result.
- Live falling sprites follow the collision positions. A short hit callout distinguishes pocket, head-on, and glancing shots. Standing elves retain their normal idle/gag animations and now wobble on light contact. The initial physics comparison used a planted rack; see the later [mischief update](mischief-01.md) for the deliberately rare real-position moves.
- Scoring, spare racks, controls, original art, the mooning hold, and the options remain intact. All physics tuning lives in `PIN_PHYSICS` in `game.js`.

## Measured balance

The same 520 first-roll probes were run against the previous animation checkpoint and this revision: 8 fixed random seeds per position/aim/power profile, 312 straight and 208 angled rolls. This is a controlled comparison, **not** a measured human-player strike percentage. It includes intentionally excellent pocket shots and wide misses.

| Shot group | Prior strikes | New strikes |
| --- | ---: | ---: |
| All probes | 376 / 520 (72.3%) | 148 / 520 (28.5%) |
| Dead center, all three power levels | 24 / 24 | 0 / 24 |
| Soft straight shots (25% power) | 56 / 104 | 0 / 104 |
| Well-placed straight pocket, 60% or 95% power | 64 / 64 | 62 / 64 |
| Angled pocket, 60% or 95% power | 64 / 64 | 52 / 64 |
| Wide straight | 0 / 144 | 0 / 144 |

Mean first-roll pin count changed from 8.36 to 7.45. In the tested high-power dead-center profile, the new rack leaves eight pins down and the two outside rear elves standing. Well-placed firm pocket shots can still strike; a soft pocket can leave a single elf for a real spare attempt.

## Verification

```sh
node tests/smoke.cjs
node tests/physics-balance.cjs
```

Both use the game's fixed-step update, real scoring and input handlers in a checked Node VM. The dedicated regression also checks swept contact, separating overlaps, weak touches, momentum loss, one-step carry, actual partial-rack/spare and timed-meter play, curved shot guides, gutters, and the 520-shot grid. The existing match/renderer suite still exercises a full gutter game, a complete mixed strike/spare game, five layouts, practice mode, menus, reduced motion and the 120-tick mooning sequence. Optional native Canvas renders allow visual inspection of the live contact and settled split.

This is the first difficulty pass, intended to make strikes feel earned without making the holiday game punishing. The subsequent mischief update leaves these contact parameters unchanged. The same immediate-release, no-gag grid still produces 148 strikes in 520 probes.
