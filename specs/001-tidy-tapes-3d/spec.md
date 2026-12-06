# Feature Specification: Tidy Tapes — 3D First-Person Three.js Experiment

**Feature Branch**: `threejs-experiment`
**Created**: 2026-12-05
**Status**: Phase 1 approved and Phase 2 cleared by the user on 2026-12-05.
OQ-1, OQ-2 and OQ-3 are answered (below) and locked; Milestone 1 is in
progress.
**Input**: The user's directive (2026-12-05), the finished 2D game's rules, and
the approved Godot first-person look. This document stands alone: every rule a
reader needs is stated here, with its source cited.

## Problem Statement

Tidy Tapes exists as a finished 2D game and as a Godot first-person prototype
whose look the user approved frame by frame. The Godot prototype proved the
look but was not shippable as a web game: its drag, shelf hosting and ink logic
grew inside a 1223-line scene script, its shelf slot pitch (13.5 mm) is smaller
than its tape thickness (15.75 mm) so seated spines interpenetrate, its asset
pipeline needs Blender, and it cannot be shipped or iterated on in a browser.

The user wants the same game, the same look, and the same feel in Three.js:
first-person, browser-native, no build step for the player, with the approved
visual identity preserved. The risk this specification manages is drift: the
previous prototype produced four classes of recorded look-dev failure (floating
props, neon shells, unreadable symbols, stale renders) and this project must
not repeat them while porting the look across engines.

## Goals & Non-Goals

**Goals**

1. Reproduce the approved Godot first-person look in Three.js within a stated
   tolerance: palette, two inks, screen-space outlines, ACES tone mapping,
   sunset lighting, first-person framing.
2. Deliver the full 2D gameplay rule set (sorting, silent misfiles, defects,
   repair minigames, six skills, carry tray, save/load) on a board of exactly
   512 tapes and 512 slots.
3. Keep the whole game in the browser, client-only, one dependency-light
   package, no backend, no network calls.
4. Make every spatial and visual requirement testable: support-graph geometry,
   rendered-pixel checks, and a typed debug surface that reads rendered meshes.

**Non-Goals**

- No mobile or touch control in this experiment (desktop mouse + keyboard;
  trackpad works through pointer events). Not a shipped-product decision.
- No new content: no new symbols, colours, defect types, game modes, levels,
  story, or commercial features (per the user's "no new commercial features
  yet" decision).
- No backend, accounts, cloud saves, or telemetry.
- No 2D-save import: a 2D save in the same origin is ignored, not migrated.
- No physics engine, no ragdoll, no soft-body ribbons: stacking is a seeded,
  declared support graph, not simulation.
- No Godot changes: the Godot branch is read-only reference.

## What this is

A cozy, no-pressure browser game. In first person, the player walks a small
sunset-lit room, picks up cassette tapes from stacks, and files them into
labeled shelf rows. Damaged tapes get fixed at a repair bench. No timer, no
fail state, no score. This is a 3D rebuild of a finished 2D game (same rules)
whose look was approved in a Godot prototype; this project reproduces that
look in Three.js.

## Glossary

- **Ligne Claire**: the visual style. Flat muted colours, clean constant-width
  dark outlines on room and furniture, warm golden late-afternoon light,
  minimal shading. Ink outlines are drawn by one screen-space pass, not per
  object.
- **Board unit**: the 2D game's screen-space unit. It is **not** a physical
  unit in this rebuild: the 2D `TAPE_W 92 / TAPE_H 60` are hit-area pixels.
  The 3D footprint is the user's OQ-1 answer, **92 x 60 mm** (width x depth),
  with the approved thickness 15.75 mm (`cassette.gd:6`), i.e. 0.092 x
  0.01575 x 0.060 m.
- **Group**: one (shell colour x printed symbol) combination. 32 groups.
- **Row**: a labelled shelf channel holding 8 tapes standing spine-out. Each
  group owns exactly 2 rows, always in two different bays: 24 groups have one
  row on the right wall and one on the back wall, and the other 8 own two
  right-wall windows (`tape_manager.gd:110-116`).
- **Cabinet block**: up to 4 consecutive rows on one shelf level of one wall, cut at level boundaries (user decision, 2026-12-06; supersedes "16 blocks of 4"). 18 blocks total: 12 on the right wall, 6 on the back. The right wall's levels hold 7,7,7,7,7 and 5 rows, so each gives a block of 4 plus a block of 3 (the top level 4 plus 1); each back-wall level is one block of 4.
- **Bay**: a physical shelf opening that can host one row. 66 bays (42 on the
  right wall, 24 on the back wall); 64 host rows, 2 hold decor.
- **Shelved / filed**: a tape sitting in a row slot. Any tape fits any free
  slot physically; a filing is **correct** when the row's label matches the
  tape, otherwise it is a **misfile**, accepted silently.
- **Spine**: the narrow edge a shelved tape shows. **Spine-pull**: grab the
  visible spine and drag; the tape lifts out and becomes loose. The only way
  to unfile, and it always works.
- **Stack**: a group of loose tapes resting on one another, heights 1-8 as in
  the approved room (`room.gd:360`). Every stack has a declared support chain
  down to a surface (see Appendix B).
- **Progress**: the count of **correct filings**, shown as `correct / 512`: a
  tape counts only when it is sound (or repaired) and sits in a row whose
  label matches it. A defective tape cannot be filed at all (it bounces back
  until repaired), and a misfile is accepted silently but never counted.
- **Milestone (reward)**: a permanent one-time celebration: **Row** (a row full
  and correct), **Combo** (both of a group's rows full and correct), **Cabinet**
  (all 4 rows of a block full and correct), **Job Complete** (all 512 slots
  filled, zero misfiles). Each has distinct feedback; each is recorded and never
  re-granted, including after remove + refile.
- **Tiny Chime / cozy arpeggio**: synthesized sounds (no audio files). Chime =
  soft two-note bell; arpeggio = warm three-note rise; magnetic tuck = soft
  descending "shff" ending in a muted plastic "tuk" at seat.
- **Station**: preset first-person viewpoint (Home, Desk, Shelves, Bench).
  HUD buttons glide the player there. Diagnostic cameras are separate and only
  for automated review.
- **Reviewer**: the Phase 2 review agent defined in `AGENTS.md`; its checklist
  is `test-plan.md` section 6.

## Sources & provenance

- **Rules**: `docs/references/README-tidy-tapes-2d.md` and
  `docs/references/config-2d.ts` (snapshots of the finished 2D game). Note:
  the repo root on `main` is a different game (Cozy Corner) and is not a rules
  source.
- **Look (authoritative)**: `docs/references/look-godot-fp.md`, extracted from
  `origin/3d-first-pass:godot/fp/{style.gd,room.gd,game_data.gd,cassette.gd}`,
  the build that produced every image in `docs/references/godot-look/`.
- **Reference images, set 1 (style reference, third person, sent 3 Dec
  6:03 AM)**: `docs/references/style-ref-3rd-01-sorting-room-241of800.jpg`,
  `docs/references/style-ref-3rd-02-table-45of800.jpg`. They fix the palette,
  the room's content and the HUD language.
- **Reference images, set 2 (look target, first person, generated 3 Dec
  6:36-6:37 AM and named as the target at 6:40 AM)**:
  `docs/references/look-target-1st-01-hands-table-241of800.png`,
  `docs/references/look-target-1st-02-workshop-wide-241of800.png`,
  `docs/references/look-target-1st-03-cabinet-red-tape-241of800.png`. These
  are the framing, hand and density target; `godot-look/` renders are the
  engine-side baseline for the same frames. The two sets are never
  interchanged; `godot-inspection.md` section G maps each visual claim to its
  image.
- The earlier orthographic art-direction doc is **superseded and removed**: it
  described a different build (AgX, top-down, 104x72) and misled three reviews.

## User Scenarios & Testing

### User Story 1 - Walk into a cozy room that looks like the approved build (Priority: P1)

The player opens the page and stands in an 8.0 x 7.0 x 3.2 m room at golden
hour: a desk piled with loose cassettes in stacks 1-8 deep, two shelf walls
with labelled rows, a repair bench, sunset light through the window. Everything
reads in Ligne Claire style: flat muted colours, constant-width outlines at
the depth-pass ink (~`#2C1B15`) on room and furniture, `#2C1B15` printed
symbols, ACES tone mapping. Hull backstop ink `#2b1a12` never shows as the
line itself.

**Why this priority**: The look is the identity and the ledger records four
look-dev failure classes; Milestone 1 exists to lock the look before mechanics
depend on it.

**Independent Test**: Open the page, walk with WASD + mouse, cycle the six
approved cameras (`01_room`, `02_pile`, `03_bench`, `04_shelf`, `05_macro`,
`06_backright`, exact transforms in plan.md section 8), and compare
screenshots against `docs/references/godot-look/` and the three
`look-target-1st-*` images with pixel sampling per `test-plan.md` §6.

**Acceptance Scenarios**:

1. **Given** the app boots, **When** the first frame renders, **Then** the
   room matches the look anchors of `look-godot-fp.md` (palette, two inks,
   outline treatment, ACES 0.80 mood) with zero console/WebGL errors.
2. **Given** any prop, cassette, or stack, **When** its world-space `Box3` is
   read from `window.__TIDY_DEBUG__` (which reads rendered meshes), **Then**
   each object's support contact is within 0.005 m, every stack's support chain
   reaches a surface, and no undeclared intersections exist.
3. **Given** the shelf station, **When** a row label is inspected, **Then** its
   colour chip and `#2C1B15` symbol read clearly, and decor tapes never occupy
   or block a playable row.
4. **Given** the full 512-tape board on screen, **When** the scene renders at
   1080p, **Then** draw calls and triangles stay inside the budgets of
   `test-plan.md` T-PERF, and the FPS gate is verified on the user's hardware.

### User Story 2 - Sort tapes by colour and symbol (Priority: P2)

The player hovers a tape (subtle tilt + lift), drags it (grab point under the
cursor), and drops it into a row. A row with room accepts any tape; a correct
filing seats with the tuck; a correct full row ripples and chimes; a misfile is
silent. Each group's two rows are equally correct. TAB toggles captured
mouse-look and free cursor. Picking from a stack takes the topmost tape only.

**Why this priority**: This is the core loop; everything else decorates it.

**Independent Test**: On a seeded board, file tapes with synthetic pointer
input (Playwright, free-cursor mode) and via the debug API; verify snap, sounds,
row completion, silent misfiles, and topmost-only picking.

**Acceptance Scenarios**:

1. **Given** the generated board, **When** tapes are counted per group,
   **Then** every group has exactly 16 tapes, the total is exactly 512, and
   every row's 8 slots can be filled correctly (T-MATH asserts this across 200
   seeds).
2. **Given** a held tape, **When** it is released overlapping a row's channel
   (the row volume inflated by half a tape), **Then** it seats into the nearest
   free slot with the tuck; released elsewhere it glides back to its prior pose.
3. **Given** a row filled with 8 correct tapes, **When** the last seats,
   **Then** the Row milestone fires once; a full but misfiled row stays silent.
4. **Given** TAB pressed at any time, **When** cursor mode toggles, **Then** no
   held tape is dropped and control switches cleanly.

### User Story 3 - Repair damaged tapes at the bench (Priority: P3)

About 11% of tapes arrive damaged, visible on the tape at inspection distance.
**R** while pointing at a damaged tape enters **repair mode**: camera glides to
the bench preset, the tape rests on the mat, the 3-slot tool tray (pencil,
tweezers, marker) wakes. Minigames:

- **Pencil rewind** (spilled ribbon): drag the pencil into the spool hub; it
  snaps and stays; hold and wind circles around the hub. Rough ovals, triangles
  and sharp corners count; scrubbing back and forth and centre jitter do not.
  Releasing pauses; winding resumes. A ratchet follows progress. Double-click
  the seated pencil and drag it out to finish.
- **Tweezers sticker swap** (torn sticker): peel the torn sticker, wipe the
  residue, drag a fresh same-symbol sticker onto the spot, press.
- **Marker touch-up** (faded shell): rub the matching marker over the patch
  until covered. A faded tape cannot be filed until this is done (FR-4, the
  user's OQ-3 answer); repairing changes appearance and clears the block.

On finish the tape flies (~0.7 s eased) to the outlined **return spot** beside
the bench, lands `loose`, and behaves as never-damaged.

**Why this priority**: second loop, but sorting must work first.

**Independent Test**: Force-spawn each defect type, run each minigame via
synthetic gestures, assert state transitions and the return flight.

**Acceptance Scenarios**:

1. **Given** the board, **When** defects are counted, **Then** the count is
   `max(18, round(512 * 0.11))` = 56, each damaged tape has exactly one defect,
   and all three types appear. (The 18 floor is a legacy minimum; it never binds
   at 512.)
2. **Given** any damaged tape (ribbon, sticker or faded shell), **When** the
   player tries to file it, **Then** it bounces back gently and is not filed;
   after repair it files normally and counts.
3. **Given** the rewind minigame, **When** the player winds rough ovals or
   triangles, **Then** progress follows real circular motion only and the
   ratchet tracks it.

### User Story 4 - Skills, carry tray, save/load (Priority: P4)

As the correct-filing count grows, six skills unlock. A 5-slot carry tray holds tapes for
batch carrying. The run persists in localStorage under its own key and reloads
exactly.

**Why this priority**: these extend the loop Milestone 2 delivers; each is an
independent slice.

**Independent Test**: Inject correct-filing counts to unlock each skill, exercise via
synthetic input, roundtrip saves.

**Acceptance Scenarios**:

1. **Given** a power expiring mid-drag, **When** its 15 s ends, **Then** the
   held tape stays held.
2. **Given** a reloaded run with milestones granted, **When** rows refill
   (including remove + reinsert of a row's last tape), **Then** nothing is
   granted twice.
3. **Given** a full tray, **When** a tape is double-clicked, **Then** it stays
   put, with the HUD hint "tray full" and the soft invalid sound.
4. **Given** the tray header dropped on a row, **When** the drop lands,
   **Then** tray tapes without blocking defects file into free slots in tray
   order until the row is full; the rest stay in the tray; a drop elsewhere
   cancels. Damaged tapes may sit in the tray; they cannot file until repaired.

### Edge Cases

- Seed replay: same seed reproduces the identical board: identities, colours,
  symbols, defects, loose positions, stacks and support order.
- Starting state: all 512 tapes loose in seeded stacks (heights 1-8) plus ~28%
  strays, distributed over declared scatter surfaces (desk top, side tables,
  floor patches) so nothing blocks walkable space or playable rows.
- Group capacity: exactly 16 tapes per group = exactly its two rows; no group
  can overflow, and every row can be completed correctly.
- Repaired tapes are indistinguishable from clean ones afterward.
- Window resize mid-drag keeps the drag accurate.
- Reduced motion: OS `prefers-reduced-motion` plus an in-game toggle; hover
  nudge, ripples and return flights respect it.
- Esc cancels an active drag and closes panels. Browsers always release pointer
  lock on Esc; the game then enters free-cursor mode (as if TAB were pressed);
  TAB re-captures.
- WebGL context loss: `webglcontextlost` is handled, the renderer rebuilds via
  the disposal registry, and the scene restores from state.
- A save that fails validation is discarded and a fresh run starts with a
  visible notice (never a silent blank screen, never a crash).

## Requirements

### Functional Requirements

- **FR-1 Board**: 8 colours x 4 symbols = 32 groups; 2 rows per group, always
  in two different bays (24 groups host one row per wall; 8 groups host two
  right-wall windows, `tape_manager.gd:110-116`); 8 slots per row; 64 rows
  across 66 bays (42 right wall, 24 back wall); the 2 remaining bays are
  **declared decor bays** with ids and positions in the layout config, so no
  bay is ever unassigned (user's OQ-2 addition); 18 cabinet
  blocks (up to 4 rows, one shelf level each); `SLOT_PITCH = 0.0175`, `ROW_LEN = 0.140` (thickness plus
  1.75 mm, so seated spines never interpenetrate). Per the user's fixed
  rule **tapes = slots exactly**: exactly 16 tapes per group, 512 total, every
  slot filled at completion. No surplus, no shortfall, no top-up logic. Game
  length is tuned by cabinet count, never by tape surplus.
- **FR-2 Identity**: every tape carries `colorId`, `symbolId`, `defectType`
  (`none | rewind | sticker | paint`), `repaired`, `state`
  (`loose | shelved | tray | held | repair`), and, when loose in a stack, a
  `supportId`. Symbols print `#2C1B15` on cream `#f6ecd8` labels with visible
  dual reels, readable from the shelf station.
- **FR-3 Interaction**: hover nudge (display-only); press-drag with grab-point
  fidelity; snap rule of US2 AC2; silent misfiles; spine-pull to unfile;
  topmost-only picking from stacks; TAB cursor toggle; Esc per edge cases;
  double-click loads the first free tray slot; right-drag marquee after
  Marquee Pickup (before it, right-drag pans the view).
- **FR-4 Defects**: count `max(18, round(total * 0.11))`, one defect per damaged
  tape, all three types per board. **Every defect blocks filing**: a damaged
  tape released over a row bounces back gently and is not accepted until it
  has been repaired at the bench. This is the approved Godot build's rule and
  it deliberately overrides the 2D README, where `paint` was cosmetic and
  filing was allowed; the user chose the Godot rule on 2026-12-05 (OQ-3), so
  the marker minigame is mandatory for a `paint` tape rather than optional
  polish. Damage is visible on the tape; Defect Scanner highlights it.
- **FR-5 Repair**: the three minigames of US3, entered with **R** on a damaged
  tape; the repaired tape flies to the return spot and becomes `loose`,
  rule-identical to clean. The approved Godot build entered repair by dropping
  a tape on the mat and left it there; the 2D rules' R entry plus return
  flight are authoritative here.
- **FR-6 Audio**: all sounds synthesized with Web Audio (no files): magnetic
  tuck, Tiny Chime, cozy arpeggio, rewind ratchet, tool foley, invalid hint.
  Silent until first gesture; HUD sound toggle. Envelopes are stated as
  constants in `sfx.ts` (ported from `origin/tidy-tapes:src/game/audio.ts`),
  e.g. magnetic tuck 0.22 s sweeping 1150 -> 360 Hz, chime at 523.25/783.99 Hz,
  arpeggio 392/494/587.3/784 Hz at 0.14 s steps, and asserted with
  OfflineAudioContext in Vitest. The Godot WAVs are not carried.
- **FR-7 Skills** (threshold = correct-filing count, i.e. the progress number):

  | Skill | Unlocks at | Kind | Effect |
  | --- | --- | --- | --- |
  | Defect Scanner | 10 | toggle (D) | highlights every tape needing repair |
  | Slot Guide | 20 | click | click a tape: both of its group's rows light up |
  | Misfile Finder | 35 | power (M) | reveals tapes sitting in wrong rows |
  | Marquee Pickup | 40 | passive | right-drag box-selects up to 5 tapes for carry/tray loading |
  | Match Scan | 120 | power (S) | highlights all tapes sharing one colour + symbol |
  | Match Gather | 200 | power (G) | one click loads matching loose tapes into free tray slots |

  Powers run 15 s active, 60 s cooldown, tracked independently. An expiring
  power never drops a held tape. Single HUD Skills panel; closes on outside
  click or Esc; never interrupts a power.
- **FR-8 Save/load**: one localStorage slot under its own key
  `tidy-tapes-3d-save-v1` (never the 2D keys; a 2D save in the same origin is
  ignored). Contents: version, seed, timestamp, per-tape mutable state (defect,
  repaired, state, position, rotation, row, slot, support), tray, skill
  unlocks, power timers, play time, milestone records (row/combo/cabinet/job
  ids + counters), settings. Restore regenerates the board from the seed and
  re-applies only mutable fields. **Structural validation**, not tamper
  resistance (localStorage is user-controlled): unknown version, missing seed,
  tape list inconsistent with the regenerated board, duplicate slot occupancy,
  combo out of range, or out-of-range values are rejected; a rejected save is
  discarded, a fresh run starts, and a visible notice says so.
- **FR-9 Spatial sanity**: single layout config; every placement derives from
  surface anchors; zero floating, zero unintended clipping, zero decor
  obstruction; stacks are declared support chains (Appendix B); enforced by
  tests reading rendered meshes.
- **FR-10 Debuggability**: `window.__TIDY_DEBUG__` typed surface (plan.md §6):
  live world Box3 per object and per instance read from rendered meshes, state
  flags, event hooks, camera presets, renderer counters, programmatic tape
  control.
- **FR-11 HUD**: progress (`correct / 512`), four station buttons, skills panel,
  sound toggle, 3-slot repair tool tray (dimmed until repair mode). Readable at
  1080p; never overlaps scene controls.
- **FR-12 Movement**: first-person WASD walking with mouse-look while captured
  (pointer lock), pitch clamp ±1.2 rad, staying inside walkable bounds; eye
  height 1.62 m, walk 2.6 m/s, look 0.0022 rad/px, camera glide 0.7 s
  (`player.gd:4-8`, `interaction.gd:381`); station buttons glide the player;
  wheel zooms (FOV clamp 40-90). No jump and no physics beyond staying in the
  room. The approved build also had a Shift sprint (4.2 m/s, `player.gd:5-6`);
  it is not carried unless the user asks for it.
- **FR-13 Input state machine**: the matrix in plan.md §7 is normative:
  locked/unlocked x idle/hover/press/drag/bench/tray/skills-panel, key capture
  policy (TAB captured with preventDefault; the game is not keyboard-navigable
  beyond documented keys in this experiment), and the fallback when pointer
  lock is refused or released by the browser.
- **FR-14 Picking**: raycast against per-tape box proxies resolved to the
  topmost tape in depth order; a supporting tape under a loaded one cannot be
  picked (topmost-only rule).

- **FR-15 Loose tapes lie flat**: a tape that is not seated in a row lies with
  its 0.01575 m thickness vertical and its 0.092 x 0.060 m face horizontal, and
  a pile is a horizontal stack of such layers, one TAPE_H apart, sharing one
  footprint. Seated tapes are unchanged: a shelved tape stands upright in its
  row. **Why**: the user's look verdict of 2026-12-06 ("الشريط محطوط واقف ...
  المفروض تكون نايمة على جمب") and the defect behind it: the loose pose matrix
  mapped the 0.060 m depth axis to world up, so every loose tape stood on its
  edge, 6 cm tall, which also made piles read as floating above and past the
  desk. Fixed in e005472. **Acceptance**: (a) for every loose tape on every
  surface, the world-space vertical extent of its box is within 1 mm of
  TAPE_H; (b) a stack's layers differ in y by TAPE_H within 1 mm and share a
  footprint within the declared jitter; (c) a seated tape's vertical extent is
  TAPE_W within 1 mm. **Board constraints**: compatible with 512 tapes = 512
  slots, with the seeded board and with the 18 blocks: this changes orientation
  only, never a position.
- **FR-16 No tape occupies another tape's space, by rule**: separation between
  any two tapes is enforced by an explicit rejection rule and asserted, not by
  the scatter lattice happening to be wider than a tape. **Why**: the user read
  interpenetration in the 2026-12-06 frames, and the build has no collision
  test of any kind: the only separation today is cell spacing (0.092+0.030 m on
  x, 0.060+0.030 m on z) and nothing checks two boxes against each other.
  **Acceptance**: (a) one function owns the rule and is the only place that
  decides whether a tape may stand at a position, used by placement and by any
  later settle; (b) a test walks every pair of tape boxes on every surface, for
  at least 20 seeds, and fails on any intersection beyond a stated tolerance;
  (c) the rule and its tolerance are documented next to the constant they use.
  **Board constraints**: compatible with 512 slots (it constrains placement, it
  never adds or removes a tape); it does change where tapes land, so the seeded
  board's exact positions change once, which the board tests record.
- **FR-17 A pile reacts when a tape is dropped on it**: the layers above the
  drop shift, and one or more may slide off and land beside the pile; the
  user's framing is that dropping a tape into a group moves the group.
  **Why**: he asked for a pile that behaves like a pile rather than a picture
  of one (2026-12-06), and today a drop is a snap with no reaction at all.
  **Acceptance**: (a) dropping a tape onto a stack changes that stack's shape,
  in a form a test can read; (b) the outcome is reproducible for a given board
  seed and drop point; (c) every tape that slides off is loose on the same
  surface and inside its bounds per FR-18; (d) the board still holds exactly
  512 tapes, none destroyed and none duplicated, and the completion rules of
  FR-1 and FR-4 are unaffected. **NEEDS CLARIFICATION**: whether this is a
  rigid-body simulation or an authored reaction; how far a layer may travel;
  whether a slid tape may land on a neighbouring stack; and what happens when
  the surface has no free room for the slid tapes.
- **FR-18 A stack stays inside its surface and reads as resting on it**: every
  tape's footprint lies inside the bounds of the surface it stands on, with a
  margin, and the bottom layer reads as in contact with that surface. **Why**:
  the user saw tapes past the desk's front edge and hanging in the air.
  **Acceptance**: (a) no tape's horizontal footprint crosses its surface rect;
  (b) no tape's box reaches below the surface's top plane; (c) a contact
  shadow, or an equivalent grounding mark, is drawn under each stack and is
  visible at 01_room and 02_pile distance; (d) a test asserts (a) and (b) for
  every surface and every seed in the board suite. **Board constraints**:
  compatible with the 512 rule and the seeded board; the margin is a new
  constant and must not shrink a surface below what 512 tapes need, which the
  board test would catch as a placement failure.
- **FR-19 A pile must be pickable, not only its top tape**: a tape with
  another resting on it cannot be picked today (FR-14, topmost-only), so a
  pile of 6 to 8 layers offers the player only its top tape. **Why**: this is
  the sorting loop's core input. The loop asks for a specific tape of a
  specific group, and the scatter now puts most loose tapes into tall piles,
  which is why two shell tests could no longer find "a loose tape with a free
  slot in its own row" on 2026-12-06. **Conflict, stated plainly**: FR-14's
  topmost-only rule and FR-1's "every slot filled from loose piles" cannot both
  hold once piles are tall. Two ways out, both open: (A) pick by the tape under
  the cursor, resolving the ray to whichever tape's own box it hits, so a side
  face can be grabbed; (B) cap pile height so the top layer is always a usable
  share of the pile. **NEEDS CLARIFICATION**: which of A or B, and if A,
  whether the tape resting on the picked one moves with it or refuses the pick.
  **Acceptance** (once decided): a page test picks a tape that is not the top
  of its pile and files it, and no tape is ever lost in the process.
- **FR-20 Board constraints every requirement above must keep**: 512 tapes and
  512 slots with every slot filled at completion; 64 playable rows in 66 bays
  with the 2 decor bays declared; 18 cabinet blocks, one shelf level each; the
  board layout and every loose position a pure function of the seed, so a test
  can assert them without a renderer. FR-15, FR-16, FR-18 and FR-19 keep all
  four. FR-17 is the one that strains them: a reacting pile is either a pure
  function of (seed, drop point), which keeps the tests, or a simulation, whose
  result has to be recorded and replayed instead of computed. **NEEDS
  CLARIFICATION**: which, because it decides whether the board tests stay
  assertions about a function or become assertions about a recording.

#### Proposed knock-on edits (recorded here, NOT applied to plan.md or tasks.md)

- **plan.md section 5 (tape pools and poses)**: the pose table gains the flat
  rule as a named invariant with its own test; FR-17 adds either a fixed-step
  solver section or an authored-reaction section.
- **plan.md section 11 (performance)**: if FR-17 is a simulation, the frame
  budget needs a per-step cost line, because 512 dynamic bodies at 60 Hz is a
  different budget from 512 static instances.
- **tasks.md**: three tasks proposed, none created: T2.8 (flat pose, bounds
  clamp, contact shadow; suites T-FLAT and T-BOUNDS), T2.9 (the non-overlap
  rule and T-NONOVERLAP), and one task after OQ-4 and OQ-5 are answered for the
  pile reaction and the picking change (suites T-PILE-REACT and
  T-PICK-FROM-PILE).
- **test-plan.md**: the four suites above with their viewports and seeds, and
  the picking change added to the interaction matrix in plan.md section 7.

### Non-Functional Requirements

- 60 FPS at 1080p on the named reference hardware (plan.md §11), measured as
  frame-time p95 over 60 s, idle and during drag; draw calls <= 400 and
  triangles <= 900k with the full board; instanced tapes.
- Boot to first interactive frame with zero console/shader/WebGL errors.
- Strict GPU resource disposal; no per-frame allocations in the loop.
- Colour-managed: `SRGBColorSpace` output, ACES tone mapping exposure 0.80,
  palette verified on rendered pixels.

### Palette and look constants (normative)

From `docs/references/look-godot-fp.md` (file:line provenance there):

- Visible outline ink: depth-pass ink, linear `(0.0252, 0.0110, 0.0075)` =
  sRGB ~ `#2D1C16` (`ink_depth.gdshader:10`, drawn by `room.gd:801-816`).
  Hull backstop ink `#2b1a12` (`style.gd:5`), warm ink `#3a241a`.
- Printed symbol ink `#2C1B15` (measured on `tex/symbol_*.png`).
- Label paper `#f6ecd8`.
- Shells: cherry `#b25449`, tangerine `#e0a93f`, honey `#c08a3e`, meadow
  `#8fa173`, teal `#4f8a86`, sky `#5b7fa6`, plum `#7d4f68`, bubblegum
  `#9c7b8a` (game_data.gd:13 GAME_COLORS over style.gd:10-15 SHELL).
- Outlines: one screen-space depth-edge ink pass over room and furniture
  (thickness 1.30, strength 0.74, luminance gate 0.02-0.26); the canvas
  `ink_post` pass runs at line strength 0.0 and only grades (saturation 1.02,
  contrast 1.08); inverted hulls only as a thin backstop (`HULL_SCALE 0.12`);
  **no outlines on tapes** (approved look-dev decision).
- Tone mapping ACES, exposure 0.80 (room.gd:233-234).
- Room 8.0 x 7.0 x 3.2 m (`room.gd:19-21` gives half-extents 4.0 x 3.5);
  cassette **0.092 x 0.01575 x 0.060 m** (OQ-1
  answer: 92 x 60 mm footprint, approved 15.75 mm thickness); slot pitch
  0.0175 m; row length 0.140 m; right-wall bays 0.42 m apart, back-wall bays
  0.34 m apart.

### Key Entities

- **Tape**: id, colour, symbol, defect, repaired, state, pose, slot/row when
  shelved, support id when stacked.
- **Group**: colour x symbol; owns 2 rows; capacity 16; count always 16.
- **Row**: id, group label, bay, 8 slots, occupancy.
- **Cabinet block**: up to 4 rows on one level, wall, position.
- **SaveFile**: version, seed, tape states, tray, skills, powers, milestones,
  settings.
- **SkillState**: unlocked flags, activeUntil/cooldownUntil per power.

### Assumptions

- Target: desktop Chrome/Firefox/Safari current, WebGL2 available; single save
  slot; one tab at a time.
- Desktop mouse + keyboard; trackpad works; touch out of scope.
- The user runs the native-GPU FPS check on his own machine at the named gates.
- The 66-bay shelf layout of the approved build is the shelf layout for this
  rebuild (64 rows + 2 decor bays); 18 cabinet blocks (up to 4 rows, one level each) map onto it.
- The approved renders are the look authority; the directive's prose defers to
  them where they disagree.

## Definition of Done

Phase 1 is done when: this spec, plan, tasks, test-plan, AGENTS.md,
LESSONS_LEARNED.md and the look reference are committed on
`threejs-experiment`; OQ-1 and OQ-2 are with the user; every Phase 2 task has
exact files, a dependency-correct graph, a named suite, and an executable
Verify. Phase 2 (implementation) is done when all milestones M1-M4 pass their
gates, SC-1..SC-4 hold, and the user approves the final build. Nothing in this
document may claim a test ran before its run output exists.

## Success Criteria

### Measurable Outcomes

- **SC-1**: Every diagnostic screenshot passes the Reviewer checklist
  (test-plan §6) with **zero open checklist items**; each shot is compared to
  its `godot-look/` reference with the stated pixel samples and tolerances.
- **SC-2**: 100% of active (non-quarantined) suites pass; the 200-seed sweep
  holds (16 per group, 512 total, defect count/types, seed replay); one
  full-board completion is verified end to end by scripted play. Quarantined
  tests never count toward the gate and must be listed with reasons.
- **SC-3**: draw calls <= 400, triangles <= 900k with the full board (CI), and
  60 FPS at 1080p on the reference hardware (user-run step, recorded with
  hardware, browser build, and p95 frame time); zero console/WebGL errors
  across the E2E suite.
- **SC-4**: the scripted 12-step first-run protocol (test-plan §8) passes for a
  reader who has not seen this spec, and the user playtest at the final gate
  confirms it.

| SC | Suites |
| --- | --- |
| SC-1 | T-INK, T-LIGHT, T-PALETTE, SHOT set, Reviewer checklist |
| SC-2 | T-MATH, T-LAYOUT, T-SPATIAL-*, T-SNAP, T-ROWCOMPLETE, T-SAVE, T-SKILLS, E2E-* |
| SC-3 | T-PERF, SUITE-BOOT, T-LEAK |
| SC-4 | E2E-FIRST-RUN protocol, user playtest |

## Risks & Mitigations

| id | Failure mode | Likelihood | Impact | Mitigation | Owner |
| --- | --- | --- | --- | --- | --- |
| R1 | Look drifts from approved build (palette/ink/tonemap) | Medium | High | constants doc with file:line; T-INK/T-PALETTE/T-LIGHT on rendered pixels; user approval gates G1 (ink+light) and G2 (M1 lock) | Implementer + Reviewer + user |
| R2 | Stacks vs spatial tests: test suite rejects the approved pile look | High | High | support-graph model (Appendix B); SP suites assert declared chains, not single-layer rest | Implementer |
| R3 | 60 FPS unreachable in software renderer; gate unfalsifiable | High | Medium | measurable draw-call/triangle gate in CI; FPS gate moved to named user hardware step | Orchestrator + user |
| R4 | Instanced labels need per-instance symbol; naive design blows draw budget | Medium | Medium | atlas + per-instance attribute design (plan §5); T-INST arithmetic gate | Implementer |
| R5 | Scope creep from 30 prop types and optional polish | Medium | Medium | M1 prop list fixed at 12; extras deferred to a post-M4 backlog | Orchestrator |
| R6 | OQ-1/OQ-2 answered late, reflowing layout | Medium | Medium | both are single constants behind one layout config; default values stated | user |
| R7 | CC-BY attribution unresolved before a public deploy | Medium | High (legal) | provenance task before T1.5; attribution page in repo; deploy gate checks it | Implementer |
| R8 | Approved build's own pitch/thickness overlap is copied | Low | Medium | pitch derived from thickness (0.0175 > 0.01575); SP-3 epsilon rule | Implementer |

## Open Questions (for the user; do not self-decide)

- **OQ-1 Cassette footprint: ANSWERED by the user 2026-12-05: 92 x 60 mm.**
  He answered the 2D option as he understood it, so it is taken as
  millimetres: 92 mm wide (the long dimension that stands vertical in a row)
  and 60 mm deep, with the approved 15.75 mm thickness. That is close to a
  real cassette (100.4 x 63.8 mm), so it is a defensible choice and it is
  recorded as his decision, not as a Godot value. The approved build's
  125.5 x 79.8 mm stays in `look-godot-fp.md` as the size the approved
  renders show. Consequence to verify at T1.2: the tape is 27% narrower than
  the approved build, so the "tape >= 80 px wide at `02_pile`" legibility
  budget is re-measured rather than assumed.
- **OQ-2 Board size under his tapes = slots rule**: the rule fixes structure
  (tapes = slots, every slot filled, length tuned by cabinet count), so the
  only open number is how many cabinets. Options: 512 tapes / 512 slots
  (18 blocks since 2026-12-06, 64 rows, the approved 66-bay shelf layout) or a larger board
  (e.g. 768 = 24 blocks / 96 rows / 24 per group). 684 is not expressible:
  684/32 groups = 21.375. The 684 in the directive and in the approved render's
  HUD cannot be honoured exactly. **ANSWERED by the user 2026-12-05: 512
  tapes, 512 slots, 64 playable rows.** His addition: the two extra bays in
  the 66-bay shelf layout must be explicitly assigned, decorative or empty,
  so the spatial checks stay clean; every bay is therefore either a playable
  row or a declared decor/empty bay, and T-LAYOUT asserts it.
- **OQ-3 Progress and defect rules: ANSWERED by the user 2026-12-05, take the
  Godot rule.** A defective tape bounces back gently from the shelf and is not
  accepted until it is repaired at the bench, for all three defect types; and
  the progress count counts only tapes that are sound or repaired **and** sit
  in a row whose label matches. This deliberately diverges from the 2D README,
  which counted every shelved tape and treated `paint` as cosmetic, because
  the user preferred the approved build's behaviour. The reason recorded here
  is his: a defective tape should not be shelf-ready and a wrong row should
  not advance the count.

- **OQ-4 Picking from a pile: NEEDS CLARIFICATION (2026-12-06).** A tape with
  another resting on it cannot be picked (FR-14), so a 6 to 8 layer pile offers
  only its top tape, and two shell tests could no longer find a loose tape with
  a free slot in its own row. Options: (A) pick by the tape under the cursor,
  so a side face can be grabbed, with the open sub-question of what happens to
  the tape resting on it; (B) cap pile height so the top layer is always a
  usable share. Not decided here; the user decides.
- **OQ-5 Pile reaction, engine or authored: NEEDS CLARIFICATION (2026-12-06).**
  FR-17 asks for a pile that reacts when a tape is dropped on it. A rigid-body
  engine (Rapier) makes the board's settled state a simulation result, so the
  seeded determinism the board tests rely on becomes a recording; an authored
  reaction keeps it a pure function and is cheaper, but cannot produce a new
  pile shape. Not decided here.

## Appendix A - Board math proof

Premises (rules source + the user's fixed rule):

- 8 colours x 4 symbols = 32 groups; 2 rows per group; 8 slots per row; group
  capacity 16.
- Tapes = slots exactly: count(g) = 16 for every g; total = 512.
- Rows accept any tape physically; labels decide correctness only.

**Completability.** For every group, count(g) = 16 = slots(rowsOf(g)), so a
correct assignment exists by construction. No intermediate state is a dead end:
any shelved tape can be spine-pulled out, any loose tape can be filed anywhere,
and defects are removable (all three types repair at the bench).
Therefore every board admits a fully correct final state with every slot
filled. T-MATH will assert across 200 seeds: 16 per group, total 512, defect
count `max(18, round(512*0.11))` = 56 with all three types, seed replay
identical, and a greedy constructive filing reaching completion.

**Completion**: all 512 slots filled and zero misfiles (Job Complete).

## Appendix B - Spatial invariants (summary; suites in test-plan.md)

1. **Support**: every object's contact is within 0.005 m of its support's top
   face or wall plane. A support is a surface **or** another tape declared in
   the support graph; every chain terminates at a surface in <= 8 tapes.
2. **No unintended interpenetration**: `Box3` intersections are allowed only
   for declared pairs (seated tape vs its slot volume, declared stack parent vs
   child, decor resting on decor); penetration depth <= 0.0005 m for contact
   pairs; touching neighbours in a row are separated by the pitch gap
   (0.0175 - 0.01575 = 0.00175 m), so an epsilon rule of 0.0005 m is enough.
3. **Picking**: topmost-only by depth order; a supporting tape cannot be picked
   while a tape rests on it.
4. **Reachability**: each row's approach corridor (slot volume extruded toward
   the room centre by one tape width) is free of other geometry.
5. **Framing**: each station preset frames its declared target region; the
   occlusion rule is stated per preset in test-plan.md (not "all tapes visible").
