# Inspection: Godot experiment and 2D rules source

Read-only inspection performed 2026-12-05 against `origin/3d-first-pass`
(commit on that branch, `godot/` tree) and `origin/tidy-tapes`
(`src/game/`). Every file below was opened with `git show` and read; the
"what it does" column is my description, not a doc claim. This file is the
answer to "did you actually inspect the Godot experiment": it lists what I
read for the first time in this pass, and what the reading changed.

Totals: 59 Godot files inspected (40 `godot/fp/*.gd`, 6 shaders, 7 `.tscn`,
4 `godot/art`+`godot/assets` scripts, `godot/board.gd`), plus 24 TypeScript
files on `tidy-tapes` (`src/game/**`, including the 3 test files), plus the
asset/tex/sfx/tool inventories. One row per file or one row per homogeneous
group where noted (132 `.tres`, 64 textures, 5 sfx, 5 python tools).

## A. Godot gameplay and runtime (`godot/fp/`)

| File | What it does | Port decision | Three.js equivalent |
| --- | --- | --- | --- |
| `game_data.gd` (40) | Gameplay constants: 32 groups, 2 rows/group, 8 slots, 432 desk target, `GAME_COLORS=[0,2,3,4,5,6,8,9]`, shelf level/window arrays, pitch 0.0135, `ROW_LEN 0.108` | Carry (values), change the tape count to 512 per the user's rule | `src/game/constants.ts` |
| `style.gd` (107) | Palette `SHELL[12]`, inks `#2b1a12`/`#3a241a`, `HULL_SCALE 0.12`, toon/outline material factories, glb normals repair | Carry constants; hull only as backstop | `src/three/materials.ts`, `look-godot-fp.md` |
| `room.gd` (1223) | Builds the whole room procedurally (floor, walls, window+sunset photo, desk pile stacks 1-8, side table, shelves 7 boards x windows, workbench, props, AO quads, 6 lights, HUD, player, depth-ink quad), bakes `room.tscn`, defines the six review shots | Carry geometry recipe and the six camera presets; do not carry the bake step | `src/three/room.ts`, `layout.ts`, `cameras.ts` |
| `tape_manager.gd` (272) | Registers top 432 desk tapes, deals them round-robin into 32 groups, builds 64 hosted rows + row tags, `nearest_slot` (0.12 m, y gate 0.30), `place` (refuses any defect, first-free fallback, counts only correct files), `detach`, row ripple, Slot-Guide pulse | Carry rules; change count to 512, 16/group, and progress = shelved (rules source) | `src/game/model.ts`, `worldgen.ts`, `three/rows.ts` |
| `interaction.gd` (389) | Hover juice (+1.5 cm, 1.05x, 0.08 s), pick/drag on a ray at pick distance with y floor 0.30 and mouse-velocity tilt, ghost preview, magnetic settle (0.12 s back-out + 0.05/0.07 micro), desk stack auto-align, defect bounce + bench pulse, TAB capture toggle, home/zoom/stations camera moves (0.7 s glide, FOV 40-90) | Carry feel numbers and the ghost; replace pointer capture with pointer lock + free cursor matrix | `src/three/interaction.ts` |
| `repair_bench.gd` (194) | Three gestures with thresholds `WIND 3.0 rad`, `PEEL 0.35 m`, `STROKES 3`; ribbon visual shrinks, scuffs fade via `shade_floor`; completion clears defect, sparkles, tape stays on the mat pickable | Carry gestures/thresholds as defaults; add the 2D return flight | `src/game/repairModel.ts` |
| `gameplay.gd` (125) | Wires audio, manager, interaction, bench; HUD progress fill (418 px), home/zoom/station buttons, search button = Slot Guide; 3-slot tool tray dimmed to 0.55 until repair | Carry wiring and HUD behaviour | `src/three/hud.ts`, `main.ts` |
| `hud.gd` (186) | Ligne-claire HUD: ink `#331F14`, cream `#F5E6C4`, track `#4D362B`, fill `#FAB842`; rounded panels, drawn glyphs (home, search, +/-, arrows, cassette, tape roll, pencil, hand) | Carry palette and glyph set | `src/three/hud.ts` (DOM) |
| `player.gd` (59) | FPS body: eye 1.62, walk 2.6, sprint 4.2 (Shift), accel 12, look 0.0022, pitch ±1.2 rad, FOV 72, capsule r 0.28 h 1.7, Esc → visible cursor | Carry numbers; add pitch clamp ±75° per spec | `src/three/player.ts` |
| `cassette_node.gd` (179) | One tape node: spine variant (per-surface materials: shell `cassette_side.png`, face `cassette_face_<symbol>.png`), full variant with symbol decal; pick body on layer 2; defect visuals: ribbon spiral (~34 box segments `#6b4428`), peeled label plane `#d9cdb2`, two scratches `#7a5a44` | Carry defect visual recipes; replace nodes with instanced pools | `src/three/cassettes.ts` |
| `cassette.gd` (148) | Shared cassette mesh from `assets/cassette.glb`; `W 0.1255, H 0.01575, D 0.0798`; sticker surface detection | Carry dimensions; rebuild as instanced geometry | `src/three/cassettes.ts` |
| `meshlib.gd` (265) | Box/cylinder/plane/rounded-box builders with UV-per-metre, winding fix | Carry as helpers | `src/three/geometry.ts` |
| `audio_manager.gd` (75) | 9 pooled WAV players, pitch randomisation, clack pitch rises with stack height, thud = clack at 0.8 | Do not carry the WAVs; carry the behaviour (pitch/stack) | `src/audio/sfx.ts` (Web Audio) |
| `test_sprint1.gd` (225) | Headless acceptance: group math, 432 deal, 64 rows in windows, face textures, 64 tags, defect refusal, picking, snapping, SFX load | Carry the assertions as unit tests (adapted to 512) | `tests/unit/*` |
| `test_sprint2.gd` (132) | Headless acceptance: repair loop, three tools, five SFX | Carry as repair unit/E2E | `tests/unit/repairModel.test.ts` |
| `bake.gd` (88) | Bakes the generated room into `room.tscn` with shared meshes/materials | Must not carry (no bake step in a browser build) | n/a |
| `photo.gd` (26) | Renders the six review shots from `room.shots()` into `fp/shots/` | Carry as the visual-test harness | `tests/visual/*.spec.ts` |
| `look_test.gd` (104) | Early lighting/material probe scene | Must not carry | n/a |
| `asset_test.gd`, `asset_test2.gd`, `cassprobe.gd`, `frametest.gd`, `glbprobe.gd`, `photo_dbg.gd`, `projtest.gd`, `walktest.gd`, `where3.gd`, `where4.gd`, `probe.gd`-`probe7.gd`, `probe_contrast.gd`, `probe_decal.gd`, `probe_find.gd`, `probe_glbs.gd`, `probe_repair.gd` (22 files) | One-off development harnesses: glb import checks, projection checks, palette contrast probe (PIL-measured), decal close-ups, repair-state probe, walk test | Must not carry (their jobs move to the browser test suite; the contrast probe's method is carried into T-INK) | `tests/visual/*`, `tests/e2e/*` |

## B. Shaders (`godot/fp/sh/`)

| File | What it does | Port decision | Three.js equivalent |
| --- | --- | --- | --- |
| `toon.gdshader` (48) | Two-band cel: `smoothstep(-0.20,0.02)*0.48 + smoothstep(0.34,0.50)*0.52`, `shade_floor` override, ambient floor 0.22 as emission, shadow edge softened through `smoothstep(0.15,0.85,ATTENUATION)`, instance colour multiply, alpha scissor, unlit path | Carry exactly (MeshToonMaterial will not match) | custom `ShaderMaterial` in `materials.ts` |
| `outline.gdshader` (16) | Inverted hull: `VERTEX += NORMAL * width * 0.0018 * dist` (screen-constant), `cull_front`, unshaded | Carry as backstop only, `HULL_SCALE 0.12` | `ink.ts` hull variant |
| `ink_depth.gdshader` (57) | **The visible ink line.** Full-screen quad in front of the camera; second difference of view depth + luminance gradient, `thickness 1.30`, `strength 0.74`, ink default linear `(0.0252,0.0110,0.0075)` ≈ sRGB `#2D1C16`, lum gate 0.02-0.26, saturation 1.10, contrast 1.14 | Carry (this is the mechanism to reproduce) | `ink.ts` depth-edge pass |
| `ink_post.gdshader` (49) | Canvas screen-space ink by tone difference with busy-variance fade; **in the approved scene its line strength is set to 0.0** (`room.gd:_overlay`) and it only grades colour (saturation 1.02, contrast 1.08) | Carry only the grade; the line comes from `ink_depth` | `ink.ts` grade pass |
| `wall.gdshader` (41) | Cream plaster with baked window spill gradient and ceiling warm falloff, world-space | Carry | `room.ts` wall material |
| `warm_grade.gdshader` (12) | Top-of-quad warm overlay (`#ffc752`, strength 0.55, pow 0.85) | Carry as a light vignette layer | `ink.ts` overlay |

## C. Scenes and data

| File | What it does | Port decision | Three.js equivalent |
| --- | --- | --- | --- |
| `fp/room.tscn` (57,910 lines) | Baked room output of `bake.gd` | Must not carry (generated) | rebuilt procedurally |
| `fp/room_nodes.tscn`, `fp/cassette.tscn`, `fp/look_test.tscn`, `godot/main.tscn` | Scene wrappers (cassette scene = spine variant node) | Must not carry | n/a |
| `godot/art/cassette.tscn`, `cassette3d.tscn` | Earlier procedural cassette scenes (ortho era) | Must not carry | n/a |
| `fp/gen/mat_*.tres` (132) | Baked material resources (one per mesh/material pair) | Must not carry | runtime materials |
| `fp/tex/` (64 png/jpg) | Drawn textures: 32 `tag_cX_sY.png` row tags, 4 `cassette_face_<symbol>`, 4 `symbol_<name>`, `cassette_side/label`, woods, plaster, mat, cardboard, posters a/b/c, sky, `overlay.png`, `window_sunset.jpg`, `ao.png` | Carry as assets (atlas for tags/faces); provenance: generated in-project by `tools/gen_tex.py`/`gen_symbols.py` | `assets/textures/` |
| `fp/assets/*.glb` | cassette (generated), boombox, desk_lamp, plant_potted, plant_potted_b, plant_hanging, wall_clock, tools_pliers, tools_screwdriver, plus test/incoming files | Carry the props if their licences are cleared (CC-BY, authors to confirm); cassette is generated in-project, not CC0 | `assets/models/` |
| `fp/sfx/*.wav` (9) | Offline-generated SFX (pick, clack, snap, chime, wind, peel, press, stroke, repaired) by `tools/gen_sfx.py` | Do not carry binaries; reproduce with Web Audio envelopes from the 2D `audio.ts` | `src/audio/sfx.ts` |
| `fp/tools/*.py` (5) | Texture/symbol/sfx generators and an image compare tool | Undecided: port `gen_tex.py` only if a texture must be regenerated | `scripts/` (only if needed) |
| `fp/NOTES.md` | Look-dev log: exposure chains, ACES rounds, sky fix, measured pixel values | Carry as evidence (read, not shipped) | `look-godot-fp.md` |
| `godot/docs/art-direction.md` | The **earlier orthographic tabletop** art direction (AgX, 104x72, 8.9 thick) | Must not carry (superseded; deleted from `docs/references`) | n/a |
| `godot/art/{cassette3d,cassette_mesh,cassette_art,bake_cassettes}.gd`, `godot/board.gd`, `godot/assets/art_frames.gd` | Ortho-era procedural cassette builder, 2D→3D projection board, sprite frame atlas | Must not carry | n/a |

## D. 2D rules source (`origin/tidy-tapes:src/game/`)

| File | What it does | Port decision | Three.js equivalent |
| --- | --- | --- | --- |
| `config.ts` (211) | All constants: 8 colours + ink colours, 4 symbols, 32 groups, 2 rows, 8 slots, 16 units, world 2800x1800, unit geometry, `TAPE_W 92/TAPE_H 60` (loose display), `SPINE_W 16/SPINE_H 28`, slot pitch 24, banks, lamp, feel timings, `NUDGE` | Carry gameplay values; drop board geometry | `constants.ts` |
| `types.ts` (71) | `DefectType = rewind|sticker|paint`, `defectBlocksFiling` (paint does **not** block), `TapeState = loose|shelved|tray`, `Row`, `WorldData`, `SaveFile v2/v3` (achievements + milestones + settings), `SkillId` | Carry as the data model | `game/types.ts` |
| `worldgen.ts` (399) | Seeded generation with forked streams (counts/layout/scatter/defects), 28% strays, scatter zones, obstacle push-out, per-group fill, top-up >= 405 | Adapt: counts become 16/group, 3D scatter + stacks | `game/worldgen.ts` |
| `rng.ts` (69) | Seeded PRNG (mulberry32-style) | Carry verbatim | `game/rng.ts` |
| `validation.ts` (146) | Trust-boundary checks: size, ids, combos, defect/repaired consistency, capacity, two rows per group in different units, centre density, overlaps | Carry the checks that are not 2D-only; replace centre density with 3D scatter coverage | `game/validation.ts` |
| `poses.ts` (143) | Explicit pose specs (loose/spine/turn), canonical sizes/origins, hit areas, tween killing (fixes the oversized-after-unshelving bug) | Carry the principle (pose specs, no derived scale) | `three/poses.ts` |
| `save.ts` (315) | Serialize/deserialize, v2/v3, seed regen + mutable reapply, per-field guards, rejection | Carry with a new key and 3D pose fields | `game/save.ts` |
| `audio.ts` (230) | Web Audio synthesis: noise+tone envelopes (tuck 0.22 s 1150→360 Hz; chime 523.25/783.99; arpeggio 392/494/587.3/784 at 0.14 s; ratchet, peel, press, stroke) | Carry envelopes directly | `src/audio/sfx.ts` |
| `symbols.ts` (148) | Symbol drawing paths (star/heart/moon/bolt) | Carry if textures are regenerated | `scripts/` or textures |
| `textures.ts` (980) | Procedural texture painting for the 2D art | Must not carry (3D uses the Godot textures) | n/a |
| `cassetteArt.ts` (378) | 2D cassette art templates and display sizes | Must not carry | n/a |
| `artState.ts` (14) | Art-mode toggle flag | Must not carry | n/a |
| `nudge.ts` (187) | Hover nudge: 1° tilt + 1-2 px offset over 150-220 ms, guards, spatial hash, reduced-motion off | Carry behaviour; convert offsets to world units | `three/hover.ts` |
| `debug.ts` (378) | `window.__tidy`: seed, counts, tray, repairs, camera get/set, tapesInfo, rowsInfo, validation, misfiles, verify, skills, powers, selection, held, newGame | Carry the shape; add 3D geometry reads | `three/debug.ts` |
| `controllers/DragController.ts` (950) | Input scheme: left = drag/pan with threshold, right = marquee after unlock, wheel zoom, touch pan/pinch, double-click tray load (240 ms deferral), R = repair, three-beat insertion, grab offset recomputed per frame | Carry rules; re-derive in 3D | `three/interaction.ts` |
| `controllers/SkillsController.ts` (503) | Six skills, thresholds, powers 15 s/60 s, marquee selection, slot guide, match scan/gather, panel state | Carry | `game/skills.ts` |
| `scenes/GameScene.ts` (1081) | World build, camera pan/zoom/fit, tray view ops, repair open/close, row labels, milestone hooks | Carry behaviour, split into modules | `main.ts`, `three/*` |
| `scenes/RepairScene.ts` (732) | Repair overlay: hub `R 34`, seat `42`, out `78`, centre jitter `16`, deadband `0.035 rad/step`, patch rect, peel/wipe/press, rub-to-reveal, ready→remove→return flight | Carry gestures and numbers | `game/repairModel.ts` |
| `scenes/UIScene.ts` (887) | HUD: skills panel, tray, progress, buttons, hints | Carry behaviour | `three/hud.ts` |
| `scenes/BootScene.ts` (46) | Boot/asset warm-up | Carry behaviour | `main.ts` |
| `autotest.ts` (1954) | In-page acceptance harness: drives real DOM events through Phaser and asserts via `window.__tidy` (9 sections) | Carry the method (real events + debug asserts) | `tests/e2e/*` |
| `__tests__/rng.test.ts` (60), `worldgen.test.ts` (78), `save.test.ts` (118) | Unit tests: determinism, capacity/validation, save guards | Carry and adapt to 512 | `tests/unit/*` |

## E. Read for the first time in this pass

Before this pass I had read in full or near-full: `style.gd`,
`game_data.gd`, `CREDITS.md`, `config.ts` (constants), `types.ts`,
`poses.ts`, parts of `save.ts`/`worldgen.ts`/`validation.ts`/`nudge.ts`,
`SkillsController.ts` (partial), `DragController.ts` (partial),
`GameScene.ts` (greps), and the 2D README snapshot.

First read in this pass (full text, not headers): `interaction.gd`,
`repair_bench.gd`, `tape_manager.gd`, `gameplay.gd`, `hud.gd`, `player.gd`,
`cassette_node.gd`, `audio_manager.gd`, `meshlib.gd`, `cassette.gd`,
`bake.gd`, `photo.gd`, `test_sprint1.gd`, `test_sprint2.gd`, all six
shaders, and the substantive parts of `room.gd` (build sequence, materials,
environment, lights, desk pile, shelves, workbench, props, AO quads, shots,
`_depth_ink`, `_overlay`). Headers + purpose read for all 22 probe/harness
scripts, the four ortho-era scripts, `board.gd`, `art_frames.gd`.

On the 2D side, first read in this pass: `types.ts`, `poses.ts`,
`validation.ts`, `nudge.ts`, `audio.ts` (envelope code), `config.ts` (full),
`RepairScene.ts` (gesture constants and flow), `SkillsController.ts`
(skill/power structure), `GameScene.ts` (tray/camera/repair hooks),
`DragController.ts` (input scheme, insertion), `debug.ts` (full API list),
`worldgen.ts` (streams and scatter), `autotest.ts` (coverage list).

## F. What the inspection changed in the planning documents

1. **Ink.** The visible line is drawn by `ink_depth.gdshader`, whose ink is
   linear `(0.0252,0.0110,0.0075)` ≈ sRGB `#2D1C16`, i.e. the directive's
   `#2C1B15`. `style.gd`'s `#2b1a12` is the hull backstop colour, and
   `ink_post.gdshader` runs with its line strength at 0.0 (`room.gd:_overlay`)
   and only grades colour. The earlier draft had this backwards. Spec, plan,
   look reference and AGENTS now say: depth-pass ink ≈ `#2C1B15`, hull
   backstop `#2b1a12`, grade pass saturation 1.02 / contrast 1.08.
2. **Tape size.** The approved cassette is 0.1255 x 0.01575 x 0.0798 m
   (`cassette.gd:5-7`). The 2D `TAPE_W 92 / TAPE_H 60` are loose **hit-area
   pixels**, not a physical footprint, so "1 board unit = 1 mm" was wrong.
   OQ-1 is reframed: approved 125.5 x 79.8 mm (default) vs real cassette
   100.4 x 63.8 mm.
3. **Slot pitch.** Approved pitch 0.0135 < thickness 0.01575, so seated spines
   interpenetrate. Pitch now derives from thickness: `SLOT_PITCH = 0.0175`
   (thickness + 1.75 mm), `ROW_LEN = 0.140` (8 x pitch); bays are 0.42 m apart
   so nothing reflows.
4. **Group rows.** The approved build does not put every group on two
   different walls: groups 0-23 host on right+back, groups 24-31 host twice on
   the right wall in different windows (`tape_manager.gd:110-116`). Spec now
   says "two different bays, never the same bay; 24 groups cross walls".
5. **Progress and defects.** The Godot build counts only correct files and
   refuses every defect; the 2D rules count every shelved tape and let paint
   through. The user chose the Godot rule on 2026-12-05 (OQ-3): progress =
   correct filings, every defect blocks filing until repaired, `paint`
   included. The spec records the deliberate divergence from the 2D README and
   his reason.
6. **Repair.** Godot entry is "drop the tape on the mat", exit leaves the tape
   on the mat; the 2D rules use R to open and a return flight to a return
   spot. Spec follows the 2D rules and says so.
7. **Camera presets.** The six approved shots now become the diagnostic
   cameras with their exact positions, look targets and FOVs (62/58/62/70/46/68).
8. **Feel numbers.** Hover +1.5 cm / 1.05x / 0.08 s; settle 0.12 s back-out +
   0.05/0.07 micro; nearest-slot 0.12 m with 0.30 m y gate; desk yaw snap 15°;
   ripple 0.045 s stagger / 0.022 m; player eye 1.62, walk 2.6, sprint 4.2,
   look 0.0022, pitch ±1.2 rad; repair thresholds 3.0 rad / 0.35 m / 3 strokes.
   All now cited in plan and tasks.
9. **Shadows.** The approved build uses one shadowed sun (blur 3.0, max dist
   9 m, bias 0.04/2.5) plus baked AO quads, not SSAO. Plan §4.3 updated.
10. **Assets.** `cassette.glb` is generated in-project (not CC0); the props are
    CC-BY with authors to confirm; the 64 textures and 32 row tags are
    generated in-project. Provenance task keeps that honest.
11. **Audio.** The 2D `audio.ts` already synthesizes everything with Web Audio
    envelopes; the Godot WAVs are generated by `tools/gen_sfx.py`. The port
    uses the 2D envelopes, not the WAVs.
12. **Debug surface.** The 2D `window.__tidy` API list is the precedent; the
    typed `__TIDY_DEBUG__` keeps that shape and adds rendered-mesh geometry
    reads.

13. **Sprint, not carried.** The approved player also had a Shift sprint at
    4.2 m/s (`player.gd:5-6`). FR-12 keeps walking only; recorded here so the
    omission is a decision, not an oversight.
14. **Room size.** `room.gd:19-21` gives `ROOM_X 4.0`, `ROOM_Z 3.5` as
    half-extents (the floor is `ROOM_X*2 x ROOM_Z*2`, `room.gd:294`), so the
    room is 8.0 x 7.0 x 3.2 m. The planning documents said "4.0 x 3.5 x 3.2 m"
    and were wrong; corrected in spec, plan, tasks and `look-godot-fp.md`.

Everything in this section is applied in the same commit that carries this
file: `spec.md`, `plan.md` (sections 4.2, 4.3, 6, 8, 8.1, 9, 14, 15, 16),
`tasks.md` (T1.1-T1.5, T2.1-T2.3, T2.6, T3.1-T3.3, T4.5), `test-plan.md`
(SP-3, SP-4, SP-5, T-LAYOUT, T-INK, T-LIGHT, T-DEBUG, new T-FEEL, reviewer
protocol), `AGENTS.md` (what we are building, reference table, guardrails 6
and 9) and `look-godot-fp.md` (ink table and outline section, which had the
two inks swapped). Where the inspection confirmed a value (ACES 0.80, palette,
`GAME_COLORS`, shelf windows, stack heights 1-8) the documents already cited
it.

## G. Reference images: the five originals, and what each one anchors

Two sets, two different jobs. Set 1 is third person and is the **style
reference** (palette, room content, HUD language). Set 2 is first person and is
the **look target**: on 3 Dec 2026 at 6:40 AM the user said the three generated
images are the ones he wants. They must never be interchanged, and no
comparison composite stands in for an original.

### Provenance

| Set | File in repo | Original name / source | Sent or generated | What it shows |
| --- | --- | --- | --- | --- |
| 1, style | `docs/references/style-ref-3rd-01-sorting-room-241of800.jpg` | `/downloads/image-4d9c4d35.jpg`, 1600x893 | user, WhatsApp, 3 Dec 6:03:08 AM | Third person: whole sorting room, stacked table left, shelf wall, repair workshop right, HUD 241/800, Arabic HUD labels |
| 1, style | `docs/references/style-ref-3rd-02-table-45of800.jpg` | `/downloads/image-6dc68573.jpg`, 1600x893 | user, WhatsApp, 3 Dec 6:03:08 AM | Third person: table covered in cassette stacks, HUD 45/800, repair panel bottom left; `style.gd:9-16` palette measured off it |
| 2, look target | `docs/references/look-target-1st-01-hands-table-241of800.png` | `tidy_tapes_fpv_hands-cda42748.png`, 1672x941 | generated in look-dev, sent 3 Dec 6:36:17 AM | First person: two hands holding a tape over a table packed with stacks, HUD 241/800 |
| 2, look target | `docs/references/look-target-1st-02-workshop-wide-241of800.png` | `tidy_tapes_fpv_room-bb32dad4.png`, 1672x941 | generated in look-dev, sent 3 Dec 6:36:18 AM | First person: wide workshop, stack table in front, shelf wall with boxes and plants, repair bench right with pegboard and lamp, tool tray, HUD 241/800 |
| 2, look target | `docs/references/look-target-1st-03-cabinet-red-tape-241of800.png` | `tidy_tapes_fpv_cabinet-d9cef681.png`, 1672x941 | generated in look-dev, sent 3 Dec 6:37:55 AM, approved 6:40:20 AM | First person: cabinet of colour-coded rows, hand slotting a red tape, row tags with colour chip plus symbol, HUD 241/800 |

Honesty about provenance:

- The three set-2 files are the **originals** from the look-dev run: their
  filenames are the exact names the 3 Dec messages carried, and they are the
  highest-resolution copies in the archive (1672x941 PNG). JPEG re-encodes of
  two of them also exist (`/downloads/image-955fc8fe.jpg` = hands,
  `/downloads/image-898580ed.jpg` = cabinet); they decode to the same picture
  (24x24 signature distance 0) and were not used.
- The two set-1 files are the **copies we hold**, saved 3 Dec 16:03 from the
  same WhatsApp thread at 1600x893 JPEG. The messages carried no downloadable
  URL (`media_urls` empty in the observation record), so no sender-original
  file exists in the archive. These are the best copies available; say
  "copy", not "original", if it ever matters.
- `/downloads/concept_vs_u97-998d748d.png` (1100x1434) is a **composite**: a
  concept panel beside an engine render. It is not an original and is not
  shipped as a reference; the originals above are.
- No other copy of any of the five was found in the repo history, the
  observation database or `/downloads`. The `artpack/references/*` images on
  `3d-first-pass` are older concept art from the 2D/Godot builds, not these
  five.

### Which image anchors which claim in `spec.md`

| Spec claim | Anchored to |
| --- | --- |
| Palette: eight muted shells, warm cream/brown room, cassette colour the most saturated thing on screen | set 1 table image (the palette was measured off it); engine baseline `godot-look/01_room.png`, `02_pile.png` |
| Room content: desk of stacked tapes, two shelf walls, repair bench with pegboard and lamp, plants, posters, wall clock, boombox | set 1 room image; set 2 workshop image |
| First-person framing, eye height, how much of the table fills the lower frame | set 2 hands image and workshop image (look target) |
| Hands holding a tape, the pick pose | set 2 hands image |
| Cabinet rows, row tag design (colour chip plus printed symbol), hand slotting a tape | set 2 cabinet image |
| HUD: progress bar `241/800`, top-centre, toolbar and tool tray language | set 2 cabinet image and workshop image; set 1 room image for the same bar |
| Stack heights 1-8 and pile density on the desk | set 1 table image; set 2 hands image; engine baseline `godot-look/02_pile.png` |
| Ink weight: as thin, continuous and smooth as possible; no outline on tapes | set 2 cabinet image (the "thin as possible" ruling came from comparing against it) |
| Golden late-afternoon window light, sun through the window onto the floor | set 1 room image; `window_sunset.jpg`; engine baseline `godot-look/01_room.png` |
| Repair bench layout and the 3-slot tool tray | set 2 workshop image; engine baseline `godot-look/rep_bench.png` |
| Tape face: white label, two reels, printed symbol | set 1 table image; set 2 hands image; engine baseline `godot-look/05_macro.png` |

The six engine renders in `docs/references/godot-look/` remain the baseline for
the six diagnostic cameras, because they are the same frames the cameras
produce. The set-2 images are the target for what those frames should feel
like, and set 1 is never used for a first-person comparison.
