# Sound Desk 01 — Last Call at the North Pole

**Branch:** `EB-AUDIO-V.01`, based on the approved Clubhouse 01 commit
`06a4ebde82e9ff40cdd23ebc878a299b683c1c17`.
The previous `EB-PHYS-V.01` branch remains the independent graphics,
animation, physics and clubhouse checkpoint.

[Listen to the 33-second demo](sound-desk-preview.mp3). This is an authored
soundboard montage of the shipped assets, not gameplay capture. It introduces the
jukebox, then demonstrates a pocket hit, strike, bear cleanup, elf/Santa
dialogue and rude gags, gutter roll and fake radio advert.

## The sound palette

The lodge is supposed to sound like a long shift in a wood-paneled bowling
alley, not a spotless toy shop. All foley and the score are original synthesized
assets; all character lines are the game's own dialogue performed by local
Flite synthetic speakers, then pitch/rate shaped, softened and mixed. No
historical game sounds, commercial recordings, live speech service or external
audio assets are used.

| Layer | Design |
|---|---|
| Bowling | Heavy ball release, wooden lane rumble, resonant gutter scrape, pit thud, different glancing/direct/domino impacts, occasional pan-positioned yelps |
| Crew | Ragged chuckles, muffled grumbles, scuffed boots, dodge squeals, belt/fabric mooning, burps, lip buzzes, gas, spring pops |
| Santa | Low throw huff, dry muttering, surprise, laughter and all 41 contextual lines; original reaction cadence retained |
| Polar bear | Entrance growl, six timed heavy footsteps, jaw snap, muffled elf protest at coat pickup |
| Lodge radio | Bell flybys and all 13 fictional sponsor announcements, band-limited to sound like a little PA |
| Score | Distinct strike, spare, gutter, final and quiet menu/lock cues |
| Atmosphere | Low stove/machinery hum, wind through the lodge and distant room texture |
| Music | **Last Call at the North Pole**, original 108 BPM 16-bar swing/shuffle. Upright-style bass, brush kit, warm organ voicings, vibraphone/celeste-like lead and sparse sleigh bells. No pre-existing carol melody. |

The sample manifest includes **196 indexed one-shots and lines**: 86 foley and
music/UI stings, 56 elf lines, 41 Santa lines and 13 radio spots. Five separate
loops cover the wood lane, gutter, room bed and two perfectly aligned music
stems. All nine MP3 reels are embedded in local JavaScript (about 2.4 MiB
before transfer compression, 1.8 MiB of actual compressed audio). No fetch is
needed, including when opening the game from local files.

## How it plays

- The clubhouse uses the fuller melody-and-rhythm arrangement. During active
  bowling, the lead becomes subtle and the backing remains; pause and Audio
  lab use intermediate mixes. The two stems start at the same audio clock
  position and crossfade gains without restarting the phrase.
- The ball's real speed, lane/gutter state, depth and lateral position shape
  the rolling timbre, pitch, level, and stereo position. Hit cues follow
  actual topples. New sound calls never create a hit or move an elf.
- One reaction voice lane prioritizes the boss and contextual heckling over
  idle chatter and sponsor announcements. Idle dialogue has a 10.5-second
  gap; ads are eligible only once per visible Rudolph pass, while lining up.
  Busy dialogue is skipped rather than queued behind the animation. A voice
  lowers the music until it finishes or is canceled.
- All words are prerecorded synthetic clips matched to the existing caption
  strings. The four elf pitch/rate variations are based on the speaking elf's
  ID. Gentle, Mischief and Wild still choose their own dialogue; changing
  attitude cancels the previous line and preview.
- Santa still reacts first on scored roll 2–4, then every 4–6 scored rolls.
  His cue follows the same animated pose; he is never promoted to a
  constant announcer.
- A full clearance still scores before the 140-tick bear scene. Footsteps
  and the jaw/carry sounds are keyed to that existing animation; the two
  seconds of mooning and every rack-service continuation remain unchanged.

## Sound desk

On the clubhouse, **Enable sound** is an explicit browser audio unlock.
Play also unlocks it. There is no autoplay before interaction. From the lobby
or pause, open **Audio lab** for the five-channel mix (Master, SFX, Music,
Dialogue, Atmosphere) and four independent toggles. The quick SFX toggle
mutes the world, including dialogue and room tone; the SFX slider itself
does not alter the separate dialogue volume. Settings save locally.

The nine audition pads preview the actual samples: rolling surfaces, impacts,
an elf, Santa, the current sponsor, bear pickup, bad manners, strike and the
jukebox. They never advance game time or change scoring. Stop preview cancels
the current audition without turning off background music. Their sounds
respect the current mute and attitude settings.

Existing local sample slots remain. Import up to six clips per slot, 16 MB per
file, one-shots at most 18 seconds and music up to three minutes, with a
40 MiB decoded-audio cap for the whole session. Multiple loaded variations
rotate using sound-only randomness. Clear a slot or restore all originals
without resetting the match; uploads are never sent anywhere. Loaded files
are session-only; preferences persist.

## Stability and build

`audio.js` owns Web Audio initialization, decoding, node lifetime, spatial
mixing, limiting and sound-only randomization. Reels decode once after the
first gesture, sequentially to limit mobile load spikes. Audio buffers are
retained at authored rates (24 kHz dialogue, 32 kHz foley/music) when
supported; full-rate decoded buffers remain usable if compact allocation
fails. Standard MP3 plus guarded one-shot regions and cyclic loop padding make
the bank independent of device speech voices and network services. Missing
or broken reels fall back to quiet procedural effects or music; visible
captions and gameplay still work.

Mutes, pause, tab hiding, context interruptions, rack reset and closing a
preview release or fade the appropriate sources. No stale delayed voice or
preview is carried into another scene. A compressor and peak guard limit
dense collisions; 24 transient voices maximum (seven impact voices).

The optional developer tools reproduce and verify the original assets.
The generated scripts and MP3 preview are already committed: **no build step,
Python, Node, Flite or FFmpeg is needed to host/play the game**.

```sh
python tools/build-audio.py
python tools/check-audio.py --preview
node tests/smoke.cjs
node tests/physics-balance.cjs
node tests/mischief.cjs
node tests/banter.cjs
node tests/clubhouse.cjs
node tests/audio.cjs
```

The original five game regression suites pass. The 520-shot immediate-release
balance fixture remains exactly **148 strikes (28.5%)**. The new audio
integration uses checked Web Audio test nodes, tests the actual packaged
manifest, priorities/ducking, all five mix controls, persisted mutes,
gesture unlock/retry, background/foreground lifecycle, live collision and
bear event cues, preview cancellation, custom replacement and bank failure.
It also compares actual sampled physics outcomes and positions with audio on
and off. The native FFmpeg check decodes every reel, checks all sample spans
and silence guards, peak levels, loop seams and music alignment. The demo
mix measures -17.1 LUFS integrated with -2.2 dBFS true peak.
Device/browser listening remains a separate acceptance check.
