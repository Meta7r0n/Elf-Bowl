# Clubhouse 01 — Santa, sponsors and the night-shift front end

**Branch:** `EB-PHYS-V.01`, following the approved bear-mouth and elf-banter checkpoint.

## Santa gets the last word

The shift boss has five original short reactions: frustration, a retort, a celebratory fist pump, a shocked response to mooning and a near-miss shrug. Each uses an expressive portrait, a matching rear-view body pose, an original line and the existing optional voice/SFX settings. Gentle, Mischief and Wild use separate language pools.

| Behavior | Timing |
| --- | --- |
| First automatic reaction | On one of scored rolls 2–4 |
| Subsequent opportunities | 4–6 scored rolls apart |
| Visible reaction | Up to 132 fixed steps (2.2 seconds) |
| Optional spoken line | After 34 steps, only if the voice is not already busy |

Santa is deliberately less talkative than the elves. The reaction director uses its own deterministic cosmetic RNG and never changes hitboxes, scoring, aim, or power. Reactions run during the normal post-roll service/bear/moon beat rather than extending the turn. A new throw, explicit restart or setting change cancels the current reaction safely. Practice's **Santa reacts** button cycles all five poses.

## Fictional lodge sponsors

All 13 brands in `lodge.js` are invented in-universe businesses. A single catalogue drives three placements: two cached snowbank signs, the clubhouse's manually cycled sponsor panel (also advances on returning home), and the flying red-nosed reindeer with a two-line banner. Examples include Spare Necessities, Yule Be Sorry Towing, Jingle Bell Bearings, Elf & Safety, Kringle’s Bun Warmers and Bells & Balls Polish. Gentle filters out the rowdier ads; Wild enables the full catalogue. There are no real advertisements, external links, network calls, downloads, tracking, or purchases.

Use **Sponsor flyby** in Practice to see the same animated Rudolph flight immediately.

## The new clubhouse

- Original locally rendered key art, using the game's actual ragged elf sprites, the new Santa portrait, and the lodge's winter palette.
- Hero art, two large mode cards, personal best, an attitude indicator, local records, quick utility buttons and the parody sponsor panel.
- Contextual labels accurately distinguish a new game, resume within the current page session, and a completed match. Switching modes is labeled and uses the existing fresh-match behavior. Personal best records completed ten-frame matches even without a named leaderboard submission, and migrates prior locally saved player scores.
- Full pause panel: resume, current frame/score, settings, records, how-to, audio lab, restart and sound toggles. Closing a pause submenu returns to pause rather than unexpectedly unfreezing the game.
- Dedicated settings panel with understandable language and cartoon-effect modes; existing settings and local scores retained.
- Inert gameplay behind menus, keyboard focus containment, Escape/resume, short reduced-motion-aware entrance transitions, safe-area sizes, scrollable mobile panels and a one-row scrollable practice toolbar with a reachable reset.
- Versioned local stylesheet/scripts avoid a mixed cached old/new build. All runtime files remain ordinary static files and run offline after loading.

Rebuild the poster only for art-development work (the WebP is already included):

```sh
node tools/render-keyart.cjs
```

The optional build tool uses `@napi-rs/canvas`; it is not a gameplay dependency.

## Verification

```sh
node tests/smoke.cjs
node tests/physics-balance.cjs
node tests/mischief.cjs
node tests/banter.cjs
node tests/clubhouse.cjs
```

The exact previous 520 immediate-release physics probes still produce 148 strikes (28.5%). The clubhouse regression exercises full real matches, reaction gaps, actual outcome triggers, all five Santa poses, rude/clean sponsor filtering, flyby exit, personal best, settings persistence, pause/submenu return and resuming the exact aim state. Native Canvas review covers the new portrait, body gestures, painted sponsor signs and Rudolph in portrait and landscape. The original ragged cast, two-second moon hold, mouth pickup and rare real-position evasions remain intact.
