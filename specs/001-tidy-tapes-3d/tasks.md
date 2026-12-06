# Tasks: Tidy Tapes — 3D First-Person Three.js Experiment

Execution file for three cold agents (Implementer, Tester, Reviewer) under an
Orchestrator. Nothing here requires talking to the author.

## Rules of execution

1. Work only on branch `threejs-experiment`. Never push another branch.
2. Do T0.1 first, once: it fetches the reference branches every later task
   cites. Without it `origin/3d-first-pass` does not exist in a clone.
3. A task's **Files** list is a write allowlist. Write nothing outside it.
   Shared files name their exported functions; do not edit outside them.
4. A task is done only when its **Verify** commands pass and its output is
   pasted into the task log. No test claim without run output.
5. The **Orchestrator** edits this file (checkboxes, task log) and
   `LESSONS_LEARNED.md`. Implementer, Tester and Reviewer never edit them.
6. Gates **G1**, **G2**, **G4** require the user's approval; the Orchestrator
   sends renders/results to main and waits. Never self-approve a gate.
7. Circuit breaker: three identical failures on one task -> stop, write the
   failure and evidence into the task log, hand back to the Orchestrator.
8. Every task ends with a commit on `threejs-experiment` whose message is
   `T<x.y>: <summary>`.

## Phase 0 — Environment

### T0.1 Reference branches and asset provenance
- **Files**: `threejs/scripts/fetch-refs.sh` (Create), `docs/CREDITS.md`
  (Create), `threejs/README.md` (Create).
- **Depends**: none.
- **Work**: script runs the two `git fetch` commands (plan §10). `docs/CREDITS.md`
  records, per asset used from `origin/3d-first-pass:godot/fp/`, its source
  page, licence, and attribution line: props are CC-BY from Poly Pizza with
  authors to confirm on the model pages (open each page, record the author);
  `cassette.glb` is generated in-project (not CC0 — `CREDITS.md` on
  `3d-first-pass` does not list it). Copy the approved renders list into
  `threejs/README.md`.
- **Verify**: `bash threejs/scripts/fetch-refs.sh && git show
  origin/3d-first-pass:godot/fp/style.gd | head -3` prints the ink constant;
  `docs/CREDITS.md` has a row per asset with a licence and an author or
  "generated in-project".

### T0.2 Package scaffold
- **Files**: `threejs/package.json`, `threejs/tsconfig.json`,
  `threejs/vite.config.ts`, `threejs/vitest.config.ts`,
  `threejs/playwright.config.ts`, `threejs/.gitignore`, `threejs/index.html`,
  `threejs/src/main.ts` (`boot`), `threejs/src/three/dispose.ts`
  (`registerDisposable`, `disposeAll`), `threejs/tests/unit/smoke.test.ts`.
- **Depends**: T0.1.
- **Work**: package named `tidy-tapes-3d`, `three@0.186.1` pinned, Vite 7 dev
  port **3100** with `strictPort`, Vitest node environment, Playwright Chromium
  with `webServer` on 3100 and 1280x800 + 1920x1080 projects, `.gitignore`
  ignores `dist/`, `test-results/`, `playwright-report/`. Single rAF loop,
  `SRGBColorSpace`, ACES exposure 0.80, context-loss handlers.
- **Verify**: `cd threejs && npm ci && npx vitest run` (smoke passes);
  `npm run dev` serves on 3100 only; SUITE-BOOT: page loads with zero console
  errors in Playwright.

## Phase 1 — Milestone 1: the look

### T1.1 Layout config
- **Files**: `threejs/src/three/layout.ts` (Create: `LAYOUT`, `SURFACES`,
  `BAYS`, `ROWS`, `GROUPS`, `STATIONS`, `DIAGNOSTIC_CAMERAS`,
  `LEGIBILITY`, `STACK_LIMITS`, `TAPE_W`, `TAPE_H`, `TAPE_D`, `SLOT_PITCH`,
  `ROW_LEN`, `slotWorld`, `rowChannel`, `supportGraphSchema`),
  `threejs/tests/unit/layout.test.ts`.
- **Depends**: T0.2.
- **Work**: plan §8 numbers, in the approved Godot frame (metres, Y up,
  -Z forward): room 8.0x7.0x3.2 (half-extents 4.0 x 3.5); `TAPE_W = 0.1255`, `TAPE_H = 0.01575`,
  `TAPE_D = 0.060` (OQ-1 answer: 92 x 60 mm footprint, approved 15.75 mm
  thickness); `SLOT_PITCH = 0.0175`,
  `ROW_LEN = 0.140`; 66 bays (42 right, 24 back), 64 rows, 18 blocks (was 16; cut at level boundaries 2026-12-06);
  right-wall windows 0.42 m apart, back-wall 0.34 m; each group's 2 rows in
  different bays (groups 0-23 cross walls, 24-31 two right-wall windows);
  4 stations + the six approved cameras with their exact transforms and FOVs
  (62/58/62/70/46/68); legibility budgets; stack limits (height 8, yaw <= 6°,
  offset <= 8 mm).
- **Verify**: T-LAYOUT: slot count 512; every group has 2 rows in different
  bays (24 groups cross walls); pitch 0.0175 > thickness 0.01575; row length
  0.140 = 8 x pitch; 66 bays = 64 playable rows + 2 declared decor bays, no
  undeclared bay; every station and camera target inside the room; the six
  camera transforms match plan §8 to 1e-6; `npx vitest run
  tests/unit/layout.test.ts`.

### T1.2 Materials, palette, atlas, ink pass
- **Files**: `threejs/src/three/materials.ts` (`shellColor`, `toonMaterial`,
  `labelMaterial`, `buildAtlas`), `threejs/src/three/ink.ts`
  (`InkPass`), `threejs/scripts/build-atlas.mjs`, `threejs/src/three/probe.ts`
  (Create: probe scene for M1 look checks), `threejs/tests/unit/
  materials.spec.ts`.
- **Depends**: T1.1.
- **Work**: palette exactly as `look-godot-fp.md`; label atlas from the
  approved `tag_cX_sY.png` textures; screen-space ink pass (depth+normal
  edge, 1.30 px thickness at 1080p, strength 0.74, luminance gate 0.02-0.26,
  ink `#2C1B15` = linear 0.0252/0.0110/0.0075, tape mask excluded); a
  grade-only pass at line strength 0.0 (saturation 1.02, contrast 1.08); hull
  backstop `HULL_SCALE 0.12` in `#2b1a12` for missed silhouettes only.
- **Verify**: T-INK: the drawn outline line samples within 2/255 per channel
  of `#2C1B15` (the depth-pass ink; a `#2b1a12` reading means the hull backstop
  is drawing the line and is a FAIL) and label ink samples `#2C1B15`, with the
  sample rectangles recorded; symbol contrast >= 7:1 (WCAG formula) at probe
  distances; T-PALETTE: eight shell colours pairwise distinct (DeltaE2000
  >= 8 measured on rendered pixels).

### T1.3 Lighting, shadows, tone mapping
- **Files**: `threejs/src/three/lighting.ts` (`rig`, `applyToneMapping`),
  `threejs/tests/unit/lighting.spec.ts`, `threejs/tests/visual/probe.spec.ts`.
- **Depends**: T1.2.
- **Work**: warm key through window, cool fill, low ambient, warm grade; ACES
  exposure 0.80; one shadowed directional sun (blur 3.0, max distance 9 m,
  bias 0.04 / normal bias 2.5, 2048 map, tight ortho frustum); baked contact
  AO quads under stacks, in shelf interiors and in corners; no SSAO. Values
  locked after G1.
- **Verify**: T-LIGHT: rendered probe pixels match the locked constants and
  the sampled saturation of a reference shell stays within DeltaE <= 6 of the
  approved render sample; SHOT probe set saved under
  `threejs/tests/visual/shots/<commit>/`.
- **Gate G1 (user)**: Orchestrator sends probe renders (ink + light) to main
  for the user's approval. No M1 work past this point until approved.

### T1.4 Cassette asset and instanced pools
- **Files**: `threejs/src/three/cassettes.ts` (`CassettePools`, `poseFor`,
  `setTapeState`, `instanceOf`, `tapeOf`, `writeMatrix`),
  `threejs/tests/unit/cassettes.spec.ts`.
- **Depends**: T1.2.
- **Work**: shell pool (one InstancedMesh, `instanceColor`), label pool (one,
  `aLabelIndex`), three defect pools, held mesh; id<->instance maps; pose
  module for `loose | seated | tray | held | repair`; no pool moves on state
  change.
- **Verify**: T-INST: pool counts match plan §5; 512 ids map 1:1; a state
  change rewrites attributes without changing draw calls; tape geometry
  matches the OQ-1 tape, 0.092 x 0.01575 x 0.060 m, within 1 mm. (The
  0.1255 x 0.0798 in this line predated OQ-1 and is superseded: plan §8
  records those as what the approved renders show, not as the tape size.)

### T1.5 Debug surface and cameras
- **Files**: `threejs/src/three/debug.ts` (`installDebug`, full
  `TidyDebug` of plan §6), `threejs/src/three/cameras.ts`
  (`applyPreset`, `STATIONS`), `threejs/tests/e2e/debug.spec.ts`.
- **Depends**: T1.4.
- **Work**: implement every method and event in plan §6; boxes read rendered
  meshes (`getMatrixAt` per instance), never layout config; `waitFor`
  predicates; camera presets from T1.1.
- **Verify**: T-DEBUG: `boxes()` returns one box per tape whose centre matches
  the rendered instance matrix within 0.1 mm; moving a tape's instance matrix
  changes its reported box (proves it reads the mesh, not the config); all six
  presets render distinct frames.

### T1.6 Room shell and props
- **Files**: `threejs/src/three/room.ts` (`buildRoom`, `buildDesk`,
  `buildShelves`, `buildBench`, `buildProps`), `threejs/tests/unit/room.spec.ts`.
- **Depends**: T1.3, T1.5.
- **Work**: room shell 4.0x3.5x3.2, window with `window_sunset.jpg`, desk,
  two shelf walls with 66 bays and row labels (colour chip + `#2C1B15`
  symbol), bench with mat + return spot, and exactly 12 props: desk lamp,
  two potted plants, hanging plant, boombox, wall clock, three posters, two
  stacked books, one mug. (The "~30 prop types" of earlier drafts is reduced
  to this list; extras go to a post-M4 backlog.)
- **Verify**: T-SPATIAL-STATIC: every prop's contact within 0.005 m of its
  declared surface; no undeclared intersections; decor never inside a playable
  bay; row labels legible per LEGIBILITY budget.

### T1.7 Worldgen, stacks, population
- **Files**: `threejs/src/game/rng.ts` (copy from
  `origin/tidy-tapes:src/game/rng.ts`), `threejs/src/game/constants.ts`,
  `threejs/src/game/worldgen.ts` (`generateBoard`), `threejs/tests/unit/
  rng.test.ts`, `threejs/tests/unit/worldgen.test.ts`.
- **Depends**: T1.1, T1.6.
- **Work**: 512 tapes exactly (16 per group); seeded stacks (heights 1-8) and
  ~28% strays over declared scatter surfaces; `supportId` per stacked tape;
  defects generated (types only; no visuals yet); seed replay identical.
- **Verify**: T-MATH-CORE: 200 seeds -> 16/group, total 512, group rows on
  different walls, stack chains terminate in <= 8 tapes, seed replay
  identical (positions within 1e-6); defect count
  `max(18, round(512*0.11))` = 56 with all three types present; greedy
  constructive filing reaches 512/512 with zero misfiles.

### T1.8 Spatial suites and M1 shots
- **Files**: `threejs/tests/unit/spatial.spec.ts`,
  `threejs/tests/visual/m1-shots.spec.ts`, `threejs/tests/visual/baseline/`
  (Create, per-commit shot folders).
- **Depends**: T1.5, T1.7.
- **Work**: run SP-1..SP-6 over the populated board; capture the six preset
  shots; write `tests/visual/shots/<commit>/` with timestamps and commit hash;
  delete stale shots first.
- **Verify**: SP-1 support chains (tape-on-tape allowed via declared
  `supportId`, contact <= 0.005 m); SP-2 no unintended interpenetration
  (declared pairs only, <= 0.0005 m); SP-3 seated spines apart, gap =
  SLOT_PITCH - TAPE_H = 0.00175 m (1.75 mm) - the 4.6 mm this line used to
  carry matched no constant in the build and was stale text, corrected
  2026-12-05; SP-4 approach corridors free; SP-5 framing per preset with
  the stated occlusion rule; SP-6 float-epsilon determinism; SHOT set present
  and current.
- **Gate G2 (user)**: M1 look lock. Orchestrator sends the six shots and the
  user-run FPS check request to main; waits for approval and for the recorded
  hardware run in `docs/perf/`.

## Phase 2 — Milestone 2: sorting

**Run order (Orchestrator, 2026-12-05):** T2.4, then T2.5's mechanics, then
T2.7, then T2.6. T2.7 goes ahead of T2.6 because T2.6 cannot start until the
look is locked (G2) and the join is not look-dependent, so the join must not
wait behind a decision that has not been made. T2.5 comes first only because
its mechanics are logic; its styling waits for G2 like everything else.
M2 is seven tasks: the approved plan had no task joining the model to the
page, which is a gap in the plan rather than added scope, and the plan's
overall count moves from 28 to 29.

### T2.1 Model
- **Files**: `threejs/src/game/model.ts` (`createModel`, `file`, `unfile`,
  `rowState`, `milestones`, `progress`, `isComplete`),
  `threejs/tests/unit/model.test.ts`.
- **Depends**: T1.7.
- **Work**: tape states, row occupancy, silent misfiles, Row/Combo/Cabinet/Job
  Complete milestone recording with no duplicates, completion = 512 filled +
  zero misfiles. Progress counts **correct filings only**: a tape counts when
  it is sound or repaired and its row label matches (user's OQ-3 answer, the
  Godot rule); misfiles are accepted silently and never counted.
- **Verify**: T-MODEL: filing/unfiling invariants; progress equals correct
  filings (a misfile and a repaired-then-filed tape both asserted); duplicate
  milestone prevention incl. remove + refile of a row's last tape; completion
  false on a full-but-misfiled board.

### T2.2 Hover and picking
- **Files**: `threejs/src/three/interaction.ts` (`installInteraction`,
  `pickTopmost`), `threejs/tests/e2e/hover.spec.ts`.
- **Depends**: T2.1.
- **Work**: raycast against per-tape proxies resolved topmost-only
  (spec FR-14); hover nudge display-only: +0.015 m lift and 1.05x scale over
  0.08 s (`interaction.gd:171-186`), respecting reduced motion.
- **Verify**: T-HOVER, T-PICK: hovering lifts nothing from state; a stacked
  tape's supporting tape cannot be picked while loaded; pick returns the
  topmost by depth.

### T2.3 Drag, snap, return, first sounds
- **Files**: `threejs/src/three/interaction.ts` (add `beginDrag`,
  `updateDrag`, `endDrag`), `threejs/src/audio/sfx.ts` (Create: `play`,
  `tuck`, `invalid`), `threejs/tests/e2e/drag.spec.ts`,
  `threejs/tests/unit/sfx.spec.ts`.
- **Depends**: T2.2.
- **Work**: grab-point fidelity; the hold rides the cursor ray at the distance
  the tape was grabbed (`interaction.gd:204` `_drag_dist`,
  `interaction.gd:208-218` `target = ray[0] + ray[1] * _drag_dist`, y floored
  at 0.30 m) - there is no drag plane in the approved build, and the plane
  this row originally specified was wrong; the drop tests that same ray point
  (`_update_ghost(target)` -> `tape_manager.gd:166-179 nearest_slot`, rows
  within 0.30 m in y, occupied slots skipped, nearest free slot within 0.12 m);
  no row-channel box is part of the drop rule, and the one this row originally
  specified rejected drops the build seats; magnetic settle 0.12 s back-out
  then +0.006 m / 0.05 s / 0.07 s (`interaction.gd:342-347`); desk drops snap
  yaw to 15° (`interaction.gd:286`); glide back on cancel; tuck and invalid
  sounds; gesture thresholds 90/110/140 ms.
- **The drop has no refusal of its own**: `DropResult.kind` is
  `slot | desk | return`. The build refused at release for one reason, a defect
  (`interaction.gd:271-277`), and T3.1a deleted that rule (the user, 06:15: a
  damaged tape files like any other), so a free slot is the whole of the drop's
  condition and `return` is only the release that found nothing. The page still
  plays `invalid` for a release that lands on nothing (`tidy-tapes:src/game/audio.ts`,
  "a refused drop (tray full / needs repair)").
- **Probe wiring, stated rather than discovered**: `/?probe=1` wires
  `canFile`, `onFile`, `onUnload` and `filed()` so the journeys can be counted
  on the page; it is not the model. The defect rule itself is T3's.
- **Journeys** (`threejs/tests/e2e/journey.spec.ts`), the tests that were
  absent rather than wrong: J-a a tape goes back in the same slot; J-c a tape
  files into another slot of the row and `filed()` names the tape, row and
  slot; J-damaged a damaged tape seats in a free slot like any other and the page
  counts it (T3.1a).
- **Verify**: T-DRAG, T-SNAP: drop inside channel seats exactly one slot; drop
  outside returns to the exact prior pose; resize mid-drag keeps accuracy;
  T-AUDIO-SMOKE: tuck envelope rendered offline has the stated duration and
  peak within tolerance.

### T2.4 Spine-pull, Esc/TAB input matrix
- **Files**: `threejs/src/three/interaction.ts` (add `spinePull`,
  `setPointerMode`), `threejs/tests/e2e/input.spec.ts`.
- **Depends**: T2.3.
- **Work**: plan §7 matrix; spine-pull unfile; Esc cancels drag and closes
  panels; TAB toggles pointer mode with preventDefault; free-cursor fallback
  when lock is refused.
- **Verify**: T-SPINE, T-INPUT: every row in the matrix has a passing case;
  spine-pull on any shelved tape unfiles it; TAB during drag drops nothing.

### T2.5 Carry tray
- **Files**: `threejs/src/three/hud.ts` (Create: `installHud`, tray DOM),
  `threejs/src/three/interaction.ts` (add `trayLoad`, `trayBatch`),
  `threejs/tests/e2e/tray.spec.ts`.
- **Depends**: T2.4.
- **Work**: 5 slots; double-click load; full-tray hint + invalid sound; drag
  out; header batch drop (files what fits, rest stay, drop elsewhere cancels).
- **Verify**: T-TRAY: all four behaviours; a tape the page's veto refuses enters
  the tray and does not file, without stopping the tapes behind it; batch order
  is tray order. (The probe's `setBlocked` is a synthetic lever: a damaged tape
  in the game files from the tray like any other since T3.1a.)
- **Blocked and may-not-be-carried are different rules, and only one is
  wired**: a defective tape may be picked up and carried - the build refuses it
  at the shelf, never at the pick (`interaction.gd:192-198` only sends a
  REPAIR-state tape home) - so it may also enter the tray, and the refusal
  happens when a tray batch or a drop tries to file it. Tray entry consults
  `trayCanEnter`; filing consults `canFile`/`trayCanFile`. Both are wired on
  the probe and both will be wired to the model in T2.7.

### T2.7 Game shell join
- **Files**: `threejs/src/main.ts` (boot the game), `threejs/src/game/shell.ts`
  (Create: scene, pools, model, interaction and input wired together),
  `threejs/src/three/interaction.ts` (drop calls the model),
  `threejs/tests/e2e/shell.spec.ts`.
- **Depends**: T2.4, T2.5, T2.1, T2.3.
- **Work**: the game page boots the room, the pools and the model, and a drop
  calls `model.file`. Until this task the model (T2.1) and the drag (T2.3) are
  both green and have never been run against each other: this is the task whose
  whole job is that join, kept separate from T3.1 so that when the defect rules
  land on top and something breaks, the failure is the defect rules and not an
  ambiguous mixture of wiring and rules.
- **Verify**: T-SHELL: drag a tape through the page into a real row and read
  progress off the model, not off the probe's own counter - a correct filing
  moves `model.progress()` by exactly 1/512 and fills that row's slot, a
  misfile seats silently and moves progress by zero, and the model's occupancy
  agrees with the instance matrices the page rendered.
- **Page ownership, stated so nobody has to infer it**: the game page (`/`,
  `src/main.ts`) is the source of truth for what a player sees and does. The
  probe (`/?probe=1`) survives as a measurement harness only: cameras, ink,
  palette, legibility and the interaction harness run there because they need
  a deterministic frame, and a probe frame is never a picture of the game.
  From T2.7 the probe and the game render the same room, so any screenshot in
  a report names which page it came from.

### T2.6 Row completion and milestone feedback
- **Files**: `threejs/src/audio/sfx.ts` (add `chime`, `arpeggio`, `ratchet`),
  `threejs/src/three/hud.ts` (add milestone banner), `threejs/tests/e2e/
  rowcomplete.spec.ts`.
- **Depends**: T2.5.
- **Work**: Row ripple (0.045 s stagger, +0.022 m lift, 0.09 s up / 0.12 s
  down, `tape_manager.gd:242-245`) + chime; Combo and Cabinet feedback distinct
  from Row; Job Complete banner; reduced-motion variants.
- **Verify**: T-ROWCOMPLETE, T-MILESTONE: each milestone fires once, has
  distinct audio id and visual class; reload with granted milestones grants
  nothing.
- **State, 2026-12-05 (checkpoint in progress)**: the model side is already
  proven and was not built here - `tests/unit/model.spec.ts` covers a row
  firing once and surviving a return and a refill, a combo once per group, a
  cabinet once per block, and a fresh model granting nothing. Built in this
  task so far: the four sounds (`chime` row, `arpeggio` combo, `cabinet`,
  `ratchet`) with the 2D build's constants and envelope tests, the HUD banner
  with one class per kind, and the page wiring that plays the sound and shows
  the banner from `file()`'s milestone list. **Sound naming, decided
  (2026-12-05, main):** the 2D game has one melodic figure and no separate
  combo sound, so the combo gets the four-note arpeggio without the 130.81 Hz
  body and the cabinet keeps the body; the cabinet is the fuller of the two.
  No third sound was invented to match a name. Still to do: the row ripple
  (0.045 s stagger, +0.022 m lift, 0.09 up / 0.12 down, `tape_manager.gd:242-245`),
  reduced-motion variants, and the T-ROWCOMPLETE half of
  `tests/e2e/rowcomplete.spec.ts`. The ripple itself is built
  (`src/game/ripple.ts`, pure function of time, unit-tested at exact times:
  0.045 s stagger, +0.022 m, 0.09 up / 0.12 down, a row of eight lasting
  0.525 s) and wired into the page with a reduced-motion skip; T-MILESTONE
  passes through the page. **T-ROWCOMPLETE is blocked on a real finding, not on
  the ripple**: `isLoaded` refuses a tape with another resting on it, so only
  the top one to five tapes of the pile can be picked at any moment, and at
  seed 1 those do not line up with any single row's group, so the page cannot
  complete a row by dragging. That is a finding about the pile's reachability
  for the next run.
- **First cabinet ripple (from T2.1, 2026-12-05)**: a right-wall cabinet block
  can cross a shelf level boundary - blocks are four consecutive bays in shelf
  order and the right wall has seven windows per level (see the T2.1 row and
  the comment in `model.ts`). The first time the cabinet ripple exists it must
  be looked at on the right wall specifically, with the frame in front of the
  user: if a ripple that spans two levels reads as wrong, that is a T2.6
  finding and he decides then. Do not pre-emptively change the block size.

## Phase 3 — Milestone 3: repair

The full design, the file:line inventory, the constants table and the departures
table are in `plan-m3.md` (revision 4). This file names the work and the write
allowlist; it does not restate the design.

### T3.1a Damaged tapes file: the rule change
- **Files**: `threejs/src/game/constants.ts` (`defectBlocksFiling` replaced by
  `tapeNeedsRepair`), `threejs/src/game/model.ts` (the `blocked-defect`
  outcome, `tapeIsSound`, `correct` at `:207`/`:267`, `rowState` at `:217`,
  `isComplete` at `:274-277`, `file()` at `:291`),
  `threejs/src/game/worldgen.ts` (`TapeState` widened with `'held'` and
  `'repair'`), `threejs/src/game/shell.ts` (`canFile`),
  `threejs/src/three/interaction.ts` (the `blocked-defect` drop kind and its
  branches), `threejs/tests/unit/model.spec.ts`,
  `threejs/tests/e2e/journey.spec.ts`,
  `specs/001-tidy-tapes-3d/spec.md`, `specs/001-tidy-tapes-3d/plan.md`,
  `specs/001-tidy-tapes-3d/test-plan.md`.
- **Depends**: T2.3, T2.1.
- **Work**: **Filing is no longer blocked** (user, 06:15): a damaged tape files
  and groups like any other, and what it does not do is earn its group's
  completion. `blocked-defect` is removed rather than left as a dead branch
  (LESSONS 27). `tapeNeedsRepair(tape) = tape.defect !== null &&
  !tape.repaired` replaces `defectBlocksFiling` and keeps its one meaning: the
  bench, the marks and the row predicate all ask it. `correct` counts a
  correctly placed damaged tape, so **the soundness term comes out of
  `model.ts:207` and `:267`**; the row predicate at `:217` gains it, and
  `isComplete` at `:274-277` is rebuilt on row completeness,
  `board.rows.every((row) => rowComplete(row.index))` - the form that fits
  `rowComplete(index)` at `:221` and the one `cabinetComplete` uses at `:230` -
  so the job milestone cannot fire on a full board with a damaged tape seated. Every site, the truth table over (`defect`,
  `repaired`), the nine breaking assertions across three tests plus one retitle,
  and the twenty-four `spec.md` passages and seven `test-plan.md` rows are
  enumerated in `plan-m3.md` section 3.11. The code, the tests and the three
  documents move in one commit, and its message names them.
- **Verify**: T-DEFECT rewritten for the new rule - a damaged tape of each of
  the three types seats in its own row and `ok` is true, a misfiled damaged tape
  is still a silent misfile, the row's `complete` stays false while its tally
  reaches 8/8, and repairing that tape completes the row; a full board with one
  damaged tape seated does not fire the job milestone, `isComplete()` is false,
  and repairing the tape fires it.

### T3.1 Defect visuals
- **Files**: `threejs/src/three/cassettes.ts` (placeholder geometry and
  material replaced; `setDefect` wired; the defect pool's
  `instanceMatrix.needsUpdate` set in `writeMatrix`), `threejs/src/game/shell.ts`
  (population wiring; defect pools joined to the ink mask),
  `threejs/src/three/debug.ts` (`defectMarks()`),
  `threejs/tests/unit/cassettes.spec.ts`,
  `threejs/tests/e2e/defects.spec.ts`.
- **Depends**: T3.1a, T2.3, T2.1.
- **Work**: the look only. The three defect pools and `setDefect` already ship
  (`cassettes.ts:95,128-139,279-299`) and `drawCalls` stays 5; what does not
  exist is the mark. Replace the placeholder with the three approved marks
  (ribbon spiral, torn sticker, scuff streaks) drawn on the tape face, add the
  pools to the ink mask scene, call `setDefect` from the generated board, add
  `defectMarks()` so a page test can see a mark, and flag the defect pool's
  buffer in `writeMatrix` so a mark follows a tape that moves (today it is
  flagged only inside `setDefect`, `:286`, `:298`).
- **Verify**: the look gate: a frame at the repair transform and at 0.9 m beside
  `docs/references/godot-look/rep_defects.png`, each mark at or above the 55 px
  floor (`layout.ts:210-215`); a `05_macro` ink diff against a tape-only frame at
  a threshold stated before the change; a damaged tape moved 0.5 m leaves its
  mark on the tape; board-level reachability (finding 20): how many of the 56
  defects are hover-reachable on the initial board, and at least one of each
  type.

### T3.1b Player controller (walking)
- **Files**: `threejs/src/three/player.ts` (Create),
  `threejs/src/game/shell.ts`, `threejs/src/three/input.ts`,
  `threejs/src/three/layout.ts` (spawn point, eye height, `PLAYER_FOV`,
  `BENCH_REACH_M`, `REACH_HYSTERESIS_M`), `threejs/src/game/constants.ts`,
  `threejs/src/three/drag.ts` (`maxReachM`), `threejs/src/three/cameras.ts`
  (`cameraMode` hand-off only), `threejs/src/three/debug.ts` (`colliderCount`;
  `instanceBox` exported), `threejs/tests/unit/input.spec.ts`,
  `threejs/tests/unit/player.test.ts`, `threejs/tests/e2e/walk.spec.ts`.
- **Depends**: T3.1a, T3.1.
- **Work**: the missing consumer for FR-13 and the `walk-locked.wasd` row
  (`input.ts:84`, already marked live). Eye 1.62 m, walk 2.6 m/s, acceleration
  12, look 0.0022 rad/px, pitch clamp +-1.2 rad - all from `plan.md` §8.1; look
  and pitch are in scope, not deferred. The user's 06:10 answer is that this is
  the foundation, so **the collision and the feel are the deliverable**, not the
  plumbing. Constants §8.1 does not carry, all in `plan-m3.md` §5 with their
  sources: `PLAYER_RADIUS` 0.25 m, `MAX_STEP` 1/30 s, deceleration equal to
  acceleration, spawn at the home station's x/z (`layout.ts:193`) with eye
  1.62 m. The camera is the player's eye while `cameraMode` is `'player'`; a
  preset switch suspends the walker's writes without moving the player, and
  switching back snaps the camera to the eye on the next frame. One fov per
  thing: the player's is `PLAYER_FOV` 60 and the bench zoom eases to
  `BENCH_FOV` 34 and back to 60. One pitch clamp: `PITCH_CLAMP` becomes 1.2 rad,
  the matrix row's text follows, `input.spec.ts:154-157` asserts 1.2, and the
  walker reuses the exported `clampPitch`. `DRAG.maxReachM` becomes
  `PLAYER_REACH_M` 1.05 m, derived from the desk 0.80 m below the eye: 1.0444
  at 40 degrees off vertical in, 1.131 at 45 out (`plan-m3.md` §3.2), and its
  comment is corrected. Collision is the
  collider set and the resolution rule in `plan-m3.md` §3.2.2 (named meshes from
  `room.ts`, `shelf-boards` boxed per instance, axis-separated circle against
  AABB in XZ), never a hand-kept collider list. Reach is
  `BENCH_REACH_M` 1.2 m from the mat centre with `REACH_HYSTERESIS_M` 0.1 m
  (§3.2.1). Sprint, crouch, jump, head bob and footsteps are out.
- **Verify**: unit test on the integrator at a fixed step (walk, accelerate,
  stop, pitch clamp 1.2, no idle drift, `MAX_STEP` clamping); page test walking
  home -> bench with `mode` becoming `bench` **on arrival** (no tape needed - the
  bench answers when he stands there) and back to `walk` past 1.3 m; collision
  test stopping outside the desk, the bench, a shelf and a wall, and walking over
  the mat and the return pad without stopping; a preset switch leaving the
  player in place and the camera back at the eye on the next frame; a drop
  beyond 1.05 m refused.

### T3.2 Bench as a place, and the bench frame
- **Files**: `threejs/src/three/layout.ts` (`REPAIR_VIEW` with fov 60 and an
  explicit up vector; `PLAYER_FOV`/`BENCH_FOV` and the zoom),
  `threejs/src/game/constants.ts` (`BENCH_FOV`, `ZOOM_MS`),
  `threejs/src/three/input.ts` (`bench` added to `Mode`; `bench.escape` flipped
  to live - `bench.r` moved to T3.4, see the note there), `threejs/src/game/shell.ts`
  (`GameHooks.state()` implemented; `mode`/`repair.phase` set; `repairDone`
  emitted), `threejs/src/three/debug.ts` (only if a field is missing),
  `threejs/tests/unit/input.spec.ts`, `threejs/tests/e2e/bench.spec.ts`.
- **Depends**: T3.1b.
- **Work**: the bench is a place, not a screen. Nothing moves the camera on its
  own. `mode` becomes `bench` when the player stands in the bench station's
  reach (no tape required), measured through `playerPosition()` against
  `BENCH_REACH_M` 1.2 m with 0.1 m hysteresis; Esc puts the tool down and
  returns to `walk` without moving the player. The close-up the user asked for
  at 06:09 is a lens on the player's own eye: while `mode` is `bench` the fov
  eases `PLAYER_FOV` 60 -> `BENCH_FOV` 34 over `ZOOM_MS` 350 and eases back on
  leaving reach. The camera position never changes and the aim stays the
  player's - nothing travels and nothing turns his head. The two bench input
  rows go live. The camera read at the bench is the six-preset `setCamera`
  (`layout.ts:200-207`), so no restore test can pass by accident.
  `STATIONS.bench` is the wide approved shot and is not the repair view:
  `REPAIR_VIEW` (2.86, 1.55, 1.78 -> 2.86, 0.87, 1.75, fov 60, up (0,1,0)) is
  added for the look gate and the tests only and is never applied to the camera.
  The return spot is not a surface and no rule reads it; there is no
  `Box3` for it in any map.
- **Verify**: T-BENCH: the six entry-condition rows of `plan-m3.md` §3.2; the
  state read through `__TIDY_DEBUG__.state()`; the bench frame looked at before
  the tools are wired; the zoom at 60 -> 34 -> 60 and the camera position
  unchanged throughout.

### T3.3 Carry, floor and the mat
- **Files**: `threejs/src/game/repairModel.ts` (Create: shared types and the
  three machine stubs), `threejs/src/three/interaction.ts` (`setPickable`, the
  floor surface test, the mat kind and `'mat-busy'`, `DropResult.pose`, the drop
  calling `setLoosePose`), `threejs/src/three/drag.ts` (the mat plane),
  `threejs/src/game/model.ts` (`setLoosePose`), `threejs/src/game/worldgen.ts`
  (`BoardTape` pose fields `setLoosePose` writes), `threejs/src/three/layout.ts`
  (`REPAIR_OUT`, `FALL_MS`), `threejs/src/game/constants.ts`,
  `threejs/src/game/shell.ts` (the session, the `'repair'` pose branch in
  `syncInstance`), `threejs/tests/unit/repairModel.test.ts`,
  `threejs/tests/unit/model.spec.ts`, `threejs/tests/e2e/carry.spec.ts`,
  `threejs/tests/e2e/floor.spec.ts`, `threejs/tests/e2e/bench-mat.spec.ts`.
- **Depends**: T3.2.
- **Work**: first the writer the model is missing: `setLoosePose(id, pose)`,
  because nothing outside `worldgen` writes a loose tape's `x/y/z/yaw` and the
  drag moves only the instance matrix, so today any `resync()` puts a moved
  tape back at its generated scatter position (`game/shell.ts:345-347`). Then:
  pick up a damaged tape from the pile or from a row (which unfiles it), carry
  it, drop it anywhere on the floor or put it on the mat. The floor is a drop
  surface across the whole room for every tape (user, 06:17): the surface test
  is a raycast at y = 0 run in `dropTarget`'s `'return'` branch with the
  pointer ray (three conditions and no distance among them, so the reach cannot
  decide whether the floor rule exists), the landing is where the tape is held,
  the landing pose travels out of `endDrag` in `DropResult.pose` and is written
  with `setLoosePose`, the tape falls over `FALL_MS` 200 to y `TAPE_H/2`
  0.007875 with its yaw unchanged and the fall is owned by the drag's `advance`
  loop, and `surfaceId` is the patch it landed in, else `floor-room` - added to
  `SURFACES` with `SCATTER_SURFACES` pinned to the six so the 200-seed sweep
  does not move (§3.5.1). A release
  that hits no surface at all - a wall, a window, the ceiling - still keeps the
  tape in his hand (the 2026-12-05 rule); that boundary is D2 in `plan-m3.md`
  section 3.5. The mat is a drop surface of its own (§3.3.1): the plane bounded
  to its rectangle, `kind: 'mat'` with the repair landing pose over 0.25 s
  during `repair.phase='entering'`, `kind: 'mat-busy'` for a second tape while
  one is on the mat (the tape stays in his hand, like `'return'`); the transit is
  ended by the session's own tick, which returns `repair.phase` to `'idle'` and
  makes the tape pickable again, and the mat tape is `setPickable(false)` while
  `repair.phase !== 'idle'`, so picking it up when idle cancels the repair; the tape in his hand is `held` and the tape on the mat is
  `repair`, both states the spec already declares (`spec.md:362`). There is no
  queue and no carry machine: he puts each tape on the mat himself, so the queue
  would only ever be observed. This task creates `repairModel.ts` with the three
  machine stubs so T3.4 and T3.5 are independent.
- **Verify**: T-BENCH rows e and f; a dropped tape stays where it was dropped
  after `resync()` at three places in the room, each with the right
  `surfaceId`; a release aimed at a wall keeps the tape in his hand; a downward
  aim over the desk lands on the desk, never on the floor under it; a mat
  tape's matrix is unchanged by `resync()`; a second tape dropped on an
  occupied mat returns `'mat-busy'` and stays in his hand; the mat tape is
  unpickable during a phase and picking it up when idle cancels the repair; on
  the right stack the top tape is pickable and the ones under it are not.
- **Acceptance, the mat leg (decision I, 2026-12-06)**: the bench leg is walked,
  not teleported. `threejs/tests/e2e/walk.spec.ts` puts the camera on the player,
  walks to the shelves, files a tape at arm's length, then walks on to the mat
  and asserts that the bench mode arrives from the walk alone - no keypress, no
  camera preset - and that the lens eases to `BENCH_FOV` and back to `PLAYER_FOV`
  when he steps away. The mat stays out of T3.1b: it is not a drop surface until
  this task gives it a kind.

**Correction (2026-12-06): `bench.r` moved out of T3.2.** The plan's T3.2 file
list had both bench rows flipping there. `bench.escape` did; `bench.r` cannot,
because "enter repair" needs the mat's tape state (T3.3) and the repair machines
(T3.4/T3.5), and the camera glide that used to sit beside it is dead by the
user's 06:05 decision. It stays `status: 'later'` in the matrix with its task
naming T3.4, so the row never exists without a case that asserts something.

### T3.4 Pencil rewind
- **Files**: `threejs/src/game/repairModel.ts`, `threejs/src/game/constants.ts` (`rewindMachine`),
  `threejs/src/three/interaction.ts` (hub drag, tool gating),
  `threejs/src/game/shell.ts` (wiring), `threejs/src/audio/sfx.ts` (foley),
  `threejs/tests/unit/repairModel.test.ts`,
  `threejs/tests/e2e/rewind.spec.ts`.
- **Depends**: T3.3.
- **Work**: net signed winding about the hub, `JITTER` 0.02 rad, gate at 3.0 rad
  (`repair_bench.gd:19`); a scrub takes progress back; the ratchet ticks per
  step; the ribbon shortens with progress. A wrong tool is refused audibly. No
  `dtMs`.
- **Verify**: T-REWIND: ovals, triangles (concrete sample points) and sharp
  corners progress; a scrub and centre jitter do not; the gate is exact; the
  ratchet fires at the declared steps.

### T3.5 Sticker: peel, wipe, place, press
- **Files**: `threejs/src/game/repairModel.ts`, `threejs/src/game/constants.ts` (`stickerMachine`),
  `threejs/src/three/interaction.ts` (the four gestures, tool gating),
  `threejs/src/game/shell.ts` (wiring), `threejs/src/audio/sfx.ts` (foley),
  `threejs/tests/unit/repairModel.test.ts`,
  `threejs/tests/e2e/sticker.spec.ts`.
- **Depends**: T3.3.
- **Work**: peel at `PEEL_NEEDED` 0.35 m (`repair_bench.gd:20`), a wipe pass
  (new, not in the reference), a fresh sticker dragged from the mat's stack and
  placed in the label area, pressed to accept. The fresh sticker's `symbolId`
  must match the damaged tape's; a wrong symbol is refused, plays `invalid` and
  returns to the stack. The stack order comes from the board's own seeded RNG
  stream.
- **Verify**: T-STICKER: each phase gated; a wrong symbol refused with no state
  change; completion clears the defect.

### T3.6 Marker touch-up, the way back, repaired identity
- **Files**: `threejs/src/game/repairModel.ts`, `threejs/src/game/constants.ts` (`paintMachine`),
  `threejs/src/three/interaction.ts` (stroke gesture, tool gating),
  `threejs/src/game/shell.ts` (the five-step completion seam),
  `threejs/src/game/model.ts` (`clearDefect`, `canFile`, the local re-compose
  at `game/shell.ts:236-241` deleted), `threejs/src/three/layout.ts` (the return
  spot's `Box3` if T3.2 left it as an anchor only),
  `threejs/src/audio/sfx.ts` (foley), `threejs/tests/unit/repairModel.test.ts`,
  `threejs/tests/e2e/paint.spec.ts`, `threejs/tests/e2e/repaired.spec.ts`.
- **Depends**: T3.4 and T3.5 (either order).
- **Work**: three marker strokes (`repair_bench.gd:21`), the marker matching the
  tape's colour, scuffs fading per stroke. The completion seam in one order:
  `markRepaired`, `clearDefect`, `setDefect(id, null)`, chime then `repairDone`,
  the finished tape eased 0.7 s to `REPAIR_OUT` and stacked, then
  `repair.phase = 'idle'`. The repaired stack stays on the bench until he exits
  the bench, then it goes with him; the carry that would hold it is the M4
  5-slot tray (`spec.md:296-299`), so until M4 the stack stays put on exit. A
  repaired tape is afterwards identical to a clean one in every rule:
  `defect === null`, `repaired === true`.
- **Verify**: T-PAINT and T-REPAIRED: the stroke gate is exact; a mismatched
  marker is refused; after a repair `defect === null && repaired === true`;
  `canFile` agrees; one answer from the model and the view for all damaged and
  repaired tapes; the finished tape lands at `REPAIR_OUT`; a second finished
  tape rests on the first; the stack survives `resync()` and an exit from the
  bench.

## Phase 4 — Milestone 4: skills, save, polish

### T4.1 Skills and panel
- **Files**: `threejs/src/game/skills.ts` (copy/adapt from
  `origin/tidy-tapes:src/game/skills.ts`), `threejs/src/three/hud.ts` (skills
  panel), `threejs/tests/unit/skills.test.ts`.
- **Depends**: T2.6.
- **Work**: six skills, thresholds 10/20/35/40/120/200 on the correct-filing
  count (the progress number, OQ-3);
  toggles and click actions; panel UI.
- **Verify**: T-SKILLS: each threshold unlocks exactly once; panel reflects
  state; Defect Scanner and Slot Guide behave per spec.

### T4.2 Powers
- **Files**: `threejs/src/game/skills.ts` (add `activatePower`,
  `tickPowers`), `threejs/src/three/interaction.ts` (power effects),
  `threejs/tests/e2e/powers.spec.ts`.
- **Depends**: T4.1, T2.5.
- **Work**: Misfile Finder, Match Scan, Match Gather (15 s active / 60 s
  cooldown each); expiring power never drops a held tape.
- **Verify**: T-POWERS: timers independent; gather only fills free tray slots;
  expiry mid-drag leaves the drag intact.

### T4.3 Marquee pickup
- **Files**: `threejs/src/three/interaction.ts` (add `marquee`),
  `threejs/tests/e2e/marquee.spec.ts`.
- **Depends**: T4.1.
- **Work**: right-drag marquee after unlock (before: pans view), up to 5 tapes
  for carry/tray loading.
- **Verify**: T-MARQUEE: pre-unlock right-drag pans; post-unlock selects up to
  5; selection respects topmost-only.

### T4.4 Save and load
- **Files**: `threejs/src/game/save.ts` (adapt from
  `origin/tidy-tapes:src/game/save.ts`), `threejs/tests/unit/save.test.ts`,
  `threejs/tests/e2e/save.spec.ts`.
- **Depends**: T4.2, T3.6.
- **Work**: key `tidy-tapes-3d-save-v1`; seed regen + mutable reapply;
  structural validation (version, seed, tape consistency, duplicate slots,
  combo range); rejected save -> fresh run + visible notice; 2D keys ignored.
- **Verify**: T-SAVE: roundtrip identical; corrupted saves rejected without
  crash and with the notice; a 2D save is ignored; milestone re-grant
  impossible after reload.

### T4.5 E2E completion, first-run protocol, audio audit
- **Files**: `threejs/tests/e2e/complete.spec.ts`, `threejs/tests/e2e/
  firstrun.spec.ts`, `docs/audio-audit.md` (Create).
- **Depends**: T4.4.
- **Work**: debug-driven full-board filing to 512/512 with zero misfiles and
  Job Complete; the 12-step first-run protocol (test-plan §8) executed by an
  agent that has not read the spec; audio envelope assertions (tuck 0.22 s
  1150 -> 360 Hz, chime 523.25/783.99 Hz, arpeggio 392/494/587.3/784 Hz at
  0.14 s steps, from `origin/tidy-tapes:src/game/audio.ts`) and a by-ear
  checklist for the user.
- **Verify**: E2E-COMPLETE, E2E-FIRST-RUN, T-AUDIO: all pass; audit doc lists
  every sound with duration/peak and a user listening checklist.

### T4.6 Performance, leak audit, final gate
- **Files**: `threejs/tests/e2e/perf.spec.ts`, `threejs/tests/e2e/leak.spec.ts`,
  `docs/perf/README.md` (created early, 2026-12-05, at T1.8: it carries the
  G2 idle-run steps, the frame-time snippet and the results template. T4.6 adds
  the drag half of the run and the CI gates).
- **Depends**: T4.5.
- **Work**: draw-call/triangle/instance gates in CI; renderer-info snapshot
  before/after a scripted 20-drag sequence (no growth); boot-time check;
  instructions and template for the user's hardware FPS run.
- **Verify**: T-PERF (CI budgets pass; FPS numbers recorded, never gating in
  CI), T-LEAK (no growth), SUITE-BOOT.
- **Known defect to fix here (found at T1.4, 2026-12-05)**: `__TIDY_DEBUG__`
  `state().counts.drawCalls` reads 1 and `counts.instances` reads 530 on the
  probe. Cause: `renderer.info` is read after the ink composite pass, so the
  counters describe the last pass, not the scene. `counts.instances` therefore
  cannot stand in for a pool-instance count; the T1.4 assertions read the pool
  meshes directly instead. Do not paper over it with a constant.
- **Draw-call accounting (2026-12-05)**: four draw calls in the scene are
  invisible to `state().counts.drawCalls`, so a budget check written against
  that counter would pass while the real count sits four higher: the three
  defect pools (`cassette-defect-*`, 56 zero-scale instances each,
  `DEFECT_TOTAL`) and the label pool (`cassette-label`, one instance per tape,
  parked at zero scale until its atlas lands). Plan §5 already budgets 3 draw
  calls for defects; the label call is budgeted nowhere. Count from the pool
  meshes, never from the counter.
  Instance arithmetic for the probe scene, checked against the build rather than
  quoted: 530 shell + 530 label + 3 x 56 defect = 1,228 instanced instances,
  plus 66 shelf boards (`BAYS.length` = 6 x 7 right + 6 x 4 back) = 1,294, plus
  the single held cassette `Mesh`, which is not instanced. An earlier figure of
  2,650 for this scene was wrong and is corrected here.
- **Gate G4 (user)**: final playtest + hardware FPS run recorded; the
  Orchestrator reports to main.

## Task log

| Task | Status | Commit | Notes |
| --- | --- | --- | --- |
| T0.1 | [ ] | | |
| T0.2 | [ ] | | |
| T1.1 | [x] | de7a4ee | Verify: `npx tsc --noEmit` clean; `npx playwright test --project=1280x800` 2 passed; 66 bays, six cameras render from layout config |
| T1.2 | [x] | 10092a6 | Verify: tsc clean; playwright 1280x800 2 passed; ink #2C1B15 exact per camera (tolerance 2/255), label ink exact, palette min dE2000 >= 8, atlas regenerated by scripts/build-atlas.mjs |
| T1.3 | [x] | ede29f6 | Verify: tsc clean; playwright 1280x800 2 passed; rig ported from room.gd:246-292, shadowed sun with locked constants, contact AO quads; desk sample dE2000 5.31 vs reference (gate 6); 0.9 m reading camera asserts tape width 101 px >= 55 at 1280x800 |
| T1.4 | [x] | 8ea2eea | Verify: tsc clean; vitest 42 passed in 7 files (cassettes 7); T-INST: shell 1 + label 1 + defects 3 + held mesh, 512 ids 1:1, a state change rewrites the matrix and changes no draw call, geometry 0.092 x 0.01575 x 0.060 m within 1 mm. Placeholder boxes only, no cassette art: the look is still gated at G1. The label pool is parked at zero scale until its atlas material lands, because a second box on the body perturbed the depth-edge pass (843 px of 05_macro, up to 136/255); frames are pixel-identical to the T1.2 baseline after that. Plan §5's "label shares the body matrices" is implemented but parked, so nobody reads the plan and assumes labels are drawn: the pool, its 512 instances and its aLabelIndex attribute are real, the instances are at zero scale. When the atlas lands at T1.6 the depth-edge perturbation is a regression to solve (a second surface inside the silhouette), not a scale factor to nudge. __TIDY_DEBUG__ now installs on the game boot too. |
| T1.5 | [x] | b115c70 | Verify: tsc clean; playwright 3 passed at 1280x800 and 3 at 1920x1080; 530 tape boxes, worst box-centre drift 0.0000 mm (gate 0.1 mm), a 0.25 m instance move moves its box by 0.25 m, six presets differ in >= 38.9% of sampled pixels. Run out of plan order (before T1.4, on the Orchestrator's instruction) and verified against the probe's instances, not CassettePools: re-verified against the real pools at 8ea2eea: 530 boxes for 530 pool instances, drift 0.0000 mm, neighbours unchanged by a move, the write restored within 1 micron, boxes() proven to read the shell pool alone (five pool meshes in the scene), and the surface also proven on the game page. |
| T1.6 | [x] | 86773fa | Verify: tsc clean; vitest 66 passed, 2 skipped in 9 files (room 17); playwright 8 passed at both viewports in 6.5 min. T-SPATIAL-STATIC: exactly the twelve props, every contact on its declared support within 5 mm, no prop-prop intersection, decor clear of every playable row channel, everything inside the room; desk top and bench mat top equal their declared surfaces; 66 bays each with a board whose top is the row base; every row labelled once; nothing casts a shadow and no lights were added. Room 4.0 x 3.5 x 3.2 m with the window on window_sunset.jpg. The row tag is option A (the user's pick, "مع الاختيار الاول"): a 0.030 x 0.058125 m chip 0.016 m before the first slot, atlas redrawn at 1280x1240 in 160x310 cells (1:2 of the approved strip), covers zero slots (counted, not asserted), clear of the first slot, cell aspect matches the plane so no glyph is stretched. Measured, 1280x800 then 1920x1080: ink nearest 0 in all four cameras, inkExact 9,810/8,424/11,547/6,180 and 15,089/12,308/16,995/9,362; label ink exactly [44,27,21] in every camera; palette min 10.69 dE (mustard #e0a93f vs ochre #c08a3e, gate 6); reading 101 px and 136 px; legibility at 0.9 m 68.1/73.8/58.4/96.3 px and 91.9/99.6/78.8/130 px, row-label symbol 26.2/28.4/22.4/37.0 and 35.3/38.3/30.3/50.0 px against the 14 px budget. Floor: the procedural surface read as pale ceramic tile, so it is redrawn as boards - four lanes with a per-lane tone, end joints staggered per lane and wrapped rather than breaking on one grid, grain along the plank - base #bda98f -> #b08a62; the 01_room floor patch (0.30-0.62 x, 0.86-0.97 y) goes from a pale neutral to #a87740, which is 5.3 dE from the godot-look floor #b9824a and 13.1 dE from the concept's nearest wood #ab6a4a. The concept frames carry no floor plane (all three are desk or shelf close-ups, or cropped at the desk edge), so their floor target is their wood family, #825940 to #ab6a4a, which is redder than what shipped; one constant moves it if the user wants it redder, and nothing else was tuned. The frame diff against the ca44a65 baseline is whole-frame (976,989 / 982,723 / 956,153 / 958,200 px at 1280x800; 1,986,968 / 1,986,956 / 1,953,411 / 1,953,955 at 1920x1080; max channel delta 217-226) because T1.6 replaced the room shell, so the diff can no longer isolate the 843 px depth-edge perturbation that parked the label pool at T1.4. What is verified now is that the label draws at the ink colour in all four cameras; an isolated re-check (same room, label pool parked at zero scale) is still owed. The 0.82 dE cherry/mustard pair is a sampler artifact, not a palette collision: in 02_pile, cherry #b25449 (instance 63) sampled at (397,508,3x3) reads [196,141,77] and mustard #e0a93f (instance 111) at (468,401) reads [202,147,80], so both boxes land on the sunlit desk wood and the pair measures wood against wood (0.82 dE at 1280x800, 1.07 at 1920x1080, which is itself evidence the number is viewport sampling). The adjacent red and mustard layers in the 05_macro desk stack are different instances (that stack uses shellForColorId), which is why the eye separates them. Still placeholder: probe tape boxes, the 12-layer desk stack outlines, drawn poster art, T1.2 AO quads. |
| T1.7 | [x] | 08c4351 | Verify: tsc clean; vitest 35 passed in 6 files (rng 6, worldgen 11); T-MATH-CORE over 200 seeds: 16 per group, 512 total, 64 rows, a group's two rows never the same bay, stack chains terminate in <= 8 tapes, replay identical to 1e-6, 56 defects with all three types present, greedy constructive filing 512/512 with zero misfiles. Loose tapes are placed against the declared SURFACES list, not room geometry, so T1.6 can wire the real surfaces in without touching worldgen. |
| T1.8 | [ ] | | Partial, suites done, G2 and the hardware run owed. SP-4 and SP-5 are now built against the room in `tests/unit/spatial-room.spec.ts` (7 passed; vitest 74 passed in 10 files, tsc clean): SP-4 - each row's corridor is the grab volume extruded toward the room centre by one tape width, 0.092 m, and no prop and no free-standing furniture reaches into any of the 64 corridors. The test plan's 0.1255 m matched no constant in the build (tape 0.092 x 0.01575 x 0.060, layout.ts:17-19) and is corrected there, the same way SP-3's 4.6 mm was. SP-5 - declared anchors are inside their preset frustum and unoccluded against props, furniture and shelving (the room envelope is excluded: it bounds the view, it is not an occluder inside it). Three measured findings rather than fixes: (1) from `01_room` the right-wall shelf is outside the frustum - the preset is verbatim room.gd:1204 - so that anchor is recorded as out of view, which SP-5 itself puts out of scope; (2) the lowest back-wall row tag is genuinely behind the desk top from `01_room` and is asserted as occluded rather than moved; (3) `05_macro`'s declared anchor (one cassette label, reels and symbol) and `02_pile`'s row of stacks cannot be checked yet - the cassette is a placeholder box and the desk stacks are probe geometry - and are named in the spec instead of dropped. The depth-edge re-check: the cassette label pool is still at zero scale in every frame (the atlas that landed at T1.6 is the row-tag atlas, drawn on 64 planes in front of the shelf, a different surface), so the 843 px perturbation is absent from every frame, and `cassettes.spec.ts` now asserts every label matrix stays zero scale so the absence is tested rather than remembered. The perturbation becomes live the day those matrices are written. Six-shot set written to `tests/visual/shots/t1.6/` at both viewports, contact sheet composed for review. Open: the user-run FPS check in `docs/perf/` and the G2 look lock. Record for the log: the 0.1255 m was the same class of stale number as SP-3's 4.6 mm, and two in one task means the test plan was written against an older geometry. A third one stops and goes to main rather than being corrected quietly, because three means the plan needs a pass and not a patch. |
| T2.1 | [x] | e41d8e5 | Verify: tsc clean; vitest 90 passed in 11 files (model 16). Rules live in `src/game/model.ts` and nowhere else: an unrepaired defect blocks filing (the tape bounces, the row does not change, progress does not move), a repaired tape files like a sound one, a misfile seats silently and is never counted, and progress is `correct / 512` computed by the model - a test asserts it equals the sum of `rowState(i).correct`, so a HUD that adds up rows is right by construction and any arithmetic it invents is a bug. Milestones are permanent and record once, ever: the row-completes / return-the-last-tape / refill sequence leaves exactly one row milestone (not two, not zero) and the refill returns no milestone, the combo and the cabinet do the same, and a full correct board fires each exactly once (64 rows, 32 combos, 16 cabinets, job true). A full board with two misfiles is not complete and never fires the job. Note the deliberate divergence: the 2D build re-earned a row milestone on a refill (GameScene.ts `onTapeSeatedFinished`, "refills after removal re-earn it"); the spec says never re-granted and the model follows the spec. **Decision, flagged to main rather than guessed:** `plan.md` says 16 cabinet blocks of 4 rows (10 right, 6 back) and no file in the build groups rows into blocks, so the mapping is declared in `model.ts` as the four consecutive bays on a wall in shelf order - it reproduces the plan's arithmetic exactly and makes a back-wall block one level, but on the right wall (7 windows per level, 4-row blocks) one block per level boundary crosses into the next level. That follows from the plan's block size; if a cabinet should be a physical unit instead, the block size or the grouping is the thing to change, not the milestone. |
| T2.2 | [x] | 42a3488 | Verify: tsc clean; vitest 101 passed in 12 files (interaction 11); playwright hover 2 passed at 1280x800. Picking is proven as three rules, not as a green frame: the tape under the cursor is the one picked (nearest hit wins), a tape behind another is not picked through it, and a tape that has another resting on it is not picked at all - the click lands on the stack and the answer is nothing, never the tape behind it. A ray into the gap between two rows picks nothing, and a parked instance (zero scale) is never in the proxy list, so the parked label pool cannot be picked. Proxies are read from the instance matrices of the live pool, so a pick cannot disagree with the frame. Hover is display-only: +0.015 m and 1.05x over 80 ms ease-out, and the page is now asserted at that amplitude, not just the unit: the e2e polls the nudge until it reaches 0.0149 m of lift, then reads the instance box and requires a 5% height growth and a top edge 0.0170-0.0176 m higher (0.015 lift + 2.5% of the 0.092 m face), then requires an exact restore on leave and an identical whole debug state before and after. Reduced motion keeps the hover selection and moves nothing. **The 0.0011 m amplitude, resolved:** it was two test bugs and no page bug. The baseline box was captured while the sweep had already left the tape hovered, so it compared a nudge against itself; and a fixed 200 ms wait lands on whatever frame headless Chrome schedules, which is sparse - the first frame after the hover samples progress 0.0025, so the nudge had barely started. Nothing else writes the matrix: the pool writes only when a tape is placed, and `interaction.stats()` now reports one write per rendered frame with the lift reaching 0.015 and the scale 1.05. The fix is in the test (poll the nudge, do not sleep), and `stats()` stays as the diagnostic that made it provable. Feel is unverified pending G2: the constants are the approved ones and nothing was tuned. |
| T2.3 | [x] | af8b2c7 | Verify: tsc clean; vitest 118 passed in 14 files (drag 16, sfx 6); playwright 9 passed at 1280x800 (drag 3). The three claims, each proven on the rendered page and not only in the unit. (1) Grab-point fidelity: the drag plane is the grabbed support's plane (`drag.ts` `beginGrab` / `dragPosition`) and the offset from the ray's plane hit to the tape origin is fixed, so the e2e computes the ray's own plane hit from `__probe.rayAt()` and requires the reported grab point to sit on it to 1e-6 while the origin-to-grab offset holds to 1e-9 across three pointer positions; it repeats that after a viewport change mid-drag (`toNdc` through the new canvas rect), which is the resize case. (2) The return path is a rule: a drop over neither a row channel nor the desk sets the authoritative pose back to the grabbed matrix at the moment of the drop (`dragState().pose` equals the base elements bit for bit while the glide is still running), and `cancelDrag()` mid-glide leaves the instance matrix identical to the base, with `interruptions` counting the cut. (3) The sounds are asserted as envelopes, not as objects: `renderSound` builds the tuck (220 ms, 1150 to 360 Hz sweep plus a 20 ms delayed 2200 to 820 tick, gain 0.32) and the invalid thud (90 ms, 120 to 80 Hz, gain 0.09) offline from a fixed LCG, and the tests assert duration, peak, onset, release and the sweep, so a change to any constant fails. **The drag plane was an invention, and the approved build settles it.** The work item said the drag plane is parallel to the grabbed support surface; the code put that plane at the tape's centre height; the two disagreed by 0.046 m and nothing could detect it (the verifier changed the plane height and 131 of 131 unit tests plus every page drag test still passed). The Godot build has no plane: `interaction.gd:204` sets `_drag_dist = cam.global_position.distance_to(tape.global_position)` and `_drag` puts the tape at `ray.origin + ray.direction * _drag_dist`, y floored at 0.30 m. So the work item's wording was the wrong one of the three, and a plane could not have worked in this game anyway: a tape grabbed on the floor at 0.05 m stays at 0.05 m and can never reach a shelf row, which is what the first T2.7 join attempt hit. The drag is now constant camera distance with the grab offset preserved (the build puts the tape centre on the ray; keeping the offset is spec FR-3's grab-point fidelity and the one deliberate divergence). The unit test now derives its expectation from the tape's own matrix carried forward rather than from the drag's offset, and asserts a floor tape can be lifted to a row. Snap: the row channel inflated by half a tape gates candidacy, then the approved 0.12 m 3D radius and 0.30 m y window choose the slot (`tape_manager.gd:166-170`); a drop into a vacated slot in a visible row seats exactly that slot (pose and instance position on the slot centre to 1e-6), the neighbours' matrices are unchanged, and the tuck plays without the invalid. Desk drops snap yaw to the PI/12 grid, and they rest on any overlapping tape rather than through it (`interaction.gd:286`, `250-260`) - that second half goes past the item this task names (yaw snap only), deliberately, because the approved build's `_desk_rest` is the difference between a correct frame and a tape sunk into the pile; it is a recorded decision with a reason, not drift. **A real bug found on the page, not in the rules:** `dragPosition` subtracted the grab offset instead of adding it, so the tape trailed the cursor by twice the offset; the unit test encoded the same wrong sign and passed, and only the page's independent ray arithmetic caught it (0.234 m of drift). Fixed, with the sign now stated in a comment. Gesture thresholds 90/110/140 ms are declared in `DRAG.gesture` for T2.4's input matrix, which is the task that consumes them. Scope, stated rather than implied: the drag moves the instance and reports the drop (`onDrop`) and does not call `model.file` - the probe has no model and the game page is still T0.2 scaffolding. **The join has no named owner in this file.** T3.1 is the first task whose Verify needs a filed tape (its e2e requires a repaired tape to file and count) and it depends on T2.1 and T2.3, but its Work names `canFile` and defect visuals, not the wiring; and no task in this file boots the room and the model on the game page. Two green halves that have never been run against each other is where the surprises live, so this is flagged to main to place - either T3.1's Work gains the drop-to-`model.file` wiring, or a game-shell task is created ahead of it. Not invented here. Feel is unverified pending G2: every number is the approved build's and nothing was tuned.  **The drop rule was the second invention, settled against the build the same way (2026-12-05).** The independent verifier found a lifted tape returning instead of seating: grab distance 4.7538 m, the aimed slot 4.6363 m on the same ray, the tape's origin 11.75 cm past the slot - inside `nearest_slot`'s 0.12 m radius and rejected anyway. Cause: `dropTarget` gated candidacy on `rowChannel`, a box one tape deep that no part of the approved build's drop path has. `tape_manager.gd:166-179` is the whole rule (rows within 0.30 m in y, occupied slots skipped, nearest free slot within 0.12 m) and `interaction.gd:208-218` hands the ghost the ray point, not the held tape's origin. Both are now the build's: `dragAim()` is the ray point floored at 0.30 m, the drop tests that, and the channel gate is gone. Measured on the page at `04_shelf`, a shelf-distance camera: a tape goes back into its own slot (J-a) and files into another slot of the row (J-c), `filed()` naming the tape, row and slot. From `01_room` the same drop returns, and the build returns it too: the hold rides the ray at the grab distance, the grab was 3.92 m and the aimed slot sat 0.68 m beyond the hold point, past the 0.12 m radius. Recorded as a limit rather than tuned away: filing requires standing at roughly the distance you grabbed from, which is what the build does and what a first-person player does anyway. **Refusals have their own kind:** `blocked-defect`, proven by J-defect - the tape reaches a free slot, is refused, plays `invalid`, files nowhere and goes home. The probe now wires `canFile`, `onFile` and `filed()`, which it did not before: a blocked tape filed like any other on the probe and nothing said so. Journeys live in `threejs/tests/e2e/journey.spec.ts` (J-a, J-c, J-defect), the tests that were absent rather than wrong (LESSONS 24).  **The distance limit, stated so nobody fixes it later by widening the radius:** filing requires releasing roughly at the distance you grabbed from, because the hold rides the cursor ray at the grab distance and the slot search accepts a slot within 0.12 m of that point (`interaction.gd:204`, `208-218`; `tape_manager.gd:166-179`). This is the approved build's rule, not a defect, and the build is the approved reference. Measured: the journeys file from `04_shelf`, whose camera sits 2.5 m from the row, and they seat - the target slot is within a few centimetres of the grab distance because it is on the same row. So the practical play distance is any distance at which the target slot is within 0.12 m of the hold point: standing in front of a shelf and filing into that shelf, or one beside it at the same depth, works from 2.5 m as well as from arm's length; crossing to a shelf at a different depth means walking until the slot is within that 0.12 m. If that feels wrong in play the user will say so and it becomes a design decision - it is not to be widened to make a test pass. |
| T2.4 | [x] | 4be6642 | Verify: tsc clean; vitest 131 passed in 15 files (input 15); playwright input 3 passed at 1280x800. The matrix is `plan.md` section 7 row for row in `src/three/input.ts` (`INPUT_MATRIX`, 15 rows, unique ids), each row carrying `live` or the task that will turn it on (T2.5 tray, T3.2 bench, T4.x panel), and the unit test asserts that the set of cases equals the set of live rows - a row cannot be added to the plan and silently skipped. The reducer is pure, so the orderings that bite are asserted rather than hoped: Esc closes a panel before it cancels a drag (the tape stays held), Esc then cancels and returns the tape, TAB is a lock request that changes nothing by itself and drops nothing mid-drag, a refused lock leaves free cursor plus the hint and never a dead mode, a power expiring mid-drag produces an empty effect list with the tape still held, look only when captured, pan only with a free cursor, walk only when captured. The pitch clamp is the matrix's 75 degrees as a constant with a test. On the page: a real Esc during a live drag leaves the instance matrix identical to the grabbed base, and a real TAB mid-drag leaves the drag in the air on the same matrix with no drop and no sound. Spine-pull is the grab rule, not a second gesture: picking a tape that sits in a row reports `grabbed: 'shelf'` and calls `onUnfile(row, slot)` at the grab, so the tape is loose the moment it is in the air and its own slot stays free to it, which is why a cancelled spine-pull returns to its slot. Found while wiring: the input layer's mode only followed real DOM events, so an Esc after a hook-started drag did nothing; the drag now reports start and end to the input layer (`onDragStart` / `onDragEnd`), and that is what makes the Esc row reachable at all. Full playwright suite last green at af8b2c7 (9 tests); after the input wiring only `input.spec.ts` was re-run (3 passed), so the whole suite is re-run at the next checkpoint rather than claimed here. Feel is unverified pending G2. |
| T2.5 | [x] | fa65fa5 | Verify: tsc clean; vitest 139 passed in 16 files (tray 8); playwright tray 5 passed at 1280x800. Mechanics only; styling is waiting on G2 and is recorded as waiting, not as done. The rules live in `src/three/tray.ts` and are model-agnostic: the tray holds tape ids and asks the caller two questions (may this tape enter, may this tape file), which keeps the defect rule in the model where OQ-3 put it and lets the tray be tested with no board. Proven: five slots filled first-free in load order; a sixth tape is refused rather than queued and stays where it was clicked, with the 'tray full' hint and the invalid sound (asserted by name in the drag's sound log, not as 'a sound played'); loading the same tape twice does not duplicate it; unload by slot or by id leaves the rest in order. The batch drop files in tray order up to the row's free count, a blocked tape is skipped without stopping the tapes behind it, a full row files nothing, and a drop elsewhere cancels with nothing moved. On the page: a double-click loads slot 0; five loads then a sixth gives the hint and leaves five; a tape dragged out of the tray leaves its slot free while it is in the air and a cancel puts it back in that same slot rather than the first free one - the tray's version of the exact-pose return, which needed the same treatment in `cancelDrag` as in `endDrag` and was found by the page test, not by the unit; a header drop seats the filed tapes on the row's free slot centres in tray order (matrices read back off the pool); a blocked tape enters the tray, cannot file, and stays. **Two defects the independent verifier found, both fixed with the test that walks the path that broke:** (1) `fromTray` was only written by `trayDragOut`, so after a tray drag the next ordinary shelf drag inherited the previous tape's tray slot and a cancel put the shelf tape into the tray; `beginDrag` now sets `fromTray = null` for every drag it starts, and the page test walks tray-drag-cancelled then shelf-drag-cancelled. (2) The entry gate this row and `tray.ts`'s header both described did not exist: `loadTape` took no predicate, so `trayLoad(99999)` loaded an id that is not a tape and only a free slot kept it from being filed; `loadTape` now takes `mayEnter`, the page passes a real predicate, and a refused tape neither enters nor disturbs a slot (unit and page tests). Scope, stated: the tray is DOM (`hud.ts`), so a tape taken out of it has no world pose to return to and returns to its slot instead, and the HUD's colours and placement are placeholders waiting on G2. Process note: the first full-suite run of this checkpoint was invalidated by my own edits landing under the dev server's HMR while it ran, so it is not counted; the clean run after the tray work is the number reported to main.  **Blocked and may-not-be-carried are different rules and only one was wired.** A defective tape may be picked up and may enter the tray: the build refuses it at the shelf, never at the pick (`interaction.gd:192-198` sends only a REPAIR-state tape home), so tray entry consults `trayCanEnter` and filing consults `canFile`/`trayCanFile`, and the refusal happens when a batch or a drop tries to file it. That is now stated in this row's Work, and the probe wires both. |
| T2.6 | [x] | 31467fb | Verify: tsc clean; vitest 157 passed in 17 files; probe T-INK 4 passed at 1280x800 (ink within 2/255 of #2C1B15 and label ink exactly [44,27,21] in all four measured cameras); rowcomplete 2 passed (T-ROWCOMPLETE: a row one filing short completes through the tray, ripples with `{active:true, kind:'row'}` and shows the row banner with its text; T-MILESTONE: a row milestone is granted once and a reload grants nothing). Built here: the row ripple from `tape_manager.gd:242-245` and the combo and cabinet ripples at their own scale (the source has only the row curve, so the combo's 0.018 s stagger / 0.03 m and the cabinet's 0.030 s / 0.04 m are this build's numbers and are marked as such in `ripple.ts`). `shell.ts` sweeps the completed row's slots, its group's rows or its block's bays, lifting each tape from the position the model reports, one ripple at a time, and every kind is skipped under reduced motion. The cabinet ripple is one shelf level by construction now that blocks are cut at level boundaries, which closes the T2.1 worry about a ripple spanning two levels. Owed: the cabinet ripple looked at on the right wall with a frame (needs a scripted four-row completion), and the shell e2e batch after the ripple rewrite. |
| T2.7 | [x] | see T2.7 row | Verify: tsc clean; vitest 141 passed in 16 files; playwright 3 passed at 1280x800 (`tests/e2e/shell.spec.ts`) plus the T2.3 drag suite re-run green after the aim change (3 passed). The join, proven through the game page: a loose tape dragged into a real row moves `model.progress()` by exactly 1/512, fills that slot and its instance matrix lands on the slot centre to 1e-6; a tape dragged into another group's row seats silently and moves progress by zero; and the tray path moves a tape between rows - seated in a wrong row, lifted into the tray, filed into its own row for the one filing that counts. **The aim was the blocker, and the player settled it.** With the build's fixed grab distance (`interaction.gd:204`, `208-218`) and `tape_manager.gd:166-179`'s 0.12 m radius, the shell's fixed cameras (3.0-4.75 m from the shelves) put the aim point metres short: measured, a tape dragged out of the tray missed its slot by 2.5-4.3 m at every preset, so no filing could land and the T2.7 suite was red. Decision (user, 2026-12-05, letter A): the aim point is where the cursor ray crosses the surface under it - each row's plane scored by the nearest slot in that row, the desk top as fallback, `dragAim` as last resort - with a single reach constant `DRAG.maxReachM` (6.0 m, placeholder, tighten to about arm's length when the player can walk). The held tape's own depth is unchanged, so it does not jump toward or away from the camera as the aim sweeps near and far surfaces. **Second rule from the player: a click that lands on nothing does not drop the tape.** `return` is no longer a release outcome: an invalid click keeps the tape in the hand and the drag live, and the tape goes back only on a cancel, which is where the pose restore, the tray restore and the model re-file now live. `blocked-defect` keeps the tape held too and only says so with the invalid sound. Two model-sync defects were found building the journey and fixed: a shelf tape that came back on a return or cancel stayed 'loose' in the model while sitting in its slot (a click with no movement freed a slot), and a tape lifted into the tray left its slot occupied in the model. |
| T3.1 | [ ] | | |
| T3.2 | [ ] | | |
| T3.3 | [ ] | | |
| T3.4 | [ ] | | |
| T3.5 | [ ] | | |
| T3.6 | [ ] | | |
| T4.1 | [ ] | | |
| T4.2 | [ ] | | |
| T4.3 | [ ] | | |
| T4.4 | [ ] | | |
| T4.5 | [ ] | | |
| T4.6 | [ ] | | |
