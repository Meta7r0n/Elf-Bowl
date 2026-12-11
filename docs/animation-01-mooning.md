# EB ANIM V.01 — mooning beat

Based on the approved **EB-GRFX-V.01** sprite checkpoint. This first animation branch changes only the rear-facing prank and its timing; all ten faces and uniforms, the lane, shot physics, scoring, and other animation behavior remain intact.

[Watch the actual Canvas animation and timing (MP4)](anim-01-moon-hold.mp4)

![Held rear-facing gag at 1.6 seconds](anim-01-moon-pose.webp)

The sample is made from the actual game simulation after two consecutive gutters, at one image every three fixed steps (20 fps). It shows game time, not a slowed-down animation.

## Timing

| Game time after the gag triggers | Pose / action |
| --- | --- |
| 0.00–0.20 s | Turn away |
| 0.20–1.80 s | **1.60 s** fully rear-facing hold, with a small wiggle |
| 1.80–2.00 s | Turn back |
| 2.00 s | Begin the queued rack service (or show final score) |

The 96-frame hold and both 12-frame turns run in the fixed 60 Hz simulation. No detached browser timeout can start the pinsetter early or reset a newer match.

- The existing back-to-back gutter trigger is retained; only standing pins participate.
- Practice's **Mooning** button uses the same pose and timing. If Rack is pressed during the gag, its reset is queued until the pose finishes. Otherwise the player's prior control phase resumes.
- Bowling controls and rack machinery wait, while opening a menu or hiding the tab pauses the timer. A deliberate Restart Match or mode switch cancels any pending continuation.
- Gentle mode uses a covered long-johns version of the same joke. Reduced motion removes the decorative wiggle and turn scaling.
- A final-roll result waits for the gag before the score dialog opens. The roll was already scored once; the pose never changes standing counts.

## Regressions

Run `node tests/smoke.cjs`. Tests verify the precise 96-frame hold, 120-frame total, rack-service start, optional covered pose, menu/hidden-tab pause, practice-queue behavior, restart cancellation, end-of-match dialog timing, and complete matches at 0 and 300. Optional native Canvas screenshots and the preview sequence can be regenerated with `node tests/smoke.cjs --render-dir /tmp/eb-anim --moon-frames-dir /tmp/eb-moon-frames` when `@napi-rs/canvas` is available.

This is a renderer and fixed-step simulation test, not yet a production browser or physical-device test.
