# EB GRFX V.01 — graphics and animation audit

**Base:** `Meta7r0n-patch-1v1` at `50ea06f`

**Scope:** First graphical/stability pass. Keep a light, static winter arcade and the existing three-step ten-frame bowling game. Do not add a shuffleboard mode or deploy the site yet.

![New approach and pin-deck camera, portrait rendering, and collision animation](grfx-01-preview.webp)

*Representative software-rendered frames from the actual Canvas renderer. These show the game stage, not a full browser screenshot with the HTML menu and controls.*

## Classic visual reference

The comparison uses the original Windows releases' documented screens and gameplay/animation descriptions, not the later handheld ports and not extracted assets. It is an art-direction reference; source graphics, animation frames, dialogue, levels and characters were not copied.

| Reference | Readable design principle | Application in this branch |
| --- | --- | --- |
| **Elf Bowling (1999)** | A fixed behind-the-lane view, a clearly framed rack, timed release, and animated reactions between attempts. The archived screens show the rack being set, a ball traveling, and a sweep after the hit. | Keep the clean bowling silhouette. Improve the shot line, face/pose readability and rack-service animation in our two existing views. |
| **Elves in Paradise: Elf Bowling 2 (2000)** | The sequel is a shuffleboard arcade game, with a deck, highly legible scoring zones, launch/scoring phases and scene changes between rounds. | Use the same general principles of clearly separated phases, stable camera framing, visible movement and readable score feedback. Do not reproduce the ship, scoring layout or sequel mechanics. |

References:
- MobyGames: [Elf Bowling (1999), Windows](https://www.mobygames.com/game/30405/elf-bowling/); [rack screen](https://www.mobygames.com/game/30405/elf-bowling/screenshots/windows/254795/); [ball screen](https://www.mobygames.com/game/30405/elf-bowling/screenshots/windows/254800/); [rack sweep screen](https://www.mobygames.com/game/30405/elf-bowling/screenshots/windows/254797/).
- MobyGames: [Elves in Paradise: Elf Bowling 2 (2000), Windows](https://www.mobygames.com/game/30417/elves-in-paradise-elf-bowling-2/); [Windows screenshots and round changes](https://www.mobygames.com/game/30417/elves-in-paradise-elf-bowling-2/screenshots/).

## Findings in the starting branch

The starting project was a 4,114-line single HTML file. Its two-cam design, bowling rules, custom-audio mixer, and practice triggers were useful foundations. Inspection of the renderer, simulation and representative base Canvas frames found:

| Area | Before | GRFX 01 |
| --- | --- | --- |
| Cast | Small, largely identical illustrations whose feet and faces overlapped in the close-up | Four original painted clockwork-toy palettes, numbered jackets, blinking eyes, articulated mittens, cap and winding-key poses |
| Stage | Flat snow/ice, simplified mountains and a dark opening; overhead claws always visible | Lantern Lodge: maple lane, snowy village and trees, decorated foreground spruces, warm window light, grounded shadows and clearer pin spots; machinery appears only during rack service |
| Bowler | Front-facing cropped torso at fixed screen coordinates, with a separately drawn rolling ball | Rear-view full-body pose tied to the approach projection, visible boots, wind-up, nearest-hand release and follow-through |
| Pin animation | A damped tilt could leave a knocked pin substantially upright; physical pile-up put sprites behind the pit | Timed tilt to a sideways pose; eased, bounded visual travel; separate ground shadows, impact stars, short squash/stretch and a visible settling pose |
| Ball / aiming | Short approximate path did not use the selected power; ball was always painted on top of the rack | Shared shot/preview integrator, gutter-aware path, perspective scale, ornament-like rolling sprite, trail and depth-sorted objects |
| Gags | Several borrowed-style sight gags, stale timed callbacks, and head/art that could remain detached | Original toy routines: spring misfire, winding-key turn, cap spring recovery, courier cart, hopping toys, lantern and gifts; effects finish and reset with the rack |
| Score and controls | HUD and bottom buttons over the game; portrait playfield clipping and an always-visible minimap | Real header scorecard and control footer, camera mat labels, pin count, aim/power meter, shorter landscape controls, safe-area spacing |
| Rendering cost | Both full backgrounds and all vector details redrawn every frame | Two dimension/DPR-keyed scenery surfaces, cached sprite bases and ball, capped particles, deterministic shake, bounded DPR, pause rendering under menus and hidden tabs |
| Input / state | Menus did not consistently pause aiming; a canceled touch or sandbox reset could leave stale state | Pointer capture/cancel/blur handling, overlay pause, no repeated-key release, complete reset and scheduled courier state cancellation |

A small scoring-related correction accompanies the animation work: the decorative courier no longer removes a live scoring pin, and a miss is distinguished from an actual gutter. Core scoring and shot physics are retained; the preview and rolling ball use the same pre-impact path. The tenth-frame scorecard now properly displays a spare following a strike and a zero-pin bonus roll.

## Verification

- JavaScript syntax checks and HTML ID/asset-reference checks.
- Dependency-free Node smoke test: keyboard/pointer paths, overlays and frozen aim, exact preview/roll center matching, pin falls, practice triggers, rack reset during a sweep and during ball flight, score submission/reopening, audio-studio UI, reduced motion, cache reuse and five viewport shapes/resolutions.
- Full live fixed-step matches in the harness: **20 gutter shots** completed ten frames at 0; **12 centered shots** completed the strike/bonus path at 300. Separate USBC-like scoring regressions included 150 for all spares and the tenth-frame strike/zero/spare display.
- Actual Canvas raster samples reviewed at 1x and 2x, including desktop, tall phone, landscape phone and 320-pixel compact layouts; idle, approach/aim, wind-up, collision, settled, rack service and toy event frames.

**Not yet verified on a physical iPhone/Safari or a production web host.** The local code and raster harness tests are not a real browser integration/audio playback test. Before the seasonal launch, run the game in Safari and desktop Chrome, rotate the phone during a match, load custom audio, test touch/keyboard, and then serve it at its intended website path. No production deployment was performed in this branch.

## Follow-up — ragged late-shift sprite pass

The foundation's clean smiling toy sprites were too polished for the intended arcade personality. This focused sprite revision replaces those faces and costumes with ten original, scruffy workshop elves while keeping the same prop/art direction elsewhere.

![Latest face revision, same phone pin-deck frame](grfx-01-ragged-preview.webp)

[Individual ten-character sprite roster](grfx-01-ragged-roster.webp)

- Distinct wry, cheeky, loopy and dazed expressions, asymmetric eyes, crooked teeth, rosy cheeks and noses, stubble and scraggly hair. The latest face pass retains the signs of overwork but replaces the previous dour expressions with silly mischief.
- Torn hems, uneven scarves and caps, patched fabric, dull hardware, mismatched work shoes, scuff marks and earthy uniforms.
- Revised reverse views, worn gloves and cap art complement the existing panic, fallen, turning and spring-cap poses. Existing limbs, anchors, fall geometry, pose timing and collisions are unchanged.
- Detailed static bodies, caps and facial poses are cached separately and deterministically. Art detail does not require new per-tick surface allocation.

The facial follow-up is art only; the existing blink, panic, fall and turning pose selection, timing and sprite anchors stay unchanged. The full GRFX 01 smoke suite still passes, including the 20-roll gutter match and the 12-strike perfect game. Additional sprite tests cover all ten IDs, front/back views, face-state overlap, cap lift, blink/turn cycles and bounded cache reuse. Actual Canvas renders were also inspected at desktop and phone layouts. This pass does **not** change the game rules, scene, Santa, UI, audio or animation timing; character animation polish remains a separate next pass.
