# Implementation Plan: Tidy Tapes — 3D First-Person Three.js Experiment

**Branch**: `threejs-experiment` | **Date**: 2026-12-05 | **Spec**: `specs/001-tidy-tapes-3d/spec.md`

## Summary

Rebuild Tidy Tapes as a first-person 3D browser game in vanilla Three.js
0.186.x: the approved Godot room and Ligne Claire look, the exact 2D
gameplay rules (432-tape board, 32 groups x 2 rows, defects, repair,
skills, tray, save), one shared surface-anchored layout config, instanced
cassette rendering, synthesized Web Audio SFX, and a debug surface
(`window.__TIDY_DEBUG__` + six camera presets) that lets automated tests
prove spatial and gameplay invariants on every checkpoint.

## Technical Context

**Language/Version**: TypeScript 5.x (strict), Vite 7 dev/build
**Primary Dependencies**: `three@0.186.1` (pinned), `@gltf-transform/core`
+ `@gltf-transform/functions` 4.5 (asset pipeline, dev-time only)
**Storage**: localStorage (save file, seed + state reapply)
**Testing**: Vitest (unit/logic), Playwright + headless Chromium WebGL
(spatial invariants via `__TIDY_DEBUG__`, E2E interaction, screenshots)
**Target Platform**: desktop Chrome/Firefox/Safari, WebGL2, 1080p
**Project Type**: client-only web app (no backend)
**Performance Goals**: 60 FPS at 1080p with 432+ tapes; draw calls in the
low hundreds; zero console/WebGL errors
**Constraints**: no deprecated three.js APIs; single clamped-delta loop;
strict disposal; muted palette + `#2C1B15` ink only
**Scale/Scope**: 1 room, ~30 prop types, 432+ interactive tapes, 3 repair
minigames, 6 skills, 1 save slot

## Constitution Check

Against `AGENTS.md` guardrails: single loop + Timer (architecture below),
no deprecated APIs (skills consultation is a required task step),
instancing budget (InstancedMesh per shell color), surface-derived
placement (layout config is the only placement source), disposal (owned
by a central registry). No violations.

## Project Structure

```text
specs/001-tidy-tapes-3d/        # spec.md, plan.md, tasks.md, test-plan.md
docs/references/                # concept images, approved Godot look, rules snapshots
.agents/skills/                 # CloudAI-X (13) + cherry-picked + ponytail
.agents/egm/                    # EGM plugin (skills/resources/agents/docs)
threejs/                        # the game (new root folder; branch-clean)
├── index.html
├── package.json                # three 0.186.1 pinned, vite, vitest, playwright
├── vite.config.ts
├── tsconfig.json
├── src/
│   ├── main.ts                 # boot, renderer, single loop (Timer, clamped delta)
│   ├── game/                   # PURE logic, no three imports (unit-testable)
│   │   ├── constants.ts        # colors, symbols, groups, rows, capacities, skills
│   │   ├── rng.ts              # seeded RNG with forked streams (port of 2D rng.ts)
│   │   ├── worldgen.ts         # board generation + defects (port of 2D worldgen)
│   │   ├── model.ts            # rows, slots, filing rules, milestones, progress
│   │   ├── save.ts             # serialize/restore, tamper rejection
│   │   └── skills.ts           # thresholds, powers, timers
│   ├── three/
│   │   ├── layout.ts           # SINGLE spatial layout config: surfaces + anchors
│   │   ├── room.ts             # room shell, furniture, props from layout
│   │   ├── cassette.ts         # cassette geometry + instancing pools
│   │   ├── materials.ts        # toon materials, outline pass, palette constants
│   │   ├── lighting.ts         # sunset key/fill/ambient rig (locked values)
│   │   ├── cameras.ts          # FPV controller + 6 diagnostic presets
│   │   ├── interaction.ts      # raycast pick, hover, drag, snap, TAB toggle
│   │   ├── hud.ts              # progress, stations, skills panel, tool tray
│   │   ├── repair.ts           # bench mode + 3 minigame controllers
│   │   └── debug.ts            # window.__TIDY_DEBUG__ implementation
│   ├── audio/
│   │   └── sfx.ts              # Web Audio synthesized SFX (tuck, chime, arpeggio,
│   │                           #   ratchet, tool foley, invalid) — no audio files
│   └── assets/                 # imported + processed at build time
│       ├── cassette.glb        # from 3d-first-pass (CC0), gltf-transform optimized
│       ├── tex/                # cassette faces, symbols, posters (from 3d-first-pass)
│       └── window_sunset.jpg   # from 3d-first-pass
└── tests/
    ├── unit/                   # Vitest: math parity, worldgen, model, save, skills
    ├── spatial/                # Playwright: Box3 invariants via __TIDY_DEBUG__
    ├── e2e/                    # Playwright: boot, drag, snap, repair, skills, save
    └── visual/                 # Playwright: diagnostic screenshots + diff protocol
```

**Structure Decision**: `src/game/` is pure logic with zero three.js
imports (mirrors the 2D model/view split that made the 2D game testable);
`src/three/` is the only place that knows about rendering. All placement
flows through `src/three/layout.ts`.

## Architecture

```text
                 ┌────────────────────────────────────────┐
                 │ main.ts: one loop (Timer, clamp ≤50ms) │
                 └───────┬───────────────────┬────────────┘
                         │ update            │ render
        ┌────────────────▼─┐             ┌───▼─────────────┐
        │ game/ (pure)     │             │ three/          │
        │ model, worldgen, │  events     │ room, cassette, │
        │ skills, save     ◄─────────────┤ interaction,    │
        └──────────────────┘             │ repair, hud     │
                                         └───────┬─────────┘
                                                 │ reads
                                         ┌───────▼─────────┐
                                         │ layout.ts        │
                                         │ surfaces+anchors │
                                         └─────────────────┘
```

### Rendering pipeline (Ligne Claire)

- `WebGLRenderer` (WebGL2), `outputColorSpace = SRGBColorSpace`,
  `ACESFilmicToneMapping` with exposure calibrated so the muted palette
  stays flat; antialias on. Follow `.agents/skills/threejs-fundamentals`
  and `threejs-materials` for r186-correct setup.
- Toon look: `MeshToonMaterial` with a small stepped gradient map per
  surface family (follow `threejs-materials`); palette constants are the
  ONLY color source (ported from Godot `style.gd`, already in
  `docs/references/art-direction-godot.md`): ink `#2C1B15`, shells
  `#b25449 #c08374 #e0a93f #c08a3e #8fa173 #4f8a86 #5b7fa6 #6f7f96`
  mapped onto the 8 game colors, cream label `#f3e6c4` family.
- Ink outlines: inverted-hull outline pass with constant screen width
  (scale by depth), color `#2C1B15`; applied per mesh group, never as a
  global override (lesson 4). Evaluate the postprocessing alternative in
  `.agents/skills/threejs-postprocessing` only if hulls artifact on thin
  geometry; decision recorded in tasks.md M1.
- Cassette face: the printed label (cream sticker, dual reels,
  `#2C1B15` symbol) is its own textured surface; shell color rides
  `instanceColor` on shell geometry only (lesson 4).
- Instancing: one `InstancedMesh` per shell color for loose tapes and one
  for shelved spines; defect add-ons (ribbon, sticker peel) are small
  instanced sets per type. Target: whole board <= ~40 cassette draw calls.
- Lighting rig (locked values from the approved Godot build): warm key
  `#ffe9cc`-family from the window direction, cool neutral fill, low
  ambient, ACES; sunset visible through the window using
  `window_sunset.jpg`. Exact intensities are set in M1 and locked on
  approval (lesson 5).

### Spatial layout config (`src/three/layout.ts`)

The only placement source. Declares:

- **Surfaces**: floor, desk top, each shelf level, bench mat, wall planes
  (point + normal), window sill. Each surface is data: id, Box3 or plane,
  allowed contents (playable row / decorative / prop).
- **Placements**: every prop, shelf unit, row, and decorative tape names
  its support surface; world position = `surface.anchor + local offset`.
  Vertical contact derives from `Box3.max.y` of the support plus half the
  object's height — never a typed Y.
- **Playable rows**: 16 units x 4 rows, each row 8 slots; slot pitch
  derived from the cassette footprint constant (OQ-1: default 92 x 60
  board units, scaled to meters by one `BOARD_TO_METERS` constant);
  decorative tapes are forbidden on surfaces flagged playable.
- `__TIDY_DEBUG__` re-derives every object's Box3 and its support surface
  id from this config, which is what the spatial test suite audits.

### Room and assets

- Room geometry ports the approved Godot room proportions (read-only
  reference: `origin/3d-first-pass:godot/fp/room.gd`) into layout-config
  numbers — desk, shelf wall, bench, window, lamp, plant, posters, clock.
- `cassette.glb` (CC0, from `3d-first-pass:godot/fp/assets/cassette.glb`)
  is optimized once with gltf-transform (dedup, prune, resize) at build
  time; textures from `3d-first-pass:godot/fp/tex/` (cassette faces with
  the 4 symbols, side art, posters). Asset steps follow
  `.agents/skills/threejs-asset-pipeline` and `threejs-loaders`.
- Procedural SFX designs port from `origin/tidy-tapes:src/game/audio.ts`
  and the Godot `gen` scripts (same envelopes: tuck = soft descending
  shff + plastic tuk at seat; chime; arpeggio; ratchet). Implement with
  the Web Audio patterns in `.agents/skills/threejs-audio`.

### Interaction controller

- Raycast picking against a lightweight hitbox per tape (box proxy, not
  full mesh), hover nudge (display-only tilt ~1° + 1-2 px, guarded per the
  2D nudge rules), drag with grab-point fidelity, tilt-toward-motion,
  magnetic snap with the 2D timing feel (align 90 ms / turn 110 ms /
  slide 140 ms), spine-pull unfile, TAB free-cursor/crosshair toggle,
  Esc cancel, double-click tray load, right-drag marquee (post-unlock).
  Pointer Events throughout; camera stations + zoom from the HUD.

### Repair workshop

Bench mode (station camera + dimmed 3-slot tool tray: pencil, tweezers,
marker). Minigames are pure state machines in `src/game/` with gesture
translators in `src/three/repair.ts`: rewind (seat pencil, circular wind
with the 2D acceptance rules — ovals/triangles count, scrubbing does
not, release pauses), sticker (peel, wipe, place, press), marker (rub
coverage). Repaired tape flies to the marked return spot (~0.7 s eased).

### Save/load

`src/game/save.ts`: versioned JSON in localStorage (seed + per-tape
state + tray + skills + permanent milestone records + settings), tamper
rejection, same reapply strategy as the 2D save (seed regen + state
overlay). Roundtrip and no-re-grant tests are mandatory.

### Debug surface

`window.__TIDY_DEBUG__` returns: world-space Box3 for every placed object
with its support surface id, group/shelf counts and occupancy, draw
calls, FPS (rolling), current seed, and methods to jump the camera to the
six presets and to drive tapes programmatically for tests. Screenshots
for the Reviewer always come from these presets.

## Alternatives Considered

### Alternative A: React Three Fiber

- **Pros**: declarative scene graph, drei helpers.
- **Cons**: adds a React runtime for a single-canvas game; the 2D game
  and the team's Godot work are both imperative; R3F skill is present as
  reference only.
- **Reason for Rejection**: rejected in planning: extra abstraction with
  no payoff at this scope; vanilla three keeps the model/view split
  identical to the proven 2D architecture.

### Alternative B: WebGPURenderer + TSL

- **Pros**: current three.js direction, node materials.
- **Cons**: browser support still uneven for the target (any modern
  desktop browser); skills note WebGL2 is the safe target for r186
  releases when compatibility matters.
- **Reason for Rejection**: rejected in planning: WebGL2 covers the
  target platforms today; the toon/outline pipeline needs nothing WebGPU
  exclusives offer.

### Alternative C: physics engine (cannon/rapier) for placement

- **Pros**: free contact solving.
- **Cons**: a full physics engine to place static boxes; non-deterministic
  contacts would fight the snap rules and the Box3 tests.
- **Reason for Rejection**: rejected in planning: placement is
  data-driven from the layout config; the 2D game shipped with no physics
  engine and exact rules.

## Non-Functional Requirements

- Performance: 60 FPS / low-hundreds draw calls / zero per-frame allocs;
  measured via `__TIDY_DEBUG__` in E2E.
- Privacy/security: none beyond localStorage; no network calls at
  runtime; no secrets in the repo.
- Rollout: branch-only experiment; each checkpoint push is reversible by
  reverting the commit on `threejs-experiment`.

### Additional Resources

- `docs/references/*` (concept, approved look, rules, constants)
- Read-only git references: `origin/tidy-tapes:src/game/*` (rules code),
  `origin/3d-first-pass:godot/fp/room.gd` (approved room),
  `origin/3d-first-pass:godot/fp/style.gd` (palette), `interaction.gd`
  (camera stations), `repair_bench.gd` (bench flow).

## Detailed Implementation Plan

Files are listed in milestone order; `tasks.md` owns sequencing and
checkpoints. (Create = new file.)

#### 1. `threejs/package.json`, `vite.config.ts`, `tsconfig.json`, `index.html` (Create)

- **Type**: build configuration. **Why**: pin `three@0.186.1`, vitest,
  playwright; strict TS; single-page mount.

#### 2. `threejs/src/game/constants.ts` (Create)

- **Type**: pure data. **Changes**: port `docs/references/config-2d.ts`
  constants (colors with css+ink, symbols, groups, rows, capacities,
  skills thresholds, timers, tray) and add `TAPE_W/TAPE_D` (OQ-1
  default 92x60 board units) + `BOARD_TO_METERS`.

#### 3. `threejs/src/game/rng.ts`, `worldgen.ts` (Create)

- **Type**: pure logic. **Changes**: seeded RNG with forked streams;
  board generation (counts, scatter, clusters, obstacles) and defect
  assignment ported from the 2D `worldgen.ts`.

#### 4. `threejs/src/game/model.ts` (Create)

- **Type**: pure logic. **Changes**: rows/slots truth, file/unfile/misfile
  rules, milestone grants (permanent), progress, completion check,
  defectBlocksFiling.

#### 5. `threejs/src/game/save.ts`, `skills.ts` (Create)

- **Type**: pure logic. **Changes**: versioned save with tamper
  rejection and permanent achievements; six skills with thresholds and
  power timers per the 2D rules.

#### 6. `threejs/src/three/materials.ts`, `lighting.ts` (Create)

- **Type**: rendering. **Changes**: toon gradient-map materials, ink
  outline pass (`#2C1B15`, constant screen width), palette constants;
  sunset key/fill/ambient rig with ACES calibration.

#### 7. `threejs/src/three/layout.ts` (Create)

- **Type**: spatial config. **Changes**: surface declarations, playable
  vs decorative flags, anchor math, derived slot geometry; ports the
  approved room proportions.

#### 8. `threejs/src/three/room.ts`, `cassette.ts` (Create)

- **Type**: rendering. **Changes**: room shell + props from layout;
  cassette InstancedMesh pools (per color loose, spines, defect add-ons),
  printed-face texture handling per lesson 4.

#### 9. `threejs/src/three/cameras.ts`, `interaction.ts`, `hud.ts` (Create)

- **Type**: control/rendering. **Changes**: FPV + 6 presets, raycast
  interaction per the feel constants, HUD (progress, stations, skills
  panel, tool tray, sound toggle).

#### 10. `threejs/src/three/repair.ts`, `src/audio/sfx.ts` (Create)

- **Type**: control/audio. **Changes**: bench mode + 3 minigames;
  synthesized SFX set.

#### 11. `threejs/src/three/debug.ts`, `main.ts` (Create)

- **Type**: harness. **Changes**: `__TIDY_DEBUG__`; boot + single loop.

#### 12. `threejs/tests/unit/*`, `spatial/*`, `e2e/*`, `visual/*` (Create)

- **Type**: tests. **Changes**: the suites defined in `test-plan.md`
  (math parity sweep, spatial Box3 invariants, E2E interactions,
  diagnostic screenshot protocol).

### Verification Plan

- **Build**: `npm run build` (tsc --noEmit + vite build) clean.
- **Unit**: `npx vitest run` — 100% pass incl. the 200-seed sweep.
- **Spatial**: Playwright suite over `__TIDY_DEBUG__` — 100% pass.
- **E2E**: Playwright suite — 100% pass, zero console/WebGL errors.
- **Visual**: six diagnostic screenshots per checkpoint, Reviewer
  checklist against `docs/references/` anchors + previous checkpoint.
- **Performance**: measured FPS/draw calls from `__TIDY_DEBUG__` in E2E.

<!-- Provenance: drafted with EGM egm-draft structure on SpecKit template. -->
