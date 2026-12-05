# Feature Specification: Tidy Tapes — 3D First-Person Three.js Experiment

**Feature Branch**: `threejs-experiment`
**Created**: 2026-12-05
**Status**: Draft (Phase 1, awaiting user approval)
**Input**: User directive "Tidy Tapes — Autonomous Three.js 3D First-Person Experiment" (WhatsApp, 2026-12-05 03:19 EET), plus the 2D game README (rules source of truth) and the approved Godot 3D look.

## Rules sources and anchors

- **Gameplay rules**: `docs/references/README-tidy-tapes-2d.md` (snapshot of
  `origin/tidy-tapes:README.md`). Note: `main`'s own README is a different
  game (Cozy Corner) and is NOT a rules source.
- **Gameplay constants**: `docs/references/config-2d.ts`.
- **Look anchors**: `docs/references/cassette-and-rack-reference.png`,
  `docs/references/workbench-reference.png`,
  `docs/references/window_sunset.jpg`, the approved Godot renders in
  `docs/references/godot-look/`, and
  `docs/references/art-direction-godot.md`.

## User Scenarios & Testing

### User Story 1 - Walk into a cozy room that looks like the concept (Priority: P1)

The player opens the page and stands in a small room at golden hour: a desk
with a pile of loose cassettes, shelf units with labeled rows, a repair
bench, warm sunset light through the window. Every surface reads in Ligne
Claire style: flat muted colors, constant-width dark ink outlines
(`#2C1B15`), no neon, no clutter floating or clipping.

**Why this priority**: The game's identity is its look. The Godot build
proved that look-dev mistakes (floating props, neon shells, unreadable
symbols) are the most expensive failures. Milestone 1 exists to lock the
look before any mechanics sit on top of it.

**Independent Test**: Open the page, cycle the diagnostic cameras
(`fpv`, `ortho-top`, `ortho-side`, `desk-closeup`, `shelf-closeup`,
`repair-closeup`), and compare screenshots against the reference images. No
interaction needed. Delivers a reviewable, screenshot-able room.

**Acceptance Scenarios**:

1. **Given** the app boots, **When** the first frame renders, **Then** the
   room matches the approved Godot look anchors in palette, lighting mood,
   and ink outline treatment, with zero console/WebGL errors.
2. **Given** any prop or cassette in the scene, **When** its world-space
   `Box3` is read via `window.__TIDY_DEBUG__`, **Then** it rests flush on
   its support surface (gap <= 0.005 m), wall items sit on their wall
   plane, and no two unintended boxes intersect.
3. **Given** the shelf station view, **When** a row label is inspected,
   **Then** its color chip and `#2C1B15` symbol read clearly, and
   decorative tapes never occupy or block a playable row.
4. **Given** 432+ cassettes on screen, **When** the board renders at
   1080p, **Then** it holds 60 FPS on a mid-range laptop GPU with
   instanced rendering.

### User Story 2 - Sort tapes by color and symbol (Priority: P2)

The player hovers a tape (it tilts and lifts slightly), drags it (the grab
point stays under the cursor, tape tilts toward motion), and drops it into
a shelf row. A correct row accepts it with a soft magnetic tuck; a full
correct row ripples and chimes; a wrong row accepts the tape silently.
Rows are labeled with color + symbol; each group has two identical rows in
different units, and either is correct. TAB toggles between captured-mouse
look and a free cursor.

**Why this priority**: This is the core loop; everything else decorates it.

**Independent Test**: With a seeded board, drag tapes into rows via
synthetic pointer input (Playwright) and via the debug API; verify snap,
sound scheduling, row completion, and silent misfiles. Playable end to end
without repair, skills, or save.

**Acceptance Scenarios**:

1. **Given** a generated board, **When** tapes are counted per group,
   **Then** every group's count is <= its two-row capacity (16) and the
   board total is >= 405 (proven across a 200-seed sweep), so 100%
   completion is always mathematically possible.
2. **Given** a held tape near its row, **When** it is released inside the
   snap radius, **Then** it seats with the magnetic tuck motion and sound;
   released elsewhere it returns to its exact prior pose.
3. **Given** a row filled with 8 correct tapes, **When** the last one
   seats, **Then** the row ripples and the Tiny Chime plays once; a full
   but wrong-labeled row does not chime and does not block completion.
4. **Given** TAB pressed during any state, **When** the cursor mode
   toggles, **Then** no held tape is dropped and camera control switches
   cleanly.

### User Story 3 - Repair damaged tapes at the bench (Priority: P3)

About 11% of tapes arrive damaged: spilled ribbon (rewind), torn sticker
(sticker), or scuffed shell (paint). Ribbon and sticker defects refuse
filing (a gentle bounce-back) until repaired at the bench; scuffs are
cosmetic. At the bench: pencil rewind (seat pencil in the hub, wind
circles around it, ratchet follows progress), sticker swap (tweezers peel,
wipe, place fresh same-symbol sticker, press), marker touch-up (rub over
the faded patch). The repaired tape returns to a marked spot beside the
bench.

**Why this priority**: Repair is the second loop and the ASMR heart of the
game, but sorting must work first.

**Independent Test**: Force-spawn each defect type, run each minigame via
synthetic gestures, assert state machine transitions and the repaired
tape's return. Runs without skills or save.

**Acceptance Scenarios**:

1. **Given** a board of >= 400 tapes, **When** defects are counted,
   **Then** the rate is ~11% (min 18), each tape has exactly one defect,
   and all three types appear.
2. **Given** a ribbon-spilled tape dragged to a row, **When** it is
   released, **Then** it bounces back gently and is not filed; after
   repair it files normally.
3. **Given** the rewind minigame, **When** the player winds rough ovals or
   triangles around the hub, **Then** progress follows real circular
   motion (scrubbing and center jitter do not count), release pauses, and
   the ratchet tracks progress until the ribbon is fully rewound.

### User Story 4 - Skills, carry tray, and save/load (Priority: P4)

Six skills unlock with progress: Defect Scanner (10), Slot Guide (20),
Misfile Finder (35), Marquee Pickup (40), Match Scan (120), Match Gather
(200). Powers run 15 s with 60 s cooldown and never drop held tapes. A
5-slot carry tray loads tapes (double-click or drop), batch-files onto a
row, and the marquee (after unlock) box-selects up to 5 tapes. The run
persists locally: reload restores tapes, tray, skills, and granted
milestones without re-granting them.

**Why this priority**: These multiply convenience on a loop that already
works; they are independent slices.

**Independent Test**: Unlock each skill by injecting progress, exercise it
via synthetic input, and roundtrip saves through serialization. Runs
without the repair loop.

**Acceptance Scenarios**:

1. **Given** any power expiring mid-drag, **When** its timer ends,
   **Then** the held tape stays held.
2. **Given** a saved run reloaded, **When** milestones were already
   granted, **Then** they are not re-granted (including after
   remove+reinsert of a row's last tape).
3. **Given** a full tray, **When** a tape is double-clicked, **Then** it
   stays exactly where it was with a discreet hint and invalid sound.

### Edge Cases

- Seed replay: the same seed regenerates the identical board, defects
  included; save files reject tampering.
- Row capacity: a full correct row never overflows; the 9th tape of a
  group goes to the group's other row.
- Defective tape double duty: a repaired tape is indistinguishable from a
  clean one afterward (files, chimes, counts).
- Window resize mid-drag: the drag stays accurate after viewport changes.
- Reduced motion: hover nudge, ripples and flights respect a reduced-motion
  setting.

## Requirements

### Functional Requirements

- **FR-1 Board math**: 8 shell colors x 4 printed symbols = 32 groups;
  2 labeled rows per group in different shelf units; 8 slots per row;
  64 rows in 16 units. Per-group seeded fill 0.7-1.0 of capacity; board
  top-up to >= 405 tapes (nominal 432). Proven 100% completable and
  unit-tested across 200 seeds.
- **FR-2 Identity**: every tape carries `colorId`, `symbolId`,
  `defectType` (`none|rewind|sticker|paint`), `repaired`, and state
  (`loose|shelved|tray|held|repair`). The symbol is printed in `#2C1B15`
  on a cream label with visible dual reels, readable at gameplay distance.
- **FR-3 Interaction**: hover nudge (subtle tilt + offset, display-only),
  press-drag with grab-point fidelity, magnetic snap into rows, silent
  misfiles, spine-pull to unfile, TAB cursor/crosshair toggle, Esc cancel.
- **FR-4 Defects**: ~11% of tapes (min 18), exactly one defect each, all
  three types present per board; `rewind`/`sticker` block filing with a
  gentle bounce-back; `paint` is cosmetic.
- **FR-5 Repair**: three minigames (pencil rewind, tweezers sticker swap,
  marker touch-up) matching the 2D gesture rules; repaired tape returns to
  a marked spot beside the bench and behaves as clean.
- **FR-6 Audio**: all SFX synthesized with Web Audio (no audio files):
  magnetic tuck, Tiny Chime on completed correct row, cozy arpeggio on
  completed unit, rewind ratchet, tool foley, invalid-action hint. Off
  until first interaction (autoplay rules).
- **FR-7 Skills and tray**: the six skills, thresholds, power timers,
  5-slot tray, marquee cap 5, exactly as the 2D README defines.
- **FR-8 Save/load**: local persistence (localStorage) with seed + state
  reapply, tamper rejection, permanent milestone records, v2->v3 style
  compatibility notes carried from the 2D save format where applicable.
- **FR-9 Spatial sanity**: single shared layout config; every placement
  derived from surface `Box3` anchors; zero floating, zero clipping, zero
  decorative obstruction of playable rows; enforced by automated tests.
- **FR-10 Debuggability**: `window.__TIDY_DEBUG__` exposes live Box3
  bounds, parent surfaces, group/shelf counts, draw calls/FPS, and
  diagnostic camera presets at all times.
- **FR-11 HUD**: progress (tapes filed / total), camera station buttons,
  skills panel, sound toggle, repair tool tray (3 slots, dimmed until
  repair mode), all readable at 1080p without overlapping the scene.

### Non-Functional Requirements

- 60 FPS at 1080p on a mid-range laptop GPU; draw calls in the low
  hundreds; instanced cassette rendering.
- Boot to first interactive frame with zero console, shader, or WebGL
  errors.
- Strict GPU resource disposal; no per-frame allocations in the loop.
- All colors managed: `SRGBColorSpace` output, calibrated ACES tone
  mapping, muted palette verified on rendered pixels.

## Tape / group / shelf math proof

Constants (from `docs/references/config-2d.ts`, authoritative):

- `COLORS = 8`, `SYMBOLS = 4` → `GROUPS = 32`.
- `ROWS_PER_GROUP = 2`, `SLOTS_PER_ROW = 8` → `GROUP_CAPACITY = 16`.
- `ROWS = 64`, `ROWS_PER_UNIT = 4` → `UNITS = 16` shelf units.
- Group g owns rows `g` and `g + 32`, always in two different units and
  different banks. Either row accepts any tape of the group.
- Fill: per-group count is `min(16, max(1, round(16 * fill)))` with a
  seeded fill fraction in `[0.7, 1.0)` → per-group count in `[11, 16]`,
  so in all cases **count(g) <= 16 = capacity(g)**.
- Top-up (seeded round-robin over groups below capacity) keeps
  `total >= 405` (README nominal 432; the directive's "684" is a typo
  against the rules source — see Open Questions).

**Proof of 100% completability.** A board is completable if every tape can
sit in a correctly labeled row simultaneously. For each group g,
`count(g) <= 16 = slots(rowsOf(g))`, so a correct assignment exists group
by group. Misfiles never prevent it: any tape can be pulled out of any row
(spine-pull) and re-filed, and rows accept any tape physically, so no
state is a dead end. Defects never prevent it: filing blocks are removed
by repair, and paint never blocks. Therefore every generated board admits
a fully correct final state. The 200-seed unit sweep (T-MATH in
`test-plan.md`) asserts `count(g) <= 16` for all g, `total >= 405`,
defect rate bounds, and two-rows-in-different-units for every group, so
the proof's premises are continuously tested.

## Spatial invariants (summary; full suite in test-plan.md)

- Every object rests on a declared support surface: `Box3.min.y` of the
  object within 0.005 m of the surface's `Box3.max.y` (tops) or sits on
  its wall plane within 0.005 m (mounts).
- No unintended `Box3` intersections between any two placed objects;
  playable shelf rows intersect nothing but their seated tapes.
- Every station (desk, shelves, bench) is fully visible in its camera
  preset's frustum.

## Success Criteria

- **SC-1**: All diagnostic screenshots pass the Reviewer's checklist
  against the reference images (ink, palette, mood, proportions,
  readability, framing) with zero unlogged flaws.
- **SC-2**: 100% of unit, spatial, and E2E tests pass; the board is
  completable on every seed; completion of a full board verified end to
  end at least once by scripted play.
- **SC-3**: 60 FPS at 1080p with the full board; zero console/WebGL
  errors across the whole E2E suite.
- **SC-4**: A first-time player can sort, repair, use skills, and resume
  after reload with no instructions beyond the in-game HUD.

## Open Questions

- **OQ-1 Cassette footprint (decision D1 from the Godot sprint)**: the 2D
  config uses 92 x 60 board units; the Godot art direction used 104 x 72.
  One constant (`TAPE_W`, `TAPE_D`) in the layout config until the user
  picks. Default for planning: 92 x 60 (matches the rules source).
- **OQ-2 Tape total**: the directive says "684+ cassettes"; the rules
  source says 432 nominal / >= 405. Planning uses the rules source.
  Flagged for the user in the handoff report.
- **OQ-3 Cassette thickness and shelf slot geometry in 3D**: the 2D spine
  is 16 x 28 board units; the 3D shelf slot pitch must derive from the
  chosen footprint. Resolved in plan.md as a derived constant, pending
  OQ-1.

<!-- Provenance: drafted with EGM egm-draft structure on SpecKit template; Goldfish review by fresh reviewers via orchestrator. -->
