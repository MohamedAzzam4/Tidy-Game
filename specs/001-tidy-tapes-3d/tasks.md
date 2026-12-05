# Tasks: Tidy Tapes — 3D First-Person Three.js Experiment

**Branch**: `threejs-experiment` | **Spec**: `spec.md` | **Plan**: `plan.md` | **Tests**: `test-plan.md`

## How to run this file (for the three Phase 2 agents)

- **Implementer**: take the first unchecked `[ ]` task whose `Depends`
  are all done. Read `AGENTS.md`, `LESSONS_LEARNED.md`, the listed skill
  files, and this task's `Files`. Follow `.agents/skills/ponytail/SKILL.md`
  (smallest complete change). Check the box when the Tester and Reviewer
  have both passed the task, not before.
- **Tester**: for the task under review, run the `test-plan.md` suites
  named in `Verify`. 100% pass required. On any failure: log root cause in
  `LESSONS_LEARNED.md`, hand back to Implementer.
- **Reviewer**: after Tester passes, launch headless Chromium, capture the
  diagnostic presets named in `Verify`, and audit against
  `docs/references/` anchors + the previous checkpoint's shots (protocol in
  `test-plan.md` §Visual). Any flaw: FAIL, log it, hand back.
- **Orchestrator**: after both pass, commit and push the checkpoint to
  `origin threejs-experiment` with the task id in the message.

Legend: `[ ]` open, `[x]` passed and pushed. Every task's `Verify` names
test-plan suite ids.

---

## Milestone 1 — Visuals, Ligne Claire look-dev, spatial sanity

Goal: the room renders like the approved look, provably clean spatially,
at 60 FPS. No gameplay yet.

- [ ] **T1.1 Project skeleton**
  Files: `threejs/package.json`, `vite.config.ts`, `tsconfig.json`,
  `index.html`, `src/main.ts` (boot only), `src/three/debug.ts` (stub).
  Skills: `threejs-fundamentals`.
  Details: pin `three@0.186.1`; `npm run dev/build/test/e2e` scripts;
  single `setAnimationLoop` with `Timer` and clamped delta (<= 50 ms);
  renderer with `SRGBColorSpace` + ACES; disposal registry.
  Depends: none. Verify: SUITE-BOOT.

- [ ] **T1.2 Layout config with surfaces**
  Files: `src/three/layout.ts`, `tests/unit/layout.test.ts`.
  Details: surface declarations (floor, desk, shelf levels, bench, walls),
  playable/decorative flags, anchor math, `BOARD_TO_METERS`, cassette
  footprint constant (default 92x60, OQ-1). No rendering yet.
  Depends: T1.1. Verify: T-LAYOUT.

- [ ] **T1.3 Materials + ink outline pipeline**
  Files: `src/three/materials.ts`, `tests/visual/materials.spec.ts`.
  Skills: `threejs-materials`, `threejs-shaders`, `threejs-postprocessing`.
  Details: toon gradient-map materials, palette constants from
  `art-direction-godot.md`, inverted-hull ink pass `#2C1B15` constant
  screen width; decide hull vs postprocess outline, record the decision
  in this file. Contrast: symbol ink on cream >= 7:1 measured on pixels.
  Depends: T1.1. Verify: T-INK, SHOT desk-closeup.

- [ ] **T1.4 Sunset lighting rig**
  Files: `src/three/lighting.ts`, `src/assets/window_sunset.jpg` (import).
  Skills: `threejs-lighting`.
  Details: warm key from window, cool neutral fill, low ambient, ACES
  calibration; window shows the sunset image. Values documented in-file
  and locked on approval.
  Depends: T1.3. Verify: T-LIGHT, SHOT fpv.

- [ ] **T1.5 Cassette asset + instanced pools**
  Files: `src/three/cassette.ts`, `src/assets/cassette.glb`,
  `src/assets/tex/*` (imported), asset-pipeline script (gltf-transform).
  Skills: `threejs-asset-pipeline`, `threejs-loaders`, `threejs-geometry`.
  Details: optimized glb; printed-face textures incl. 4 symbols;
  `instanceColor` on shells only (lesson 4); one loose-tape pool per
  color + spine pool.
  Depends: T1.3. Verify: T-INST, SHOT desk-closeup.

- [ ] **T1.6 Room shell + furniture from layout**
  Files: `src/three/room.ts`.
  Details: room proportions ported from the approved Godot room
  (`origin/3d-first-pass:godot/fp/room.gd`, read-only) into layout
  numbers: floor/walls/window, desk, shelf units (16, playable rows
  clear), bench, lamp, plant, posters, clock. Every object anchored to a
  surface (lesson 1).
  Depends: T1.2, T1.4, T1.5. Verify: T-SPATIAL-ALL, SHOTS all six.

- [ ] **T1.7 Debug surface + diagnostic cameras**
  Files: `src/three/debug.ts` (full), `src/three/cameras.ts`.
  Details: `__TIDY_DEBUG__` with Box3 + support-surface ids, counts,
  FPS/draw calls; presets `fpv`, `ortho-top`, `ortho-side`,
  `desk-closeup`, `shelf-closeup`, `repair-closeup`.
  Depends: T1.6. Verify: T-DEBUG, T-SPATIAL-ALL.

- [ ] **T1.8 Static board population (visual only)**
  Files: `src/game/rng.ts`, `src/game/worldgen.ts` (port), population
  glue in `room.ts`/`cassette.ts`, `tests/unit/worldgen.test.ts`.
  Details: seeded board (432 nominal, >= 405), defect marks visual only;
  decorative piles never on playable rows.
  Depends: T1.6, T1.7. Verify: T-MATH, T-SPATIAL-ALL, SHOTS all six.
  **M1 gate: Reviewer checklist clean vs all reference anchors.**

## Milestone 2 — Core sorting + ASMR audio

- [ ] **T2.1 Game model: rows, filing, milestones**
  Files: `src/game/model.ts`, `tests/unit/model.test.ts`.
  Details: rows/slots truth, file/unfile/misfile, silent wrong rows,
  permanent milestone records, completion check.
  Depends: T1.8. Verify: T-MODEL.

- [ ] **T2.2 Picking: raycast hitboxes + hover nudge**
  Files: `src/three/interaction.ts` (part 1).
  Skills: `threejs-interaction`.
  Details: box-proxy hitboxes, hover tilt/offset display-only with the 2D
  guards (parked cursor, jitter, drags, reduced motion).
  Depends: T2.1. Verify: T-HOVER.

- [ ] **T2.3 Drag + magnetic snap + spine-pull**
  Files: `src/three/interaction.ts` (part 2).
  Details: grab-point fidelity, tilt-toward-motion, snap radius, 2D feel
  timings (90/110/140 ms), return-to-pose on invalid drop, spine-pull
  unfile, pose round-trip (lesson 9).
  Depends: T2.2. Verify: T-DRAG, T-SNAP, E2E-DRAG.

- [ ] **T2.4 TAB toggle + camera stations + zoom**
  Files: `src/three/cameras.ts` (FPV move), `interaction.ts` (TAB),
  `src/three/hud.ts` (station buttons).
  Details: TAB free-cursor/crosshair without dropping held tapes; station
  buttons (Desk/Shelves/Bench) + home; wheel zoom clamped.
  Depends: T2.3. Verify: E2E-NAV.

- [ ] **T2.5 Row completion ripple + chime**
  Files: `model.ts` (hooks), `room.ts` (ripple), `src/audio/sfx.ts`
  (chime + tuck).
  Skills: `threejs-audio`.
  Details: ripple on completed correct row only; Tiny Chime once;
  misfiled full row stays silent (2D acceptance).
  Depends: T2.3. Verify: T-ROWCOMPLETE, E2E-CHIME.

- [ ] **T2.6 Synthesized SFX set (sorting)**
  Files: `src/audio/sfx.ts`.
  Details: tuck (shff + tuk at seat), chime, invalid hint, UI; Web Audio,
  no files; autoplay-safe (first gesture); parameter/scheduling tests
  (lesson 7).
  Depends: T2.5. Verify: T-AUDIO.

- [ ] **T2.7 HUD progress + completion banner**
  Files: `src/three/hud.ts`.
  Details: filed/total, cozy banner on completed unit (arpeggio hook),
  sound toggle, never overlaps scene controls.
  Depends: T2.5. Verify: E2E-HUD. **M2 gate: scripted full-board
  completion run passes (E2E-COMPLETE).**

## Milestone 3 — Defects + repair workshop

- [ ] **T3.1 Defect model + bounce-back**
  Files: `worldgen.ts` (defects on), `model.ts`
  (`defectBlocksFiling`), `interaction.ts` (bounce-back).
  Details: ~11% (min 18), one defect each, all three types; rewind/
  sticker refuse filing gently; paint cosmetic.
  Depends: T2.1. Verify: T-DEFECT.

- [ ] **T3.2 Bench mode + tool tray**
  Files: `src/three/repair.ts` (shell), `hud.ts` (3-slot tray, dimmed
  until repair), `cameras.ts` (repair-closeup).
  Details: R opens bench for the damaged tape under cursor; mat +
  return spot from layout; enter/exit clean.
  Depends: T3.1. Verify: E2E-BENCH.

- [ ] **T3.3 Pencil rewind minigame**
  Files: `repair.ts` + pure state machine in `src/game/` (new
  `repairModel.ts`), `sfx.ts` (ratchet).
  Details: 2D gesture rules exactly: seat pencil in hub (snaps, stays),
  wind circles (ovals/triangles count, scrub/jitter ignored), release
  pauses, ratchet follows real progress, double-click + drag out to
  finish; repaired tape flies to return spot (~0.7 s eased).
  Depends: T3.2. Verify: T-REWIND, E2E-REWIND.

- [ ] **T3.4 Tweezers sticker swap**
  Files: `repair.ts`, `repairModel.ts`.
  Details: peel, wipe residue, place fresh same-symbol sticker, press.
  Depends: T3.2. Verify: T-STICKER, E2E-STICKER.

- [ ] **T3.5 Marker touch-up**
  Files: `repair.ts`, `repairModel.ts`.
  Details: rub coverage over the faded patch; optional, never blocks
  sorting.
  Depends: T3.2. Verify: T-PAINT, E2E-PAINT.

- [ ] **T3.6 Defect visuals in 3D**
  Files: `cassette.ts` (defect add-on instanced sets: loose ribbon curly
  loop, torn sticker peel, scuff decal).
  Details: match the approved Godot defect look
  (`docs/references/godot-look/rep_defects.png`); readable at shelf
  distance.
  Depends: T3.1, T3.3. Verify: SHOT repair-closeup + Reviewer checklist.
  **M3 gate: all three minigames green end to end.**

## Milestone 4 — Skills, carry tray, save/load, polish

- [ ] **T4.1 Skills model + panel**
  Files: `src/game/skills.ts`, `hud.ts` (skills icon + panel).
  Details: six skills, thresholds {10,20,35,40,120,200}, powers 15 s /
  60 s cooldown, panel keys + cooldowns, Esc/outside-click close, never
  stops an active power, powers never drop held tapes.
  Depends: T2.7. Verify: T-SKILLS.

- [ ] **T4.2 Skill effects in 3D**
  Files: `interaction.ts`, `room.ts`, `cassette.ts` (highlight channels).
  Details: scanner highlight, slot guide (BOTH rows), misfile reveal,
  match scan, match gather into free tray slots only.
  Depends: T4.1. Verify: E2E-SKILLS.

- [ ] **T4.3 Carry tray**
  Files: `hud.ts` (tray), `model.ts` (tray state).
  Details: 5 slots, double-click load (full tray refuses with hint +
  invalid sound, tape untouched), drag slot to unload, drag header onto
  row to batch-file what fits.
  Depends: T4.1. Verify: T-TRAY, E2E-TRAY.

- [ ] **T4.4 Marquee pickup**
  Files: `interaction.ts`.
  Details: right-drag box select (cap 5), group carry, tray loading;
  pre-unlock right-drag pans.
  Depends: T4.3. Verify: E2E-MARQUEE.

- [ ] **T4.5 Save/load**
  Files: `src/game/save.ts`, `tests/unit/save.test.ts`.
  Details: versioned localStorage, seed regen + state reapply, tamper
  rejection, permanent milestones (no re-grant, lesson 11), settings.
  Depends: T4.3. Verify: T-SAVE, E2E-SAVE.

- [ ] **T4.6 Performance + disposal pass**
  Files: wherever the measurements point.
  Skills: `threejs-performance`, `threejs-debugging`.
  Details: FPS/draw-call audit at full board, disposal audit, zero
  per-frame allocs in hot paths.
  Depends: T4.5. Verify: T-PERF.

- [ ] **T4.7 Final polish + full verification**
  Details: full suite green, all six diagnostic shots vs anchors,
  reduced-motion setting honored, README for `threejs/` (run/test).
  Depends: all. Verify: ALL SUITES. **Final gate: Definition of Done in
  spec.md.**

## Checkpoint discipline

Push after every task that passes Tester + Reviewer. Commit message:
`M<x>-T<x.y>: <what> [tests: N/N, spatial: N/N, e2e: N/N]`.
The circuit breaker (3 consecutive fails on the same defect) sends the
task back through EGM review of `plan.md` before more patching.
