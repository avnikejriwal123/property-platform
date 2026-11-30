# Aangan sounds

All sounds are **CC0 / our own synthesis**: no attribution is required, no licence conflicts.
Files live in `nestly-web/public/sounds/` (about 170 KB in total). They are built by `node tools/sounds-build.mjs <kenney-dir>`.

Formats: every sound ships as **.m4a (AAC)**; the three Kenney recordings also ship as **.ogg** (the unprocessed originals) for browsers without AAC.
(No MP3 encoder was available on the build machine; AAC plays in Chrome, Edge, Safari, Firefox and Android.)

## Sources and licences

| Sound | Source | Licence |
|---|---|---|
| `latch` (door latch click) | Kenney "RPG Audio": `metalLatch.ogg` (mirror: opengameart.org/content/50-rpg-sound-effects) | CC0 |
| `creak` (soft wooden door creak) | Kenney "RPG Audio": `creak1.ogg` | CC0 |
| `door` (wood movement under the creak, played quietly) | Kenney "RPG Audio": `doorOpen_1.ogg` | CC0 |
| `whoosh`, `stepin` (airy whoosh) | Synthesised: filtered noise sweep (Web Audio API, `tools/sounds-build.mjs`) | ours (CC0) |
| `ambience` (courtyard birdsong + faint wind chime, 2.6 s) | Synthesised: sine chirps, bell partials, quiet wind noise | ours (CC0) |
| `pop`, `tick`, `click`, `micOn`, `micOff`, `voice`, `shimmer`, `success`, `bell`, `error` | Synthesised tones and bells (sine/triangle partials) | ours (CC0) |

Kenney (www.kenney.nl) packs are CC0: https://creativecommons.org/publicdomain/zero/1.0/ . Credit is not required, but appreciated.

## When each sound plays

| Moment | Sound | Level |
|---|---|---|
| Intro, tap on "Step in": latch lifts | `latch` | intro (full) |
| Intro, doors start to swing | `creak` + `door` (quiet) | intro |
| Intro, camera moves through the doorway | `whoosh` | intro |
| Intro, courtyard cross-fades to the page | `ambience` (2.6 s, fades out) | intro |
| Opening a listing or the tour ("Step in") | `stepin` | UI (-20 dB) |
| Saving a favourite (heart) | `pop` | UI |
| Adding / removing a home to compare | `tick` (lower pitch when removing) | UI |
| A filter chip appears (new search) or is removed | `click` | UI |
| Microphone starts / stops listening | `micOn` (rising) / `micOff` (falling) | UI |
| A voice search returns its results | `voice` (warm chime) | UI |
| A visualizer picture is revealed | `shimmer` | UI |
| A verified listing opens: the tick, then a warm chime | `tick`, `success` | UI |
| A visit is booked | `bell` (soft temple bell) | UI |
| Any error message | `error` (low, gentle tone) | UI |

## Rules (all implemented in `nestly-web/lib/sound.js`)
- Web Audio API; every file is fetched and **decoded ahead of time** (when the browser is idle), so sounds play instantly.
- Sound starts only after the visitor's **first tap or key press** (a browser rule). If sound isn't unlocked yet, nothing plays and nothing breaks.
- The **speaker button in the nav** mutes / unmutes; the choice is remembered (localStorage `aangan_sound`).
- Never plays while the tab is hidden; never stacks the same sound on itself.
- Sound is decoration only: nothing important is shown only by sound.
- Android phones get a 10 ms vibration (`navigator.vibrate`) on taps that have a sound.
- The intro plays with sound only if the visitor taps "Step in". If nobody taps within 3 seconds the doors open silently.
