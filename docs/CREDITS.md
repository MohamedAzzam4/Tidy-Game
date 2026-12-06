# Asset credits and provenance

Every asset the Three.js build uses, with its source, licence and attribution
line. Filled in at T0.1 from `origin/3d-first-pass`; a row with "author to
confirm" is **not** cleared for a public deploy until the model page has been
opened and the author recorded.

## Models

| Asset | Source | Licence | Attribution line | Status |
| --- | --- | --- | --- | --- |
| `cassette.glb` | generated in-project on `3d-first-pass` (`godot/fp/assets/`) | project-owned, generated | none required | clear, **not** CC0 (it is not listed in `3d-first-pass:CREDITS.md`) |
| boombox, desk lamp, potted plant x2, hanging plant, wall clock | Poly Pizza | CC-BY | author to confirm on the model page | **pending**: open each model page, record author |
| pliers, screwdriver | Poly Pizza | CC-BY | author to confirm on the model page | **pending** |

## Textures and images

| Asset | Source | Licence |
| --- | --- | --- |
| 64 room/label textures and 32 row tags (`godot/fp/tex/`) | generated in-project by `godot/fp/tools/gen_tex.py`, `gen_tex30.py`, `gen_symbols.py` | project-owned, generated |
| `docs/references/window_sunset.jpg` | shipped with the Godot build | project-owned |
| `docs/references/style-ref-3rd-*.jpg` | the user's own reference images (sent 3 Dec 2026) | user-provided, internal reference only |
| `docs/references/look-target-1st-*.png` | generated during look-dev on 3 Dec 2026 and approved by the user | project-owned, internal reference only |
| `docs/references/godot-look/*.png` | renders of the approved Godot build | project-owned |

## Audio

The recordings ship in `threejs/public/audio/tapes/` as trimmed mono WAV clips.

| Files | Recording | Licence |
| --- | --- | --- |
| `pickup.wav`, `seat.wav`, `clack.wav` | Joseph Sardin, [Cassette Player: Cassette](https://bigsoundbank.com/cassette-player-cassette-s0571.html), BigSoundBank | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `floor-soft.wav`, `floor-hard.wav` | Joseph Sardin, [Plastic cup falling](https://bigsoundbank.com/plastic-cup-falling-s0630.html), BigSoundBank | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |

Milestone, diagnostic, and invalid-action cues are synthesized with Web Audio.
The generated WAVs in `3d-first-pass:godot/fp/sfx/` are reference material.

## Fonts

None bundled. The HUD draws its own glyphs as vectors, as the approved build
does (`godot/fp/hud.gd`).
