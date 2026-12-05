# Approved 3D look — Godot first-person build (authoritative)

Extracted 2026-12-05 from `origin/3d-first-pass` (`godot/fp/*`), the build that
produced every image in `docs/references/godot-look/`. Every constant below
carries its file:line. When a document and this file disagree, this file wins
because these are the values that rendered the images the user approved.

**Superseded:** `docs/references/art-direction-godot.md` described the earlier
orthographic tabletop build (AgX, directional rig, 104x72, top-down). It was
deleted from `docs/references/` because three reviewers and the planning draft
mistook it for the approved look. It still exists in git history on
`origin/3d-first-pass` if anyone needs the archaeology.

## Ink

| Use | Value | Source |
| --- | --- | --- |
| **Visible outline line** (depth-edge pass) | linear `(0.0252, 0.0110, 0.0075)` = sRGB ~ `#2D1C16`, the directive's `#2C1B15` | `sh/ink_depth.gdshader:10` (ink uniform default), drawn by `room.gd:801-816` (`_depth_ink`) |
| Hull backstop ink (never the visible line) | `#2b1a12` | `style.gd:5` (`INK`), hull only, `style.gd:28-31` |
| Warm ink variant | `#3a241a` | `style.gd:6` (`INK_WARM`) |
| Printed symbol ink on cassette labels | `#2C1B15` | measured, 100% of opaque glyph pixels in `godot/fp/tex/symbol_star.png` and `symbol_moon.png` |

The ink that draws the approved image is the depth-pass ink, and it measures
`#2D1C16`, i.e. the directive's `#2C1B15` within a rounding step. `#2b1a12`
is the inverted-hull backstop: present in the material stack, not the line the
user sees. Corrected 2026-12-05 after reading every shader; the earlier
version of this table had the two swapped (see `godot-inspection.md` F1).

## Outline technique

Screen-space ink pass draws the visible line; per-mesh inverted hulls are a
thin backstop only.

- `style.gd:28-30`: "Hull ink is now a backstop only: the screen-space ink pass
  (sh/ink_post.gdshader) draws the visible line, so hulls stay thin to avoid
  double/dotted edges." `HULL_SCALE := 0.12` (`style.gd:31`).
- Shaders present: `sh/ink_post.gdshader`, `sh/ink_depth.gdshader`,
  `sh/outline.gdshader`, `sh/toon.gdshader`.
- The visible line is `sh/ink_depth.gdshader`: a full-screen quad 0.5 m in
  front of the camera (`room.gd:801-816`), thickness `1.30`, strength `0.74`,
  luminance gate `0.02-0.26`, and a saturation/contrast lift of `1.10/1.14`
  (`ink_depth.gdshader:11-21`).
- `sh/ink_post.gdshader` is present but its line strength is set to `0.0` in
  the approved scene (`room.gd:826-827`: "the line now comes from the depth
  pass; this pass only grades the colour"), so all it does is grade at
  saturation `1.02` / contrast `1.08` (`ink_post.gdshader:12-13`).
- Tapes carry no outline in the approved look (Dec 3 look-dev decision,
  `/memory/workstreams/active/tidy-tapes-redesign.md`: "no outlines on tapes").

## Tone mapping

`room.gd:233-234`: `e.tonemap_mode = Environment.TONE_MAPPER_ACES`,
`e.tonemap_exposure = 0.80`. The approved renders come from this baked
environment (`room.gd` bakes `room.tscn`; `photo.gd` shoots the preset
cameras). `NOTES.md:162,177` records the same choice through two tuning
rounds (ACES 0.92, then 0.86, final 0.80). The `look_test.gd` / `probe*.gd`
LINEAR environments are tuning harnesses, not the look. The Dec 3 look-dev
record also says ACES.

Note for the record: the old ortho doc said AgX, and two reviewers repeated
that; the build says ACES. Per the standing rule "the build is what he approved
with his eyes", ACES 0.80 is the value.

## Palette

`style.gd:10-15`, `SHELL` (12 muted shells, measured off the concept
`image-6dc68573.jpg`):

| idx | hex | name in source comment |
| --- | --- | --- |
| 0 | `#b25449` | brick red |
| 1 | `#c08374` | dusty rose |
| 2 | `#e0a93f` | mustard |
| 3 | `#c08a3e` | ochre |
| 4 | `#8fa173` | sage |
| 5 | `#4f8a86` | teal |
| 6 | `#5b7fa6` | denim |
| 7 | `#6f7f96` | slate |
| 8 | `#7d4f68` | plum |
| 9 | `#9c7b8a` | mauve |
| 10 | `#e8d6b4` | cream |
| 11 | `#4a4038` | charcoal |

**Gameplay mapping** (`game_data.gd:13`): `GAME_COLORS = [0, 2, 3, 4, 5, 6, 8,
9]`, in the 2D game's colour order (cherry, tangerine, honey, meadow, teal,
sky, plum, bubblegum):

| 2D name | shell idx | hex |
| --- | --- | --- |
| cherry | 0 | `#b25449` |
| tangerine | 2 | `#e0a93f` |
| honey | 3 | `#c08a3e` |
| meadow | 4 | `#8fa173` |
| teal | 5 | `#4f8a86` |
| sky | 6 | `#5b7fa6` |
| plum | 8 | `#7d4f68` |
| bubblegum | 9 | `#9c7b8a` |

Label paper measured in `tex/symbol_*.png`: `#f6ecd8`. Hero tape colours
(`room.gd` `HERO_COLORS`): `#b25449 #5b7fa6 #8fa173 #e0a93f #7d4f68 #4f8a86`.

## Room and shelf geometry

- Room: `ROOM_X 4.0`, `ROOM_Z 3.5`, `ROOM_H 3.2` metres (`room.gd:19-21`),
  where ROOM_X and ROOM_Z are **half-extents**: the floor mesh is
  `ROOM_X*2 x ROOM_Z*2` (`room.gd:294`), so the room is 8.0 x 7.0 x 3.2 m.
- Cassette glb: W 0.1255 x H 0.01575 x D 0.0798 m (`cassette.gd:5-7`). Sticker
  oversize workaround at `cassette.gd:24-75`.
- Desk: loose tapes in rows receding toward the shelves, **stack heights 1-8**
  (`room.gd:360`).
- Shelf hosting (`game_data.gd:20-26`): right wall 6 levels
  (`RIGHT_LEVELS 0.06..1.96`) x 7 windows = 42 bays; back wall 6 levels
  (`BACK_LEVELS 0.05..1.90`) x 4 windows = 24 bays; 66 bays for 64 rows.
- Slot pitch `0.0135` m, 8 slots per row, `ROW_LEN 0.108` m.
- Known defect inherited: pitch 0.0135 < tape thickness 0.01575, so the
  approved build's seated spines interpenetrate ~2.25 mm. The Three.js rebuild
  fixes this by deriving pitch from thickness: `SLOT_PITCH = 0.0175`,
  `ROW_LEN = 0.140` (spec FR-1 / plan section 8). Bay spacing 0.42 m already
  leaves room for the longer rows.
- Group hosting (`tape_manager.gd:110-116`): groups 0-23 host one row on the
  right wall and one on the back wall; groups 24-31 host both rows on the
  right wall, in two different windows. So "two rows per group" holds, but
  only 24 of the 32 groups cross walls.

## Assets and licences

`origin/3d-first-pass:CREDITS.md`: the props (potted plants, hanging plant,
desk lamp, boombox, wall clock) are **CC-BY** from Poly Pizza, several authors
"to confirm on the model page". `cassette.glb` is **not** in the credits and
everything unlisted is generated in-project — so it is generated, not CC0.
Attribution must be resolved before any public deploy.

## Reference images (two sets, never merged)

| Set | File | What it is |
| --- | --- | --- |
| 1, style reference | `docs/references/style-ref-3rd-01-sorting-room-241of800.jpg` | Third person. Whole sorting room: stacked table, shelf walls, repair workshop at the right, HUD 241/800. Sent 3 Dec 6:03 AM. |
| 1, style reference | `docs/references/style-ref-3rd-02-table-45of800.jpg` | Third person. A table covered in cassette stacks, HUD 45/800, repair panel. Sent 3 Dec 6:03 AM; the palette in `style.gd:9-16` was measured off this image. |
| 2, **look target** | `docs/references/look-target-1st-01-hands-table-241of800.png` | First person. Hands holding a tape over a full table, HUD 241/800. Generated 3 Dec 6:36 AM. |
| 2, **look target** | `docs/references/look-target-1st-02-workshop-wide-241of800.png` | First person. Wide workshop: stack table in front, shelf wall, repair bench right, tool tray, HUD 241/800. Generated 3 Dec 6:36 AM. |
| 2, **look target** | `docs/references/look-target-1st-03-cabinet-red-tape-241of800.png` | First person. Cabinet of colour-coded rows, hand slotting a red tape, row tags, HUD 241/800. Generated 3 Dec 6:37 AM. |

On 3 Dec 6:40 AM the user said the three generated first-person images are the
ones he wants, because the engine renders still had too many problems. Set 2 is
therefore the look target for framing, hands, density and ink weight; set 1 is
the style reference for palette and room content.
They are different jobs: never cite a set-1 image as the look target.
