# Aangan sounds

**Real recordings only. Nothing is synthesised.** All are CC0 (public domain): no attribution needed.
Files: `nestly-web/public/sounds/*.m4a` (about 180 KB in total, AAC). They are built by `node tools/sounds-build.mjs <dir>`: each recording is trimmed, normalised and given a short fade in/out (no clicks or pops).
Test page (play each one, change the level): **`/sounds.html`**.

No `door-creak.mp3`, `door-latch.mp3` or `courtyard.mp3` of your own was in the project, so these Kenney / OpenGameArt recordings are used. If you add your own files later, say so and I'll swap them in.

## Sources
| File | Recording | Source | Licence |
|---|---|---|---|
| `latch` | `metalLatch.ogg` | Kenney "RPG Audio" (kenney.nl, mirror on opengameart.org) | CC0 |
| `creak1`, `creak2`, `creak3` | `creak1/2/3.ogg` | Kenney "RPG Audio" | CC0 |
| `thud` | `doorClose_2.ogg` | Kenney "RPG Audio" | CC0 |
| `courtyard` | `birds-isaiah658.ogg` (birdsong, 12 s loop) | "Ambient Bird Sounds" by isaiah658, opengameart.org | CC0 |
| `tok` | `bookPlace1.ogg` | Kenney "RPG Audio" | CC0 |
| `whoosh` | `clothBelt.ogg` (soft cloth swish used as an air whoosh) | Kenney "RPG Audio" | CC0 |
| `chime` | `confirmation_002.ogg` | Kenney "Interface Sounds" | CC0 |
| `bell` | `metalPot1.ogg` (a real metal ring; played slightly lower) | Kenney "RPG Audio" | CC0 |

Honest note: Kenney's free packs have no long temple-bell or wind-chime recording, so `bell` is the clean ring of a metal pot, played a little deeper, and `chime` is a short interface chime. If you want something richer, send me a CC0 file.

## When each sound plays
**Intro** (full level; only after the visitor taps "Step in"; with no tap the doors open silently):
| Moment | Sound |
|---|---|
| Latch lifts (about 0.85 s after Step in) | `latch` |
| Doors swing open, about 2 s | `creak1` → `creak2` → `creak3` chained, played at 0.85 speed (slower, deeper). Loudness follows the door's speed: louder while moving, fading as it settles |
| Doors settle | `thud` (low, soft) |
| Camera glides into the courtyard | `courtyard` birdsong fades in; it fades out over 3 s once the homepage appears |
| Double-tap the closed door (easter egg) | `tok` twice (knock-knock) |

**Everywhere else** (very quiet, about -20 dB under the intro; everything else in the app is silent):
| Moment | Sound |
|---|---|
| Opening a listing ("Step in") | `tok` + `whoosh` |
| Saving a favourite | `chime` |
| A visit is booked | `bell` |

## Rules (in `nestly-web/lib/sound.js`)
- Web Audio API; every file is fetched and **decoded ahead of time**, so playback is instant.
- Sound starts only after the first tap or key press (a browser rule). The **speaker button in the nav** mutes and the choice is remembered (`localStorage`).
- Silent when the tab is hidden. The same sound never stacks on itself. Sound is decoration only.
- Android phones get a 10 ms vibration on taps that have a sound.
