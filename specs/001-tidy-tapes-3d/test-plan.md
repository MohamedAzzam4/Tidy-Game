# Test Plan: Tidy Tapes — 3D First-Person Three.js Experiment

**Branch**: `threejs-experiment` | **Spec**: `spec.md` | **Tasks**: `tasks.md`

Standalone plan for the Tester agent. No prior context assumed.

## 0. Environment

```bash
cd threejs
npm install                 # pins three@0.186.1 via package-lock
npx playwright install chromium
npm run build               # tsc --noEmit + vite build; must be clean
npm run dev                 # port from vite.config.ts; use the URL it prints
```

Headless Chromium runs WebGL through SwiftShader; expect ~5-30 fps there.
That is fine for every suite except T-PERF, which reports both numbers and
fails only on budget violations that also reproduce at native speed
(lesson 10: never trust a throttled-harness number without a second
measurement).

## 1. Suite catalog

| Id | Kind | Runs | Hard gate for |
| --- | --- | --- | --- |
| SUITE-BOOT | e2e | app boots, first frame renders, zero console/shader/WebGL errors | every task |
| T-LAYOUT | unit | layout config invariants | T1.2 |
| T-INK | unit+visual | outline color/width, symbol contrast >= 7:1 on rendered pixels | T1.3 |
| T-LIGHT | unit+visual | rig values match locked constants; exposure sanity | T1.4 |
| T-INST | unit | instancing pools: per-color loose + spine; draw-call budget math | T1.5 |
| T-DEBUG | e2e | `__TIDY_DEBUG__` exposes Box3+surface ids, counts, FPS, presets | T1.7 |
| T-SPATIAL-ALL | spatial | all spatial invariants §2 | T1.6+ |
| T-MATH | unit | 200-seed math parity sweep §3 | T1.8, M2+ |
| T-MODEL | unit | filing rules, silent misfiles, milestones, completion | T2.1 |
| T-HOVER | e2e | hover nudge fires topmost-only, display-only, guarded | T2.2 |
| T-DRAG | unit+e2e | grab-point fidelity through pan/zoom/resize | T2.3 |
| T-SNAP | e2e | magnetic snap, return-to-pose, pose round-trip x3 cycles | T2.3 |
| T-ROWCOMPLETE | unit+e2e | correct-row ripple + single chime; full wrong row silent | T2.5 |
| E2E-DRAG / E2E-NAV / E2E-CHIME / E2E-HUD | e2e | named flows | M2 tasks |
| E2E-COMPLETE | e2e | scripted full-board completion (debug-driven filing) | M2 gate |
| T-AUDIO | unit | SFX parameter/scheduling checks (no ears; lesson 7) | T2.5, T2.6, T3.3 |
| T-DEFECT | unit | rate ~11% (min 18), one each, all types, filing blocks | T3.1 |
| E2E-BENCH | e2e | R opens bench, tray dims/wakes, enter/exit clean | T3.2 |
| T-REWIND / T-STICKER / T-PAINT | unit | minigame state machines | T3.3-T3.5 |
| E2E-REWIND / E2E-STICKER / E2E-PAINT | e2e | real-gesture minigame runs | T3.3-T3.5 |
| T-SKILLS / E2E-SKILLS | unit+e2e | thresholds, timers, effects, held-tape safety | T4.1, T4.2 |
| T-TRAY / E2E-TRAY | unit+e2e | tray rules incl. full-tray refusal | T4.3 |
| E2E-MARQUEE | e2e | marquee cap 5, pre-unlock pan | T4.4 |
| T-SAVE / E2E-SAVE | unit+e2e | roundtrip, tamper rejection, no milestone re-grant | T4.5 |
| T-PERF | e2e | FPS/draw-call budgets §5 | T4.6, final gate |

Every suite must report: pass count / fail count / the exact failing
assertions. On failure: log symptom + root cause + prevention rule in
`LESSONS_LEARNED.md` before handing back.

## 2. Spatial invariant suites (Playwright + `__TIDY_DEBUG__`)

Tolerances are hard limits, not targets.

- **SP-1 Floor/surface contact**: for every placed object,
  `|obj.box3.min.y - support.box3.max.y| <= 0.005 m`. Zero floating
  objects.
- **SP-2 Wall flushness**: wall-mounted items sit on their wall plane:
  perpendicular distance `<= 0.005 m`, no sinking behind it.
- **SP-3 No unintended overlap**: pairwise Box3 intersections only where
  the layout config declares them (seated tape in row slot, tape on
  desk). Everything else fails.
- **SP-4 Playable rows unobstructed**: no decorative object's Box3
  intersects any playable row's volume or its approach corridor (the
  slot volume extruded toward the player by one tape depth).
- **SP-5 Station visibility**: desk, shelves, and bench stations lie
  fully inside their camera preset frustums; interactive hitboxes
  project inside the viewport.
- **SP-6 Determinism**: same seed → identical Box3 set (positions
  bit-stable across reloads).

## 3. Math parity suite (T-MATH, Vitest)

Port of the 2D sweep, same premises as the spec proof:

- 200 seeds: for every seed, every group `count(g) <= 16`; total
  `>= 405`; every group's two rows live in different units; defect count
  `== max(18, round(total * 0.11))`; all three defect types present;
  center region holds >= 60 tapes.
- Seed replay: two generations with the same seed are identical
  (ids, combos, positions, defects).
- Completion simulation: greedily filing every tape into its group's
  rows succeeds on every seed (constructive completability).

## 4. E2E interaction suites (Playwright, real pointer events)

Rules for every E2E test (lesson 10): wait on `__TIDY_DEBUG__` state or
events, never on fixed sleeps; keep asserts valid at ~5 fps; synthetic
gestures go through `page.mouse`/`touchscreen`, not DOM dispatch.

- Boot clean; TAB toggles cursor modes without dropping a held tape.
- Hover: fast unpressed sweep nudges the topmost tape only; parked
  cursor does nothing; no nudge during drag/pan; reduced-motion disables.
- Drag: grab point stays under cursor through pan, zoom, and a mid-drag
  window resize; Esc returns the tape to its exact prior pose.
- Snap: release inside radius seats with tuck; outside returns; 3
  insert/remove cycles keep exact pose dimensions (lesson 9).
- Misfile: wrong-row drop is accepted with no sound and no visual tell.
- Row completion: 8 correct tapes ripple + chime once; a full wrong row
  does neither; completion banner on a finished unit; re-verify after
  remove+reinsert grants nothing twice.
- Repair: each minigame driven with real gestures end to end, including
  rewind edge cases (oval, triangle, scrub rejection, pause/resume).
- Tray/skills/marquee per the 2D acceptance behaviors (full-tray
  refusal with hint + invalid sound, marquee cap, pre-unlock pan).
- Save: reload restores; tampered save rejected; milestones persist.

## 5. Budgets

- 60 FPS at 1080p on a mid-range laptop GPU (report SwiftShader number
  separately; a SwiftShader shortfall alone is not a failure without a
  native-speed confirmation).
- Draw calls: low hundreds at full board; cassette family <= ~40.
- Console: zero errors or warnings from our code across all suites.
- Memory: no renderer-info growth across a 60-second idle + 100
  drag cycles (leak smoke test; disposal audit in T4.6).

## 6. Visual review protocol (Reviewer agent)

Per checkpoint:

1. Launch the build in headless Chromium; jump to each diagnostic preset
   via `__TIDY_DEBUG__`; capture PNGs: `fpv`, `ortho-top`, `ortho-side`,
   `desk-closeup`, `shelf-closeup`, `repair-closeup`, plus an active
   drag/HUD state when the milestone touches interaction.
2. Compare side by side against (a) the anchors in `docs/references/`
   (concept images + approved Godot look) and (b) the previous
   checkpoint's shots.
3. Checklist (any single flaw = FAIL, logged with object name + proof):
   style fidelity (ink `#2C1B15`, muted palette, sunset mood), spatial
   sanity (floating, rotations, clipping, scale, sightlines), gameplay
   readability (stickers, reels, symbols, row markers), UI/framing
   (camera, HUD, overlaps).
4. Never claim improvement without citing the compared images (lesson
   2). Attach both images for every claim.

## 7. Flake policy

A test that fails only under throttled headless timing is quarantined:
reproduced live by scripted input on the same build, documented in the
checkpoint report, and fixed to wait on state before it may count as
green. Quarantined tests never count toward the 100% pass gate.
