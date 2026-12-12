# Feature Specification: Tidy Tapes — 3D First-Person Three.js Experiment

**Feature Branch**: `threejs-experiment`
**Created**: 2026-12-05
**Status**: Phase 1 approved and Phase 2 cleared by the user on 2026-12-05.
OQ-1, OQ-2, OQ-3, OQ-4 and OQ-5 are answered (below) and locked; the engine
decision (Rapier, deterministic build) is recorded in FR-23; Milestone 1 is in
progress and Milestone 2 closed on 2026-12-06. FR-15 to FR-24 are new or
rewritten on 2026-12-06 and are **not yet built**, except FR-15's pose fix,
which shipped at e005472.
**Input**: The user's directive (2026-12-05), the finished 2D game's rules, and
the approved Godot first-person look. This document is **normative for rules
and requirements** and cites a source for every one. The numbers it uses live in
named files - `threejs/src/three/layout.ts` for geometry and surfaces,
`threejs/src/game/constants.ts` for game constants, `tasks.md` for what is built
- and the tables here repeat the ones a requirement depends on, so a reader
never has to open a file to understand a rule, only to change one.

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
- ~~No physics engine, no ragdoll, no soft-body ribbons: stacking is a seeded,
  declared support graph, not simulation.~~ **AMENDED 2026-12-06 by the user's
  decision (OQ-5).** Loose tapes are simulated: a tape can be pulled out from
  under a pile, the tapes above lose their support and fall, and a tape that
  lands on the floor stays loose there until it is picked up. What stays out of
  scope is everything else a physics engine would bring: no ragdoll, no
  soft-body ribbons, no cloth, no destructible props, no player collision with
  furniture. The seeded support graph remains the **initial** condition of the
  board, not its end state (FR-17, FR-20). Note the knock-on: goal 3's
  "dependency-light package" now carries one rigid-body engine, and that is a
  cost the user accepted with this decision.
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
- **Physical constants, three names for three axes, never one word for two**:
  `TAPE_W = 0.092 m` is the **long edge** (the spine a shelved tape shows),
  `TAPE_D = 0.060 m` is the **depth** into the shelf, `TAPE_H = 0.01575 m` is
  the **thickness**. A pile's layer pitch is **TAPE_H**, never TAPE_D. Any
  sentence that gives TAPE_H as 0.060 m is naming the depth wrongly and is
  wrong: it is the defect that made every loose tape stand 60 mm tall on its
  edge (fixed at e005472). **The 2D names, resolved**: `TAPE_W 92` and
  `TAPE_H 60` still exist in the 2D reference material
  (`docs/references/README-tidy-tapes-2d.md`, `docs/references/config-2d.ts`)
  and are **not imported by the 3D build**. The 2D `TAPE_H` (screen-vertical)
  became the 3D **depth**, `TAPE_D = 0.060 m`; the 3D `TAPE_H` is the thickness,
  0.01575 m, and nothing else. A grep for `TAPE_H` in `threejs/src` must return
  the thickness and only the thickness.
- **Surface**: a thing tapes rest on, defined by a rectangle (centre plus
  half-extents on x and z) and a **top plane** y. Seven of them: the desk, two
  side tables, three floor patches, and `floor-room`, the catch-all a floor
  drop needs so that a tape landing outside every patch is still on a declared
  surface. The scatter list is pinned to the other six (`constants.ts:60`), so
  the board is generated on six surfaces and a landing may use all seven. A
  surface's rectangle is what FR-18's bounds are measured against, and the
  floor patches are surfaces too, so a tape that falls is inside a surface
  rather than outside all of them.
- **Pile vs Stack**: a **stack** is a structural support chain of loose tapes
  on one surface position (heights 1-8 at board start, `room.gd:360`); a
  **pile** is whatever loose tapes are resting on one surface at any moment,
  stacks included. "Pile" is the player-facing word, "stack" the structural
  one; a requirement that means the structural chain says stack.
- **Declared**: a value that lives in `src/three/layout.ts` or
  `src/game/constants.ts` and is asserted by a test, as opposed to a number
  written into a test or a comment.
- **Board test, shell test, page test**: a **board test** runs in node against
  `generateBoard` with no renderer; a **shell test** drives `window.__shell` in
  a browser page without pointer events; a **page test** drives the real page
  with Playwright, with clicks, drags and screenshots. A requirement that says
  "test" without a kind means all three that apply.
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
  tape counts when it sits in a row whose label matches it, whether or not it
  is damaged. A damaged tape files and groups like any other tape; what it
  does not do is earn its row's completion, so a row holding one stays
  incomplete until that tape is repaired (OQ-3, amended by the user
  2026-12-06 06:15). A misfile is accepted silently but never counted.
- **Milestone (reward)**: a permanent one-time celebration: **Row** (a row full,
  correct, and holding no tape that needs repair), **Combo** (both of a group's
  rows complete in that sense), **Cabinet** (**every row of a block** complete
  in that sense - blocks are 4, 3 or 1 rows since
  the 2026-12-06 cut at level boundaries, so a one-row block is a real block and
  must be able to fire this), **Job Complete** (every row complete: all 512
  slots filled, every tape in a matching row, and no seated tape awaiting
  repair). Each has distinct feedback; each is recorded and never
  re-granted, including after remove + refile.
- **Tiny Chime / cozy arpeggio**: synthesized sounds (no audio files). Chime =
  soft two-note bell; arpeggio = warm three-note rise; magnetic tuck = soft
  descending "shff" ending in a muted plastic "tuk" at seat.
- **Station**: preset first-person viewpoint (Home, Desk, Shelves, Bench).
  HUD buttons switch the camera to that station's preset; they do not move the
  player, who stays where he is standing. Diagnostic cameras are separate and
  only for automated review.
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
2. **Given** any prop, cassette, or stack on the **initial** board, **When**
   its world-space `Box3` is read from `window.__TIDY_DEBUG__` (which reads
   rendered meshes), **Then** each object's support contact is within
   SUPPORT_TOL (0.005 m), every stack's support chain reaches a surface, and no
   undeclared intersections exist. On a board that has been played, this
   scenario becomes the simulated-state check: every contact within
   CONTACT_TOL, no intersection beyond PENETRATION_EPS between non-touching
   bodies (FR-17, FR-20).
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
mouse-look and free cursor. Picking takes the tape under the cursor at any
depth: a tape under a pile can be pulled, and the pull brings the tapes resting
on it (FR-19).

**Why this priority**: This is the core loop; everything else decorates it.

**Independent Test**: On a seeded board, file tapes with synthetic pointer
input (Playwright, free-cursor mode) and via the debug API; verify snap, sounds,
row completion, silent misfiles, and pulling a tape out from under a pile.

**Acceptance Scenarios**:

1. **Given** the generated board, **When** tapes are counted per group,
   **Then** every group has exactly 16 tapes, the total is exactly 512, and
   every row's 8 slots can be filled correctly (T-MATH asserts this across 200
   seeds).
2. **Given** a held tape, **When** it is released overlapping a row's channel
   (the row volume inflated by half a tape), **Then** it seats into the nearest
   free slot with the tuck, damaged or not; released over the desk or the floor
   it is put down there, and released over empty air it stays in the hand and
   the drag stays live (the player's rule, 2026-12-05).
3. **Given** a row filled with 8 correct tapes, **When** the last seats,
   **Then** the Row milestone fires once; a full but misfiled row stays silent.
4. **Given** TAB pressed at any time, **When** cursor mode toggles, **Then** no
   held tape is dropped and control switches cleanly.

### User Story 3 - Repair damaged tapes at the bench (Priority: P3)

About 11% of tapes arrive damaged, visible on the tape at inspection distance.
Repair happens only at the bench, and only because the player walked there: he
carries the damaged tape with him, or leaves it on the floor and comes back for
it. Standing within reach of the bench with a damaged tape on the mat, **R**
starts the phase that tape's defect needs. Nothing moves the camera on its own:
the lens eases to a 34-degree close-up because he is standing there, and eases
back when he walks away. The three tools (pencil, tweezers, marker) are objects
on the bench, picked up in the hand. Minigames:

- **Pencil rewind** (spilled ribbon): drag the pencil into the spool hub; it
  snaps and stays; hold and wind circles around the hub. Rough ovals, triangles
  and sharp corners count; scrubbing back and forth and centre jitter do not.
  Releasing pauses; winding resumes. A ratchet follows progress. Double-click
  the seated pencil and drag it out to finish.
- **Tweezers sticker swap** (torn sticker): peel the torn sticker, wipe the
  residue, drag a fresh same-symbol sticker onto the spot, press.
- **Marker touch-up** (faded shell): rub the matching marker over the patch
  until covered. A faded tape files like any other tape (OQ-3, amended by the
  user 2026-12-06 06:15); what the repair buys is its row's completion, and it
  changes the tape's appearance.

On finish the tape is set down on the bench's right-hand side, where finished
tapes stack until the player leaves and takes them, and it behaves as
never-damaged.

**Why this priority**: second loop, but sorting must work first.

**Independent Test**: Force-spawn each defect type, run each minigame via
synthetic gestures, assert state transitions and the return flight.

**Acceptance Scenarios**:

1. **Given** the board, **When** defects are counted, **Then** the count is
   `max(18, round(512 * 0.11))` = 56, each damaged tape has exactly one defect,
   and all three types appear. (The 18 floor is a legacy minimum; it never binds
   at 512.)
2. **Given** any damaged tape (ribbon, sticker or faded shell), **When** the
   player files it, **Then** it seats like any other tape and counts as
   correctly placed, and its row does not complete until the tape is repaired
   (OQ-3, amended 2026-12-06).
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
   **Then** tray tapes file into free slots in tray order until the row is
   full, damaged tapes included; the rest stay in the tray; a drop elsewhere
   cancels.

### Edge Cases

- Seed replay: same seed reproduces the identical **initial** board:
  identities, colours, symbols, defects, loose positions, stacks and support
  order. After the first interaction the board is a function of the seed **and**
  the action log (FR-20); the seed alone no longer reproduces a later state.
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
  (`loose | shelved | tray | held | repair | falling | on-the-floor`), and,
  while a tape is loose, a `surfaceId` naming the surface it rests on and a
  `supportId` naming what it rests on. **Which face carries what**: the printed
  symbol and the two reels are on the tape's **face** (the 0.092 x 0.060 m
  side), so they read in the hand, on a pile and in the tray. A tape seated in a
  row shows its **spine**, 15.75 mm wide at a 17.5 mm pitch, which carries the
  shell colour and the spine label, not the symbol. FR-2's "readable from the
  shelf station" therefore applies to the **row label** on the shelf (the chip
  0.016 m before the first slot, symbol at the 14 px legibility budget), and to
  a tape's symbol only when the tape is not seated. A spine is not wide enough
  for a legible symbol and this document does not pretend it is. **`supportId` is transient after the
  first interaction**: it describes the current resting contact of the
  simulation, not a declared parent, and it is null for a tape on the floor. Symbols print `#2C1B15` on cream `#f6ecd8` labels with visible
  dual reels, readable from the shelf station.
- **FR-3 Interaction**: hover nudge (display-only); press-drag with grab-point
  fidelity; snap rule of US2 AC2; silent misfiles; spine-pull to unfile;
  pulling any visible tape, including one under a pile (FR-19), with the hover
  mark of FR-22 identifying it first; TAB cursor toggle; Esc per edge cases;
  double-click loads the first free tray slot; right-drag marquee after
  Marquee Pickup (before it, right-drag pans the view).
- **FR-4 Defects**: count `max(18, round(total * 0.11))`, one defect per damaged
  tape, all three types per board. **A damaged tape files like any other** and
  counts as correctly placed; what it does not do is earn its row's
  completion, so a row holding one stays incomplete until that tape is
  repaired (the user, 2026-12-06 06:15, superseding the Godot rule he chose on
  2026-12-05 - see OQ-3). The 2D README treated `paint` as cosmetic and
  counted every shelved tape; the 3D build counts a tape in a matching row and
  lets the row, not the filing, carry the defect. Damage is visible on the
  tape; Defect Scanner highlights it.
- **FR-5 Repair**: the three minigames of US3, entered with **R** on a damaged
  tape that is on the mat, standing within reach of the bench; the repaired
  tape is set down on the bench's right-hand side and is rule-identical to
  clean. No camera glide and no return flight: the player walked to the bench,
  the lens is a close-up because he is standing there, and he carries the
  repaired tape away himself (the user's design correction, 2026-12-06 06:05).
- **FR-6 Audio**. Play recorded cassette handling at pickup and seating,
  with a more pronounced seating click for a matching row. Contacts play
  a plastic thud against room surfaces or a sharper clack against another
  tape. Volume follows impact strength and distance. Sustained pressure
  from a resting pile is silent. The first gesture enables Web Audio.
  Milestone, ratchet, and invalid-action cues use the synthesized envelopes
  in `sfx.ts`. See [audio credits](../../docs/CREDITS.md#audio).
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
  repaired, state, position, rotation, velocity, row, slot, supportId,
  surfaceId), tray, skill unlocks, power timers, play time, milestone records
  (row/combo/cabinet/job ids + counters), settings, **and the ordered action
  log** (FR-20). The state enum gains the states the simulation can produce:
  `loose`, `shelved`, `tray`, `held`, `repair`, **`falling`** and
  **`on-the-floor`**. Restore regenerates the **initial** board from the seed,
  then replays the action log to reach the saved state, and re-applies the
  mutable fields. **Structural validation**, not tamper resistance
  (localStorage is user-controlled): unknown version, missing seed, duplicate
  slot occupancy, combo out of range, or out-of-range values are rejected; a
  rejected save is discarded, a fresh run starts, and a visible notice says so.
  **Positions are no longer validated against the regenerated board**, because
  after the first pull no valid save matches it; a save whose log will not
  replay is rejected instead, and that is the only position check.
- **FR-9 Spatial sanity (initial board)**: single layout config; every placement derives from
  surface anchors; zero floating, zero unintended clipping, zero decor
  obstruction; stacks are declared support chains (Appendix B); enforced by
  tests reading rendered meshes.
- **FR-10 Debuggability**: `window.__TIDY_DEBUG__` typed surface (plan.md §6):
  live world Box3 per object and per instance read from rendered meshes, state
  flags, event hooks, camera presets, renderer counters, programmatic tape
  control.
- **FR-11 HUD**: progress (`correct / 512`), four station buttons, skills panel,
  sound toggle. The three repair tools are objects on the bench, picked up in
  the hand, not a HUD tray. Readable at 1080p; never overlaps scene controls.
- **FR-12 Movement**: first-person WASD walking with mouse-look while captured
  (pointer lock), pitch clamp ±1.2 rad, staying inside walkable bounds; eye
  height 1.62 m, walk 2.6 m/s, acceleration 12, look 0.0022 rad/px
  (`player.gd:4-8`); station buttons switch the camera and do not move the
  player; wheel zooms (FOV clamp 40-90). No jump, no sprint, no crouch, no
  gravity, no step-up. The **player collides**: a circle against the room's
  furniture, structure and shelving, resolved one axis at a time so he slides
  along a face, with no sound, no bump and no camera shake. No ragdoll, no
  momentum. The **loose tapes** are
  simulated (FR-17), which is the one place a rigid-body step exists. The approved build also had a Shift sprint (4.2 m/s, `player.gd:5-6`);
  it is not carried unless the user asks for it.
- **FR-13 Input state machine**: **the matrix below is normative** (moved here
  from plan.md §7 on 2026-12-06; plan.md §7 is now a pointer to this table and
  carries no rules of its own). Modes:
  locked/unlocked x idle/hover/press/drag/bench/tray/skills-panel, key capture
  policy (TAB captured with preventDefault; the game is not keyboard-navigable
  beyond documented keys in this experiment), and the fallback when pointer
  lock is refused or released by the browser.
  | Mode | Action | Result |
  | --- | --- | --- |
  | first person | WASD | walk within the room and furniture bounds (FR-12) |
  | first person | right-click or Tab, then move the mouse | capture the mouse and look, with a pitch clamp of ±1.2 rad |
  | first person, center aim | left-click with the dot on a pickable tape | bring the tape to 0.75 m in front of the camera and turn shelf tapes flat |
  | holding with center aim | aim near an open slot | pulse the target slot in green for a matching group or amber for a mismatch |
  | holding with center aim | left-click with a slot highlighted | seat upright in that slot (FR-4) |
  | holding with center aim | left-click with no slot highlighted | release the tape in place so it falls and can shift a pile on contact (FR-17) |
  | first person | Esc | cancel a held tape to its prior pose and return to the free cursor |
  | holding a tape | power expires | continue holding the tape |
  | bench | R on a damaged tape on the mat | start the phase its defect needs; the camera does not move (FR-5) |
  | bench | Esc / finish | put the tool down, discard the gesture, `mode` back to `walk` where he stands |
  | tray | double-click tape | load the first free slot; if full, hint plus invalid sound |
  | tray | drag the header onto a row | batch file what fits |
  | skills panel | Esc / click outside | close; powers unaffected |

  **Pointer lock**. If the browser refuses capture, holding the right mouse
  button and dragging turns the camera. The game also exposes the fixed
  `/?camera=preset` diagnostic entry with free-cursor drag controls.
  **Keyboard**: documented keys only; full keyboard navigation is out of scope
  for this experiment.

- **FR-14 Picking**: raycast against per-tape box proxies resolved to the tape
  under the cursor in depth order. **The ray resolves to the first tape it
  hits**, so what the player can select is exactly what the player can see: a
  tape fully occluded by others cannot be selected, and a tape with a visible
  edge can. That is what FR-19's "any tape they can see" means, and it is why
  the hover mark (FR-22) exists. ~~A supporting tape under a loaded one
  cannot be picked (topmost-only rule).~~ **Superseded 2026-12-06 by FR-19**:
  a tape under a pile can be selected and pulled, and the pull moves what is on
  top of it, because the pull is limited by weight rather than by stacking
  order.

- **FR-15 Loose tapes lie flat**: a tape that is not seated in a row lies with
  its **TAPE_H (0.01575 m) thickness vertical** and its TAPE_W x TAPE_D face
  horizontal; a pile is a horizontal stack of such layers, each one TAPE_H
  above the one below; a seated tape stands with TAPE_W vertical. **State**:
  the pose is fixed in the build at e005472 (repo
  `github.com/MohamedAzzam4/Tidy-Game`, branch `threejs-experiment`); the
  bounds and shadow legs of this group are not built. **Gloss of the user's
  verdict** (Arabic, 2026-12-06): "the tapes should be lying on their side,
  right now they are scattered and random" — flat, not standing on an edge.
  **Acceptance**: (a) every loose tape's box has a vertical extent of TAPE_H
  within CONTACT_TOL; (b) consecutive layers of a stack differ in y by TAPE_H
  within CONTACT_TOL; (c) a seated tape's vertical extent is TAPE_W within
  CONTACT_TOL; (d) all of (a)-(c) hold across the BOARD_SEED_SWEEP.
  **Board constraints**: the scatter **anchors are unchanged** — same cells,
  same seed, same jitter, same surface for every stack; what changes is the
  orientation and therefore each layer's y, so a stack's height above its
  surface is recomputed from TAPE_H. An earlier draft of this requirement said
  "never a position", which was false in y.
- **FR-16 No tape occupies another tape's space, by rule**: two tapes may not
  share space. **State**: to build; the build has no collision test of any kind
  today, and the only separation is the scatter lattice's cell pitch.
  **Rule**: `canOccupy(position, orientation, ignore)` returns false when the
  candidate box intersects any other tape's box by more than CONTACT_TOL, with
  one exception: a stack **child** and its **parent** touch by design, because
  a child rests on its parent's top face, so the pair is ignored for each
  other. Placement calls the predicate; a rejected position is discarded and
  the next candidate cell is tried; if a surface rejects every cell the board
  fails loudly rather than overlapping quietly. **Acceptance**: a unit test on
  the predicate with three cases (clear, intersecting, parent and child
  touching) and a board test over BOARD_SEED_SWEEP asserting no pair of tape
  boxes intersects by more than CONTACT_TOL. **After the simulation has run,
  the assertion is contact-based, not position-based**: pairs that are in
  contact are exempt within PENETRATION_EPS, and pairs that are not in contact
  must not intersect at all. That is a different assertion from the pre-play
  one, and this sentence exists so nobody reads the pre-play exemption as still
  holding on a played board. **Board constraints**: compatible
  with 512 tapes and 512 slots; it constrains placement and never adds or
  removes a tape, but it does move tapes once, which the board tests record.
- **FR-17 A pile reacts when a tape is dropped on it, and the board is
  simulated**: the layers above a drop shift, and one or more may slide off and
  land beside the pile; the user's framing is that dropping a tape into a group
  moves the group. **State**: to build. This is a **simulation**, not an
  authored animation (OQ-5 answered 2026-12-06). **Definitions**: the **drop
  point** is the release point of a carried tape, projected onto the first
  surface it would meet; **contact** is the moment a body's lowest point
  reaches the top face of whatever is under it; a tape released above a pile
  contacts the pile's **top layer's top face**, so "the layers above the drop"
  means the layers above that contact, and a tape dropped on the top of a pile
  has none, which is why the reaction there is the whole pile settling rather
  than a subset moving. A tape pulled from the middle of a pile is the
  **removal case** of FR-19. **Acceptance**: (a) dropping a tape on a pile
  changes the pile's shape, and the change is a simulation result rather than a
  scripted curve, checked in two parts against a named signature: **the shape
  signature** of a pile is the sorted list of every body's world position
  rounded to 1 mm (CONTACT_TOL), and the check is (i) two different drop points
  on the same start board produce **different** signatures, and (ii) replaying
  one recorded action log reproduces its signature **exactly**; (b) exactly 512
  tapes before and after; (c) every body comes
  to rest within a bounded time (speed below a stated threshold) and idle
  bodies are slept so the frame budget holds; (d) the outcome is reproducible
  from (seed, ordered action log) per FR-20. **Board constraints**: this is the
  requirement that changes FR-20.
- **FR-18 A tape stays inside its surface and reads as resting on it**: every
  tape's footprint lies inside its Surface's rectangle with a margin of
  **EDGE_MARGIN = 0.010 m**, no tape's box reaches below its surface's top
  plane by more than CONTACT_TOL, and the bottom layer of every stack reads as
  in contact with that surface through a contact shadow. **Footprint** for a
  rotated tape is the world axis-aligned bounds of its box projected on the
  ground plane (x and z extents), not the tape's own local extents.
  **State**: the lattice inset exists; the margin, the no-penetration assertion
  and the shadow do not. **Why**: the user saw tapes past the desk's front edge
  and hanging in the air. **Acceptance**: a board test asserting the margin and
  the no-penetration leg for every surface across BOARD_SEED_SWEEP, and a
  rendered check that a contact shadow is visible under a pile at 01_room and
  02_pile distance. **Board constraints**: compatible; EDGE_MARGIN must not
  shrink a surface below what the 512 tapes need, which the board test catches
  as a placement failure.
- **FR-19 Pull by weight, not topmost-only**: the player can select any tape
  they can see and pull it out from under however many tapes are on top.
  **State**: to build. This closes OQ-4 and **supersedes FR-14's
  topmost-only rule**: a supporting tape is no longer refused, because the
  refusal was never a design, it was a shortcut. **Rule**: the pull **is the
  ordinary drag** - load-dependent, one gesture, no separate mode and no
  modifier key: press on a visible tape, drag, release. Only the speed changes
  with load. The pull is physical. **PULL_LIMIT_KG = 10** is the most the player can move (his
  proposal, 2026-12-06); the pull slows in proportion to the load being moved;
  a tape weighs **TAPE_MASS_KG**, small enough that his own arithmetic holds:
  20 tapes weigh under 1 kg, well inside the limit. So pulling a tape from
  under a pile moves the pile with the tape, and the tapes above the pulled one
  lose their support. **Reach rule**: a tape is selectable when the eye
  (1.62 m) is within `REACH_M = 2.0 m` of the nearest point of its box **and**
  the crosshair can be pointed at it from some standing position. The pitch
  clamp is ±1.2 rad, so the nearest floor point the crosshair can hit is about
  0.63 m in front of the player's feet; a tape nearer than that is reachable by
  stepping back, not unreachable. FR-21's floor case is checked against this
  rule: every surface a tape can rest on must have a standing position within
  REACH_M from which the crosshair hits it.
  **Over the limit, stated**: if the load exceeds `PULL_LIMIT_KG` the pull does
  not start. The tape stays where it is, the hand does not move, and the player
  sees a short hint that it is too heavy. No half-pull, no slipping: untested
  behaviour is worse than a stated refusal, even though no pile of tapes comes
  near the limit.
  **Removal case, stated**: when a tape is pulled from the
  middle, the tapes above it fall under gravity, land on the surface or on what
  remains of the pile, and stay loose where they land; a tape that lands on the
  floor is loose on the floor (FR-21). **Acceptance**: (a) a page test selects
  a tape that is not the top of its pile and pulls it out; (b) the tapes above
  it are loose afterwards and their positions differ from before; (c) still 512
  tapes, none lost; (d) a tape lying on the floor can be selected and picked up
  again; (e) travel time for a pull rises with the load it moves, measurably.
  **Numbers, settled 2026-12-06**: `TAPE_MASS_KG = 0.045` (a real C60 cassette
  is about 45 g) and `PULL_LIMIT_KG = 10`, so the limit equals about **222
  tapes**. It therefore **never binds for tapes**, and the spec says that
  plainly rather than implying the limit is doing work: the slowdown is
  imperceptible for a pile, and the mechanic becomes real only for heavy props
  later (a full tray, a large cassette). The pull-speed curve carries a
  **threshold**: below `PULL_FREE_KG` (set so a full desk pile is under it) the
  pull does not slow at all.
  **One sequence, not two mechanisms**: the pull brings the pile with the tape
  (the friction of the layers above is what moves them), and then, in the same
  step, the tapes that were resting on the pulled tape have nothing under them
  and fall. That is one physical event; the spec does not describe a "pull" and
  a separate "collapse".
- **FR-20 Determinism becomes f(seed, ordered action log)**: the **initial**
  board stays a pure function of the seed, and every state after the first
  interaction is a pure function of (seed, ordered action log): the same seed
  and the same ordered actions produce the same state. **State**: to build;
  today every test asserts f(seed) alone, which stops being true the moment a
  tape can fall. **Acceptance**: (a) replaying a recorded action log on the
  same seed reproduces every tape's position within CONTACT_TOL and every row's
  occupancy exactly; (b) two replays of one log agree; (c) the initial-board
  tests keep passing unchanged, because the initial board is still f(seed);
  (d) the log is part of the save file, so a reload resumes a state rather than
  recomputing it. **The log's unit, stated**: one action is a press, a drag path
  reduced to the resolved target per fixed step, and a release. The fixed
  timestep is **1/60 s** and the solver iteration count is **a declared
  constant** (`SIM_ITERATIONS`), because a log replayed at a different rate or
  with different iterations is a different simulation. On the deterministic
  build (FR-23) the assertion tightens from CONTACT_TOL to exact state
  equality; the tests state which of the two they use. **Board constraints**: 512 tapes, 512 slots, 64 rows, 18
  blocks, 2 decor bays and the 66-bay layout are all unchanged by this; what
  changes is how a *later* state is proved.
- **FR-21 A tape on the floor is a loose state**: a tape that falls to the
  floor is loose there, stays where it landed, is selectable and can be picked
  up and filed like any other loose tape. **State**: to build. **Acceptance**:
  (a) such a tape is `state: loose` with `surfaceId` naming the surface it
  landed on - one of the three floor patches, or `floor-room` when it landed
  outside all of them (the seventh surface, above); (b) it can be picked and
  filed; (c) the board still counts 512.
  **Board constraints**: compatible with 512/512: a tape on the floor is a tape
  not in a slot, which the completion count already handles, but a floor tape
  must never be counted as shelved and must never be lost to a surface it
  cannot be picked from.

- **FR-22 Hover selection is visible before the click**: while the pointer is
  over a tape, that tape is identified with a mark that stands out against
  every one of the eight shells, so the player knows which tape they are about
  to select. **State**: to build. **Why**: this is what makes a pile usable. A
  flat pile exposes a 15.75 mm edge per layer (FR-15), so without a hover mark
  the player cannot tell which layer they are about to pull. **Declared
  exception to the style rule**: the look reference says tapes carry no
  outlines; this mark is an explicit exception to that rule and is recorded as
  one here, not slipped in as a look change. **Acceptance**: (a) the mark is
  present on the hovered tape and on no other; (b) its colour is at least the
  palette's minimum perceptual distance from all eight shells, measured on
  rendered pixels; (c) it appears within one frame of the pointer arriving and
  clears when the pointer leaves; (d) it does not move the tape's physical
  position unless the chosen look includes the forward lift. **Open, for the
  user to pick from two looks**: (i) a thin outline only, (ii) a thin outline
  plus a small forward lift (he leans toward this one). Nothing is built until
  he picks.
- **FR-23 The simulation budget, and the engine**: **only piles that are being
  touched are simulated**; every other body sleeps; and the step is skipped
  entirely when nothing is awake. This is a rule, not an optimisation to add
  later. **Engine**: Rapier, free and open source under Apache-2.0, official
  JavaScript bindings, actively maintained, with a deterministic build
  (`@dimforge/rapier3d-deterministic-compat`) that guarantees the same result
  across machines, browsers and operating systems, which is what lets FR-20
  assert exact state rather than a tolerance. Sources:
  https://rapier.rs/docs/user_guides/javascript/determinism/ and
  https://github.com/dimforge/rapier.js. **Measured cost, this project's own
  bench** (512 tape-sized bodies in 8 piles on a static ground, 300 steps at
  1/60, node 22, not the reference hardware): 11.30 ms per step with the piles
  moving on the normal build, 11.77 ms on the deterministic build, and 0.15 and
  0.14 ms per step respectively once settled. So the deterministic build costs
  about 4% while bodies are active and nothing measurable when they sleep, and
  **512 simultaneously active bodies cannot hold 60 FPS** (11.8 ms of a 16.6 ms
  frame before a triangle is drawn). The sleep rule above is what makes the
  engine affordable; without it the frame budget fails. **Acceptance**: (a) with
  no pile touched, a frame steps the simulation for 0 ms within measurement
  noise; (b) touching one pile wakes only that pile's island; (c) the
  deterministic build is the one the replay tests run against; (d) the measured
  cost above is re-measured on the reference hardware at the performance gate.

  **Playable prototype checkpoint, 2026-12-06.** The player-camera build
  uses Rapier compat 0.12.0 with a 1/120 s step, eight solver iterations,
  zero restitution, and extra damping of upward motion on support contacts.
  Untouched tapes can sleep while the world continues to step. Deterministic
  replay, skipping all idle steps, and the reference hardware gate remain
  open under FR-23.
- **FR-24 Two rules that keep the game loop from breaking**: (a) a loose tape
  that comes to rest **inside a slot volume** is ejected or auto-filed, never
  left faking a completed row, because a tape resting in a slot's space would
  make a row look full without a filing and corrupt the progress count;
  (b) the **unreachable volumes** get invisible colliders so a tape can never
  rest where it cannot be picked up: under the desk, behind the side tables, on
  the shelf tops, and inside the two decor bays. **State**: to build.
  **Acceptance**: (a) a tape dropped over a row never comes to rest inside a
  slot without a filing event, tested by dropping onto a row; (b) a tape
  dropped at each unreachable volume is either rejected by the collider or
  comes to rest where it can be picked, tested once per volume; (c) the
  progress count never advances from a tape that was not filed.

#### Surfaces, with their rectangles (normative)

A tape can rest on any of these, and FR-18's bounds are measured against the
rectangle of the surface it rests on. Centre and half-extents in metres, top
plane y in metres; the values are the ones in `src/three/layout.ts` `SURFACES`.

| Surface id | Kind | Centre (x, z) | Half (x, z) | Top plane y |
| --- | --- | --- | --- | --- |
| `desk` | desk | -1.70, -1.50 | 1.35, 0.60 | 0.82 |
| `side-left` | table | -3.10, 1.20 | 0.35, 0.30 | 0.74 |
| `side-right` | table | 1.05, 2.30 | 0.35, 0.30 | 0.74 |
| `floor-back` | floor | 0.20, -2.60 | 1.40, 0.60 | 0.00 |
| `floor-left` | floor | -2.60, -0.40 | 0.70, 0.90 | 0.00 |
| `floor-right` | floor | 2.40, 1.90 | 0.80, 0.70 | 0.00 |
| `floor-room` | floor | 0.00, 0.00 | the room's half extents | 0.00 |

**Ownership rule**: the three floor patches are scatter preferences, not three
separate floors. A tape that lands outside every rectangle above belongs to
**`floor-room`**, the whole room floor, whose top plane is the same 0.00 m. That
is what makes FR-21 checkable: there is no such thing as a tape outside all
surfaces, only a tape on the room floor.

#### Simulation constants (normative; Rapier's values unless stated)

| Name | Value | Note |
| --- | --- | --- |
| `SIM_GRAVITY` | (0, -9.81, 0) m/s^2 | world gravity |
| `SIM_TIMESTEP` | 1/60 s | fixed step; a log replayed at another rate is another simulation |
| `SIM_ITERATIONS` | 4 | solver iterations; measured on first implementation, then frozen |
| `SIM_FRICTION` | 0.6 | tape on tape and tape on wood; this is what makes a pull bring the pile with it |
| `SIM_RESTITUTION` | 0.0 | a cassette does not bounce |
| `SIM_LINEAR_DAMPING` | 0.05 | |
| `SIM_ANGULAR_DAMPING` | 0.30 | |
| `SIM_SLEEP_LINEAR` | 0.02 m/s | below this a body may sleep; measured on first implementation, then frozen |
| `SIM_SLEEP_ANGULAR` | 0.05 rad/s | as above |
| `SIM_SLEEP_DELAY` | 0.5 s | how long a body stays below the thresholds before it sleeps |
| `REACH_M` | 2.0 | FR-19's reach rule, eye to the nearest point of the tape's box |

Every one of these decides whether a tape lands beside a pile or slides off the
desk, which is why they are in this document and not only in the code: FR-20's
replay is reproducible only if the timestep and the iteration count are part of
the spec. The four marked "measured on first implementation, then frozen" are
the ones where a guess would be worse than a measurement; they are frozen by
being written here before any test asserts a landing position.

#### Declared constants for this group (one value each, used everywhere)

Three tolerances are live and each governs one thing, so no test author picks
one: **CONTACT_TOL (0.001 m)** governs every post-simulation measurement;
**SUPPORT_TOL (0.005 m)** governs the declared support chain of the initial
board; **PENETRATION_EPS (0.0005 m)** governs how much two declared pairs may
interpenetrate on the initial board. The initial-board values are the ones the
approved Godot build used and are kept; the simulation's tolerance is the new
one.

| Name | Value | Used by |
| --- | --- | --- |
| `TAPE_W` | 0.092 m | FR-15 (long edge, seated vertical extent) |
| `TAPE_D` | 0.060 m | FR-15 (depth) |
| `TAPE_H` | 0.01575 m | FR-15 (thickness, layer pitch) |
| `CONTACT_TOL` | 0.001 m | every measurement taken **after** the simulation has stepped: FR-15, FR-16, FR-18, FR-20 |
| `SUPPORT_TOL` | 0.005 m | Appendix B.1's declared support chain, **initial board only** |
| `PENETRATION_EPS` | 0.0005 m | Appendix B.2's allowed penetration between declared pairs, **initial board only** |
| `EDGE_MARGIN` | 0.010 m | FR-18 |
| `BOARD_SEED_SWEEP` | 200 | FR-15, FR-16, FR-18 and SC-2 (one seed count, not 20 here and 200 there) |
| `PULL_LIMIT_KG` | 10 | FR-19 (his number; about 222 tapes, so it never binds for tapes) |
| `TAPE_MASS_KG` | 0.045 | FR-19 (a real C60 cassette is about 45 g) |
| `PULL_FREE_KG` | set so a full desk pile is under it | FR-19 (below this the pull does not slow) |
| `SIM_TIMESTEP` | 1/60 s | FR-20, FR-23 (the fixed step a log is replayed at) |
| `SIM_ITERATIONS` | declared constant | FR-20, FR-23 (solver iterations; part of the simulation's identity) |

#### Proposed knock-on edits (recorded here, NOT applied to plan.md or tasks.md)

- **plan.md section 5**: the pose table gains the flat rule as a named
  invariant; the tape section gains the simulation step, the body set and the
  sleep policy, replacing the "static instances" description.
- **plan.md section 11 (performance)**: a per-step cost line, because 512
  bodies at 60 Hz is a different budget from 512 static instances, and the
  NFR's 60 FPS target is now measured with the sim running.
- **plan.md section 7 (input matrix)**: the pull becomes a load-dependent drag
  state, not the topmost-only pick; a pull that moves a pile is one gesture.
- **tasks.md**: six tasks proposed, none created: T2.8 (flat pose, bounds
  margin, contact shadow; suites T-FLAT and T-BOUNDS), T2.9 (the non-overlap
  predicate and T-NONOVERLAP), T2.10 (the simulation core: Rapier deterministic
  build, bodies, fixed step, sleep and island rule, and the initial board as its
  initial condition), T2.11 (pull by weight, the removal case and the hover mark
  of FR-22; T-PULL), T2.12 (floor loose state, the action log and the replay
  determinism, re-basing the board tests on a recorded log; T-LOG-REPLAY),
  T2.13 (the loop-safety rules of FR-24 and their two tests).
- **test-plan.md**: T-FLAT, T-BOUNDS, T-NONOVERLAP, T-PULL, T-PILE-REACT and
  T-LOG-REPLAY, each with its seeds from BOARD_SEED_SWEEP and its viewport.
- **Engine, decided 2026-12-06**: Rapier, the deterministic build
  `@dimforge/rapier3d-deterministic-compat` (Apache-2.0, installable, 0.21.0 at
  the time of writing), for the reasons and the measured cost in FR-23. The
  normal `@dimforge/rapier3d-compat` stays available for a frame-time
  comparison, but the replay tests run the deterministic build. It adds a WASM
  dependency, which is the cost goal 3 now carries and which the user accepted
  with the engine decision.

### Non-Functional Requirements

- **Frame time gate**: **frame-time p95 <= 20 ms over a 60 s window, with the
  first 5 s dropped** so shader compilation does not land in the sample,
  measured at the six preset conditions **on real hardware with a GPU**. The
  machine is recorded next to the number when the user's run happens; until
  then the gate names the measurement conditions and records no machine.
  The number is a **gate, not an aspiration**: the user set it on 2026-12-06 and
  can move it.
  **The capture harness is not a performance instrument.** It renders headless
  Chrome on a software rasteriser (SwiftShader) and its frame times describe
  that rasteriser, not the game: measured 2026-12-06, `01_room` reported p50
  1483 ms over a 60 s window. The harness produces frames; it does not measure
  performance, and no gate number may be read off it. Draw calls <= 400 and triangles <= 900k with the
  full board; tapes instanced.
- Boot to first interactive frame with zero console/shader/WebGL errors.
- Strict GPU resource disposal; no per-frame allocations in the loop.
- Colour-managed: `SRGBColorSpace` output, ACES tone mapping exposure 0.80,
  palette verified on rendered pixels.
- The desk lamp is one `SpotLight` and the pool on the desk is that light's
  cone, not a drawn texture. Known limitation, accepted 2026-12-06: the shade
  does not shape the pool, because the light sits inside the shade volume and
  the shade is therefore never between the light and the desk; a ring under the
  rim is what that shade would physically do but not what the approved art
  shows, and a second shadow-casting light was rejected because a second shadow
  map is the one cost the frame budget cannot refund.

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
`threejs-experiment`; every open question is answered or named as open with the
decision it blocks (OQ-1 to OQ-5 are answered); every Phase 2 task has
exact files, a dependency-correct graph, a named suite, and an executable
Verify. Phase 2 (implementation) is done when all milestones M1-M4 pass their
gates, SC-1..SC-4 hold, and the user approves the final build. Nothing in this
document may claim a test ran before its run output exists.

## Success Criteria

### Measurable Outcomes

- **SC-1**: Every diagnostic screenshot passes the Reviewer checklist
  (test-plan §6) with **zero open checklist items**; each shot is compared to
  its `godot-look/` reference with the stated pixel samples and tolerances.
- **SC-2**: 100% of the named suites pass, with no quarantine route: a suite
  named in this gate cannot be skipped, quarantined or renamed out of the gate
  to make it pass, and a red suite blocks the milestone it belongs to. The
  named suites are T-MATH, T-LAYOUT, T-SPATIAL-STATIC, T-SPATIAL-DYNAMIC,
  T-SNAP, T-ROWCOMPLETE, T-SAVE, T-SKILLS, E2E-JOURNEY, and the suites this
  document adds: **T-FLAT, T-BOUNDS, T-NONOVERLAP, T-PULL, T-PILE-REACT,
  T-LOG-REPLAY** — but those six enter the gate **only when the task that
  creates them exists** (T2.8-T2.13, listed as proposals in the block after
  FR-21). Until then they are required by this document and not yet gated, and
  this sentence is the record of that, so nobody reads a green gate as proof
  they ran. `T-SPATIAL-*` is written out because a wildcard lets an implementer
  name a new suite into or out of the gate at will. The
  BOARD_SEED_SWEEP (200 seeds) holds for the initial board: 16 per group, 512
  total, defect count and types, and seed replay; and one full-board completion
  is verified end to end by scripted play, where completion is every row
  complete rather than the counts adding up (Appendix A, Completion). A test that cannot be made to pass
  is reported as a finding to the user, not quarantined.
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
| SC-2 | T-MATH, T-LAYOUT, T-SPATIAL-STATIC, T-SPATIAL-DYNAMIC, T-SNAP, T-ROWCOMPLETE, T-SAVE, T-SKILLS, E2E-JOURNEY, and T-FLAT, T-BOUNDS, T-NONOVERLAP, T-PULL, T-PILE-REACT, T-LOG-REPLAY once their tasks exist (no quarantine route) |
| SC-3 | T-PERF, SUITE-BOOT, T-LEAK |
| SC-4 | E2E-FIRST-RUN protocol, user playtest |

## Risks & Mitigations

| id | Failure mode | Likelihood | Impact | Mitigation | Owner |
| --- | --- | --- | --- | --- | --- |
| R1 | Look drifts from approved build (palette/ink/tonemap) | Medium | High | constants doc with file:line; T-INK/T-PALETTE/T-LIGHT on rendered pixels; user approval gates G1 (ink+light) and G2 (M1 lock) | Implementer + Reviewer + user |
| R2 | Stacks vs spatial tests: test suite rejects the approved pile look | High | High | support-graph model (Appendix B), asserted on the **initial** board only; after play the SP suites assert CONTACT_TOL on the simulated state (FR-17, FR-20) | Implementer |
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
  Godot rule; AMENDED by the user 2026-12-06 06:15, and the amendment wins.**
  The 2026-12-05 answer made a defective tape bounce back from the shelf until
  it was repaired, for all three defect types. On 2026-12-06 the user reversed
  the filing half of it, in his words: a damaged tape is like any other tape
  in everything, and what it does not do is earn the completion of the group
  it is placed in; he does not need to know a tape is damaged now, because a
  skill will tell him later; the tape is not prevented from being put inside
  the shelves. So a damaged tape files, groups and counts as correctly
  placed, and its row stays incomplete until it is repaired: the row, not the
  filing, is where the defect bites. The progress count therefore counts a
  tape that sits in a row whose label matches, sound or not, and completion is
  every row complete (Appendix A). What survives from 2026-12-05 is the other
  half, unchanged: a wrong row never advances the count, and a misfile is
  silent. This diverges from the 2D README, which counted every shelved tape
  and treated `paint` as cosmetic.

- **OQ-4 Picking from a pile: ANSWERED by the user 2026-12-06.** His answer is
  a design, not a pick between the two options offered. The player selects any
  tape they can see and pulls it out from under however many tapes are on top,
  because a tape is light: he put the player's limit at 10 kg and a tape far
  below it, so 20 tapes weigh under a kilogram and a pile comes out with the
  tape. Written up as FR-19, with the removal case and the floor state (FR-21)
  stated rather than implied. FR-14's topmost-only rule is superseded.
- **OQ-5 Pile reaction, engine or authored: ANSWERED by the user 2026-12-06.**
  Physics, not an authored reaction: the tapes are simulated bodies, which is
  what makes a pull move a pile and makes the tapes above a pulled tape fall.
  FR-17 becomes a simulation, FR-20's determinism becomes f(seed, ordered
  action log), and the Non-Goals line that forbade a physics engine is amended
  in place. The engine itself is still NEEDS CLARIFICATION (Rapier proposed);
  that is an implementation choice, not a design one.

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
identical, and a greedy constructive filing reaching a complete board.

**Completion**: every row complete - all 512 slots filled, every tape in a row
whose label matches, and no seated tape that needs repair (Job Complete). A
board full of correctly placed tapes with one damaged tape among them is not
complete, and becomes complete when that tape is repaired.

## Appendix B - Spatial invariants (summary; suites in test-plan.md)

0. **Scope**: Appendix B describes the **initial board**, the one the seed
   produces, before any interaction. After the first pull the board is a
   simulation state (FR-17, FR-20) and these invariants are replaced by
   CONTACT_TOL measurements on the simulated state; they are not asserted
   against a played board.
1. **Support**: every object's contact is within SUPPORT_TOL (0.005 m) of its
   support's top face or wall plane. A support is a surface **or** another tape
   declared in the initial support graph; every chain terminates at a surface
   in <= 8 tapes.
2. **No unintended interpenetration**: `Box3` intersections are allowed only
   for declared pairs (seated tape vs its slot volume, declared stack parent vs
   child, decor resting on decor); penetration depth <= 0.0005 m for contact
   pairs; touching neighbours in a row are separated by the pitch gap
   (0.0175 - 0.01575 = 0.00175 m), so an epsilon rule of 0.0005 m is enough.
3. **Picking**: the tape under the cursor, in depth order, at any depth in a
   pile. The old topmost-only rule is superseded by FR-19; the hover mark of
   FR-22 is what tells the player which tape is about to be pulled.
4. **Reachability**: each row's approach corridor (slot volume extruded toward
   the room centre by one tape width) is free of other geometry.
5. **Framing**: each station preset frames its declared target region; the
   occlusion rule is stated per preset in test-plan.md (not "all tapes visible").


---

## FR-F: the five cassette formats (Step 1, approved 2026-12-12)

Source: the user's Architectural & Visual Upgrade Specification (WhatsApp,
2026-12-12), and his answers to the six decisions the Step 1 plan raised.

- **FR-F1** The game has five cassette formats: standard, double-wide album,
  microcassette, transparent and cardboard slipcase. Every format is a
  multiplier on the base unit (`TAPE_W`, `TAPE_D`, `TAPE_H`), applied to the
  player's current tape size.
- **FR-F2** The double-wide album is `1.05 W x 1.08 H x 2.0 D`, where D is
  **thickness**. The user chose 2.0 over the specification's 2.2 so the case
  reads as a double album without going bulky on the shelf.
- **FR-F3** Each format's slot pitch is its own thickness plus the board's
  approved gap, so a row packs tightly whatever the format.
- **FR-F4** The board holds one row per colour-symbol group per active format:
  32 rows, 256 slots a cabinet. Two cabinets active is 512 tapes; all five is
  1280. Slots are laid out first and one tape is created per slot, so
  `tapes == slots` is structural, not asserted.
- **FR-F5** Every tape carries two printed cards: a face card with the colour
  band, the symbol and the 2-digit group number, and a spine card with the
  colour band and the symbol only. Printed ink is `#2C1B15` on cream
  `#f6ecd8`, passed through the ink pass untouched.
- **FR-F6** Symbol order stays star, heart, moon, bolt, so the 32 approved
  shelf tags keep their numbering.
- **FR-F7** The eight shell colours are revised to red `#d94e41`, orange
  `#ee8636`, yellow `#f4c542`, green `#6ea85c`, teal `#4fa39b`, blue `#4c82b8`,
  purple `#8e67a8`, pink `#df6c98`. The ink stays `#2C1B15`. The look gate is
  re-opened and T-PALETTE re-measured.
- **FR-F8** The four opaque formats carry no outline, per the user's 3 Dec
  decision. The transparent shell carries a permanent ink hull, because tapes
  are masked out of the screen-space ink pass. Its shadow comes from the
  opaque internals.
- **FR-F9** A microcassette must not tunnel: the physics collider is never
  thinner than 12 mm and the crowded step keeps three CCD substeps while a
  thinner format is on the board.
- **FR-F10** Format distinctness is proven by silhouette IoU for the
  double-wide and the microcassette (<= 0.85 at one common scale, seen from the
  spine), and by face contrast for the standard/transparent/slipcase cluster,
  which shares a footprint by design. A five-format review sheet is rendered on
  the real game page at `?factory=1`.
- **FR-F11** Old save files are rejected when the board version changes; the
  user accepted the reset on 2026-12-12.
