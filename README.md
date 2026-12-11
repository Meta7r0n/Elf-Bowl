# North Pole Strike! — Winter Arcade

A small, static Christmas bowling game. Bowl a ten-frame match or try the clockwork cast in the practice toy box. The **EB GRFX V.01** graphics branch gives the game its own illustrated winter-lodge identity.

The **EB ANIM V.01** branch adds a timed mooning prank on top of the approved graphics checkpoint. See the [animation timing notes and demo](docs/animation-01-mooning.md).

The **EB PHYS V.01** branch builds on that animation checkpoint with tighter, momentum-based pin carry, rare stagger/dodge moves, a four-legged polar bear mouth pickup and rude elf reactions. See the [physics balance notes](docs/physics-01-balance.md) and [mischief animation notes](docs/mischief-01.md).

The **Clubhouse 01** update on the same branch adds an illustrated arcade lobby, a proper pause/settings flow, rare Santa reactions and fictional in-world advertisements. See the [clubhouse notes](docs/clubhouse-01.md).

The **EB AUDIO V.01** branch adds Sound Desk 01: original synthesized foley and character dialogue, a 16-bar adaptive lounge soundtrack, spatial rolling/impact sounds, and an expanded sound mixer. [Sound design notes](docs/sound-desk-01.md) · [33-second listening demo](docs/sound-desk-preview.mp3).

The **EB MOBILE V.01** branch improves handheld screen use: tighter cameras, a compact score HUD, a touch-sized Practice sheet, responsive menus, and a right-hand control rail in landscape. See [mobile layout notes and camera preview](docs/mobile-01.md).

## Play and serve

Serve the repository root with any static web host. No installation, bundler, API, CDN, or downloaded game art is required.

For a local test:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000/`. The public build consists of `index.html`, `styles.css`, `mobile.css`, `viewport.js`, `lodge.js`, `audio.js`, `game.js`, `graphics.js`, and the entire `assets/` directory. Keep their relative paths intact when deploying to a website subdirectory.

- **Position:** drag on the approach or hold the left/right controls; lock position.
- **Aim & hook:** watch the moving aim marker and shot preview; adjust hook and lock aim.
- **Release:** choose power and bowl. Space/Enter advances the controls; A/D or the arrow keys adjust position/hook.
- **Strike tip:** find the pocket on either side of the head elf. Good aim and power matter; a center hit can leave a split.
- **Mischief:** an occasional elf lurches or sidesteps on a first ball. Spare attempts stay planted. When the last elf falls, the polar bear carries a fallen elf away in its jaws before rack service.
- **Banter:** Mischief adds actual single/double middle fingers, belches, raspberries and crude heckling. Wild raises the frequency and language; Gentle filters these out.
- **Santa & sponsors:** the boss occasionally snaps back, celebrates, or reacts to the crew; original parody ads decorate the snowbanks and Rudolph's flybys. No real advertisers or tracking.
- **Practice:** on a phone, tap Toy box for the full grid of tricks and Rack for reset; on desktop, the same actions are in the horizontal tool bar. Try Shuffle, Dodge next, Bear demo, Bird, Double bird, Burp, Santa reacts and Sponsor flyby.
- **Phone:** both cameras fit the usable viewport; the lower thumb deck moves beside the lane when rotated. Tap the frame/score chip to pause and read the complete ten-frame sheet.
- **Menus:** the clubhouse displays the saved personal best and resumes an in-progress match. Pause, settings, records and the audio lab keep the simulation frozen until explicit resume.
- **Sound Desk:** tap Enable sound on the clubhouse, or just start a match. Audio lab has master, foley, music, dialogue and atmosphere controls, nine audition pads and local custom audio slots. The music and spoken lines are in the shipped build; no cloud speech service is required.

The two cameras adapt to the available screen. The game keeps its scorecard, local high scores, practice mode, audio settings and custom audio slots. Scores and preferences are local to the browser, not a shared online service.

## Repository layout

| File | Role |
| --- | --- |
| `index.html` | Accessible controls, scorecard and menus |
| `styles.css` | Original lodge theme, desktop layout, colors, controls and motion preferences |
| `mobile.css` | Handheld HUD, controls, scorecard, Practice sheet and responsive menu layout |
| `viewport.js` | Visual viewport/safe-area bridge and stable layout profiles |
| `graphics.js` | Original vector art, sprite and scenery caches, transforms, camera projection and effects |
| `game.js` | Fixed-step simulation, scoring, input, menus and synchronized audio cue hooks |
| `audio.js` | Independent sound engine, sample scheduling, five-channel mixer and lifecycle handling |
| `assets/audio/*.js` | Nine generated local MP3 reels; no external requests or audio downloads at play time |
| `tools/build-audio.py` | Reproducible original DSP/score and local synthetic voice build |
| `tools/check-audio.py` | Real MP3 decode, clipping/seam checks and audition reel renderer |
| `lodge.js` | Original fictional sponsor catalogue and banter-mode filter |
| `assets/lane-mark.svg` | Original arcade emblem |
| `assets/lodge-keyart.webp` | Original illustrated clubhouse poster using the game's sprites |
| `tests/smoke.cjs` | Automated game/renderer smoke and regression test |
| `tests/physics-balance.cjs` | Contact solver, spare, shot timing and 520-shot balance regression |
| `tests/mischief.cjs` | Movement cadence, real dodge contacts, bear pickup/exit and rack continuations |
| `tests/banter.cjs` | Gesture cadence, mode filters, miss/partial reactions and jaw-locked carry geometry |
| `tests/clubhouse.cjs` | Santa cadence, sponsor rotation, menu state and pause/resume |
| `tests/audio.cjs` | Sound manifest, Web Audio contract, live cue timing, voice priorities, mix and cleanup |
| `tests/mobile.cjs` | Phone/tablet profiles, camera fit, viewport changes, touch, scorecard, toy box and rotation regressions |
| [Graphics audit](docs/graphics-audit.md) | Reference comparison, before/after findings, and verification |

## Check the build

```sh
node --check graphics.js
node --check game.js
node --check lodge.js
node --check audio.js
node --check viewport.js
node tests/smoke.cjs
node tests/physics-balance.cjs
node tests/mischief.cjs
node tests/banter.cjs
node tests/clubhouse.cjs
node tests/audio.cjs
node tests/mobile.cjs
```

The tests use Node's built-in modules and a checked canvas/DOM harness. No runtime or test dependency installation is needed. It also supports optional actual Canvas images when `@napi-rs/canvas` is installed:

```sh
node tests/smoke.cjs --render-dir /tmp/north-pole-strike
```

The optional audio-build workflow (not required to play or deploy) uses Python, NumPy, SciPy, Node and FFmpeg with Flite/LAME support. See Sound Desk 01 for commands.

This is an original holiday bowling project, not an official release of the historical Elf Bowling series.
