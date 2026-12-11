# EB PHYS V.01 — occasional crew mischief and bear pickup

**Branch:** `EB-PHYS-V.01` (in-place update to the approved physics checkpoint).

## The unsteady crew

Two short movement events use the actual world-space elf position, not a fake visual offset. The same collision solver tracks the planted feet. The ordinary idle sway, existing faces, and costumes are retained.

| Event | Automatic cadence | Action |
| --- | --- | --- |
| Drunken shuffle | First opportunity after 5.5–8 seconds of eligible ready time; subsequent opportunities at least 10–14 seconds apart | One exposed elf lurches out, stumbles back, and returns to its spot over 84 steps (1.4 s). |
| Evasive sidestep | One opportunity every 5–7 first balls on full racks | Predict the incoming path; a threatened elf prepares for 8 steps, sidesteps for 14, and recovers. |

- Only one elf may make a physical move per first ball. A completed shuffle uses that ball's movement opportunity too. A dodge opportunity can be skipped if there is no real threatened elf (including gutterballs), so the actual cadence is lower than the maximum.
- The maximum lateral distances are 0.13 world units for a shuffle and 0.16 for a dodge. Even at the largest displacement there is room between standing footprints. No hitbox enlargement or change to `PIN_PHYSICS`.
- Shuffles do not start during the power meter and settle at the visible position if the player releases mid-step. Evasions start well before the first possible hit; they are not last-frame teleports or guaranteed escapes.
- Second-ball/spare attempts never start a new shuffle or dodge. Pausing, hidden tabs, and the mooning sequence pause the choreography. Reduced-motion preferences suppress the exaggerated visual footwork and sway, while retaining the real lateral position.

## The actual polar bear pickup

The old ambient cart spawned after a few frames and displayed a generic spare toy. It has been replaced by a fixed-step post-clearance sequence, only when the last standing elf has fallen (strike, spare, or clearing a bonus rack). The latest revision replaces the upright attendant with an original natural four-legged polar bear silhouette, independent leg strides, a bowed neck, animated jaws and a grip on the fallen elf's coat.

| Phase | 60 Hz steps | Duration |
| --- | ---: | ---: |
| Pad in to a visible fallen elf | 56 | 0.93 s |
| Lower the head, grasp with the jaws and lift | 28 | 0.47 s |
| Carry the same elf off the deck | 56 | 0.93 s |
| **Total added beat** | **140** | **2.33 s** |

The roll is scored once before the bear enters. During the lift, exactly one fallen elf's original numbered sprite transitions from its resting pose into the bear's mouth, with a short eight-tick alignment and an exact jaw anchor afterward in both cameras. The bear approaches in the orientation of the fallen elf so it does not flip upright during the lift. The elf is removed from normal deck rendering and carried off as the bear walks away on all fours. The sequence must finish before rack service (or the final score dialog). No standing elf is taken, and no pin count changes after scoring. Gentle mode also includes the non-gory fabric grip.

The approved mooning hold remains 120 steps including both turns. The two gag sequences cannot overlap. Explicit match restart cancels any pending continuation.

## Bad manners

The former bird gag only used the generic flailing arm pose. New single- and double-bird gestures raise a distinct middle finger, with curled fingers, patched glove cuffs and a held, front-facing hand. Belches and raspberries have new mouth poses and synthesized sounds; gas and the existing three-survivor misfire use illustrated stink clouds. All new quips are original Santa-directed heckles.

| Banter mode | Idle gesture timing (ready time) | Outcome reaction |
| --- | --- | --- |
| Gentle | None | No new crude gestures or rude lines |
| Mischief | First after 1.75–3 s; then gaps of 3.5–5.5 s | First miss gets a bird when a speaker is available; 70% of eligible partial-roll opportunities |
| Wild | First after 1.08–2.17 s; then gaps of 2.42–4 s | First miss gets a bird; 92% of eligible partial-roll opportunities and more double birds, stronger language |

One gesture at a time, with a separate cosmetic scheduler. Outcome reactions begin after the last contact has settled and can play into the existing claw descent without adding another rack delay. Double gutters keep the approved mooning hold; three survivors keep the misfire chain. Gestures never change pin x/z positions, collision radii, the score or the rare physical movement cadence. Switching to Gentle clears an in-progress crude gesture and its speech bubble. Reduced motion keeps the hand pose readable without extra wagging.

## Try it on demand

In **Practice & Toy Box**, Shuffle visibly staggers one elf on a full first-ball rack; Dodge next queues an evasion for the next threatened shot; Bear demo stages a no-score fall and then runs the same pickup before restoring the rack. Bird, Double bird, Burp and Misfire preview the crude gags (disabled in Gentle). The normal game always uses the automatic cadence and the genuine full-clear trigger.

## Verification

```sh
node tests/smoke.cjs
node tests/physics-balance.cjs
node tests/mischief.cjs
node tests/banter.cjs
```

- The immediate-release 520-shot non-gag physics comparison is unchanged: 148 strikes (28.5%), no dead-center or soft straight strikes. A real stepped-away head elf avoids a glancing ball that hits it without the move. A dodge can also be unsuccessful; the outcome still comes from the collision model.
- Cadence regression: 28 eligible first balls produced only four automatic dodge events (balls 5, 11, 16 and 23 for the fixture seed).
- Tests cover movement bounds, paused animation, real contact, second-ball/gutter exclusions, strike/spare/final-rack scoring, the actual carried pin ID, pickup/exit, safe reset and unchanged mooning timing.
- Native Canvas verification inspected shuffle steps, dodge wind-up through contact, and the bear approach/lift/carry/exit in phone and desktop views.
- Eight seeded 30-second idle fixtures per setting averaged 5.25 bird gestures in Mischief, 7.38 in Wild and zero in Gentle. Across 24 real dead-center/partial throws per setting, survivor reactions occurred on 18 Mischief and 23 Wild throws (zero Gentle); all remained eight-pin rolls. Geometry regression verifies the exact mouth attachment after alignment, in both travel directions and both cameras.
