# Implementation Plan: Tidy Tapes — 3D First-Person Three.js Experiment

**Branch**: `threejs-experiment` | **Spec**: `spec.md` | **Tasks**:
`tasks.md` | **Tests**: `test-plan.md`

**Summary**: Rebuild Tidy Tapes as a first-person Three.js game that
reproduces the approved Godot first-person look (`docs/references/look-godot-fp.md`)
on the finished 2D game's rules (`docs/references/README-tidy-tapes-2d.md`,
`config-2d.ts`), with a 512-tape board, seeded stacks, a typed debug surface,
and a test suite whose spatial checks read rendered meshes.

## 1. Technical Context

- **Language/runtime**: TypeScript 5.x strict, ES2022 modules, browser only.
- **Engine**: `three@0.186.1` (pinned; latest at planning was 0.187.0).
- **Build**: Vite 7 (isolated package under `threejs/`, dev port 3100 — the
  repo root app owns 3000 with `strictPort`, so a collision would break it).
- **Tests**: Vitest for unit/logic (node environment; audio via
  `OfflineAudioContext` mock), Playwright for E2E with the Chromium project at
  1280x800 and 1920x1080, `webServer` starting `npm run dev` on 3100.
- **Storage**: one localStorage key `tidy-tapes-3d-save-v1`.
- **No backend, no network calls, no telemetry.**
- **Persistence of the root app**: `threejs/` is a second package. The repo
  root (`cozy-corner-tidying`, Vite 6, vitest 3, `src/`, CI deploying `dist`
  from root) is **untouched and ignored**, not deleted. CI for the new package
  is out of scope for this experiment.

## 2. Constitution Check (against AGENTS.md guardrails)

| Guardrail | Satisfied by |
| --- | --- |
| 1. Sandbox only, branch discipline | plan §10 (branch/refs), tasks T0.1 |
| 2. Single render loop | plan §4.1 (one `requestAnimationFrame` in `main.ts`), tasks T1.1 |
| 3. Strict disposal | `dispose.ts` registry, tasks T1.1; T-LEAK |
| 4. Instancing budget | plan §5 (draw-call arithmetic), T-INST, T-PERF |
| 5. Surface-derived placement | `layout.ts` anchors, T-LAYOUT, SP suites |
| 6. Ink: screen-space pass, hull backstop only, no outlines on tapes | plan §4.2, T1.3, T-INK |
| 7. Look locks on user approval | gates G1/G2 in tasks.md |
| 8. No test claim without run output | plan §9, AGENTS.md rule, tasks Verify fields |
| 9. Debug surface reads rendered meshes | plan §6 typed API, M3 finding fix |
| 10. Docs and code in English, single source of truth per fact | this plan + tasks Files |

## 3. Architecture

```
threejs/
  package.json  tsconfig.json  vite.config.ts  vitest.config.ts
  playwright.config.ts  .gitignore
  index.html
  src/
    main.ts            single loop, boot, context-loss handling
    constants.ts       gameplay constants (from config-2d.ts, adapted: 512 rule)
    game/
      rng.ts           seeded RNG (verbatim from origin/tidy-tapes)
      worldgen.ts      board generation: 512 tapes, stacks, scatter, defects
      model.ts         state machine: tape states, rows, milestones, completion,
                       progress = correct filings only (OQ-3)
      skills.ts        unlocks, powers, timers
      save.ts          serialize/deserialize + structural validation
      repairModel.ts   three minigame state machines (pure)
    three/
      scene.ts         renderer, scene, loop wiring
      layout.ts        the only placement source: surfaces, bays, stations, stacks
      materials.ts     palette + toon/ink materials, texture atlas
      cassettes.ts     instanced pools, id<->instance maps, pose application
      room.ts          room shell, desk, shelves, bench, props
      ink.ts           screen-space ink pass (port of ink_post approach)
      lighting.ts      rig, ACES exposure, shadows
      interaction.ts   pointer state machine, drag, snap, spine-pull, picking
      cameras.ts       station presets + diagnostic cameras
      audio/sfx.ts     Web Audio synthesis (ported envelopes)
      hud.ts           DOM HUD (progress, stations, skills, tool tray)
      debug.ts         window.__TIDY_DEBUG__ typed surface
  tests/
    unit/…  e2e/…  visual/…
  scripts/
    build-atlas.mjs    one-off: tag textures -> atlas (no runtime dep)
    fetch-refs.sh      fetch origin/tidy-tapes and origin/3d-first-pass
```

## 4. Rendering

### 4.1 Loop and colour

One `requestAnimationFrame` loop in `main.ts`; `renderer.outputColorSpace =
SRGBColorSpace`; tone mapping `ACESFilmicToneMapping`, `toneMappingExposure =
0.80` (approved build `room.gd:233-234`). `webglcontextlost` handled: prevent
default, dispose, rebuild on `restored`.

### 4.2 Ink (screen-space, matching the approved build)

Primary: one full-screen pass that samples a depth texture, takes the second
difference of view depth plus a luminance gradient, and draws the line at a
constant screen width (1.30 px thickness at the 1080p reference, strength
0.74, luminance gate 0.02-0.26). Ink is `#2C1B15` (linear
`0.0252, 0.0110, 0.0075`), which is what the approved `ink_depth.gdshader`
draws and what the directive asks for. Tape instances are excluded by an
object-id/stencil mask so tapes stay outline-free. A second canvas pass grades
colour only, at line strength 0.0, saturation 1.02, contrast 1.08 (the
approved `ink_post` runs exactly that way, `room.gd:826-827`). Backstop:
inverted hull (`HULL_SCALE 0.12`) in `#2b1a12` only for silhouettes the depth
pass misses on thin geometry. MSAA stays on for the scene target; no FXAA
(does not work on the Compatibility renderer in the approved build, and adds
shimmer here).

### 4.3 Lighting and shadows

Warm key (sunset, low angle through the window), cool fill, low ambient, warm
grade. Values re-derived for Three.js and locked at gate G1 (they cannot be
ported numerically from Godot). Shadows follow the approved build: **one
shadowed directional sun**, shadow blur 3.0, shadow max distance 9 m, bias
0.04 with normal bias 2.5, plus **baked contact AO quads** under stacks, on
shelf interiors and in corners. No SSAO and no second shadow caster: the
approved frame's contact darkness is baked, and an SSAO pass would double it.
Budget reviewed at T1.4 and T4.6.

### 4.4 Materials

Toon/cel banding per approved `toon.gdshader`; textures: cassette labels,
wood, wall, window sunset (`docs/references/window_sunset.jpg`), posters.
Albedo multiplies in linear space; every colour change is confirmed by sampled
pixel with the exact rectangle (lesson 5).

## 5. Instancing

Segmentation by what varies (resolves the per-colour vs per-symbol conflict):

- **Shell pool**: ONE `InstancedMesh` for all 512 tapes' bodies,
  `instanceColor` carries the shell colour. 1 draw call.
- **Label pool**: ONE `InstancedMesh` sharing the body matrices, with an
  `InstancedBufferAttribute` `aLabelIndex` (0-31) selecting a cell in a 8x4
  atlas built from the approved `tag_cX_sY.png` textures by
  `scripts/build-atlas.mjs`. 1 draw call.
- **Defect add-ons**: three small pools (ribbon, torn sticker, scuff decal),
  only damaged tapes, per-instance attributes. 3 draw calls.
- **Held tape**: one regular `Mesh` (its own material), the same geometry.
- Pools never move a tape between meshes on state change: state is an
  attribute (matrix + flags); the held mesh reads the tape's matrix.

Draw-call arithmetic at full board: cassettes 5 + room/furniture/props ~30-60 +
HUD (DOM) + ink pass 1 + shadow pass (same meshes) => ~70-120 total, inside the
<= 400 gate. Triangles: ~512 x ~600 tris x 2 passes + room ~200k <= 900k gate.
T-INST asserts pool counts and the id<->instance maps; T-PERF asserts the
counters.

## 6. `window.__TIDY_DEBUG__` — typed surface (normative)

All box reads traverse the rendered scene graph (`getMatrixAt` per instance,
`updateWorldMatrix` on demand) — never re-derived from layout config. This is
the M3 fix: the tests must see the frame the user sees.

```ts
type Vec3 = { x: number; y: number; z: number };
type Box = { min: Vec3; max: Vec3 };

interface TidyDebug {
  version: 1;
  // state
  ready(): boolean;
  state(): {
    mode: 'walk' | 'bench';
    pointerLocked: boolean;
    drag: { phase: 'idle' | 'hover' | 'press' | 'drag' | 'return';
            tapeId: number | null };
    repair: { phase: 'idle' | 'entering' | 'rewind' | 'sticker' | 'paint' |
                     'finishing'; tapeId: number | null; progress: number };
    correct: number; total: number; tray: number[]; trayFull: boolean;
    milestones: { rows: number; combos: number; cabinets: number;
                  jobComplete: boolean };
    skills: Record<string, { unlocked: boolean; activeUntil: number;
                             cooldownUntil: number }>;
    counts: { drawCalls: number; triangles: number; instances: number; fps: number };
  };
  // geometry (rendered meshes)
  boxes(): Array<{ id: string; kind: 'tape' | 'prop' | 'surface' | 'row';
                   box: Box; supportId: string | null }>;
  tapeBox(id: number): Box | null;
  stackChains(): Array<{ ids: number[]; surfaceId: string }>;
  // control
  setCamera(preset: '01_room' | '02_pile' | '03_bench' | '04_shelf' |
                    '05_macro' | '06_backright'): void;
  fileTape(id: number, rowId: number, slot: number): boolean;
  unfileTape(id: number): boolean;
  loadTray(ids: number[]): boolean;
  setPointerMode(locked: boolean): void;
  unlockAllSkills(): void;
  grantMilestones(rows: number, combos: number, cabinets: number): void;
  // events
  on(event: 'state' | 'rowComplete' | 'milestone' | 'repairDone' | 'saveRejected',
     cb: (payload: unknown) => void): () => void;
  waitFor(predicate: string, timeoutMs?: number): Promise<void>;
}
```

The shape follows the 2D game's `window.__tidy` API (`origin/tidy-tapes:
src/game/debug.ts`, 378 lines: seed, counts, tray, repairs, camera get/set,
tapesInfo, rowsInfo, validation, misfiles, verify, skills, powers, selection,
held, newGame), which is the precedent the user already knows; this surface
keeps that vocabulary and adds rendered-mesh geometry reads.

`waitFor` accepts the named predicates used by E2E:
`drag.idle`, `repair.idle`, `milestones.jobComplete`, `save.loaded`,
`tray.count.<n>`. Every event fires after the render that shows the change.

## 7. Input state machine (normative)

| Mode | Action | Result |
| --- | --- | --- |
| walk + free cursor | click tape | pick topmost, start drag |
| walk + free cursor | right-drag | pan view (or marquee once skill unlocked) |
| walk + free cursor | TAB | request pointer lock |
| walk + locked | mouse move | look; pitch clamp ±75° |
| walk + locked | WASD | walk (collision keeps player in room) |
| walk + locked | Esc | browser releases lock => free cursor; also cancels drag |
| drag (any) | release over row channel | seat nearest free slot |
| drag (any) | click on empty air | nothing: the tape stays in the hand and the drag stays live (player rule, 2026-12-05) |
| drag (any) | Esc | cancel: return to prior pose |
| drag (any) | power expires | no effect on drag |
| bench | R on damaged tape | enter repair (camera glide) |
| bench | Esc / finish | exit to walk at bench station |
| tray | double-click tape | load first free slot; if full: hint + invalid sound |
| tray | drag header onto row | batch file what fits |
| skills panel | Esc / outside click | close; powers unaffected |

Pointer lock: if the browser refuses, the game stays in free-cursor mode with
a HUD hint; every gameplay action is reachable in free-cursor mode (E2E runs
free-cursor; pointer lock is covered by a manual check at G2). Keyboard
accessibility position: documented keys only; full keyboard navigation is out
of scope for this experiment (spec Assumptions).

## 8. Layout config (`layout.ts`) — the only placement source

**Coordinate frame.** The approved build's Godot world frame is carried
as-is: metres, Y up, -Z forward, origin at the room centre. The room builder
uses the same frame, so the approved camera transforms below are used
verbatim with no axis conversion. Only the renderer changes.

- Room 8.0 x 7.0 x 3.2 m: `room.gd:19-21` gives `ROOM_X 4.0`, `ROOM_Z 3.5`
  as **half-extents** (the floor is `ROOM_X*2 x ROOM_Z*2`), so the room is
  8.0 m wide and 7.0 m deep, not 4.0 x 3.5. Corrected after the inspection.
- Cassette: `TAPE_W = 0.092`, `TAPE_H = 0.01575`, `TAPE_D = 0.060`. OQ-1 was
  answered by the user on 2026-12-05 as 92 x 60 mm (his millimetre reading of
  the 2D 92x60), with the approved 15.75 mm thickness (`cassette.gd:6`).
  Thickness is unchanged, so `SLOT_PITCH` and `ROW_LEN` below are unaffected;
  only the on-screen width and the shelf depth change. The approved build's
  0.1255 x 0.0798 stays recorded in `look-godot-fp.md` as what the approved
  renders show. No `BOARD_TO_METERS` conversion: the 2D 92x60 are hit-area
  pixels.
- Rows: 8 slots, `SLOT_PITCH = 0.0175` (thickness + 1.75 mm), `ROW_LEN =
  0.140` (8 x pitch). The approved 0.0135 pitch was 2.25 mm smaller than the
  tape, so seated spines interpenetrated; the rebuild derives pitch from
  thickness instead.
- Bays: right wall 6 levels x 7 windows = 42; back wall 6 levels x 4 = 24;
  66 bays, 64 rows, 2 decor bays. Right-wall windows sit 0.42 m apart
  (`RIGHT_WINDOWS`), back-wall windows 0.34 m apart (`BACK_WINDOWS`); both
  exceed `ROW_LEN`, so the longer rows do not reflow the shelf layout.
  Cabinet blocks (revised 2026-12-06, user: cut at level boundaries): 12 on the right
  wall (40 rows: per level 4+3, top level 4+1), 6 on the back (24 rows) = 18
  blocks of up to 4 rows, each on one shelf level. The two remaining bays are **declared decor bays**
  in the layout config (id, wall, position, contents = decorative tapes), not
  unassigned slots; T-LAYOUT asserts 66 = 64 playable + 2 declared.
- Groups: each group hosts two rows in two different bays. Groups 0-23 take
  one right-wall and one back-wall window; groups 24-31 take two right-wall
  windows (`tape_manager.gd:110-116`). A group's two rows are never the same
  bay and never adjacent.
- Surfaces: desk top (centre `-1.7, 0, -1.5`, top 0.82, half-extent
  `1.35 x 0.6`; `interaction.gd:12-14`), two side tables, three floor
  patches; each declares a `Box3` and a `kind`. Scatter zones reference
  surfaces by id.
- Stacks: generated by `worldgen` as `{ surfaceId, layers: [[tapeIds]] }`,
  heights 1-8; each tape's `supportId` is the tape below it; per-layer yaw
  jitter <= 6 degrees and centre offset <= 8 mm so the chain stays stable.
- Repair bench: mat centre `2.75, 0.885, 1.75`, half-extent `0.18 x 0.14`
  (`interaction.gd:16-17`); repair camera at `2.86, 1.55, 1.78` looking at
  `2.86, 0.87, 1.75` (`repair_bench.gd:16-17`).
- Stations: Home, Desk, Shelves, Bench — position + look-at + FOV per preset
  (default gameplay FOV 60). The six **diagnostic cameras are the six
  approved shots**, used verbatim (`room.gd:1204-1212`):

  | Preset | Position | Look at | FOV |
  | --- | --- | --- | --- |
  | `01_room` | -0.10, 1.56, 0.60 | -0.95, 1.05, -2.9 | 62 |
  | `02_pile` | -0.75, 1.35, -0.55 | -1.8, 0.92, -1.5 | 58 |
  | `03_bench` | 1.55, 1.45, 0.55 | 2.6, 0.95, 1.6 | 62 |
  | `04_shelf` | 1.7, 1.6, 0.35 | 3.5, 1.45, -1.0 | 70 |
  | `05_macro` | -1.15, 1.12, -0.85 | -1.6, 0.9, -1.3 | 46 |
  | `06_backright` | 0.9, 1.45, 1.1 | 2.75, 1.1, -3.2 | 68 |

- Legibility budgets (checked at T1.2/T1.3): tape >= 80 px wide **at the
  0.9 m reading distance**; symbol >= 14 px at `04_shelf`; symbol >= 9 px at
  `01_room`. The 80 px budget is a reading-distance budget, not a
  camera-distance one (user, 2026-12-05): the room and shelf cameras stay
  where they are and keep their wide framing, and the assertion is made on a
  real camera placed 0.9 m from the tape face, not derived from a projection.
  Measured at the shipped rig: 101 px at 1280x800, 135 px at 1920x1080, so
  the asserted floor is 55 px - the measured value with room to spare for a
  different tape in the row, not the measured value itself.

### 8.1 Feel constants (carried from the approved build, asserted by T-FEEL)

| Behaviour | Value | Source |
| --- | --- | --- |
| Hover juice | lift +0.015 m, scale 1.05, 0.08 s quad | `interaction.gd:171-186` |
| Magnetic settle | 0.12 s back-out, then +0.006 m over 0.05 s, then 0 over 0.07 s | `interaction.gd:342-347` |
| Snap gate | nearest slot within 0.12 m, row-height gate 0.30 m | `tape_manager.gd:166-170` |
| Desk yaw snap | 15 degrees (`PI/12`) | `interaction.gd:286` |
| Row ripple | 0.045 s stagger per tape, +0.022 m lift, 0.09 s up / 0.12 s down | `tape_manager.gd:242-245` |
| Camera glide | 0.7 s eased | `interaction.gd:381` |
| Player | eye 1.62 m, walk 2.6 m/s, accel 12, look 0.0022 rad/px, pitch +-1.2 rad | `player.gd:4-8,40` |
| Repair thresholds | wind 3.0 rad, peel 0.35 m, 3 marker strokes | `repair_bench.gd:19-21` |

Sprint (4.2 m/s, `player.gd:5-6`) is deliberately not carried; FR-12 keeps
walking only unless the user asks for it.

## 9. Port scope from 2D (what is copied, adapted, or dropped)

| Source | Disposition |
| --- | --- |
| `config.ts` gameplay constants (groups, rows, symbols, thresholds, defect rate, tray, power timers, feel timings 90/110/140 ms) | copied into `constants.ts` |
| `config.ts` board geometry (WORLD_W/H, UNIT_*, `unitPos`, `rowRect`, `slotPos`, TRAY rect, CENTER, BENCH, RETURN_SPOT, TABLE_LIGHT) | dropped; replaced by `layout.ts` |
| `rng.ts` | copied verbatim |
| `worldgen.ts` (2D pile/cluster/stray placement) | adapted: same counts/defects/seed semantics, new 3D scatter + stacks |
| `model.ts` (states, rows, milestones) | adapted to 512 rule + 4 milestone kinds; progress counts correct filings only and every defect blocks filing (user's OQ-3 answer, Godot rule) |
| `skills.ts` | copied, thresholds unchanged |
| `save.ts` | adapted: new key, 3D pose fields, structural validation, no 2D migration |
| `validation.ts` (center density, not-inside-unit) | dropped (2D-only); 3D equivalents in SP suites |
| `audio.ts` envelopes | copied as constants; rendered with Web Audio |
| `RepairScene.ts` gestures | behaviour ported; numbers extracted from that file and asserted in `repairModel` unit tests |
| 2D unit tests (`rng`, `worldgen`, `save`) | copied and adapted where the 512 rule changes expectations |
| Approved feel constants (`interaction.gd`, `player.gd`, `repair_bench.gd`, `tape_manager.gd`) | copied as named constants, table in section 8.1 |
| 2D `debug.ts` API vocabulary (`window.__tidy`) | kept in the typed `__TIDY_DEBUG__` surface (section 6) |

No 2D save import. A 2D save is detected by its key and ignored.

## 10. Branch, refs, and fetch commands

Reference branches are not present in a single-branch clone. Every cold agent
runs, once, from the repo root:

```bash
git fetch origin tidy-tapes:refs/remotes/origin/tidy-tapes
git fetch origin 3d-first-pass:refs/remotes/origin/3d-first-pass
git show origin/3d-first-pass:godot/fp/style.gd   # etc.
```

Branch discipline: work only on `threejs-experiment`; never push to `main`,
`tidy-tapes`, `3d-first-pass` or `godot-port`; the Godot branch stays at
2f440dc. `godot/` in the working tree is untracked/ignored.

## 11. Performance budgets and reference hardware

- Reference hardware: the user's own laptop (recorded at gate G2), plus a
  mid-range integrated GPU class (Intel Iris Xe or AMD Radeon 660M) as the
  design target.
- CI gate (software renderer): draw calls <= 400, triangles <= 900k,
  instanced tape draw calls <= 5, no shader/console errors, boot < 5 s.
- FPS gate: frame-time p95 over 60 s at 1920x1080 DPR 1, full board, idle and
  dragging, run by the user on his hardware at gates G2 and G4, recorded in
  `docs/perf/` with hardware, browser build, and numbers.
- Rationale: a software-renderer FPS number can neither pass nor fail the gate;
  pretending otherwise is the unfalsifiable-gate defect (T-M1).

## 12. Milestones

- **M1 Look** (T1.1-T1.9): skeleton, layout, materials+ink, lighting,
  cassettes, debug surface, room, population, gates G1/G2. User approves
  renders before M2.
- **M2 Sorting** (T2.1-T2.6): model, hover, drag/snap, spine-pull, tray,
  row completion + sounds.
- **M3 Repair** (T3.1-T3.6): defect rules, bench camera/tools, three minigames,
  return flight, defect visuals.
- **M4 Skills & Save** (T4.1-T4.6): skills, powers, marquee, save/load,
  first-run polish, perf pass and gate G4.

## 13. Alternatives Considered

**A. Continue in Godot and export to web.** Rejected: Godot web export of this
scene was not the user's ask, the prototype's structure (1223-line scene
script) is what this experiment replaces, and iteration in the browser is the
point.

**B. WebGPU renderer.** Rejected on risk appetite, not on capability claims:
WebGPU support across the target browser set is not yet sufficient to bet the
experiment on, and the approved look needs no WebGPU feature. Revisit after M1
if the ink pass becomes the bottleneck.

**C. Rapier/Cannon physics for piles.** Rejected: non-deterministic contacts
would fight the snap rules, seeded replay, and the support-graph tests; a
declared seeded stack graph gives the approved look with testable geometry.

**D. Per-colour InstancedMesh pools (the original draft).** Rejected: colour is
an instance attribute, so per-colour pools multiply draw calls and forbid the
shared label pool; replaced by shell+label pools with a label atlas (§5).

**E. Inverted-hull-only outlines (the original draft).** Rejected: the approved
build uses a screen-space ink pass and calls hulls a backstop; hull-only on
thin 8.9 mm spines gaps and doubles cassette draw calls.

## 14. Reference Sources

- `docs/references/look-godot-fp.md` — approved look constants with file:line.
- `docs/references/godot-look/*.png` — 8 approved renders.
- `docs/references/style-ref-3rd-01-sorting-room-241of800.jpg`,
  `style-ref-3rd-02-table-45of800.jpg` — set 1, the third-person style
  references (3 Dec 6:03 AM).
- `docs/references/look-target-1st-01-hands-table-241of800.png`,
  `look-target-1st-02-workshop-wide-241of800.png`,
  `look-target-1st-03-cabinet-red-tape-241of800.png` — set 2, the first-person
  look target (generated 3 Dec 6:36-6:37 AM, named as the target at 6:40 AM).
- `docs/references/README-tidy-tapes-2d.md`, `config-2d.ts` — rules snapshots.
- `docs/references/window_sunset.jpg`, concept images.
- `origin/3d-first-pass:godot/fp/{style.gd,room.gd,game_data.gd,cassette.gd,
  interaction.gd,repair_bench.gd,tape_manager.gd,gameplay.gd,sh/*.gdshader}`
- `origin/tidy-tapes:src/game/{config.ts,rng.ts,worldgen.ts,model.ts,
  skills.ts,save.ts,audio.ts,RepairScene.ts}`
- `origin/3d-first-pass:CREDITS.md` — asset licences (props CC-BY; cassette
  generated in-project).

## 15. File inventory (single source of truth for files)

See §3 for the tree. Every file is created by exactly one task in `tasks.md`;
shared files name their exported functions in the task. Test files live at
exact paths under `threejs/tests/{unit,e2e,visual}/`.

`docs/` additions: `look-godot-fp.md`, `godot-inspection.md` and the five
reference images (all created in Phase 1); `art-direction-godot.md` removed
(superseded); `CREDITS.md` for the Three.js build created by T1.0;
`docs/perf/` created by T4.6.

## 16. Risks accepted at planning

- OQ-1/OQ-2 stay open into Phase 2 as single constants; default values stated.
- The 66-bay layout is inherited from the approved build; if the user wants a
  different cabinet count (OQ-2), the layout config changes in one file.
- Software-renderer FPS numbers are recorded but never gate; the gate is the
  user's hardware run.
- The approved build's Shift sprint is not carried; walking only, per FR-12.
