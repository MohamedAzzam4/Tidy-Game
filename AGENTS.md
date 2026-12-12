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
outlines `#2C1B15` drawn by one screen-space depth-edge pass (inverted hulls in
`#2b1a12` only as a thin backstop; the canvas ink pass runs at line strength
0.0 and only grades), printed symbols `#2C1B15` on cream labels, ACES tone
mapping at exposure 0.80. See `docs/references/look-godot-fp.md`.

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

**Two sets, never interchanged.** Set 1 is third person and is the *style*
reference (palette, room content, HUD language). Set 2 is first person and is
the *look target*: the user named these three images as what he wants on 3 Dec
at 6:40 AM. A first-person shot is diffed against set 2 and against
`godot-look/`; set 1 is never used as a look target.

| File | Set | What it anchors |
| --- | --- | --- |
| `docs/references/style-ref-3rd-01-sorting-room-241of800.jpg` | 1, style | Whole sorting room: stacked table, shelf walls, repair workshop, HUD 241/800 |
| `docs/references/style-ref-3rd-02-table-45of800.jpg` | 1, style | Table covered in cassette stacks, HUD 45/800; the palette was measured off this image |
| `docs/references/look-target-1st-01-hands-table-241of800.png` | 2, **look target** | First-person hands holding a tape over a full table, HUD 241/800 |
| `docs/references/look-target-1st-02-workshop-wide-241of800.png` | 2, **look target** | Wide first-person workshop: stack table, shelf wall, repair bench, tool tray |
| `docs/references/look-target-1st-03-cabinet-red-tape-241of800.png` | 2, **look target** | Cabinet of colour-coded rows, hand slotting a red tape, row tags, HUD 241/800 |
| `docs/references/cassette-and-rack-reference.png` | - | Cassette + rack look (older concept art used for the 2D/Godot builds) |
| `docs/references/workbench-reference.png` | - | Repair workbench look |
| `docs/references/window_sunset.jpg` | - | Golden sunset window light, the mood anchor |
| `docs/references/godot-look/01_room.png` | engine | Approved 3D room overview (camera `01_room`) |
| `docs/references/godot-look/02_pile.png` | engine | Approved desk pile (camera `02_pile`) |
| `docs/references/godot-look/03_bench.png` | engine | Approved repair bench station (camera `03_bench`) |
| `docs/references/godot-look/04_shelf.png` | engine | Approved shelf station (camera `04_shelf`) |
| `docs/references/godot-look/05_macro.png` | engine | Approved cassette macro (camera `05_macro`) |
| `docs/references/godot-look/rep_bench.png` | engine | Approved repair-mode view with tool tray |
| `docs/references/godot-look/rep_defects.png` | engine | Approved defect visuals (one per type) |
| `docs/references/godot-look/rep_repaired.png` | engine | Approved repaired-tape close-up |

## Asset provenance

- **Row tags:** `threejs/public/tags/tag_cX_sY.png` are the approved textures
  from `origin/3d-first-pass:godot/fp/tex/`, copied verbatim by
  `threejs/scripts/fetch-tags.sh` (column = colorId, row = symbolId). The 32
  source cells are never redrawn on this branch; their symbol ink is what the
  atlas carries.
  `threejs/scripts/build-atlas.mjs` composes `public/label-atlas.png` and
  verifies the set is complete; the runtime loads that atlas as printed art,
  uncolour-managed, so the ink texel `#2C1B15` on cream `#f6ecd8` is exactly
  what reaches the screen.
  **Changed 2026-12-05 (option A, the user's pick):** the atlas is no longer
  the approved 288x120 strip. `scripts/compose-atlas.py` recomposes it at
  **160x310 cells, atlas 1280x1240**, from the same 32 approved tags — the
  symbol shapes are lifted and scaled uniformly, not redrawn — and the tag
  plane in `src/three/room.ts` is **0.030 x 0.0581 m**, sitting 0.016 m before
  the row start so it covers zero slots. The approved strip art stays in
  `public/tags/` and in git history.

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
4. **Instancing budget.** Cassettes render through one pool set per format:
   a shell pool (`InstancedMesh` + `instanceColor`), a decal pool (two cards
   per tape from that format's atlas), a flash pool, a hull for the
   translucent format, plus three defect pools — 19 tape draw calls at five
   formats, 6 at one (plan.md §5, revised 2026-12-12). Scene gate: draw calls
   <= 400, triangles <= 900k with the full five-format board; 60 FPS at 1080p
   on the named reference hardware, verified by the user's hardware run
   (test-plan.md §7).
5. **Surface-derived placement only.** All positions come from the single
   shared layout config (`src/three/layout.ts`) using surface anchors
   (`Box3.max.y` for tops, wall plane point+normal for mounts). Hand-typed
   world coordinates for placed objects are a review FAIL.
6. **Ink and palette.** Outlines: `#2C1B15` (linear 0.0252/0.0110/0.0075),
   constant screen width, drawn by ONE screen-space depth-edge pass
   (thickness 1.30, strength 0.74, luminance gate 0.02-0.26); a grade-only
   pass at line strength 0.0; inverted hulls in `#2b1a12` (`HULL_SCALE 0.12`)
   are a backstop only; tapes carry no outline. Printed symbols:
   `#2C1B15` on cream `#f6ecd8`, minimum 7:1 contrast measured on rendered
   pixels. Shells: the eight `GAME_COLORS` hexes in
   `src/three/materials.ts`, revised 2026-12-12 on the user's instruction
   (red `#d94e41`, orange `#ee8636`, yellow `#f4c542`, green `#6ea85c`, teal
   `#4fa39b`, blue `#4c82b8`, purple `#8e67a8`, pink `#df6c98`). The ink does
   not move: `#2C1B15`. Tone mapping: ACES, exposure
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
   presets are the six approved shots (`01_room`, `02_pile`, `03_bench`,
   `04_shelf`, `05_macro`, `06_backright`), transforms in plan.md section 8.
   The API vocabulary follows the 2D game's `window.__tidy`.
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

## Five cassette formats (approved 2026-12-12)

The user's Architectural & Visual Upgrade Specification, Step 1. The five
formats are multipliers on the game's own base unit (`formats.ts`):

| Format | W / H / D (his axes) | Code fields | At the default 150% |
| --- | --- | --- | --- |
| standard | 1.00 / 1.00 / 1.00 | `width`/`depth`/`thickness` | 138 x 90 x 24 mm |
| double_wide | 1.05 / 1.08 / **2.0** | same | 145 x 97 x 47 mm |
| micro | 0.55 / 0.58 / 0.72 | same | 76 x 52 x 17 mm |
| transparent | 1.00 / 1.00 / 1.00 | same | 138 x 90 x 24 mm |
| slipcase | 1.06 / 1.06 / 1.18 | same | 146 x 95 x 28 mm |

- **Never write a bare `D`.** The spec's `D` is thickness; this codebase's
  `TAPE_D` is depth. Reading "2.2 D" as `TAPE_D` builds a 198 mm deep tape.
- **The board is slots-first.** `board.ts` lays out the slots, then creates one
  tape per slot, so tapes == slots is structural. One row per group per format:
  32 rows and 256 slots a cabinet; two cabinets active is today's 512, all five
  is 1280. Symbol order stays 0 star, 1 heart, 2 moon, 3 bolt, because the 32
  shelf tags are numbered by it.
- **Two decals per tape**: a face card with the symbol and the 2-digit number,
  and a spine card with the colour band and the symbol only. A spine is 24 px
  wide at 0.9 m at 150%, and 12 px at 75%, so no number goes on it.
- **Tape outlines:** the four opaque formats carry none (the user's 3 Dec
  decision). The transparent shell carries a permanent back-face hull in
  printed ink (`printedArtMaterial`), because tapes are masked out of the ink
  pass and a glass edge needs geometry. Its shadow comes from the opaque
  internals only, never the translucent shell.
- **The translucent shell must not use `toonMaterial()`**: that material injects
  `gl_FragColor.a = 0.0`, which makes a blended material invisible. Use
  `translucentShellMaterial()`.
- **Thin formats:** the collider is floored at 12 mm and the crowded physics
  step keeps its CCD substeps whenever a format is thinner than that
  (`tape-physics.ts`, `setMinThickness`).
- **Review:** `?factory=1` on the game page. Views `sheet`, `sheetb`, `flat`,
  `macro`; `window.__FACTORY__` carries the silhouette IoU, face statistics and
  atlas pixel counts the suite asserts.
