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
      model.ts         state machine: tape states, rows, milestones, completion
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

Primary: one full-screen pass that samples a depth texture and a normal
buffer, draws `#2b1a12` edges at a constant screen width (1.5 px at 1080p),
excludes tape instances via an object-id/stencil mask so tapes stay
outline-free. Backstop: inverted hull (`HULL_SCALE 0.12`) only for silhouettes
the pass misses on thin geometry. MSAA stays on for the scene target; no FXAA
(does not work on the Compatibility renderer in the approved build, and adds
shimmer here).

### 4.3 Lighting and shadows

Warm key (sunset, low angle through the window), cool fill, low ambient, warm
grade. Values re-derived for Three.js and locked at gate G1 (they cannot be
ported numerically from Godot). Shadows: one 2048 shadow map, tight ortho
frustum on the room, tapes cast (instanced casters), plus baked contact AO
under stacks and shelf interiors. Budget reviewed at T1.4 and T4.6.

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
    shelved: number; total: number; tray: number[]; trayFull: boolean;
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
  setCamera(preset: 'fpv' | 'ortho-top' | 'ortho-side' | 'desk-closeup' |
                    'shelf-closeup' | 'repair-closeup'): void;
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
| drag (any) | release elsewhere | glide back to prior pose |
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

- Room 4.0 x 3.5 x 3.2 m (approved `room.gd:19-21`).
- `BOARD_TO_METERS = 0.001` (1 unit = 1 mm).
- Tape: `TAPE_W`/`TAPE_D` per OQ-1 (0.092 x 0.060 default; 0.104 x 0.072
  alternative), `TAPE_H = 0.0089` (approved thickness).
- Rows: 8 slots, `SLOT_PITCH = 0.0135` (approved), `ROW_LEN = 0.108`; pitch
  exceeds thickness by 4.6 mm so seated spines never intersect.
- Bays: right wall 6 levels x 7 windows = 42; back wall 6 levels x 4 = 24;
  66 bays, 64 rows, 2 decor bays. Cabinet blocks: 10 on the right wall
  (40 rows), 6 on the back (24 rows) = 16 blocks of 4 rows.
- Groups: row `g` and row `g+32` are on different walls, so a group's two rows
  are never adjacent.
- Surfaces: desk top, two side tables, three floor patches; each declares a
  `Box3` and a `kind`. Scatter zones reference surfaces by id.
- Stacks: generated by `worldgen` as `{ surfaceId, layers: [[tapeIds]] }`,
  heights 1-8; each tape's `supportId` is the tape below it; per-layer yaw
  jitter <= 6 degrees and centre offset <= 8 mm so the chain stays stable.
- Stations: Home, Desk, Shelves, Bench — position + look-at + FOV per preset
  (approved renders used 46-70; default gameplay 60). Diagnostic cameras:
  `fpv`, `ortho-top`, `ortho-side`, `desk-closeup`, `shelf-closeup`,
  `repair-closeup`.
- Legibility budgets (checked at T1.2/T1.3): tape >= 80 px wide at
  `desk-closeup`; symbol >= 14 px at `shelf-closeup`; symbol >= 9 px at `fpv`.

## 9. Port scope from 2D (what is copied, adapted, or dropped)

| Source | Disposition |
| --- | --- |
| `config.ts` gameplay constants (groups, rows, symbols, thresholds, defect rate, tray, power timers, feel timings 90/110/140 ms) | copied into `constants.ts` |
| `config.ts` board geometry (WORLD_W/H, UNIT_*, `unitPos`, `rowRect`, `slotPos`, TRAY rect, CENTER, BENCH, RETURN_SPOT, TABLE_LIGHT) | dropped; replaced by `layout.ts` |
| `rng.ts` | copied verbatim |
| `worldgen.ts` (2D pile/cluster/stray placement) | adapted: same counts/defects/seed semantics, new 3D scatter + stacks |
| `model.ts` (states, rows, milestones) | adapted to 512 rule + 4 milestone kinds |
| `skills.ts` | copied, thresholds unchanged |
| `save.ts` | adapted: new key, 3D pose fields, structural validation, no 2D migration |
| `validation.ts` (center density, not-inside-unit) | dropped (2D-only); 3D equivalents in SP suites |
| `audio.ts` envelopes | copied as constants; rendered with Web Audio |
| `RepairScene.ts` gestures | behaviour ported; numbers extracted from that file and asserted in `repairModel` unit tests |
| 2D unit tests (`rng`, `worldgen`, `save`) | copied and adapted where the 512 rule changes expectations |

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

`docs/` additions: `look-godot-fp.md` (created in Phase 1);
`art-direction-godot.md` removed (superseded); `CREDITS.md` for the Three.js
build created by T1.0; `docs/perf/` created by T4.6.

## 16. Risks accepted at planning

- OQ-1/OQ-2 stay open into Phase 2 as single constants; default values stated.
- The 66-bay layout is inherited from the approved build; if the user wants a
  different cabinet count (OQ-2), the layout config changes in one file.
- Software-renderer FPS numbers are recorded but never gate; the gate is the
  user's hardware run.
