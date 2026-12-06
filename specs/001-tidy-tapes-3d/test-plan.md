# Test Plan: Tidy Tapes — 3D First-Person Three.js Experiment

Every suite below names its task in `tasks.md`, its exact file, and its
assertions. A suite that cannot fail on a wrong scene is not a test; every
spatial and colour check reads rendered meshes and rendered pixels.

## 1. Environments

- **Unit (Vitest, node)**: pure logic (`game/*`), layout math, model, skills,
  save, repair machines. Audio via `OfflineAudioContext` (mock where Node
  lacks it) — envelopes rendered and measured, not listened to.
- **E2E (Playwright, Chromium)**: `webServer` runs `npm run dev` on port 3100.
  Headless Chromium uses SwiftShader; that is fine for interaction and state,
  not for FPS. **Pointer lock is not usable in headless Chromium**, so E2E runs
  in free-cursor mode through `__TIDY_DEBUG__.setPointerMode(false)`; the
  pointer-lock path is a manual check at G2 with its result pasted in the task
  log.
- **Visual (Playwright)**: fixed viewport 1920x1080, DPR 1, deterministic seed
  and camera preset, animations settled via `waitFor('drag.idle')` etc.
- **Hardware (user)**: FPS run at G2 and G4 on the user's machine, recorded in
  `docs/perf/` with hardware, browser build, and p95 frame time.

## 2. Spatial suites (support-graph model)

Geometry truth: `__TIDY_DEBUG__.boxes()` and `stackChains()` read rendered
meshes (per-instance matrices), never layout config. Epsilon: 0.0005 m for
contact penetration; 0.005 m for support contact distance.

- **SP-1 Support**: every object's contact is within 0.005 m of its support
  (surface top, wall plane, or the declared tape below it in a stack). Every
  chain terminates at a surface within <= 8 tapes.
- **SP-2 Interpenetration**: intersections exist only for declared pairs
  (seated tape vs its slot volume, declared stack parent/child, decor on
  decor), each with penetration <= 0.0005 m.
- **SP-3 Row packing**: adjacent seated tapes are separated by
  `SLOT_PITCH - TAPE_H = 0.0175 - 0.01575 = 0.00175 m`; no seated tape
  intersects its neighbour (the approved Godot build fails this at 0.0135 vs
  0.01575, which is why the rebuild derives pitch from thickness).
- **SP-4 Reachability**: each row's approach corridor (slot volume extruded
  toward the room centre by one tape width, 0.092 m) contains no geometry
  other than the tapes that row owns. The 0.1255 m this line used to carry
  matches no constant in the build (the tape is 0.092 x 0.01575 x 0.060 m,
  `layout.ts:17-19`), so it is corrected the same way SP-3's 4.6 mm was.
  Checked in `unit/spatial-room.spec.ts` against the built room: no prop and
  no free-standing furniture reaches into any of the 64 corridors.
- **SP-5 Framing**: per preset, the declared target region is inside the
  frustum and unoccluded at its anchor points, using the six approved cameras
  of plan §8: `02_pile` -> desk surface centre + nearest row of stacks;
  `04_shelf` -> one 8-slot row + its label; `03_bench` -> bench mat + tool
  tray + return spot; `01_room` -> room centre and the back-left wall's
  labels (the right-wall shelf is outside this camera's frustum - the preset
  is verbatim `room.gd:1204` - and SP-5 puts off-view targets out of scope);
  the lowest back-wall row tag is genuinely behind the desk top from this
  camera, measured and asserted as occluded rather than moved;
  `05_macro` -> one cassette label, reels and symbol; `06_backright` -> the
  back-right corner, both shelf walls and the window. Occluded or off-view
  tapes are explicitly out of scope for this invariant.
- **SP-6 Determinism**: same seed -> identical logical layout; positions equal
  within 1e-6 m (float epsilon, not bit-stable bytes).

## 3. Suite catalog

| Suite | File | Key assertions |
| --- | --- | --- |
| T-LAYOUT | unit/layout.test.ts | 512 slots; 16 per group; each group's 2 rows in different bays (24 cross walls); pitch 0.0175 > thickness 0.01575; row length 0.140 = 8 x pitch; 66 bays / 64 rows / 18 blocks; six approved camera transforms match plan §8; stations inside room |
| T-MATH-CORE | unit/worldgen.test.ts | 200 seeds: 16/group, 512 total; a group's two rows are never the same bay (groups 0-23 span both walls, groups 24-31 are two right-wall bays, per plan §8 - "different walls" was unsatisfiable for the last eight groups); defect count 56 with all 3 types; seed replay identical to 1e-6; stack chains <= 8; greedy filing reaches 512/512 zero misfiles |
| T-INK | unit/materials.spec.ts | drawn line samples `#2C1B15` (a `#2b1a12` reading means the hull backstop is drawing the line: FAIL) and label ink `#2C1B15`, from rendered probe pixels within 2/255 per channel, sample rectangles recorded; grade pass present with line strength 0; symbol contrast >= 7:1 at `02_pile` and `04_shelf`; tape width >= 55 px measured on a real camera at 0.9 m (the reading-distance budget, from a rendered frame and a tapes-hidden/tapes-shown pixel diff, not from a projection); no ink pixel in a 3 px ring around the whole tape silhouette |
| T-PALETTE | unit/materials.spec.ts | 8 shells pairwise DeltaE2000 >= 8 on rendered pixels under final rig |
| T-LIGHT | unit/lighting.spec.ts + visual/probe.spec.ts | rig constants after G1 lock; one shadowed sun (blur 3.0, max distance 9 m, bias 0.04/2.5) with no SSAO pass; sampled shell saturation DeltaE <= 6 vs approved render sample; ACES exposure 0.80 |
| T-INST | unit/cassettes.spec.ts | shell 1 + label 1 + defects 3 pools; 512 ids 1:1; state change does not change draw calls; geometry within 1 mm of the OQ-1 tape, 0.092 x 0.01575 x 0.060 m (the approved build's 0.1255 x 0.0798 was superseded by OQ-1 on 2026-12-05) |
| T-DEBUG | e2e/debug.spec.ts | boxes() match rendered instance centres within 0.1 mm; moving an instance changes its box (proves mesh-read); six presets distinct |
| T-FEEL | unit/feel.spec.ts | hover +0.015 m / 1.05x / 0.08 s; settle 0.12 s then +0.006 m in 0.05 s and 0 in 0.07 s; snap gate 0.12 m and 0.30 m; desk yaw snap 15°; ripple 0.045 s / 0.022 m; bench close-up 60 -> 34 deg over 0.35 s with the camera position unchanged, and no glide anywhere else; eye 1.62 / walk 2.6 / acceleration 12 / look 0.0022 / pitch ±1.2; repair 3.0 rad / 0.35 m / 3 strokes |
| T-SPATIAL-STATIC | unit/spatial.spec.ts | SP-1/SP-2/SP-3 over room + props before population |
| T-SPATIAL-ALL | unit/spatial.spec.ts | SP-1..SP-6 over the populated 512-tape board |
| T-MODEL | unit/model.test.ts | filing invariants; silent misfiles; progress = correct filings only (misfiles never count, a damaged tape does when it is in a matching row); a damaged tape files and does not complete its row; milestone de-duplication incl. remove+refile; completion requires every row complete (512 filled, every tape in a matching row, none awaiting repair) |
| T-HOVER / T-PICK | e2e/hover.spec.ts | hover changes no state; topmost-only picking; supporting tape unpickable while loaded |
| T-DRAG / T-SNAP | e2e/drag.spec.ts | drop in channel seats nearest free slot; drop outside returns exact prior pose (<= 0.5 mm); resize mid-drag accurate |
| T-SPINE / T-INPUT | e2e/input.spec.ts | every row of the input matrix (plan §7) has a passing case; spine-pull unfiles any tape; TAB mid-drag drops nothing |
| T-TRAY | e2e/tray.spec.ts | 5 slots; full-tray hint + invalid sound; drag out; batch files tray-order until full, rest stay; drop elsewhere cancels |
| T-ROWCOMPLETE / T-MILESTONE | e2e/rowcomplete.spec.ts | Row/Combo/Cabinet/Job Complete fire once with distinct audio id and visual class; reload grants nothing |
| T-DEFECT | unit/defects.test.ts + e2e/defects.spec.ts | all three types file and count like any other tape and leave their row incomplete until repaired (OQ-3 as amended 2026-12-06); a repaired tape behaves like a clean one; counts/types over 200 seeds; visuals only on damaged tapes |
| T-BENCH | e2e/bench.spec.ts | `mode` becomes bench on arrival in reach and walk past the hysteresis; the fov eases 60 -> 34 and back with the camera position unchanged; the right tool starts the phase the tape's defect needs; R with nothing on the mat does nothing; a held tape is not dropped |
| T-REWIND | unit/repairModel.test.ts + e2e/rewind.spec.ts | ovals/triangles progress; scrubbing/centre jitter do not; angular threshold gates completion; ratchet at steps |
| T-STICKER | e2e/sticker.spec.ts | phase gating; wrong-symbol refused; completion clears defect |
| T-PAINT | e2e/paint.spec.ts | coverage completes; a paint-damaged tape files and counts like any other and does not complete its row until repaired |
| T-REPAIRED | e2e/repaired.spec.ts | set down on the bench's right-hand side; rule-identical to a clean tape afterwards; its row completes |
| T-SKILLS | unit/skills.test.ts | thresholds 10/20/35/40/120/200 unlock once; panel state |
| T-POWERS | e2e/powers.spec.ts | independent timers; gather only free tray slots; expiry mid-drag keeps drag |
| T-MARQUEE | e2e/marquee.spec.ts | pre-unlock pans; post-unlock selects <= 5; topmost-only |
| T-SAVE | unit/save.test.ts + e2e/save.spec.ts | roundtrip; corrupted/unknown-version/duplicate-slot saves rejected with notice; 2D key ignored |
| E2E-COMPLETE | e2e/complete.spec.ts | debug-driven filing until every row is complete; Job Complete fires once |
| E2E-FIRST-RUN | e2e/firstrun.spec.ts | the 12-step protocol of §8 passes |
| T-AUDIO | unit/sfx.spec.ts | each sound: duration and peak within stated tolerance (envelope constants in `sfx.ts`); by-ear checklist in `docs/audio-audit.md` |
| T-PERF | e2e/perf.spec.ts | draw calls <= 400; triangles <= 900k; tape draw calls <= 5; boot < 5 s; FPS numbers recorded only |
| T-LEAK | e2e/leak.spec.ts | renderer-info snapshot before/after 20 scripted drags: no growth in geometries/textures/programs |
| SUITE-BOOT | e2e/smoke | page boots with zero console/WebGL errors |

## 4. Lesson coverage

| Lesson | Covered by |
| --- | --- |
| 1 floating placement | T-SPATIAL-STATIC/ALL (rendered-mesh boxes) |
| 2 vibes claims | Reviewer protocol §6 (sampling with rectangles) |
| 3 symbol contrast >= 7:1 | T-INK at `02_pile` and `04_shelf` + WCAG formula |
| 4 global material override | T-INK (label pixels intact after ink pass), T-INST |
| 5 lighting drives saturation | T-LIGHT (rendered saturation vs approved sample) |
| 6 stale renders | §6 shot hygiene (delete first, commit hash + timestamp) |
| 7 headless audio | T-AUDIO (OfflineAudioContext) + user by-ear checklist |
| 8 framing regressions | §6 baseline folders + image diff threshold |
| 9 oversized tape | SP-3 pitch/thickness + T-SNAP unit coverage |
| 10 E2E flakes | `waitFor` state predicates (typed debug events) |
| 11 milestone re-grant | T-SAVE, T-ROWCOMPLETE |

## 5. Flake policy

- Flaky = same test passes and fails on the same commit with no code change.
  Quarantine it with a reason in the task log; quarantined tests do not count
  toward the 100% gate (spec SC-2 says "active, non-quarantined").
- Waits are state-based (`__TIDY_DEBUG__.waitFor`), never time-based sleeps.
- Three identical failures on one task trip the circuit breaker.

## 6. Reviewer protocol (screenshots)

For each checkpoint:

1. Delete stale shots for that commit first; write new ones to
   `threejs/tests/visual/shots/<commit>/` with a `manifest.json` holding
   commit hash, timestamp, preset, and camera parameters.
2. For every shot, record the sampled values with the exact rectangle used:
   ink pixels, label cream, one pixel per visible shell colour, and symbol
   bounding box. Rectangles are given in shot coordinates.
3. Compare against two references, for two different jobs: the three
   `docs/references/look-target-1st-*` images for composition, hands, density
   and ink weight (this is the user's stated target), and
   `docs/references/godot-look/` for the engine-side baseline of the same
   frames. Set 1 (`style-ref-3rd-*`) is third person and is a palette and
   content reference only; never diff a first-person shot against it. The
   tolerances:
   ink within 2/255 per channel; shell DeltaE2000 <= 6; symbol contrast
   >= 7:1; no structural framing deviation (silhouette overlap > 5% of frame).
4. Image diff against the previous checkpoint's baseline (same preset):
   flag any pixel-region change > 2% of frame area not explained by a task in
   the log.
5. Severity taxonomy: **blocker** = breaks a spec requirement or an invariant;
   **major** = look/feel deviation a user would notice without a diff;
   **nit** = cosmetic or wording. "Any single blocker or major = FAIL"; nits
   are logged and fixed when cheap. No open checklist item of any severity may
   remain at a gate (SC-1).

## 7. Perf gate

- CI (software renderer): draw calls <= 400, triangles <= 900k, tape draw
  calls <= 5, boot < 5 s, zero shader/console errors. This gate can fail.
- FPS: user-run at G2 and G4, 1920x1080 DPR 1, full board, idle and dragging,
  frame-time p95 over 60 s. Recorded in `docs/perf/` with hardware and browser
  build. Never asserted in CI (SwiftShader cannot represent it).

## 8. First-run protocol (SC-4)

Executed by an agent that has not read this spec, from a fresh save, no
instructions beyond the HUD:

1. Load the page; the room renders. 2. Walk to the desk (WASD). 3. Hover a
tape; it lifts. 4. Drag it to a row; it seats with a sound. 5. Fill a row to 8
correct tapes; the row ripples and chimes. 6. Find a damaged tape; press R;
the bench opens. 7. Complete the rewind minigame. 8. The tape returns to the
return spot. 9. Double-click a tape; it enters the tray. 10. Drag the tray
header onto a row; tapes file. 11. Press D; damaged tapes highlight (if
unlocked; else skip and record). 12. Reload; the run restores exactly.

Pass = every step completes with no external guidance; any step needing a
hint is a failure recorded with the step number.
