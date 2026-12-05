# AGENTS.md — Tidy Tapes 3D First-Person (threejs-experiment)

Every agent working on this branch reads this file and `LESSONS_LEARNED.md`
before acting. This file is the law for the branch. If a task and this file
disagree, stop and ask the orchestrator.

## Scope and git rules

- Branch: `threejs-experiment` only. Never commit to, merge into, or push
  `main`, `3d-first-pass`, or any other branch.
- `3d-first-pass` and `tidy-tapes` are read-only references
  (`git show` / `git ls-tree` only).
- The `godot/` directory, if present in your working tree, is an untracked
  leftover from another branch. Never add it. It is listed in `.gitignore`.
- Push a checkpoint to `origin threejs-experiment` at every verified
  increment (Tester + Reviewer pass), not only at milestone ends.

## What we are building

A complete, polished 3D first-person version of Tidy Tapes in Three.js:
cozy, no-pressure ASMR cassette organizing and repair, Ligne Claire style:
flat toon-shaded muted warm colors, golden late-afternoon window light, ink
outlines `#2b1a12` drawn by one screen-space pass (hulls only as a thin
backstop), printed symbols `#2C1B15` on cream labels, ACES tone mapping at
exposure 0.80. Two inks, not one — see `docs/references/look-godot-fp.md`.

- **Rules source of truth:** `docs/references/README-tidy-tapes-2d.md`
  (snapshot of the completed 2D game's README from `origin/tidy-tapes`;
  `main`'s own README is a different game, Cozy Corner — do not use it).
- **Gameplay constants source:** `docs/references/config-2d.ts`.
- **Approved look reference (authoritative):**
  `docs/references/look-godot-fp.md` (constants with file:line from the
  Godot first-person build that rendered the approved images) plus the
  renders in `docs/references/godot-look/`. The old orthographic
  art-direction doc is superseded and has been removed; do not cite it as
  the approved look.
- **Reference branches** (not in a single-branch clone; fetch once):
  `git fetch origin tidy-tapes:refs/remotes/origin/tidy-tapes` and
  `git fetch origin 3d-first-pass:refs/remotes/origin/3d-first-pass`.
  Godot look truth: `origin/3d-first-pass:godot/fp/{style.gd,room.gd,
  game_data.gd,cassette.gd}`. Rules truth:
  `origin/tidy-tapes:src/game/*`.
- **Spec kit:** `specs/001-tidy-tapes-3d/` (`spec.md`, `plan.md`,
  `tasks.md`, `test-plan.md`). SpecKit templates live in `.specify/templates/`.

## Reference images (exact paths — consult on every visual decision)

| File | What it anchors |
| --- | --- |
| `docs/references/cassette-and-rack-reference.png` | Cassette + rack look (concept art used for the 2D/Godot builds) |
| `docs/references/workbench-reference.png` | Repair workbench look |
| `docs/references/window_sunset.jpg` | Golden sunset window light, the mood anchor |
| `docs/references/godot-look/01_room.png` | Approved 3D room overview |
| `docs/references/godot-look/02_pile.png` | Approved desk pile |
| `docs/references/godot-look/03_bench.png` | Approved repair bench station |
| `docs/references/godot-look/04_shelf.png` | Approved shelf station |
| `docs/references/godot-look/05_macro.png` | Approved cassette macro (label, reels, symbol) |
| `docs/references/godot-look/rep_bench.png` | Approved repair-mode view with tool tray |
| `docs/references/godot-look/rep_defects.png` | Approved defect visuals (one per type) |
| `docs/references/godot-look/rep_repaired.png` | Approved repaired-tape close-up |

## Tech pins

- `three` **0.186.x** (exact: `0.186.1`). Vanilla Three.js + Vite +
  TypeScript. No React Three Fiber (the CloudAI-X R3F skill is reference
  only).
- Vitest for unit/logic tests; Playwright (headless Chromium, WebGL) for
  E2E and spatial invariant tests.
- `renderer.outputColorSpace = SRGBColorSpace`; ACES filmic tone mapping,
  calibrated so muted Ligne Claire colors stay flat (see
  `.agents/skills/threejs-fundamentals` and `threejs-materials`).

## Hard guardrails (violations fail review)

1. **One animation loop, clamped delta.** Use `Timer` (never `Clock`),
   clamp delta (e.g. max 50 ms), single `renderer.setAnimationLoop`.
2. **No deprecated APIs.** Never use `Clock`, `outputEncoding`,
   `physicallyCorrectLights`, legacy `three/examples/jsm/` import paths, or
   any API the CloudAI-X skills flag as removed in r186. When unsure, read
   the relevant skill's Common Mistakes section first.
3. **Strict GPU disposal.** Every geometry, material, texture, render
   target and instanced buffer is disposed when its owner unmounts or is
   rebuilt. No per-frame allocations in the loop.
4. **Instancing budget.** Cassettes render through one shell pool (one
   `InstancedMesh` with `instanceColor`) plus one label pool with an atlas
   index attribute, plus small defect pools — 5 tape draw calls total
   (plan.md §5). Scene gate: draw calls <= 400, triangles <= 900k with the
   full 512-tape board; 60 FPS at 1080p on the named reference hardware,
   verified by the user's hardware run (test-plan.md §7).
5. **Surface-derived placement only.** All positions come from the single
   shared layout config (`src/three/layout.ts`) using surface anchors
   (`Box3.max.y` for tops, wall plane point+normal for mounts). Hand-typed
   world coordinates for placed objects are a review FAIL.
6. **Ink and palette.** Outlines: `#2b1a12`, constant screen width, drawn
   by ONE screen-space depth/normal pass; inverted hulls (`HULL_SCALE
   0.12`) are a backstop only; tapes carry no outline. Printed symbols:
   `#2C1B15` on cream `#f6ecd8`, minimum 7:1 contrast measured on rendered
   pixels. Shells: the eight `GAME_COLORS` hexes in
   `docs/references/look-godot-fp.md` only. Tone mapping: ACES, exposure
   0.80. Never substitute a value from memory or from a prose document;
   read `look-godot-fp.md` or the source file.
7. **Locked after approval.** Lighting rig, tone mapping and the approved
   look are locked once the user approves a checkpoint render. Only the
   task scope the user explicitly unlocks may change them.
8. **Measure, never claim.** No visual claim without rendered-pixel
   evidence (screenshot + sampled pixel values). No perf claim without
   measured FPS/draw calls. No test claim without the run output.
9. **`window.__TIDY_DEBUG__`** is the typed surface in `plan.md` §6: state
   flags, events, `boxes()`/`tapeBox()`/`stackChains()` read from RENDERED
   meshes (per-instance matrices), never re-derived from layout config;
   programmatic tape control; `waitFor` predicates; diagnostic camera
   presets (`fpv`, `ortho-top`, `ortho-side`, `desk-closeup`,
   `shelf-closeup`, `repair-closeup`).
10. **LESSONS_LEARNED.md is append-only during a milestone.** Every new
    bug gets: symptom, root cause, prevention rule. Read it before every
    coding or review pass.

## Installed skills (read before the matching work)

`.agents/skills/` (licenses in `.agents/_licenses/`):

- **CloudAI-X/threejs-skills** (13, verified for three@0.186):
  `threejs-fundamentals`, `threejs-geometry`, `threejs-materials`,
  `threejs-lighting`, `threejs-textures`, `threejs-animation`,
  `threejs-shaders`, `threejs-loaders`, `threejs-asset-pipeline`,
  `threejs-interaction`, `threejs-performance`, `threejs-postprocessing`,
  `threejs-react-three-fiber` (reference only).
- **cesartevisual/threejs-skills** (cherry-picked, non-overlapping):
  `threejs-testing` (unit/E2E visual QA), `threejs-debugging`,
  `threejs-audio` (Web Audio / spatial audio).
- **DietrichGebert/ponytail**: `ponytail` (every implementation pass must
  follow `ponytail/SKILL.md`: smallest complete change, no unasked
  abstractions), `ponytail-review`, `ponytail-audit`.
- **EGM (Elephant-Goldfish Model)** in plugin layout at `.agents/egm/`
  (`skills/`, `resources/`, `agents/`, `docs/`): `egm-draft` for design
  drafting, `egm-review` / `egm-review-loop` for fresh-eyes review. The
  orchestrator runs Goldfish reviewers as separate fresh agents; a
  same-context review is not a Goldfish review.

## MCP connectors

None active. `https://threejsresources.com/api/mcp` was reachable (HTTP 200)
during Phase 1, but this runtime has no MCP client mechanism, so live API
verification uses the pinned local CloudAI-X skill pack instead. If an MCP
client becomes available, register that endpoint for r186 API checks.

## Gates (user approval; never self-approved)

- **G1** after T1.3: probe renders for ink and lighting sent to the user.
- **G2** after T1.8: the six M1 shots plus the user's hardware FPS run.
  Pointer-lock behaviour is checked manually here (headless E2E runs
  free-cursor mode).
- **G4** after T4.6: final playtest and hardware FPS run.
The Orchestrator sends the material to main and waits; no gate passes on an
agent's own judgement.

## Phase 2 loop (starts only after explicit user approval)

1. **Implementer** (follows `.agents/skills/ponytail/SKILL.md`): reads
   `LESSONS_LEARNED.md`, implements the next `tasks.md` item, exposes
   `__TIDY_DEBUG__` data for it.
2. **Tester**: runs the `test-plan.md` suites for that item. Any failure →
   log root cause in `LESSONS_LEARNED.md`, back to Implementer. Reviewer is
   invoked only at 100% pass of active tests.
3. **Reviewer**: headless-Chromium screenshots across all diagnostic
   angles, side-by-side against the reference images above and the previous
   checkpoint's screenshots. Any visual/spatial flaw → FAIL, log defect +
   object + proof in `LESSONS_LEARNED.md`, back to Implementer.
4. PASS → commit and push the incremental checkpoint. Only the
   Orchestrator edits `tasks.md` (checkboxes, task log) and
   `LESSONS_LEARNED.md`; each task's `Files` list is the write allowlist.
5. Circuit breaker: the same failure 3 times in a row → stop patching,
   re-plan with EGM review, update `plan.md`, resume.
