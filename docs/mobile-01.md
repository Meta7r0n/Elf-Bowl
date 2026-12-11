# EB MOBILE V.01 — Handheld layout checkpoint

**Base:** EB-AUDIO-V.01 at `19cad92e8ab83d1b49c53790b2d831de565631c2`. The audio
and prior physics/clubhouse branches are preserved as independent checkpoints.
No voice rates, sound assets, character designs, bowling physics or scoring
rules changed in this branch.

![Original vs mobile camera composition, at the same stage size and in landscape](mobile-01-preview.webp)

*Actual Canvas renderer frames at representative usable stage rectangles,
not full Safari screenshots. The first pair uses identical 390 × 480 stage
dimensions; the third also shows the additional playable height freed by
the smaller HUD.*

## Mobile audit and fixes

| Problem | Change |
| --- | --- |
| Ten tiny score cells and a long horizontal Practice toolbar used valuable phone height | Compact frame/score chip opens a large ten-frame card; Practice uses a persistent Rack button and a real grid of all thirteen toys. The full score strip and toolbar remain on desktop. |
| The original equal camera split kept the elves too small | Tighter close-up, recentered full rack, enlarged approach/Santa, and a guide near the pin deck that projects the same existing shot path. At the same 390 × 480 stage, the head elf's scale is about 31% larger. |
| Speech bubbles and Santa cards could obscure the action | Handheld views use a protected caption rail with the speaker, Santa's miniature portrait, result, or current-step hint. Both cameras and all existing gag animations remain visible. |
| Landscape wasted height on a full control footer | Dedicated right-side thumb deck with the power meter and two nudge buttons above a wide primary action. |
| Narrow/short in-app or embedded windows can be awkward | Stable profile selection from the browser viewport, with an intentional two-abreast camera fallback (with hysteresis) for exceptionally shallow phone stages. |
| Safari toolbars, notch/home indicator and the score-entry keyboard change usable space | One VisualViewport bridge sets the height and top offset for the game and menus, respects safe areas and keeps the last layout during pinch zoom. Resize is coalesced; held input releases on orientation/layout change. |
| Mobile menus felt like scaled desktop cards | Compact full-height illustrated clubhouse, scrollable content, sticky sheet headers and 44–58px primary touch targets. Sound Desk sliders and slot buttons are easier to use. Audio Lab and all existing settings remain. |
| 120Hz screens could redraw a 60Hz simulation frame twice | Renderer paints after a simulation step or explicit layout invalidation; bounded device pixel ratio and existing sprite/scenery caches retained. |

## Phone controls

- **Play in portrait:** close-up above, approach below, controls fixed to the
  usable thumb area. Drag on the approach or hold the left/right buttons.
  Use the same three-step position, aim/hook, and release controls.
- **Rotate:** on short landscape viewports, the control deck moves to the right
  rather than taking the height away from the lane.
- **Scorecard:** tap the frame/score chip. All ten frames are readable; the
  current shot freezes until Back, including an aim or power oscillation.
- **Practice:** tap Toy box, choose a trick, and the sheet closes before the
  same existing gag starts. Rack remains directly available. The approved
  moon/bear sequences still finish when a reset is queued. Unavailable moves
  and Gentle-mode pranks are disabled consistently.
- **Menus:** scroll within the clubhouse/sheets, keeping the close/back row
  reachable. The visual viewport moves with browser chrome and keyboard.
  A zoomed menu does not trigger a new camera layout.

## Verification

The dependency-free mobile regression runs actual game state and checked
Canvas operations across nine screen/stage profiles (320px compact phones,
short embedded windows, large notched phones, tablets, landscape and
desktop). It verifies a non-overlapping, fully allocated stage, the actual
stationary rack's crown/boot fit, increased camera scale, primary pointer
mapping with page offsets, rotation cancellation of held input, scorecard
pause, all thirteen toy-box actions and their enabled states, keyboard-like
visual viewport shifts, zoom stability, duplicate-frame suppression and
identical live bowling across a portrait → landscape → portrait rotation.

```sh
node tests/mobile.cjs
node tests/smoke.cjs
node tests/physics-balance.cjs
node tests/mischief.cjs
node tests/banter.cjs
node tests/clubhouse.cjs
node tests/audio.cjs
python tools/check-audio.py
```

The earlier balance fixture remains 148/520 strikes (28.5%).
Native raster review covers the close-up, approach, readable rail, bear jaw
pickup, moon hold, Santa reaction and rack service. HTML IDs and local paths
are checked. These are automated layout/state/projection and native canvas
checks, not a physical iPhone or live mobile browser session; the actual
Safari acceptance test is still to be performed on-device.

Deploy only the regular static runtime files including the new
`viewport.js` and `mobile.css`, keeping the existing audio and art paths.
No production deployment or merge is performed by this branch.
