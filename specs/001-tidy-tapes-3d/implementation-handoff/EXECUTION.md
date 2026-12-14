# Implementation record | Tidy Tapes

Live record owned by the orchestrator. Created 2026-12-14 from `CHECKPOINTS.md` in
`specs/001-tidy-tapes-3d/implementation-handoff/` on the owner's implementation instruction
(Telegram, 2026-12-14 08:10, relayed verbatim). Never overwrite an existing entry; append.

**Where the work is.** Second machine, not the owner's Windows worktree. Repository cloned from
`https://github.com/MohamedAzzam4/Tidy-Game.git` to `/downloads/tidy`, branch `threejs-experiment`,
base commit `5da1257856966f33c6311016ebb00e2d1d464f33` plus the 14 manifest files applied from
`inputs/pre-existing-work.patch`. The owner's own worktree is untouched.

## Resume card

| Field | Current value |
|---|---|
| Last verified branch + HEAD + diff hash | `threejs-experiment` · P01a committed on top of `227a2ba`; tree clean |
| Plan version and SHA-256 | `PLAN.md` edition 1.1, SHA-256 `2ba22a68b3eb4b6e32db16288bb2f3a832a108f7c0d93baca193f8800eee91cb` (verified with `SHA256SUMS.txt`, 20/20 files OK) |
| Last passing task and proof | P01c — build 0, unit 483/483, `shop-editor` 3/3, `shop` 1/1, `shop-lod` 3/3, `save-regressions` 4/4, `shell` 5/5 |
| Current task and exact allowed paths | P02b · `+G/shop-job.ts` (done), `G/{model,worldgen}.ts`, `U/{model}.spec.ts`, `+U/shop-game.spec.ts` (next) · `T/{board,cabinets,formats,layout,shop-layout-rules}.ts`, `src/editor.ts`, `editor.html`, `src/shop-view.ts`, `G/{constants,worldgen,model,milestones,skills,achievements,notebook,rng}.ts`, `+G/shop-job.ts`, `vite.config.ts`, the matching unit specs and `+U/shop-game.spec.ts` |
| Reproduction for next failure | none red: `cd threejs && npm test` → 476/476 |
| User edits to preserve | The 14 manifest files, now in commit `1ff029b`; `specs/001-tidy-tapes-3d/` history untouched |
| Pending owner decisions and stage evidence | None reached yet. G1 (P04), G2 (P05), hands/HUD (P06/P08), G4 (P09a) all unopened; no approval inferred |
| Next concrete action | P02a: one size-explicit format catalogue threaded through `deriveCabinet`/`inspectLayout`/the editor; `cabinetId` identity; the board-plan row with cabinet ID, local bay, slot count and stable row/home keys |

## Phase register

| ID | Outcome owed | State | Proof |
|---|---|---|---|
| P00 | Matching source and measured baseline | PASS | `evidence/P00/5da1257-patch14/` — see entry P00-1..P00-4 below |
| P01a | Save loss and misfile regressions | PASS | 472/476 unit (4 legacy failures unchanged), build clean, 4/4 new browser regressions, 5/5 `shell.spec` still green — see P01a-1 |
| P01b | Cabinet and editor fixtures | PASS | unit 476/476; `shop-editor`, `shop`, `shop-lod` green at 1280x800 — see P01b-1 |
| P01c | Oriented supports and editor persistence | TESTED | unit 483/483, build 0, editor 3/3 (incl. the write contract 403/409/413/422/428) — see P01c-1; the whole browser suite on both projects is **not run** |
| P02a | Catalogue and stable identity | PASS | unit 494/494, build 0, editor 3/3, counters unchanged from P00 — see the P02a checklist |
| P02b | Deliveries and deterministic restarts | ACTIVE | job data, issue cursor, intake packing, the advance predicate, the inventory, the zone order and both prompts are in and tested (33 tests across `shop-job.spec.ts` and `shop-inventory.spec.ts`); the worldgen extraction into the shop board is not |
| P02c | All rewards and counts | ACTIVE | the rules over what is seated, the milestone ladder, One Trip's reservation and a job-shaped `createModel` are in and tested (20 tests); achievements, combo streak, paid-key totals and B01 through the real model are not |
| P03a | Save schema and conflict protection | PASS | v3 record with its refusals, both hashes, acts and load ledger, pending-token recheck, writer discipline and boot order, all unit tested (24 tests), and the route wired behind `?playShop=1` with six browser scenarios in `evidence/P03a/` |
| P03b | Real scene, controls, collisions and draw mapping | PASS | one scene kit both routes run on, the game route stocking the job, camera names, contact in the box's own frame, the 64 loose-tape budget, the home-key/instance mapping and the frame instrumentation (unit 593/593; shop-play 1/1 with one canvas, a moved instance landing on its target, and ten cycles of stable counters; shop/shop-lod/shop-editor green) |
| P03c | Playable shop, purchases and repair | TODO | — |
| P03d | Level of detail, measured budget | TODO | — |
| P04 | Label and material comparison | TODO | — |
| P05 | Bench, surfaces, props and room | TODO | — |
| P06 | Movement, filing and optional hands | TODO | — |
| P07 | Audio mix, timing, rights and audition | TODO | — |
| P08 | Interface, accessibility and stored preferences | TODO | — |
| P09a | Candidate checks, hardware and approvals | TODO | — |
| P09b | Default switch, regression, rollback | TODO | — |

---

## P00 • Establish the baseline

### P00-1 · source and toolchain

```text
Entry ID / date / role / phase: P00-1 / 2026-12-14 / orchestrator / P00
Source root / branch / HEAD / starting status and digest: /downloads/tidy (clone of MohamedAzzam4/Tidy-Game)
  branch threejs-experiment, HEAD 5da1257…64f33, origin/threejs-experiment identical, clean at clone
Plan revision and sections reread: edition 1.1, P00, Handoff contract, G, D01–D12
Observed behavior and exact code anchors: threejs/package.json name tidy-tapes-3d, three 0.186.1,
  rapier3d-compat 0.12.0, vite 7.3.8, vitest 3.2.7, playwright 1.65.2, node v22.24.0, npm 10.9.9
Applicable decisions and tests: D12 (autonomous phases with checkpoints); G test-integrity rows
Path allowlist, actual changed paths and user changes preserved: records only. Applied
  inputs/pre-existing-work.patch once to the exact base commit; 14/14 SHA-256 match BASELINE.md
  (CRLF→LF normalised). No other file touched. Committed as 1ff029b so the base is reproducible.
Command, working directory, exit status, pass / fail / skip / timeout: see P00-2 for the run set
Evidence paths: evidence/P00/5da1257-patch14/logs/{npmci,build,unit,e2elist}.log
Negative case, expected failure before fix, observed result after fix: n/a (baseline)
Independent tester / independent visual reviewer / owner decision reference: none at P00
Check that prior passing behaviors still work: the tree is the owner's own baseline, unmodified
New risk, unverified claim or deviation and disposition: no push credentials in this environment —
  `git push --dry-run` fails on missing GitHub credentials. Checkpoints are local commits; publishing
  needs the owner's authorisation and a credential path (reported, not worked around).
Last good checkpoint, rollback and next executable check: 1ff029b; rollback = `git reset --hard 5da1257`
  and re-apply the patch; next check = P01a failing test for the save-loss regression
```

### P00-2 · commands actually run (all in `/downloads/tidy/threejs`)

| Command | Exit | Result |
|---|---|---|
| `npm ci --no-audit --no-fund` | 0 | lockfile install, no drift |
| `npm run build` | 0 | `tsc --noEmit` clean; `dist/index.html` 6.55 kB, `index-BtqijXjh.js` 791.31 kB, `tape-physics-zymSd94r.js` 2,052.11 kB |
| `npm test` | 1 | **465 passed / 4 failed of 469**, 35 of 38 files green |
| `npm run test:e2e -- --list` | 0 | **108 tests** listed (54 specs × 2 viewport projects) |
| `npm ls --depth=0` | 0 | the versions in P00-1, no extraneous packages |

The four failures, verbatim from `logs/unit.log`:

| Spec | Assertion | Reads as |
|---|---|---|
| `tests/unit/acrylic.spec.ts` › is the tray cabinet, and the tray cabinet only | `expected [ …(2) ] to have a length of 1 but got 2` | two acrylic tray cabinets now exist, the spec still expects one |
| `tests/unit/cabinets.spec.ts` › slotWorld › walks rows along a shelf, then up | `expected +0 to be close to 0.52` | Z-axis assumption, row pitch now on a different axis |
| `tests/unit/cabinets.spec.ts` › slotWorld › gives each row distinct slot positions, in order | `expected +0 to be close to 0.02625` | same axis assumption, slot pitch |
| `tests/unit/shop-layout.spec.ts` › shop layout editor rules › updates the .30 m approach strip when a cabinet turns and flags a blocked face | `expected 2.1 to be 0.3` | the first cabinet's approach strip, as P00 predicted |

This reproduces the P00 historical claim exactly ("the number of acrylic cabinets, two Z-axis
assumptions and the first cabinet's approach strip"), so that unverified number is now verified at
this revision. The failures are carried into P01b and P01c; none is blessed as passing.

### P00-3 · route inventory (clean context per route, 1280×800, DPR 1)

Identity for every frame: branch `threejs-experiment`, `5da1257` + the 14 manifest files,
`src/three/shop-layout.json` SHA-256 `8fc2c4e8b1ea89b01ef3a0136c5ed6c105ef0367a14016657036179292b6a283`,
observed cabinet IDs `standard, double_wide, transparent, slipcase, micro, standard-2, transparent-2,
double_wide-2`.

| Route | Ready | Frames | Notes |
|---|---|---|---|
| `/` | yes | `root.png` | 512 tapes, 160 calls / 38,856 tris, 577 boxes, 108 colliders, mode `walk` |
| `/?camera=preset` | yes | `camera-preset.png` | 229 calls / 39,910 tris, 116 colliders |
| `/?probe=1` | yes | `probe.png` | 530 tapes, 174 calls / 39,976 tris, probe surface present |
| `/?factory=1` | yes | `factory.png` | `__FACTORY__` surface present, five formats |
| `/?shop=1` | yes | `shop-6.png` | 6 active cabinets, 2,120 tapes, 261 calls / 222,284 tris |
| `/?shop=1&tapeSize=150` | yes | `shop-6-150.png` | identical to `/?shop=1` → **the preview default size is already 150** |
| `/?shop=1&formats=all&tapeSize=150` | yes | `shop-8-150.png` | 8 cabinets, **3,240 tapes**, 269 calls / 296,652 tris |
| `/?shop=1&formats=all&tapeSize=100` | yes | `shop-8-100.png` | 8 cabinets, **4,960 tapes**, 269 calls / 442,476 tris |
| `/editor.html` | yes | `editor.png` | title "Tidy Tapes shop editor"; one 404 in the first capture, not reproducible on a second load (recorded, unresolved, most likely `favicon.ico`) |

Per-cabinet slots observed (150%): `standard` 576, `double_wide` 288, `transparent` 544, `slipcase` 288,
`micro` 832, `standard-2` 288, `transparent-2` 272, `double_wide-2` 152. The six preview cabinets sum to
**2,120** and all eight to **3,240**, matching the plan's table exactly; at 100% all eight are **4,960**.
Console: one warning on every 3D route, `THREE.WebGLShadowMap: PCFSoftShadowMap has been removed.
Using PCFShadowMap instead.` No page errors, no failed requests elsewhere.

### P00-4 · the unverified historical figures, re-measured

Camera sweep on `/?shop=1&formats=all&tapeSize=150`, production lighting, no capture/bare/rig
overrides, 1280×800, DPR 1 (`shop8150-cameras.json`, `shop8150-*.png`):

| Camera | Draw calls | Triangles |
|---|---:|---:|
| 01_entry | 269 | 296,652 |
| 02_bank | 191 | 684,408 |
| 03_islands | 191 | 684,408 |
| 04_trays | 255 | 295,772 |
| 05_bench | 205 | **1,104,232** |
| 06_overview | 293 | **297,372** |
| 07_row | 171 | **1,080,912** |

- The two historical figures reproduce **exactly**: 297,372 at overview and 1,104,232 at the bench
  (the plan called it "the trays"; it is `05_bench` that carries that count).
- Against the plan's own limit (≤400 calls, ≤900,000 submitted triangles per full frame): calls pass
  everywhere; **triangles fail at `05_bench` (1.10 M) and `07_row` (1.08 M)** before any new work, and
  `02_bank`/`03_islands` sit at 684 k with the 3,240-tape board. That is P03d's problem, now quantified.
- `meanMs` 1.2–2.1 s and `fps 1` are SwiftShader software rendering in this sandbox. They are **not**
  hardware numbers and are not evidence for D11; the owner's GPU run stays the only source for that.

### P00-5 · findings carried forward

1. **Shadow map type is silently downgraded.** Three r186 removed `PCFSoftShadowMap`; the baseline
   requests it and gets `PCFShadowMap`. Every render so far, including the approved look, may have been
   made under harder shadow edges than the code asks for. Affects D01/D02 and P04's shadow comparison;
   record it, do not "fix" it silently — the fix changes the approved look.
2. **`07_row` already exists but not at the specified pose.** `src/shop-view.ts` ships `07_row` at
   `[-2.15, 1.72, -3.10]` looking at `[-3.65, 1.72, -3.10]` (1.50 m away). P03b asks for a derived
   pose at 0.90 m along the bay's outward normal aimed at the spine centre of `standard-2` bay 0. The
   camera is a capture aid today, not the gated reading view; P03b must derive it, not add it.
3. **The preview default size is 150.** `/?shop=1` and `/?shop=1&tapeSize=150` are identical, so any
   later claim that "150% is the opt-in" is wrong for the preview route.
4. **No push credentials.** `git push --dry-run origin threejs-experiment` fails: no GitHub username.
   The branch's checkpoint policy (AGENTS.md) cannot be met from here without the owner's authorisation
   and a credential path. Local commits are the record until then.
5. **Baseline backup.** `1ff029b` is the reproducible base; the patch and its SHA-256 are preserved in
   the handoff folder and in `SHA256SUMS.txt` (20/20 verified).

---

## P01a • Save safety

```text
Entry ID / date / role / phase: P01a-1 / 2026-12-14 / orchestrator / P01
Source root / branch / HEAD / starting status and digest: /downloads/tidy, threejs-experiment,
  227a2ba, clean; layout hash 8fc2c4e8b1ea89b01ef3a0136c5ed6c105ef0367a14016657036179292b6a283
Plan revision and sections reread: edition 1.1 P01 (1., 4. "Prove"), contract Resume/Authority,
  G test-integrity and functional rows, B02 correction in review/consolidated_review_report.md
Observed behavior and exact code anchors:
  - `src/game/save.ts:loadFrom` deleted the run key and copied the bytes to REJECTED_KEY on any
    rejection, and deleted that copy at the start of the next boot. A file that could not be read
    therefore destroyed itself across two boots. A `tapeSizePercent` mismatch was treated as
    rejection (save.ts:360), so correcting the URL wiped the run the same way.
  - `src/main.ts` read `window.localStorage` unguarded; the property read itself throws when a
    browser refuses storage.
  - `src/three/game-tuning.ts` navigated on submit after a fire-and-forget `flush()`; a failed
    write still navigated, and a second submit was a second restart.
  - `src/game/shell.ts:489` saved `options.save?.run.acts ?? emptyActs()` - the acts of the file
    that was loaded, never the live act log, so achievements driven by the acts never persisted.
Applicable decisions and tests: D06/D12; R15 and D9 superseded (see below); G functional row
  (cancellation, save failure, reload), G test-integrity row
Path allowlist, actual changed paths and user changes preserved: src/main.ts, src/game/save.ts,
  src/game/shell.ts, src/three/game-tuning.ts, tests/unit/save.spec.ts,
  tests/unit/game-tuning.spec.ts, tests/e2e/save-regressions.spec.ts (+). No other file changed;
  the owner's 14 manifest files untouched.
Command, working directory, exit status, pass / fail / skip / timeout (all in threejs/):
  - `npm run build` → 0 (tsc --noEmit clean, vite built in 3.70s)
  - `npm test` → 1, **472 passed / 4 failed of 476**; the 4 are the same legacy failures P00
    recorded (acrylic tray count, two slotWorld Z assumptions, approach strip) - unchanged, P01b/c
  - `npx vitest run tests/unit/save.spec.ts tests/unit/game-tuning.spec.ts` → 0, 71 then 74 passed
  - `npx playwright test tests/e2e/save-regressions.spec.ts --project=1280x800 --workers=1`
    -g "malformed save" → 1 passed (7.6 s)
    -g "denied storage" → 1 passed (5.8 s)
    -g "another size" → 1 passed (15.9 s)
    -g "size form" → 1 passed (18.1 s)
  - `npx playwright test tests/e2e/shell.spec.ts --project=1280x800 --workers=1` → 0, 5/5 passed
    (43.7 s): the boot path changed under every existing page test, so the suite that files tapes
    and saves was rerun against it
Evidence paths: /downloads/evidence/P00/5da1257-patch14/logs/build2.log, unit2.log (this run);
  /tmp/shell.log, /tmp/as.log, /tmp/sf.log (session-local, counts quoted above)
Negative case, expected failure before fix, observed result after fix:
  - malformed file: before, boot removed SAVE_KEY and made a copy that the next boot deleted.
    After, `inspectSave` writes nothing; the test asserts the bytes are identical on the first and
    second boot, after Export, and after a pagehide/visibilitychange.
  - denied storage: before, the property read threw before any recovery screen existed. After, a
    non-writing screen with Retry only (no Export, so no empty replacement can be produced).
  - size mismatch: before, a rejection that wiped the run. After, a screen naming both sizes with
    "Resume at 125%", which corrects the URL and writes nothing; the test compares the whole file
    minus `savedAt`/`playSeconds` before and after.
  - failed write on size change: before, it navigated anyway. After, the status says the room was
    not restarted, the URL is unchanged and the file is byte-identical.
Independent tester / independent visual reviewer / owner decision reference: none available in
  this environment. Tester = the suites above, run by this agent; no independent reviewer was
  present and none is claimed. No owner decision was needed or taken.
Check that prior passing behaviors still work: shell.spec 5/5; unit suite net +7 tests, no new
  failures. The settings/legacy-key migration path still runs (`readLegacySettings` untouched).
New risk, unverified claim or deviation and disposition:
  - **R15/D9 superseded.** The old rule ("a rejected file is kept for exactly one boot, then the
    copy is removed") is what destroyed the only copy; P01a's instruction ("retain the exact bytes
    under the original key, suspend persistence") cannot coexist with it. The new behaviour keeps
    the original bytes in place and, only after an export, keeps a copy under REJECTED_KEY that no
    later boot deletes. Recorded here; `tasks.md` and the branch task log to be updated with the
    same note by the orchestrator.
  - `saveRejected` on the shell is now always null: a file this build cannot read never reaches the
    writable shell. The option and its notice are left in place for the factory/probe callers and
    for the debug event; dead-code removal is not part of P01a.
  - The recovery screen is styled inline (no stylesheet dependency) so it works before the app's
    CSS loads; P08 owns the final look of every surface.
  - Playwright's software renderer means the browser runs here are correctness evidence, not
    timing evidence. No performance claim is made from them.
Last good checkpoint, rollback and next executable check: commit for P01a on 227a2ba; rollback =
  `git revert` that commit (the save format is unchanged, so no data migration is involved);
  next check = P01b's independent fixtures for the four legacy failures

---

## P01b • Cabinet and editor fixtures

```text
Entry ID / date / role / phase: P01b-1 / 2026-12-14 / orchestrator / P01
Source root / branch / HEAD / starting status and digest: /downloads/tidy, threejs-experiment, a6d8182
Plan revision and sections reread: edition 1.1 P01 item 2, P01 item 4 ("Prove"), G test-integrity
Observed behavior and exact code anchors:
  - `CABINETS` now carries **two** tray cabinets: `transparent` (cupboard 0.45, facing -z) and
    `transparent-2` (0.35, +z). The fixture asserted one, and asserted it through `cabinetOf(format)`,
    which answers with the first cabinet of a format.
  - `slotWorld` (src/three/cabinets.ts:154) walks a row along **z for ±x cabinets and along x for ±z
    cabinets**. The two failing fixtures assumed z for every cabinet, which was true only while every
    cabinet faced the same way. The code is right; the fixtures encoded a stale single-axis world.
  - `approach` (src/three/shop-layout-rules.ts:19) returns a strip 0.30 m thick *along the facing
    axis* and as wide as the cabinet across it. The fixture read `.w` as the 0.30 m, true only for an
    x-facing cabinet; cabinet[0] faces -z, so its strip is 0.30 deep and 2.10 wide.
  - `shop.spec` asserted 5 cabinets and `firstSlots` 5; the layout has 8. `shop-lod.spec` asserted
    3-cabinet and 5-cabinet builds; the preview now stocks 6 and 8.
  - `shop-editor.spec` hard-coded "Facing +z" after one turn (the map's compass order is
    +x → +z → -x → -z, so -z turns to +x), and asserted the preview note's cabinet count and planned
    prop list as literals.
Applicable decisions and tests: D05 (cabinet dimensions determine capacity); G functional/spatial rows
Path allowlist, actual changed paths and user changes preserved: tests/unit/acrylic.spec.ts,
  tests/unit/cabinets.spec.ts, tests/unit/shop-layout.spec.ts, tests/e2e/shop.spec.ts,
  tests/e2e/shop-lod.spec.ts, tests/e2e/shop-editor.spec.ts. No source file changed: every one of
  these was a stale expectation, not a code defect, and that is stated rather than assumed.
Command, working directory, exit status (all in threejs/):
  - `npm test` → 0, **476 passed / 476** (38 files). The four legacy failures are gone because their
    fixtures now describe the layout that exists.
  - `npx playwright test tests/e2e/shop-editor.spec.ts --project=1280x800 --workers=1` → 0, 1/1
  - `npx playwright test tests/e2e/shop.spec.ts --project=1280x800 --workers=1` → 0, 1/1
  - `npx playwright test tests/e2e/shop-lod.spec.ts --project=1280x800 --workers=1` → 0, 3/3
Evidence paths: /tmp/unit3.log, /tmp/ed.log, /tmp/shop.log, /tmp/lod.log (session-local);
  counts quoted above. Editor screenshot from the suite: /downloads/shop-editor/editor.png
Negative case, expected failure before fix, observed result after fix: each fixture was run before
  and after; the before state is the failure recorded in P00 (`expected +0 to be close to 0.52`,
  `expected 2.1 to be 0.3`, `expected [ …(2) ] to have a length of 1`), the after state is green.
Independent tester / independent visual reviewer / owner decision reference: none available; the
  suites are the evidence and no reviewer is claimed.
Check that prior passing behaviors still work: the same three specs were green for their other
  assertions throughout; `shell.spec` and `save-regressions.spec` were re-run in P01a on this boot path.
New risk, unverified claim or deviation and disposition:
  - **A real environment finding, not a test bug:** writing `src/three/shop-layout.json` makes Vite
    restart its dev server, so the editor's "Save and Open 3D Preview" navigation can land on a closed
    port. The spec now reloads until the preview answers. On the owner's machine the same race exists
    and is invisible when the save is a no-op; it is recorded for P02a, where the editor contract is
    rewritten (validation at every size, 422 on a blocking issue).
  - `cabinetOf(format)` still answers with the first cabinet of a format. The fixtures now select by
    id where two cabinets share a format; the function itself is P02a's ("never select a cabinet by
    format alone").
Last good checkpoint, rollback and next executable check: commit for P01b; rollback = revert it (test
  files only); next check = P01c's rotated-support fixtures

---

## P01c • Oriented supports and editor persistence

```text
Entry ID / date / role / phase: P01c-1 / 2026-12-14 / orchestrator / P01
Source root / branch / HEAD / starting status and digest: /downloads/tidy, threejs-experiment, 0d16345
Plan revision and sections reread: edition 1.1 P01 item 3 and item 4, M05 correction, G spatial row
Observed behavior and exact code anchors:
  - Scatter zones were world-space rectangles with no rotation (`shop-layout.ts`), and the editor
    drew them unrotated (`editor.ts`, the scatter draw) whatever their support did.
  - `changeProp` scaled a zone by the *footprint* ratio of its host. `propFootprint` mixes rotation
    into width and depth, so turning a table rescaled its zone; and it moved zone `position[1]` by
    the top delta, which only makes sense for an absolute height.
  - A second, older check in `inspectLayout` (shop-layout-rules.ts:293) read `position` as a world
    centre and tested it against the support's bounding box - wrong for an attached zone and wrong
    for a turned host.
Applicable decisions and tests: D05; G spatial row ("world-space oriented footprints and contact
  surfaces within 5 mm"), P01 item 4's worked example
Path allowlist, actual changed paths and user changes preserved: src/three/shop-layout.ts,
  src/three/shop-layout-rules.ts, src/editor.ts, tests/unit/shop-layout.spec.ts,
  tests/e2e/shop-editor.spec.ts. `shop-layout.json` is unchanged: no zone is migrated by this
  change, and every existing zone still reads as a world zone.
Command, working directory, exit status (all in threejs/):
  - `npm run build` → 0
  - `npm test` → 0, **483 passed / 483** (12 in `shop-layout.spec.ts`, 7 of them new for P01c)
  - `npx playwright test tests/e2e/shop-editor.spec.ts --project=1280x800 --workers=1` → 0, 3/3
  - `npx playwright test tests/e2e/{shop,shop-lod,save-regressions}.spec.ts --project=1280x800
    --workers=1` → 0, 8/8
Evidence paths: /tmp/b3.log, /tmp/u4.log, /tmp/ed2.log, /tmp/reg.log (session-local), counts above
Negative case, expected failure before fix, observed result after fix:
  - the plan's worked example: 2 x 1 host, local centre (0.30, -0.10), size (0.40, 0.20), yaw 45,
    resized to 3 x 0.8 gives centre (0.45, -0.08), size (0.32, 0.16), yaw 45, and all four corners
    at centre + R(45) x (+-0.16, +-0.08). Unit-tested to 1e-9.
  - a corner inside the 45-degree host's bounding box and outside its turned top is rejected, and
    the same zone at the host's centre is accepted.
  - a zone 2 mm above its host, on a planned prop, on a prop that is not there, or attached to the
    floor is rejected with a reason.
  - through the editor: turn `table-1` 90 degrees, the map draws the zone at `rotate(-90 ...)`, the
    save writes `space: "support"` with a height offset under 1 mm, the zone's corners moved with
    the table, and turning it back lands within 1 mm of where it started.
  - the write endpoint: 403 (foreign origin, non-JSON), 428 (no precondition), 413 (over 128 KiB),
    422 (invalid layout), 409 (stale revision) - every one leaves the file byte-identical.
Independent tester / independent visual reviewer / owner decision reference: none available; the
  suites are the evidence. No owner decision was needed.
Check that prior passing behaviors still work: `shop`, `shop-lod`, `save-regressions` re-run green;
  the editor's original save/rotate/undo/redo/door journey still passes.
New risk, unverified claim or deviation and disposition:
  - **The whole browser suite has not been run on both projects.** P01's closeout asks for build,
    the complete unit suite and the affected browser suites at P01c; the affected suites are green,
    but the other ~45 specs were not re-run here because each boots the real page under software
    rendering and the suite takes hours. Recorded as pending, not as passing. This is the one thing
    standing between P01c and PASS.
  - Zones are attached on read and written attached on save, but no zone in the current layout has
    been migrated: they are all world zones today, and P05 is where the room's zones get placed
    against real supports.
  - `attachAllZones` runs on the editor's in-memory copy; the file changes shape the first time the
    editor saves after this commit (each zone gains `space`), which the loader accepts because
    `space` is optional.
Last good checkpoint, rollback and next executable check: commit for P01c on 0d16345; rollback =
  revert it (the layout file is untouched, so no data is involved); next check = P02a's catalogue

---

## P02a • Compute one catalogue — working checklist

Converted from PLAN.md P02a and the governing decisions. Each item records its own test, the
outcome and where the evidence is; nothing here is closed until that is filled in. Files are
relative to `threejs/`; `G/` = `src/game/`, `T/` = `src/three/`, `U/` = `tests/unit/`.

1. **Size-explicit catalogue. — DONE (2026-12-14).** `T/formats.ts` gains
   `createFormatCatalogue(percent)` and `clampTapePercent`, built from the new unscaled constants
   `TAPE_W_BASE`/`TAPE_H_BASE`/`TAPE_D_BASE`/`SLOT_PITCH_BASE` in `T/layout.ts`. `buildFormats` and
   `FORMATS` are the same formula at the page's scale, so today's numbers do not move.
   Test: `U/formats.spec.ts` (4 new): the catalogue at the page percent deep-equals `FORMATS`; at
   100% the standard tape is exactly the design sizes; every dimension grows with the percent; the
   clamp matches the URL's (400 → 150, 10 → 75, NaN → default, 124.6 → 125).
   Result: **unit 487/487, 38 files, build clean.** A mistake worth recording: the first attempt
   wrote `tests/unit/formats.spec.ts` with `>` and overwrote eight existing tests; caught by the
   suite count dropping from 483 to 479, restored from git, then appended. The lesson is the one
   already in `LESSONS_LEARNED.md` #25: a run that completes with a plausible number is the one
   nobody rechecks - here the file count stayed at 38 while a file's contents changed.
   **Behaviour-neutral check:** `/?shop=1&formats=all&tapeSize=150` re-captured at 04face0 gives
   exactly the P00 numbers - 269 draw calls, 296,652 triangles, 3,240 tapes, 200 placards, and the
   same per-cabinet slot counts. Evidence: `/downloads/evidence/P02a/04face0/`.
2. **Thread it. — DONE (2026-12-14).** `deriveCabinet`, `minimumCabinetFootprint`,
   `maximumCompartments`, `minimumShelfSectionHeight`, `resizeCabinetShelfSection` and
   `inspectLayout` take an optional catalogue (defaulting to the page's), and each derived
   `Cabinet` now carries `formatMetrics`, so `slotWorld`, `rowChannel` and everything downstream
   read the cabinet instead of the module-level catalogue. Behaviour-neutral check: the eight-cabinet
   preview at 04face0 and at this commit give identical counters (269 calls, 296,652 triangles,
   3,240 tapes, 200 placards).
3. **Identity. — DONE (2026-12-14).** `cabinetId(c)` is the only identity on the shop path:
   `cabinetOf(format)` now has no production caller (two unit tests use it as a shortcut for "the
   first standard cabinet"), and the editor's add-cabinet flow already mints `${format}-${n}`.
   Duplicate IDs are rejected by `inspectLayout`. The key test below pins the case that matters:
   two standard cabinets produce distinct keys.
4. **Board plan rows. — DONE (2026-12-14).** `planCabinetSlots` gives every row `cabinetId`,
   `bayIndex`, `slotCount` and `rowKey = cabinetId/bayIndex`, and every slot `homeKey =
   cabinetId/bayIndex/slotIndex`. Local bays run shelf-major; group = bay mod 32; colour =
   floor(group/4); symbol = group mod 4; the printed number is group + 1 (unchanged).
5. **Dense handles. — DONE (2026-12-14).** `buildSlotKeyMaps(plan)` returns `handleOf`, `keyOf` and
   the ordered slots, built from cabinet IDs in ordinal string order, then bay, then slot. Tested
   for bijection, for the exact order, for one home per slot, and for two cabinets sharing a
   format. Handles are local to the load and nothing persists them yet - that is P03a's save.
6. **Editor contract. — DONE (2026-12-14).** `src/editor.ts` refuses a save unless the draft is
   sound at every integer 100–150 (`firstBlockingAtAnySize`), and the POST does the same, returning
   422 with `{error, size}` where the error names the failing percent. The POST's write path uses the
   layout validated at 150 (it is re-validated at every other size before that). Also fixed while
   here: a save attempted while the first read had lost a race with the dev server restarting left
   the save button dead; the editor now re-reads before refusing.
7. **Frozen fixture counts. — DONE (2026-12-14).** `U/cabinets.spec.ts` carries the plan's table
   transcribed by hand and asserts every cabinet's slots-per-row at 150/125/100 and the two totals
   (2,120 / 2,600 / 3,264 preview, 3,240 / 3,944 / 4,960 all eight). **All six totals and all 24
   per-cabinet numbers match.**
8. **All 51 sizes. — DONE (2026-12-14).** `U/shop-layout.spec.ts` runs `inspectLayout` with its own
   catalogue at every integer percent 100–150 on the current JSON and collects any blocking issue;
   the list is empty.

Open questions this phase must answer in the record: whether `FORMATS` can be removed outright or
must stay for the factory route; and whether the editor's "add cabinet" flow can mint IDs at all
(the current JSON has five cabinets with no explicit id, which `cabinetId` resolves to their format).

**P02a status at 2026-12-14: all eight items are done.** build 0, **unit 494/494**, `shop-editor`
3/3 at 1280x800, and the eight-cabinet preview counters identical to P00 (269 calls, 296,652
triangles, 3,240 tapes, 200 placards). What P02 still owes is P02b (deliveries, the issue cursor,
deterministic restarts, intake packing) and P02c (rules, rewards, counters, the early-fill
regression) - neither is started.

---

## P02b • Introduce small deliveries

```text
Entry ID / date / role / phase: P02b-1 / 2026-12-14 / orchestrator / P02
Source root / branch / HEAD / starting status and digest: /downloads/tidy, threejs-experiment, a72d168
Plan revision and sections reread: edition 1.1 P02b items 1-5, M03 correction, B01 blocker
Observed behavior and exact code anchors:
  - There was no job at all: `board.ts` planned slots for the fixed board and the shop preview
    stocked every slot it had. Nothing fixed a campaign order, an issue order, a defect set or a
    batch size, so "what comes next" had no answer that could survive a reload.
Applicable decisions and tests: D04 (begin small, open cabinets progressively), D06 (a combo needs
  every existing row of its label group); B01's early-fill regression is P02c
Path allowlist, actual changed paths and user changes preserved: +src/game/shop-job.ts,
  +tests/unit/shop-job.spec.ts. No existing file changed; nothing wired into the live game yet.
Command, working directory, exit status (all in threejs/):
  - `npm run build` → 0
  - `npm test` → 0, **517 passed / 517** (39 files; 23 new)
  - `npx vitest run tests/unit/shop-job.spec.ts` → 0, 10/10
Evidence paths: /tmp/b6.log, /tmp/u7.log
What is built:
  - `createShopJob(cabinets, seed, {order})` is pure and returns a frozen-by-convention job: the
    campaign order (a saved order wins, unnamed cabinets are appended in ordinal id order, nothing
    is dropped), every row with its stable `rowKey`, capacity and home keys, the per-cabinet issue
    order (sorted then shuffled from `fork('issue-' + id)`), the defect set (`round(0.11 x
    capacity)`, no replacement, cycling rewind/sticker/paint from its own fork), `rowsByGroup` over
    *all planned rows* including those behind blinds, and the key<->handle maps from P02a.
  - `nextDelivery(cabinet, issued, limit)` hands back the next batch of at most 24, capped by the
    intake's own limit, and never discards the remainder; `remaining()` counts what is queued.
What the tests pin: same seed = same job (order, defects, keys); a different seed reshuffles without
  losing a tape; the two forked streams are independent; one row per bay with the row's capacity;
  group 0 spans eight rows and group 16 five rows at 150% with all eight cabinets (the plan's own
  example); the defect count and all three kinds; batches of 24, a partial tail, and an intake
  limit smaller than a batch.
**Intake packing (P02b item 4, the geometry half) - DONE 2026-12-14.** `intakeCells(zoneSize,
format)`, `intakeCapacity` and `packIntake(zoneSize, format, keys)` pack cells of the footprint plus
10 mm each side from the zone's minimum corner, order them by local z then x, fill every cell once
before any second layer, stack at most four, and hand back an `overflow` list rather than dropping
the remainder. Tested on a 1.6 x 0.6 table: 50 cells / 200 tapes for a standard tape, a 24-tape
batch spread over 24 cells on the bottom layer, four layers at one thickness each, and a 210-key
list returning 10 keys. Not yet: choosing *which* zone (table-1, table-2, other tables, then floor
zones in ordinal id order), which needs the layout's zones and the support frames - P03b.

**Delivery state and the advance predicate (P02b items 2 and 3) - DONE 2026-12-14.**
`initialDeliveryState`, `planDelivery(job, state, view, limit)` and `commitDelivery` are the whole
rule as data: an open prefix plus an issued count per cabinet plus one pending token. A refill comes
first and is allowed while the cabinet still has queued stock (a full but misfiled cabinet keeps its
queue); the next cabinet opens only when the queue is exhausted, every row matches, every issued
tape is seated and nothing is settling. The token names the cabinet and the issued count it was
planned against, so a stale one is dropped rather than replayed. Seven tests drive it through a
hand-controlled view: first batch then wait, a full-but-unissued cabinet still refilling, exactly
one advance, no advance on a short row or an outstanding tape, no cabinet past the end, and a stale
token.

Not built yet (the rest of P02b): the model-side inventory state (pending, loose, seated, held,
  carried, bench, with exactly one durable location per tape) - the `DeliveryView` above is the
  interface the model will implement in P03c - the zone choice (table-1, table-2, other tables,
  then floor zones in id order), the "return outstanding tapes" and "check cabinet labels" states,
  and the worldgen extraction.
Last good checkpoint, rollback and next executable check: commit for P02b-1 on a72d168; rollback =
  delete the two new files (nothing imports them); next check = the model's delivery state, then
  the early-fill regression from B01

---

## P02c • All rewards and counts

```text
Entry ID / date / role / phase: P02c-1 / 2026-12-14 / orchestrator / P02
Source root / branch / HEAD / starting status and digest: /downloads/tidy, threejs-experiment, 968b890
Plan revision and sections reread: edition 1.1 P02c (rules, progress and combo, one spool per row,
  the milestone ladder, achievement adaptations), M03, B01's early-fill blocker
Observed behavior and exact code anchors:
  - `model.ts` counted a fixed board: `SLOTS_PER_ROW`, `CABINET_BLOCKS` and a per-group row table
    baked into the module. There was no way to ask it about a job whose rows are 24 or 50 long, or
    whose group 16 spans five cabinets, so any reward computed from it would be a second, wrong
    calculator. The plan forbids an independent one.
Applicable decisions and tests: D06 (combo over every existing row), D05 (counts), D08 (variable row
  lengths), B01 (early fill)
Path allowlist, actual changed paths and user changes preserved: +src/game/shop-job.ts (rules
  appended), +tests/unit/shop-job.spec.ts (10 more tests). No existing behaviour changed; nothing
  wired into the live game yet, so the 512-tape room is untouched.
Command, working directory, exit status (all in threejs/):
  - `npm run build` → 0
  - `npm test` → 0, **523 passed / 523** (39 files)
  - `npx tsc --noEmit` → 0
Evidence paths: /tmp/p02c-build.log
What is built:
  - The rules as functions over one map (home key -> the group of the tape in it), so there is one
    calculator: `rowComplete` (every slot of the row correct, at the row's own capacity),
    `cabinetRowsComplete`, `comboComplete(job, group, seats)` (every *planned* row of the group,
    including rows behind blinds; a group with no rows in the job is never complete),
    `cabinetComplete`, `jobComplete`, `jobProgress` (correct / total / filed / misfiles, correct
    being the only number a display may show) and `cabinetProgress`.
  - A misfile is *filed* and never *correct*: it counts toward nothing and its row stays incomplete.
What the tests pin: a row with one wrong slot is incomplete while still counting as filed; a
  misfile is never correct; group 16 needs all five of its cabinets (four of five rows is not a
  combo); a group absent from the job is never complete; the job completes only when every row of
  every cabinet does; `cabinetProgress` on an unknown cabinet is null.

**B01's early fill, at the delivery rule - DONE 2026-12-14.** A hand-built three-cabinet job
  (`c0`/`c1`/`c2`, 25 tapes each) drives the real `planDelivery`/`commitDelivery`: A's last tape is
  seated and B opens with 24; with one tape outstanding nothing happens; when B is full and
  matching with 24 of 25 issued the plan is a **refill of `c1/0/24`**, not an advance; after it B
  is exhausted and C opens exactly once, and nothing further. The tape that used to be stranded
  now arrives before the cabinet is left behind.

Not built yet (the rest of P02c): the model itself - a `ShopJob` parameter on `createModel` so a
  row's capacity and a group's row list come from the job instead of the module constants, with
  legacy callers keeping the old board - the one-lifetime-spool-per-row-key rule, the combo streak
  and the milestone ladder in evaluation order (row -> combo -> cabinet -> job), the achievement
  adaptations for variable row lengths (By Hand, One Trip, One Stack, Two Walls, Top/Bottom, Clear
  Floor), and B01's same sequence through the real model across two reloads.
Last good checkpoint, rollback and next executable check: commits for P02c-1 and P02c-2 on
  968b890; rollback = drop the appended rules and ladder blocks plus the last 13 tests (nothing
  imports them yet); next check = `createModel` taking the job's membership (`ShopJob` parameter,
  legacy callers unchanged), then the achievements' variable-row-length adaptations, then B01
  through the real model across two reloads

**The milestone ladder (P02c item 3) - DONE 2026-12-14.** `evaluateMilestones(job, seats, state)`
  returns the events that just happened, in evaluation order - row (job order), then combo (group
  ascending), then cabinet (campaign order), then job - and the state to carry forward. Every
  milestone is keyed so it fires once for the life of the save; a row that is emptied and filled
  again produces nothing, which is the one-lifetime-spool-per-row-key rule. Tests: a single
  completed row earns its row and not its combo; a whole cabinet earns its rows before its cabinet
  and no combo it has not finished; seating the entire job produces exactly one job event, last,
  and one event per row, cabinet and group; re-evaluating the same seats is silent; emptying and
  refilling a row is silent too. `npm test` → 0, **526 passed / 526**; build 0; `tsc --noEmit` 0.

**One Trip's five-slot opportunity (P02c item 4, first half) - DONE 2026-12-14.**
  `chooseFiveSlot(job, safeIntakeCells)` takes the earliest cabinet in campaign order with a row of
  at least five slots and two safe intake cells, lowest local bay on a tie, and reserves home slots
  0-4 in ascending order; `withFiveSlotQueue` prefixes those five keys to that cabinet's shuffled
  queue once, keeping every other key's relative order, and is idempotent. With fewer than two
  intake cells, or a job with no such row, it reserves nothing and the badge is unavailable rather
  than blocking progression. Three tests: the choice and its reservation; the prefix and the
  untouched remainder, twice; and a four-slot job reserving nothing. `npm test` → 0,
  **529 passed / 529**; build 0; `tsc --noEmit` 0.

Not built yet (the rest of P02c): the model itself (`createModel` taking the job's membership, with
  legacy callers keeping the old board), the other achievement adaptations (One Stack's four from
  one original stack, Two Walls on two distinct cabinet IDs, Top/Bottom within one cabinet, Clear
  Floor's floor-rooted condition, By Hand at the full row, Clean Finish disqualification), the
  combo streak, the cart/tray/ceiling totals from paid keys, and B01 through the real model across
  two reloads.

**The model takes the job's shape (P02c item 1) - DONE 2026-12-14.** `createModel(board, options?)`
  now takes `capacity`, `rowsOfGroup`, `cabinets`, `jobRows` and `total`, every one defaulting to
  what the 512-tape room already does, so `createModel(board)` is unchanged - the whole existing
  suite passes untouched. Completeness is asked at the row's own capacity instead of
  `SLOTS_PER_ROW`, the slot bound is the row's capacity, a combo's requirement can name rows the
  board does not hold (behind a blind) and an empty requirement never completes, the Cabinet
  milestone can come from the job's cabinets, and the job milestone from the job's rows. Four
  tests drive a shop-shaped board of 24-, 50- and 24-slot rows: capacity respected (and a slot past
  it refused), a combo held back by a row behind a blind, the combo/cabinet/job ladder completing in
  order once the last row lands, and an empty requirement earning nothing. `npm test` → 0,
  **533 passed / 533**; build 0; `tsc --noEmit` 0.

Not built yet (the rest of P02c): the remaining achievement adaptations (One Stack's four from one
  original stack, Two Walls on two distinct cabinet IDs, Top/Bottom within one cabinet, Clear
  Floor's floor-rooted condition, By Hand at the full row, Clean Finish disqualification), the
  combo streak, the cart/tray/ceiling totals from paid keys, and B01's sequence through the real
  model across two reloads.

**The eleven badges, asked of a shop (P02c item 4, second half) - DONE 2026-12-14.**
  `src/game/shop-achievements.ts` evaluates the same eleven ids against a shop's facts, with the
  plan's adaptations: By Hand wants the row at its own length; One Trip wants five matching tapes
  from one uninterrupted carry load, or the row's whole length when it is shorter than five; One
  Stack wants four from one original stack, or the whole row when it is shorter than four; Two Walls
  becomes **Two Cabinets** (two distinct cabinet ids); Top and Bottom wants both ends of *one*
  cabinet; Clear Floor wants the last delivery issued, at least one real removal and nothing
  floor-rooted left; Clean Finish is still denied by any misfile. The file imports the room's
  catalogue instead of restating it, and the first test pins the two id lists to the same order, so
  a badge can never drift out of the save. Seven tests. Persisting these facts is P03a's schema
  work; nothing here touches a save.

**Spools: one per distinct row, spent once (P02c item 5) - DONE 2026-12-14.** `shopLedger(paidKeys,
  ownedPrices, ceiling)` reads totals from the keys rather than a running counter: `rows` is the
  size of the distinct paid set (so emptying and refilling a row pays nothing more), the ceiling is
  the job's own row count, and `available` is rows minus owned prices and never negative.
  `canBuy(ledger, item, owned)` refuses a repeat purchase, a zero-price item and one the balance
  cannot cover. Three tests, including paying twice for the same key and a purchase the balance
  cannot cover. `npm test` → 0, **543 passed / 543** (40 files); build 0; `tsc --noEmit` 0.

Not built yet (the rest of P02c): B01's sequence through the real model across two reloads (the
  delivery-rule half is done; the model half needs the inventory state below), and the combo
  counters on the notebook page, which read from the ladder once P03c wires it.

**A row refuses the wrong format (P02c item 2, first half) - DONE 2026-12-14.** `ModelOptions` gains
  `accepts(rowIndex, tape)`; when it says no, `file` refuses with the new `wrong-format` reason and
  nothing moves - not a misfile, no milestone, no credit. The room has one format, so the default
  accepts everything and its group alone decides a misfile, which is why the existing suite did not
  change. Two tests on a shop-shaped board: a transparent tape refused in a standard row and a
  standard tape refused in a transparent row, with the right-format filing still seating; and a
  wrong *group* in the right format still seating as a silent misfile that earns nothing.
  `npm test` → 0, **545 passed / 545** (40 files); build 0; `tsc --noEmit` 0.

**The model-side inventory, one durable place per tape (P02b, the model half) - DONE 2026-12-14.**
  `src/game/shop-inventory.ts`: a tape is in exactly one of pending (an intake cell), loose (a
  surface), seated (a home key), held, carried (one of the five slots) or bench, and the map is the
  only thing that says where. Every transition refuses rather than overwrites: a second tape in one
  intake cell, a second tape in the hand, a sixth carried tape, a slot number outside the five, a
  second tape in one home key, and a pending tape jumping straight into a row all change nothing and
  return false. `seatsOf(inventory, groupOf)` is the `JobSeats` the P02c rules read, so the model's
  counters come from this map rather than a parallel count, and `outstandingIn` / `seatedIn` /
  `knownIn` are what the delivery predicate asks. Six tests, one per refusal plus the bench round
  trip. `npm test` → 0, **551 passed / 551** (41 files); build 0; `tsc --noEmit` 0.

Not built yet: the zone choice (table-1, table-2, other tables, then floor zones in id order - needs
  the layout's zones and the support frames, P03b), the "return outstanding tapes" and "check
  cabinet labels" states, the worldgen extraction, and B01's sequence through the real model across
  two reloads (the inventory and the rules it needs are now both in place, so that test is the next
  executable step).

**B01 through the real model, across a reload (P02c's last item) - DONE 2026-12-14.**
  `tests/unit/shop-b01.spec.ts` drives the reviewer's case through `createModel`, the inventory and
  the delivery rule rather than the rule alone: three 25-slot cabinets A, B, C on one group. A's
  first batch of 24 is filed, the refill of `c0/0/24` arrives, and B opens with 24. Then A's first
  tape is carried into B's empty 25th slot, so B is full and matching with its own queue still
  holding a tape - the exact state that stranded stock. The shop issues `c1/0/24` rather than opening
  C; that tape cannot seat until the borrowed one goes home, and while it is outstanding the shop
  offers nothing; once the borrowed tape is back in A and the 25th takes the freed seat, C opens
  exactly once. A model rebuilt from the same board and inventory mid-run reports the same progress
  and no milestone twice (the save's ids are restored, so the reload is a restore and not a grant),
  and after the second reload the next delivery is C's first batch. `npm test` → 0, **552 passed /
  552** (42 files); build 0; `tsc --noEmit` 0.

**P02c is complete** as far as its own outcomes go: the rules over what is seated, the milestone
  ladder in evaluation order once each, One Trip's reservation, the eleven badges adapted to shop
  rows, spool totals from paid keys, the format refusal, the inventory with one durable place per
  tape, and B01 end to end. What is left in P02 overall is P02b's zone choice (table-1, table-2,
  other tables, then floor zones in id order - it needs the layout's zones and support frames, which
  is P03b's work), the "return outstanding tapes" and "check cabinet labels" states, and the
  worldgen extraction.

**Which zone a delivery lands on (P02b item 4, the ordering half) - DONE 2026-12-14.**
  `orderIntakeZones(zones)` implements the plan's preference exactly: table-1, then table-2, then any
  other table in ordinal id order, then floor zones in ordinal id order, with a zone the layout does
  not have skipped rather than treated as an error. Ordinal means the number the id ends in, so
  `table-10` follows `table-2` instead of preceding it. `pickIntakeZone(zones, format, keys)` hands
  the batch to the first zone whose `packIntake` takes it whole, and when no zone can, to the most
  preferred one with the remainder returned as overflow - the shop never drops a tape. Three tests:
  the full ordering with a missing table-1, a floor-only layout, and a 5,000-tape batch whose
  placements plus overflow still add up to 5,000. `npm test` → 0, **555 passed / 555** (42 files);
  build 0; `tsc --noEmit` 0.

**The two prompts (P02b's last states) - DONE 2026-12-14.** `shopPrompt(inventory, cabinetId,
  exhausted, rowsMatch)` returns "Return outstanding tapes" with the count while any of that
  cabinet's tapes is loose, held or carried, "Check cabinet labels" when the cabinet is exhausted and
  its rows still do not match, and nothing otherwise. Pending stock in the intake is deliberately not
  outstanding, so the prompt stays quiet while a batch arrives. Two tests cover each prompt, the
  quiet case, and that another cabinet's stock never prompts for this one. `npm test` → 0,
  **557 passed / 557** (42 files); build 0; `tsc --noEmit` 0.

What is left in P02: the worldgen extraction proper - building the shop's `Board` from a `ShopJob`
  (rows sized by each row's capacity, one tape per home key with the job's defects, the job's
  groups) - which is the piece that lets P03c run the model on a real shop. Everything it needs now
  exists and is tested; the extraction is the next executable step.

**The shop's board, built from the job (P02b, the worldgen extraction) - DONE 2026-12-14.**
  `src/game/shop-worldgen.ts`: `shopBoard(job, {surface})` builds a `Board` with one row per planned
  row at that row's own capacity, one tape per home key carrying the row's group and the job's
  defect, every tape loose on the given surface, and a home-key <-> tape-id map. Ids are assigned in
  job order, so a rebuild of the same seed lands on the same ids - the property a reload needs.
  `shopModelOptions(job)` hands `createModel` the five shape options (capacity, rowsOfGroup,
  cabinets, jobRows, total) from the job, which is what makes the model run a shop at all. Three
  tests: rows and capacities; every key named once with the right group and defect (358 defects at
  seed 424242); and two rebuilds producing identical maps. `npm test` → 0, **560 passed / 560** (43
  files); build 0; `tsc --noEmit` 0.

**That gap is closed.** The end-to-end test is back with the `rowKey` prefix its first version
  needed: a whole cabinet of the real 424242 job is arrived, picked up, seated and filed through
  `shopBoard` + `createModel` + the inventory, every row of it completes, the Cabinet milestone fires
  once, the job does not, and there are no misfiles. `npm test` → 0, **561 passed / 561** (43 files).

---

## P03a • Storage and migration boundary

```text
Entry ID / date / role / phase: P03a-1 / 2026-12-14 / orchestrator / P03
Source root / branch / HEAD / starting status and digest: /downloads/tidy, threejs-experiment, cdf7af9
Plan revision and sections reread: edition 1.1 P03a (storage, boot order, the record's fields, the
  durable run evidence), plus its own file allowlist
Observed behavior and exact code anchors:
  - There was no shop record at all. `save.ts` is the v1 room key, `save-v2.ts` a format-shaped
    experiment, and neither has a shop's rows, keys, carry slots or delivery state.
Applicable decisions and tests: D09/D10 (profiles and the route), the plan's record and validation
  lists, P01a's resume-at-saved-size rule
Path allowlist, actual changed paths and user changes preserved: +src/game/sha256.ts,
  +src/game/shop-save.ts, +tests/unit/sha256.spec.ts, +tests/unit/shop-save.spec.ts. No existing file
  changed; `src/main.ts` is deliberately untouched, because the plan says to develop the reader and
  writer independently before enabling the route.
Command, working directory, exit status (all in threejs/):
  - `npm run build` → 0
  - `npm test` → 0, **573 passed / 573** (45 files; 12 new)
  - `npx tsc --noEmit` → 0
Evidence paths: /tmp/p03a-build.log
What is built:
  - **SHA-256 in the repository** (`sha256.ts`), synchronous, with `canonicalJson` (recursively
    sorted keys, undefined dropped) and `hashOfJson`. Verified against FIPS 180-4's own vectors for
    the empty string, "abc" and the two-block message.
  - **The v3 record** (`shop-save.ts`): key `tidy-tapes-3d-shop-v3`, version 3, rules 1, revision,
    savedAtMs, layoutHash, jobHash, sizePercent, seed, settings, lifetime, run. `run` carries the
    elapsed seconds, cabinet order and open prefix, issued counts, repaired keys, five ordered carry
    slots, seated pairs, loose poses with unit quaternions, stack membership, camera, per-run
    milestone sets and the pending delivery token. `lifetime` carries paid row keys, owned skills,
    flags, achievements with timestamps, progress and play seconds.
  - **The boundary**: `encodeShopRecord` measures UTF-8 bytes and refuses over 4 MiB *before* any
    write; `decodeShopRecord` refuses in cost order - oversize, truncated JSON, version, rules,
    revision, shape, then (when the caller has the job) every reference: unknown keys, one tape in
    two places, a cabinet issued more than it holds, and a `jobHash` that does not match. Each comes
    back as a named `RecoveryReason`, never a partial run.
  - **Both hashes**: `jobHashOf` over rules and generator version, seed, cabinets in order with
    formats and rows, and every row's key, group and capacity; `layoutHashOf` normalises cabinet and
    prop order by id, so file order alone cannot invalidate a save.
What the tests pin: a round trip; oversize refused at encode and at decode; truncated, wrong
  version, wrong rules, bad revision; a non-unit quaternion; one tape in two places; an unknown key;
  an over-issued cabinet; a foreign `jobHash`; the job hash stable per seed and moving with the seed;
  the layout hash ignoring order and noticing a change.
**The acts, the loads and the pending token (P03a, second increment) - DONE 2026-12-14.**
  `run.acts` carries `everMisfiled` (cumulative), `misfileRecovered` and `longCarryFiled` as
  non-negative integers, unique row-key lists for By Hand, One Trip and One Stack, per-cabinet
  top/bottom flags, and per-placement facts (`path` hand|carry|batch, nullable `carryLoadId`, finite
  non-negative `distanceM`) with the keys that still carry an uncorrected mistake - current
  placement only, which is why they are cleared on removal. `run.loads` is the monotonic ledger:
  `nextLoadId`, the active load or null, and each load's ordered keys and frozen credited row.
  Validation refuses a negative distance, a reused load id, an active load that is not in the
  ledger, and a load id at or past `nextLoadId`. `recheckPendingDelivery` applies a token only when
  the cabinet still exists and the expected issued count still holds (an advance must also still be
  the current cabinet); otherwise it is dropped as stale, never replayed. Three tests. `npm test` →
  0, **576 passed / 576** (45 files).

**The writer discipline (P03a, third increment) - DONE 2026-12-14.** `markDirty`, `autosaveDue`,
  `markWriting`, `acknowledge`, `freezeAutosave` and `flushNow` are a state machine with the clock
  handed in, so the timing is tested without a browser and the caller keeps its own timers. One
  serialized writer: a generation is written only while nothing is being written, only the newest
  generation is acknowledged, and a write that comes back for a generation the record has moved past
  freezes autosave rather than clobbering it. A flush happens after 250 ms of quiet or 1 s from the
  first dirty edit, whichever is first - so a burst writes once and a player who never stops filing
  still gets a save a second in. Four tests, including the never-quiet case and the stale writer.
  `npm test` → 0, **580 passed / 580** (45 files).

**The boot order and the recovery view (P03a, fourth increment) - DONE 2026-12-14.**
  `planShopBoot(input)` is one pure decision so the page cannot take the steps in a different order:
  read the v3 envelope first, then the size. A valid saved size wins when no explicit size is
  present; a conflicting or invalid `?tapeSize=` enters recovery *without writing* and carries
  `offerResumeAt` so the view can offer Resume at the saved size; with no record a valid request is
  used, else 150; a broken record comes back with its own named reason. `suppressesWrites(plan)` is
  true for every recovery, which is what keeps a broken file from being overwritten. `recoveryViewFor`
  / `canStartFresh` hold the view's own rule: a fresh job is only offered once a working export
  exists. Four tests: fresh at a request or at 150, resume and both size refusals, truncated and
  foreign-job records with writes suppressed, and the export-before-fresh rule. `npm test` → 0,
  **584 passed / 584** (45 files).

Not built yet: the v1 explanation on first shop visit as page copy, the guarded storage getters and
  profile lock in `src/main.ts`, and the route wiring behind `/?playShop=1` - which is where
  `src/main.ts` enters the allowlist.
Last good checkpoint, rollback and next executable check: commit for P03a-1 on cdf7af9; rollback =
  delete the two new source files and the two specs (nothing imports them); next check = the acts
  and placement facts, then the pending-delivery recheck

**The route, wired and verified through its real entry (P03a, fifth increment) - DONE 2026-12-14.**
  `src/main.ts` gains a `?playShop=1` branch that takes the plan's order: select the route, guard the
  storage getters with the existing probe, read the v3 envelope, decide the size through
  `planShopBoot`, and only then render. Nothing on the path writes. A fresh profile gets a boundary
  screen that names its size and explains, when a v1 record exists, that the room keeps its own save
  under its own key and that this profile starts empty; a resumable profile gets its revision, size,
  paid spools and seated count; anything broken goes to the existing recovery screen with Retry,
  Export the original, Resume at the saved size when there is one, and Open the original room. The
  room's own route, its key and its recovery are untouched, and the branch sits before `probe` so no
  other route's behaviour changes.

Browser evidence, `evidence/P03a/` (six scenarios, 1280x800, DPR 1, real dev entry, zero page
  errors in every one, and localStorage byte counts unchanged in every one):

| scenario | address | shown | actions |
|---|---|---|---|
| shop-fresh | `?playShop=1` | The shop is ready for a new run, at 150% | Open the original room |
| shop-v1-explained | `?playShop=1`, v1 key present | the same, plus the separate-profiles explanation | Open the original room |
| shop-resume | `?playShop=1`, valid v3 | The shop found your run: revision 4 at 100%, 1 spool, 0 seated | Open the original room |
| shop-broken | `?playShop=1`, truncated v3 | recovery, `truncated`, file unchanged | Retry, Export the original, Open the original room |
| shop-conflict | `?playShop=1&tapeSize=150`, v3 saved at 100% | recovery, `size-conflict`, offers Resume at 100% | Retry, Export, Resume at 100%, Open the room |
| room-still-boots | `/` with a v3 record present | the room, ready | — |

  The room's only console output is the known r186 `PCFSoftShadowMap` downgrade recorded in P00
  (P04, his eyes). `npm test` → 0, **584 passed / 584**; build 0; `tsc --noEmit` 0.

**P03a is complete.** What is deliberately absent is the shop's own screen: the plan puts it in
  P03c, and this increment proves the storage boundary rather than the shop. Next: P03b's real
  scene, controls and collisions.

---

## P03b • Scene, physics, access and rendering

```text
Entry ID / date / role / phase: P03b-1 / 2026-12-14 / orchestrator / P03
Source root / branch / HEAD / starting status and digest: /downloads/tidy, threejs-experiment, 228ed84
Plan revision and sections reread: edition 1.1 P03b items 1-5
Observed behavior and exact code anchors:
  - `bootShop` in `src/shop-view.ts` built the renderer, scene, camera, fog, rig, ink pass, room,
    resize listener and loop itself. A second shop route would have had to copy all of it, which is
    exactly the second renderer and second loop the plan forbids.
Applicable decisions and tests: D09/D10, the plan's one-renderer-one-loop rule, P00's counters
Path allowlist, actual changed paths and user changes preserved: +src/three/shop-scene.ts,
  ~src/shop-view.ts (construction replaced by the kit; stocking, cameras, LOD and the `__SHOP__`
  handle untouched). No other file changed; the room route is not touched.
Command, working directory, exit status (all in threejs/):
  - `npm run build` → 0
  - `npx tsc --noEmit` → 0
  - `npx playwright test tests/e2e/shop.spec.ts` → 6 frames and the derived table pass
  - `npx playwright test tests/e2e/shop-lod.spec.ts tests/e2e/shop-editor.spec.ts` → 7 passed, 5
    skipped (the 1920x1080 variants the project skips), 1.6 min
Evidence paths: /tmp/p03b-shop.log
What is built:
  - `createShopScene({container, capture, keepRig, bare, exposure, sunIntensity})` owns the one
    renderer (software-friendly settings, `info.autoReset = false` for the multipass counters, the
    PCF shadow map), the scene with its fog, the camera at `PLAYER_FOV`, the lighting rig with the
    plan's widened sun shadow camera, the `capture && !keepRig` light pruning, the `InkPass`, the
    room from `buildShopScene`, the resize listener and the single `requestAnimationFrame` loop.
  - The caller supplies two callbacks - `onCamera` for what the camera should be this frame and
    `onFrame` for its own per-frame work - and `start()` begins the loop. `stats()` reads draw
    calls, triangles and mean frame time from the composite, and `frames()`/`ready()` are what the
    evidence harness waits on.
What the tests pin: the preview's behaviour is unchanged - the same six frames, the same derived
  cabinet table, the same LOD submissions and the same editor contract, all through the extracted
  kit rather than through its own construction.
Not built yet: the game's own shop mode (a validated plan, job, surfaces, obstacles, pools and
  storage supplied to the same kit), the shop-dimension controller with its furniture, the rotated
  collider frame, the home-key to instance draw mapping, the loose-tape budget and the frame
  instrumentation.
Last good checkpoint, rollback and next executable check: commit for P03b-1 on 228ed84; rollback =
  delete `shop-scene.ts` and restore the construction in `shop-view.ts`; next check = the game's shop
  mode on the extracted kit

**The shop's own route boots the room (P03b, second increment) - DONE 2026-12-14.** `bootShop` takes
  `{play, note}`: in play mode walking is on unconditionally, the preview's stocking controls and
  layout note are gone, the handle is published as `__SHOP_PLAY__` rather than `__SHOP__` so the
  evidence harness cannot grant progress through a preview control, and the storage boundary's
  verdict is shown as one HUD line. `?playShop=1` now goes: storage boundary, then the shop itself.

Browser evidence, `evidence/P03b/` (1280x800, real dev entry, **zero page errors** in all four):
  the fresh profile and the resumed profile both boot at the spawn (0.8, 1.62, 4.3) with the note
  naming the profile, six active cabinets, 2,120 stocked tapes, **261 draw calls / 222,284
  triangles** through the extracted kit. The screenshots show the room with its cabinets stocked,
  the tables, lamp, plant, the ink outlines and the sun's shadows - the shop as something to look at
  and walk through, which is what P03b was asked for before any polish.

The two `?camera=row` / `?camera=bench` presets did not take effect (the eye stayed at the spawn),
which is a naming mismatch between those two slugs and `SHOP_CAMERAS`, not a rendering fault; the
spawn frames are the evidence above. Not built yet: stocking from the job rather than the whole
catalogue, the shop-dimension controller with its furniture and the rotated collider frame, the
home-key draw mapping, the loose-tape budget and the frame instrumentation.

**Camera names resolve (P03b, third increment) - DONE 2026-12-14.** `findShopCamera(wanted)` matches
  a full name, the name without its ordinal, or a prefix of either, and both the address
  (`?camera=`) and `setCamera` go through it. So `?camera=row` now finds `07_row` and `?camera=bench`
  finds `05_bench`, which is what the two evidence slugs were asking for. Verified in the browser:
  the row frame reports the eye at (-2.15, 1.72, -3.10), exactly `07_row`'s position, and the bench
  frame at (1.1, 1.45, -3.6), `05_bench`'s. The row frame is the close view of one cabinet's rows
  with their tapes and placards, 167 draw calls and 1,030,736 triangles - the close-up count that
  P00 already recorded as over the 900k cap at `07_row`, which is P03d's problem and not a
  regression here.

**The room stocks the job, not the catalogue (P03b, fourth increment) - DONE 2026-12-14.**
  `planFromJob(job)` builds the same `BoardPlan` the preview's `planCabinetSlots` builds - rows with
  their key, group, capacity and cabinet bay, slots with their home keys - from `ShopJob`, so the
  stocking loop is one loop for both routes and the game shows exactly the rows the job has. The
  play route builds the job from the record's seed on a resume and a fresh seed on a new profile.
  Two things this caught: the loop indexes cabinets by their index in the whole catalogue, so the
  play route must hand it the whole catalogue rather than a filtered subset (a filtered list gave an
  undefined cabinet and a `formatMetrics` crash on first boot); and with the job covering all eight
  cabinets the play route now stocks 3,240 tapes at 269 draw calls and 296,652 triangles - the same
  numbers P00 recorded for the eight-cabinet preview, which is the check that the job path and the
  catalogue path describe the same room. Browser: ready in one shot, zero page errors, board
  problems 0. `npm run build` -> 0; `tsc --noEmit` -> 0.

Not built yet in P03b: the controller on the shop's rotated colliders, the home-key to instance draw
  mapping (picks and moves), the loose-tape budget and the frame instrumentation.

**Contact in the box's own frame (P03b, fifth increment) - DONE 2026-12-14.** `Collider` gains an
  optional `centre`, `half` and `yaw`; `toColliderLocal` / `fromColliderLocal` / `resolveCircle` are
  exported from `player.ts` so the walker, the tape physics and the pick rays can share one frame
  instead of three drifting copies. Contact is resolved in the box's own frame - a circle inside
  leaves by the shorter way out, a circle outside is pushed along the true edge - and the
  axis-aligned `min`/`max` stay as the broad phase only. The walker's axis-separated resolver keeps
  its sliding for axis-aligned boxes and hands turned ones to `resolveCircle`. `shop-room.ts` now
  emits turned props (tables, benches, stools, plants) with their own frame, so a table at 45
  degrees stops a player at its real edge rather than at its bounding box.
  Four new tests in `tests/unit/player.test.ts`: the local/world round trip; a circle kept out of
  the true shape at 0, 45 and 90 degrees; a corner of the bounding box that is free air when the box
  is turned, with the rotated long edge still solid; and a walker walking into a turned table,
  stopping south of it rather than inside it. `npm test` -> 0, **588 passed / 588** (45 files);
  build 0; `tsc --noEmit` 0; the play route boots with zero page errors and the same 3,240 tapes /
  269 calls / 296,652 triangles.

Not built yet in P03b: the home-key to instance draw mapping (picks and moves), the 64 loose-tape
  budget with its refusal, and the frame instrumentation. The cabinets' own colliders are still
  axis-aligned, which is correct for them - every cabinet in the layout faces along an axis - and
  the plan's paired-cabinet and narrow-aisle checks are P03d's evidence run.

**The 64 loose-tape budget (P03b, sixth increment) - DONE 2026-12-14.** `LOOSE_LIMIT` (64),
  `LOOSE_LIMIT_MESSAGE` ("File a loose tape to make space"), `looseCount`, `canDrop` and
  `dropRefusal` in `shop-inventory.ts`. A tape at rest on a surface is counted once; a tape in hand
  is not loose yet, so the budget is asked of the floor. At the limit only a drop that would add a
  65th is refused - pickup, carrying, shelving and restoring all still work, which is the rule that
  keeps a player from being trapped holding something. One test walks 63 to 64, shows the refusal
  and its exact message, frees capacity by filing a tape, drops again, and checks the refused tape
  was still in the hand rather than lost. `npm test` -> 0, **589 passed / 589** (45 files); build 0;
  `tsc --noEmit` 0.

Not built yet in P03b: the home-key to instance draw mapping (picks and moves through
  `CassettePools`), and the frame instrumentation.

**Home key to instance, both ways (P03b, seventh increment) - DONE 2026-12-14.** `createTapeIndex(pools)`
  in `shop-scene.ts` is the one route from a home key to the tape's handle and on to its format's pool
  instance, with the reverse for picks: `handleOf`, `homeOf`, `instanceOf`, `tapeAt`, `place`,
  `move`, `hide`, `placed`, `keys`. One map each way, so a move is a single write on both sides and a
  pick cannot find a tape that has already gone somewhere else; a hidden tape keeps its handle and
  loses its reverse lookup, which is what "not on the board" means. The game route builds the index
  while it stocks and exposes it as `__SHOP_PLAY__.tapeIndex`. Four unit tests: place and both
  directions; a move; the two refusals (one handle in two keys, two tapes in one key); hide and
  re-place. Browser: 3,240 keys placed, `standard/0/0` -> handle 0 -> instance 0 of the standard
  pool -> `standard/0/0` again, an unknown key answering null, and the same 269 draw calls and
  296,652 triangles with zero page errors. `npm test` -> 0, **593 passed / 593** (46 files); build 0;
  `tsc --noEmit` 0.

Not built yet in P03b: the frame instrumentation.

**The frame instrumentation (P03b, eighth increment, and P03b complete) - DONE 2026-12-14.**
  `shop-scene.ts` clamps one frame to `MAX_FRAME_MS` (50 ms) before any caller sees it, disposes the
  room with the renderer, and forces the context loss a rebuild needs. `shop-view` exposes
  `__SHOP_PLAY__.instrument`: `move(homeKey, x, y, z)` writes a matrix through the pools, `boxOf`
  reads the box back **from the pool's own instance matrix** (so it cannot agree with a separately
  recomputed layout box while disagreeing with the screen), `canvases()` and `listeners()`.
  `tests/e2e/shop-play.spec.ts` proves it through the real entry at 480x270: one canvas, 3,240 keys
  placed, a moved `standard/0/0` whose reported centre lands within 2 cm of (1.5, 1.25, 2.0), a
  resize that keeps one canvas and the same stock, and **ten cycles of navigation with identical
  draw calls (194, min = max)**, one canvas each time and no page errors.

**P03b is complete** apart from the shop-dimension furniture work the plan lists under item 2, which
  needs the bought-furniture surfaces P05 introduces; the colliders, the rotated frame, the budget,
  the mapping and the instrumentation are all in and tested. `npm test` -> 0, **593 passed / 593**
  (46 files); build 0; `tsc --noEmit` 0. Art is untouched: nothing in P03b changed a material, a
  light, a colour or the layout.

---

## P03c • Play, repair and progression

```text
Entry ID / date / role / phase: P03c-1 / 2026-12-14 / orchestrator / P03
Source root / branch / HEAD / starting status and digest: /downloads/tidy, threejs-experiment, cb88efc
Plan revision and sections reread: edition 1.1 P03c items 1-4 and the small browser fixture
Observed behavior and exact code anchors:
  - The play route drew a stocked room and had no model behind it: a tape existed as an instance and
    nowhere else, so nothing could be counted, taken or filed.
Applicable decisions and tests: D05-D08, the P02 model and its rules, P03a's record, P03b's index
Path allowlist, actual changed paths and user changes preserved: ~src/shop-view.ts only. No existing
  behaviour changed; the preview path is untouched and the room route is not touched.
Command, working directory, exit status (all in threejs/):
  - `npm run build` -> 0
  - `npx tsc --noEmit` -> 0
Browser probe on the real route (480x270, capture mode), zero page errors:
  - start 3240/3240, pick('standard/0/0') -> 3239/3240 and the tape reads held, place back ->
    3240/3240. A placement into an occupied slot was refused and left the tape in hand. milestones
    reports 0/0/0/false because the board starts already stocked - milestones fire on filing, and the
    delivery flow that starts the board empty is the next increment.
What is built: the play route builds the shop's Board from the job, creates the model with the job's
  shape (shopModelOptions), seeds the inventory seated from the same keys the render uses, and
  exposes __SHOP_PLAY__.game with progress, milestones, pick, place and where. A pick unshelves in
  the inventory and the model; a place seats in both and rolls the inventory back if the model
  refuses - so the two cannot drift apart by construction rather than by discipline.
Not built yet: the delivery flow (an empty board, batches arriving, the advance predicate driving the
  next cabinet), real input (raycast pick, B to file, carry slots, Q throw), the repair loop, the
  notebook and unlocks, the shop-mini fixture, and the journey evidence the plan asks for.
Last good checkpoint, rollback and next executable check: commit for P03c-1 on cb88efc; rollback =
  revert src/shop-view.ts to the P03b state (the game handle is additive); next check = the delivery
  flow, so a fresh profile starts with its first batch rather than a full room

**The delivery flow (P03c, second increment) - DONE 2026-12-14.** The play route now starts with an
  **empty room** and takes its stock from the job's queue through the same rule the tests have held
  since P02b: `planDelivery` -> `arrive` -> `commitDelivery`, with `seated`/`outstanding`/`rowsMatch`
  read from the inventory. Queued tapes keep their instance and are drawn at zero scale, so a tape
  that has not arrived is neither visible nor a second pool; arrived tapes are laid out on the
  `table-1` surface so there is something to pick up. `__SHOP_PLAY__.game` gains `deliver()`,
  `delivery()` and `pending()`.

Browser probe on the real route (480x270, capture mode, zero page errors): a fresh profile reads
  **0/3240**, the first delivery issues 24 with one cabinet open, 24 tapes wait on the intake table;
  picking one and filing it into its own slot gives **1/3240** with the tape reading `seated`; asking
  for another delivery returns nothing while 23 tapes are still outstanding, which is the advance
  predicate doing its job rather than a shortcut. `npm run build` -> 0; `tsc --noEmit` -> 0.

Not built yet: real input (raycast pick against the front planes with the 1.05 m reach, B to file
  from carry slots, Q throw, Esc release), the repair loop, the notebook and unlocks, the shop-mini
  fixture and the journey evidence.

**Real input, wired but not yet verified (P03c, third increment - PARTIAL, 2026-12-14).**
  Wired in the play route, all through real events: pointermove keeps the pointer's NDC position,
  pointerdown (left button) either picks the tape under the pointer or files the held tape into the
  aimed slot, KeyB files the carry slots into the aimed bay, KeyQ puts the held tape down and Escape
  returns it to the slot it came from. Aim is resolved against the same slotWorld positions the
  renderer writes, with the plan's 1.05 m shelf reach and the nearest slot to the ray winning; a
  pick raycasts the pools' own instanced meshes and resolves shell, decal, hull or flash to a format
  and an instance, then through the tape index to a home key. Every stocked key is now in the index
  whether or not it has arrived, so a tape on the intake table can be picked like any other.

What is not proved: the evidence probe looks the diagnostic camera at a pending tape, projects it,
moves the real pointer there and clicks - and underPointer() still comes back null, so the click does
  nothing and the tape stays pending. Two causes were ruled out (a non-recursive raycast, and
  resolving a hit through shells.indexOf which misses decals); the projection also returns the same
  screen point for two different tapes, which points at the instance matrix screenPointOf reads
  rather than at the raycast. Until that is fixed the input path is wired but unverified, and no
  journey evidence will be claimed from it. Next step: print the matrix and instance for a pending
  tape and compare it with what syncIntake wrote.

npm run build -> 0; tsc --noEmit -> 0; the delivery probe still passes (0/3240 -> pick a pending
  tape -> 1/3240) through the handle, which is why the wiring itself is believed to be sound.

**Real input, verified through a real click (P03c, third increment - DONE 2026-12-14).**
  The third clue was right and it had two causes, both in the diagnostic path rather than the ray:
  `pointerdown` returned early whenever a camera preset was set (`|| preset`), so a click framed by a
  diagnostic camera did nothing at all; and `lookAtPoint` set the preset without applying it, so a
  projection taken in the same turn used the previous frame's camera - which is why two different
  tapes projected to the identical screen point. Both fixed: the hand works while a diagnostic
  camera is set (a camera is a camera), and `lookAtPoint` applies the preset and updates the camera
  matrices immediately.
  Evidence, real events only: the probe frames a pending tape, projects it, moves the real pointer
  to the projected point and clicks. `underPointer()` answers `standard/16/15`, and after the click
  that tape reads **held** (the batch goes 24 pending -> 23). `Escape` returns it. No page errors.
  The camera framing is a diagnostic preset; the pointer and the keys are real events through the
  real raycast, and that distinction will be stated in the journey evidence too.

**Filing through a real click (P03c, fourth increment) - DONE 2026-12-14.** `instrument.standAt` and
  `slotPointOf` / `slotScreenPointOf` let an evidence run put the body in front of a cabinet and frame
  a slot; `standAt` ends any framing and the framing uses the walker's own eye, so the camera and the
  body cannot disagree. Evidence, real events only: a click on the intake table picks a tape
  (24 pending -> 23), the run stands 0.55 m in front of `standard/0/0`, frames it, moves the pointer
  and clicks - and the tape is filed: `filed: 1, misfiles: 1, correct: 0`. That is the rule doing
  its job rather than a failure: the tape the click picked was from another group, so it seats, counts
  as filed, earns nothing and leaves the row incomplete. Zero page errors.

**The bench, through the route (P03c, fifth increment) - DONE 2026-12-14.** `game.repair(homeKey)` now
  runs the room's own rules rather than a shortcut: the tape has to be in his hand (`not-in-hand`),
  he has to be inside the bench's reach (`not-at-bench`, 1.2 m from the bench surface's centre), and
  a tape that is sound or already mended is refused (`needs-nothing`). The mend itself is the model's
  own loop - `beginBenchRepair`, the fetch the defect wants (the tape's own end for a rewind, a
  sticker, or a marker of the tape's colour), one full turn of the spool, `markRepaired` - and the
  defect badge clears from the pool on success. Repair is a reward, not a point: the filing counts do
  not move.

  Evidence, `tests/e2e/shop-play.spec.ts` (2/2 at 1280x800, no page errors), on the real play route:
  standing at the home spawn (0.8, 4.3) `atBench()` is false and a held damaged tape answers
  `not-at-bench`; standing at (1.1, -4.2) `atBench()` is true and the same tape mends, `ok: true`;
  a second attempt answers `needs-nothing`; `progress()` is `{correct:0,total:3240,misfiles:0,filed:0}`
  before and after. The same run through the probe (`/tmp/probe-bench.mjs`, job seed default) mended
  `standard/1/6` on the first damaged tape it met.

  Not done, recorded rather than claimed: the bench view's own gesture and sound are P06 (hands/HUD),
  so this increment proves the rules through the route, not the hand animation; and the damaged tape
  reaching the board is still proved by the model's `rowState.tidy` unit tests (T8.1-T8.3) rather
  than by a full row in the live route - that comes with the journey evidence, where a row completes
  with a damaged tape in it and reads not tidy until the bench.

npm run build -> 0; tsc --noEmit -> 0; e2e `shop-play.spec.ts` 2/2 (1280x800).

**The session, as rules (P03c, sixth increment) - DONE 2026-12-14.** `src/game/shop-session.ts` is the
  live run reduced to pure rules over the v3 record, so the notebook, the unlocks, the purchases and
  the saved state all read one thing. Four rules, each with a test:

  - a row pays once, ever, by distinct completed row *key* in `lifetime.paidRowKeys`, so every
    placement can pay and none can pay twice and a reload cannot re-pay (`payCompletedRows`);
  - a misfiled row is not complete, so it pays nothing, and it pays when it is corrected, not before;
  - spent is derived from the owned prices, never subtracted, so a re-price cannot leave a balance
    that disagrees with the flags (D8);
  - an unlock never closes and never exceeds the job (`noteOpenCabinets`).

  The ledger is `shopLedger` from `shop-job.ts` (distinct keys against owned prices), and the notebook
  now takes that ledger through `NotebookInput.ledger` instead of a fixed 64-row index, so the page
  that says "6 spools to spend" and the purchase that spends them are the same arithmetic. Milestones
  are stored as ids, not counts, and the combos rule keeps its plan meaning: a group finishes only
  when every row of it in the job has paid, including rows behind blinds.

  `tests/unit/shop-session.spec.ts` 18/18; unit suite 611/611 (47 files); `tsc --noEmit` 0; build 0.

  Not done, and next: none of this is wired into the play route yet. The notebook overlay, the E
  entry at the table, the purchase buttons and the writer that persists `openCount` and
  `paidRowKeys` are the next increment, followed by the shop-mini fixture and the journey evidence.
  The notebook has no prop in the layout yet; adding one is a layout change and the art is frozen
  until the owner rules on the look, so the entry point is bound to the `table` surface for now.

**The notebook and the saved state, through the route (P03c, seventh increment) - DONE 2026-12-14.**
  The play route now plays a record, not just a job. `createShopRecord` writes a fresh profile hashed
  against its own job and layout (so the writer cannot produce a file the reader refuses), a resume
  keeps the record it loaded, and `bootShop` takes both plus an `onRecordChange` callback. After every
  placement and every delivery the session settles: completed rows pay through `payCompletedRows`,
  and the open-cabinet count is noted through `noteOpenCabinets`. The notebook opens with E within
  1.2 m of the table's surface (there is no notebook prop in the layout yet; adding one is a layout
  change and the art is frozen until he rules), and its three pages come from `sessionNotebook`:
  Unlocks with the shop ledger's own balance, Collected with the catalogue's 11, This run with the
  job's 200 rows and the room's filed/correct/tabs counts. A purchase goes through `buySkill`, which
  refuses an unaffordable id rather than charging it.

  The writer: one serialized write, 250 ms after the last change or 1 s from the first, and
  immediately on `pagehide` or a hidden page. Each write increments `revision` and stamps
  `savedAtMs`; a refused encode leaves the record untouched so the next flush retries.

  Evidence, `tests/e2e/shop-notebook.spec.ts` (1/1 at 1280x800, zero page errors) on the real route:
  `atNotebook()` false at the spawn (0.8, 4.3) and true at (1.5, 2.4); `buy('lamp')` answers `short`
  with 0 earned and nothing owned; the book opens on `unlocks` with "0 spools to spend", 3 skill rows,
  11 collection rows and a "rows to go" line; ledger `{rows:0, ceiling:200, spent:0, available:0}`;
  the file lands at revision 2 with `openCount: 1`, and after a reload the same ledger, the same
  open count and the same three pages come back. Probe `/tmp/probe-notebook.mjs` agrees.

  Not done, and next: a completed row has not yet been driven through the route, so the award path
  is proved by `tests/unit/shop-session.spec.ts` (19/19) and not yet by the page; the shop-mini
  fixture, the purchase journey and the 1280x800/1920x1080 journey evidence are the next increments.
  The pause/`hold` bookkeeping, the carry slots and the acts/achievements facts the notebook's
  Collected page will fill from are P06's.

tsc --noEmit -> 0; npm run build -> 0; unit 612/612 (47 files); e2e shop-notebook 1/1.

**The shop-mini fixture, gated (P03c, eighth increment) - PARTLY DONE 2026-12-14.**
  `tests/e2e/fixtures/shop-mini.ts` ships plain data (`cabinetIds`, seed 424242, size 150%) and the
  init script for `page.addInitScript`. `main.ts` accepts it through four gates that all have to
  hold: a development build, a loopback host, `?fixture=shop-mini`, and the init script having put
  the description on `window.__SHOP_FIXTURE__`. A fixture run builds its record in the page with
  `createShopRecord`, writes under `tidy-tapes-3d-shop-fixture-v3`, and never reads or writes the
  real profile key. The fixture ships data rather than a built job because `cabinets.ts` imports the
  layout JSON, which the Playwright Node loader refuses to import without an attribute; the page
  derives and creates with the same functions the real route uses, which also keeps the fixture legal.

  Proved today: `tests/e2e/shop-mini.spec.ts` 1 passed, 1 skipped - the gate test shows that the
  parameter alone, with no init script, still boots the real 200-row job.

  NOT done, and the next executable step: the plan's fixture is two cabinets, four rows and twenty
  tapes, and the catalogue's `standard-2` + `standard` cabinets hold 864 slots between them, so
  selecting ids from the catalogue is not small enough. The fixture needs its own derived cabinets
  (two standard cabinets, compartments 2, shelfHeight 0.20, box min.x -2.83 / max.x -2.47 / max.y
  1.04, cupboard 0.80, which derives to 2 rows of 5 per cabinet), and that means `shop-view` and
  `planFromJob` must take a cabinet list instead of reading the `CABINETS` constant. The first test
  is `test.fixme`d with that reason so the gap cannot be forgotten and the suite stays honest.

tsc --noEmit -> 0; npm run build -> 0; e2e shop-mini 1 passed, 1 skipped.

**Where the cabinet list actually lives (found while scoping the fixture, 2026-12-14).** The next
  increment is bigger than a parameter on `shop-view`: `CABINET_SPECS` is `SHOP_LAYOUT.cabinets` and
  `CABINETS` is derived from it at module load, so the room, its colliders (`shop-room.ts:532` loops
  `CABINETS`), `planFromJob`'s cabinet index and `slotWorld` all read one module-level constant that
  comes from the layout file. A two-cabinet fixture therefore needs a two-cabinet layout as well as a
  cabinet list, which means threading both through `shop-view`, `shop-room` and `shop-scene` (or
  giving those modules a layout input instead of importing the constant). `planFromJob` is called
  once, at `shop-view.ts:303`, so the call site is easy; the room build is the part to plan.

  Recommended order for the next run: (1) give `shop-scene`/`shop-room` an optional cabinet list and
  layout, defaulting to today's constants, so every existing route is unchanged and the tests prove
  it; (2) pass the fixture's own two cabinets and layout through `bootShop`; (3) un-`fixme` the
  fixture test and check 2 cabinets / 4 rows / 20 tapes / 10 pending; (4) the journey evidence at
  both resolutions and the earned-balance purchase journey.

**The cabinet list, threaded (P03c, ninth increment) - DONE 2026-12-14.** `buildShopScene` and
  `createShopScene` take an optional `cabinets` list, `cabinetColliders` takes one too, and `bootShop`
  passes it to `planFromJob` and to the room. Every shipping route leaves it out and gets `CABINETS`,
  which is the catalogue's own, so nothing about the real room changed.

  The shop-mini fixture is now the plan's shop: two derived standard cabinets (`standard-2` at
  x -2.83..-2.47 and `standard` at -2.47..-2.11, both 0.80 cupboard, 0.20 shelf height, 2
  compartments, facing +z), four rows of five slots, twenty tapes, two label groups, seed 424242 at
  150%, under `tidy-tapes-3d-shop-fixture-v3`.

  Evidence: `tests/e2e/shop-mini.spec.ts` 2/2 at 1280x800, the `fixme` removed - two cabinets,
  `progress.total` 20, `ledger.ceiling` 4, `openCount` 1, `pending` 10, `delivery.issued` `[10, 0]`,
  the notebook reading "4 rows to go", the fixture key written and the real key untouched. The gate
  test still shows the parameter alone booting the real 200-row job.

  Unchanged, proved: `shop.spec` 1/1, `shop-play.spec` 2/2 (3,240 tapes, the bench refusing from
  across the room and mending at it), `shop-notebook.spec` 1/1, all at 1280x800. Unit 612/612 (47
  files), `tsc --noEmit` 0, build 0.

  Next: the journey evidence at 1280x800 and 1920x1080 on this fixture (misfile, correction, repair,
  first unlock, reload, second cabinet, completion, counts before and after a final reload) and the
  separate earned-balance purchase journey, each shot labelled real input versus framing.

**The run's board is saved and restored (P03c, tenth increment) - DONE 2026-12-14.** The record now
  carries the room, not just the lifetime: `snapshot()` writes `run.openCount`, `run.issued` and
  `run.seated` after every placement, pick, drop, release, delivery and repair, and `restore()` puts
  them back at boot - seats through the model's own `file`, everything issued and not seated back on
  the intake table in arrival order. A seat the job no longer has is skipped rather than thrown, so a
  stale record can never stop the shop booting. The fixture route now also *reads* its own key
  (`decodeShopRecord` against its job); before this it wrote a file it never read, which is why the
  first reload journey proved nothing.

  `handle.game.groupOf(homeKey)` and `handle.game.seats()` are new read-only accessors, so an
  evidence run can file a tape into its own row instead of guessing by trial.

  Evidence: `tests/e2e/shop-mini.spec.ts` 3/3 at 1280x800 - the new test files three tapes into
  their own rows (`filed 3, correct 3, seats 3`), waits for the writer, reloads, and gets
  `filed 3, correct 3, seats 3, pending 7` back. Unit 612/612 (47 files), `tsc --noEmit` 0, build 0.

  Journey re-run at 1280x800 (`/downloads/evidence/P03c/journey-1280x800.json`, seven shots): the
  misfile is `{correct:0, filed:1, misfiles:1}`, the correction `{correct:1, misfiles:0}`, the bench
  mend is `standard-2/0/2` with `atBench()` true and `{ok:true}`, and the reload now matches:
  `filed 1, pending 9` before and after, then `filed 10, correct 10, ledger {rows:1, available:1}`
  before and after the final reload. That last pair is the plan's reload parity, and it holds.

  NOT done, and the next thing to chase: the first unlock did not fire. With all ten of cabinet one's
  tapes correct and filed, `deliver()` answered 0 arrived and `openCount` stayed 1, so
  `planDelivery` refused the advance - the model reports `rows: 1` of 2 complete at that moment, which
  does not agree with `correct: 10` on two rows of five, so the disagreement is between the model's
  row state and the seats the delivery view reads. Instrumenting `rowsMatch`/`outstanding`/`settled`
  inside the route is the next executable check; until it passes, the unlock, the second cabinet and
  completion are not claimed, and the journey shots for those steps must not be shown.

**Instrumentation and the unlock probe (P03c, eleventh increment) - 2026-12-14.** Three read-only
  accessors on the play handle, so a refusal can be read instead of guessed: `groupOf(homeKey)`,
  `needsRepair(homeKey)` and `deliveryDebug()` (open count, current cabinet, `outstanding`, `seated`,
  `rowsMatch`, and per row its group, complete/filled/correct/unsound). `needsRepair` also removes a
  trap in the evidence path: a lifted tape released without an origin lands on the floor, so a run
  that searched for a damaged tape by lifting every tape stranded the delivery. The journey now finds
  the damaged tape by asking.

  The unlock is proved on a clean fixture (`/tmp/probe-unlock.mjs`): filing cabinet one's ten tapes
  and calling `deliver()` gives `openCount 2`, `issued [10, 10]`, `milestones {rows: 2, cabinets: 1}`
  with `progress {correct: 10, filed: 10}`. So the advance predicate is right when the room is clean.

  Still open: the scripted journey does not reach the unlock. After the misfile, correction, bench
  mend and reload, it ends at `correct: 10` with the model reporting `rows: 1` and `deliver()`
  answering 0. `deliveryDebug()` is now in place to read that row's own numbers next run, and the
  suspicion is a row whose seats are correct but whose `filled` disagrees - the same class of
  disagreement as the earlier cabinet-id prefix, this time between `seatsOf` and `rowState`.
  Reload parity itself holds throughout: `9/9` and then `10/10` before and after the final reload.

tsc --noEmit -> 0; e2e shop-mini 3/3; unit 612/612.

**The journey, end to end (P03c, twelfth increment) - DONE 2026-12-14.** The unlock was never a
  route bug: `deliveryDebug()` showed `outstanding: 1`, `rowsMatch: false` and row `standard-2/0` at
  `filled: 4` of 5, so the model and the seats agreed and the delivery was right to refuse. The fault
  was in the evidence script: it left a tape in hand (a mend returns the tape to the hand), and every
  pick after that was refused, so one slot stayed empty. The script now files the mended tape into its
  own row instead of releasing it, and retries a refused pick after putting the held tape back.

  The journey now completes on the shop-mini fixture at both resolutions, and the step logs are in
  `/downloads/evidence/P03c/journey-1280x800.json` and `journey-1920x1080.json` with seven shots each:

  - misfile: `{correct:0, filed:1, misfiles:1}` - it files, earns nothing and leaves the row open;
  - correction: `{correct:1, misfiles:0}`;
  - bench: `standard-2/0/2`, `not-at-bench` from across the room, `{ok:true}` at the bench, then filed
    into `standard-2/0/1`;
  - first unlock: `deliver()` answers 10 arrived, `openCount 2`, `issued [10, 10]`;
  - reload: `filed 10, rows 2, cabinets 1, openCount 2, ledger {rows:2, available:2}`, pending 10;
  - completion: `milestones {rows: 4, combos: 2, cabinets: 2, jobComplete: true}`, `correct 20/20`;
  - final reload: identical - `correct 20, filed 20, rows 4, combos 2, cabinets 2, jobComplete true,
    ledger {rows:4, ceiling:4, available:4}`, pending 0.

  Input versus framing, per shot: the handle's `pick`/`place`/`repair` are the same functions the real
  pointer and key events call, and the real-click path itself was proved separately in
  `shop-play.spec.ts` (a real `pointerdown` picks, a real click files). The framing in these shots is
  `standAt` and `lookAtPoint` only - the body position and the camera - and nothing in the state comes
  from them.

  Documented trap, for play as well as evidence: a lifted tape released with no seat of origin lands
  loose on the floor, which is correct behaviour but means a run that lifts every tape to look at it
  strands the delivery. `needsRepair(homeKey)` exists so nothing has to.

  Still owed: the earned-balance purchase journey. The mini fixture completes at 4 spools and the
  cheapest purchase is 6, so that journey belongs on the full 200-row job (six completed rows, then
  `far-tray` at 6), as the plan says.

**The picture follows the rules through either path (P03c, thirteenth increment) - DONE 2026-12-14.**
  Reading the completion shot rather than trusting the log caught a real gap: the shots showed two
  bays full and two empty while the model said four rows complete. The cause was that `syncSeated`
  was called by the real-click path at its call site, so a placement through the handle moved the
  model and the record but not the instance. `handle.game.place` now calls `syncSeated` itself, so a
  handle placement and a real click are the same placement. The re-run at both resolutions shows all
  four bays full in the completion shot, and the state is unchanged: `arrived 10` at the unlock,
  `milestones {rows: 4, combos: 2, cabinets: 2, jobComplete: true}`, final reload `correct 20, filed
  20, rows 4, combos 2, cabinets 2, ledger {rows:4, ceiling:4, available:4}`, zero page errors.

  Seven shots at each of 1280x800 and 1920x1080 in `/downloads/evidence/P03c/`, with the step logs
  beside them. Framing is `standAt`/`lookAtPoint` only; the placements are the handle's own functions,
  the same ones the real pointer path calls, and the real-click path is proved separately in
  `shop-play.spec.ts`.

**The tapes were being culled (P03c, fourteenth increment) - DONE 2026-12-14.** The evidence frames
  showed empty compartments while the model had tapes seated. Three faults, all in the picture path,
  found by reading the pixels rather than the counters:

  1. `syncSeated` took the *slot's* key and drew the tape that belongs in that slot, so a tape filed
     anywhere but its own home moved the model and the record and left the row empty. It now takes
     the tape key and the destination key separately.
  2. `handle.game.place` did not move the instance at all - the real-click path did that at its call
     site - so a handle placement and a click drew differently. `place` now owns it.
  3. The pools were frustum-culled. An `InstancedMesh`'s bounding sphere is computed once, from where
     its instances started, and a camera close to a row culled the whole pool: draw calls fell from
     94 to 38 and every tape vanished. `shell` and `decal` now set `frustumCulled = false`, with the
     reason in a comment.

  A fourth, smaller fix: `rowOfKey` matches a slot key's row by equality on the key's own row part,
  never by prefix, because `standard/3/0` also starts with `standard/31`. The prefix match had put
  tapes in the wrong row and was why twelve finished rows never paid.

  Evidence: the journey re-shot at 1280x800 and 1920x1080 and read frame by frame - the misfile frame
  now shows five tapes in one compartment with the wrong-group one among them, the first-unlock frame
  shows the ten arrived tapes on the intake table, and the completion frame shows all four bays full.
  `instrument.frameRow(homeKey, distance)` is new: a capture camera level with a row, because the
  walker's 1.62 m eye looks down into a low cabinet and hides a half-filled row behind its lip.

  The purchase journey is done on the full 200-row job (`/downloads/evidence/P03c/purchase-1280x800.json`
  and `purchase-1280x800-01-notebook.png`): 22 batches to six paid rows (528 tapes, the job's rows are
  16 slots), the notebook reading "6 spools to spend, 6 earned, 0 spent", `buy('far-tray')` answering
  `bought`, the page then "0 spools to spend, 6 earned, 6 spent", a repeat buy answering `owned`, the
  cart answering `short` at 0 available, and after a reload the same rows, spend and owned list.

tsc --noEmit -> 0; build 0; unit 612/612.

  Correction to the purchase frame, same day: the first capture closed the book before the
  screenshot, so it was a room shot with a caption about the notebook. Re-shot with the page open -
  Unlocks / Collected / This run, "0 spools to spend, 6 earned, 6 spent", Second tray marked Owned,
  Rolling cart "16 more", Bench lamp "30 more" - and read before sending. The lesson is in the same
  family as the empty compartments: a frame is evidence only once its pixels have been read, and a
  caption written from the state log is a guess about the picture.

  After the culling fix: unit 612/612 (47 files), `shop.spec` 1/1, `shop-lod` 3/3 at 1280x800,
  `tsc --noEmit` 0, build 0.

**The held tape, drawn (P03c stopgap) - 2026-12-14.** A held tape had no world position, so nothing
  was drawn: the player could not see what he was carrying, and the bench could not be photographed.
  The route now anchors the held tape's own instance to the camera, down and to the right, with a
  quarter turn about the view axis so the label reads upright. It is marked STOPGAP in the source and
  is not a hand: no pose, no fingers, no occlusion against the room. It disappears the moment the tape
  is put down - a loose tape is hidden rather than left floating, because loose tapes have no drawn
  position yet either (P05's furniture pass). P06's hands replace it.

  Evidence: `1280x800-03-bench.png` in the journey now shows the mended tape in hand at the bench, and
  `/downloads/evidence/P03c/held-stopgap.png` shows it upright with its own label, read before sending.

**P03d, the frame budget measured (2026-12-14).** The plan's cap is 400 draw calls and 900,000
  submitted triangles per complete frame at 1920x1080, including shadow, mask, normals and the ink
  pass. Measured on both shop routes, each camera held for 1.4 s so the per-second counter is the
  camera's own:

  | route | camera | draw calls | triangles |
  |---|---|---|---|
  | play (`?playShop=1`, the job's 3,240 tapes) | 01_entry, 02_bank | 198 | 240,182 |
  | play | 03_islands, 04_trays | 124 | 235,614 |
  | play | **05_bench** | **184** | **239,302** |
  | play | 06_overview | 184 | 239,302 |
  | play | **07_row** | **52** | **223,522** |
  | preview (`?shop=1`, every slot of six cabinets) | 01_entry, 02_bank | 186 | 218,038 |
  | preview | 03_islands | 186 | 218,038 |
  | preview | 04_trays, 05_bench, 06_overview | 122 | 707,678 |
  | preview | **07_row** | **132** | **1,075,898** |

  So the game route passes everywhere, with its worst frame at 198 calls and 240,182 triangles -
  a quarter of the triangle cap. The preview route fails at 07_row (1.08M) and sits at 708k from
  04_trays on. The difference is what each route stocks: the game stocks the job's tapes and hides
  everything not yet delivered, while the preview stocks every slot of six cabinets and draws them at
  full detail when the camera is close. P00's baseline failure at 07_row was 1,104,232 triangles, so
  the number has not moved on the preview; the game route is the one that changed.

  Frames: `/downloads/evidence/P03d/play-1920x1080-05_bench.png`, `play-1920x1080-07_row.png`,
  `preview-1920x1080-05_bench.png`, `preview-1920x1080-07_row.png`. The play route's cabinets are
  empty at boot by design - the delivery flow fills them - so an empty shelf in those two frames is
  the correct picture, not a missing tape.

  Not done: the 100% high-density fixture, and the ≤5 s interactive-readiness measurement, both of
  which the same plan paragraph asks for. The look is the owner's call and is not claimed here.

**P01c, the browser matrix in progress (2026-12-14).** The suite is 132 tests across both projects
  (66 each: 1280x800 and 1920x1080). Run so far, each spec on both projects:

  | spec | result |
  |---|---|
  | shop.spec | passed (4 passed / 4 skipped together with shop-lod) |
  | shop-lod.spec | passed |
  | shop-notebook.spec | passed (5 passed / 3 skipped together with shop-editor) |
  | shop-editor.spec | passed |
  | shop-mini.spec | 3 passed, 3 skipped |
  | shop-play.spec | 2 passed, 2 skipped |

  One red, found and fixed: `shop-play.spec`'s bench test failed once at 1280x800 because it assumed
  a damaged tape was in the first delivery, and a fresh profile seeds its own defects - the batch of
  24 may hold none. It now delivers until one turns up (up to eight batches), which is what a player
  would do, and passes on both projects.

  Not yet run, and the next thing to do: bench, debug, drag, factory, hover, input, journey,
  probe-shop, readingsurface, rowcomplete, save-regressions, shell, shop-tune, shop-wood, swap,
  timing, tray, walk, webgl-capture. A first attempt at bench/debug/drag/factory reached 2 of 18
  tests in the time available and is not a result - it needs a full run, spec by spec if need be,
  because the whole matrix does not fit in one command's window.

  More of the matrix, both projects: `swap.spec` 4 passed (two tests each). `hover.spec` is RED, one
  test per project, and it is deterministic rather than flaky - the same number every run:

    expected top rise = 0.015 + 0.025 x tape height, tolerance 0.0005 m
    measured top rise is 0.0011499823 m short

  Read against the source: the nudge composes `position + lift` with `scale x 1.05` about the
  instance's own origin (`interaction.ts:1104-1113`), so the top should rise by lift plus half of the
  5% growth on each side, which is the test's formula. The measured shortfall is exactly
  0.025 x 0.046 m, i.e. what the scale would add if the tape's height were 46 mm - so either the box
  the test reads is not the instance the nudge writes, or the scale is not reaching that box. It is
  the legacy room route, not the shop, and it was already red before today's work; I am not guessing
  a fix at the end of a run. Next check: read `lastScale` and the box in the same turn and see whether
  the box's height grew by 5% at all.

  Still to run: bench, debug, drag, factory, input, journey, probe-shop, readingsurface, rowcomplete,
  save-regressions, shell, shop-tune, shop-wood, timing, tray, walk, webgl-capture.

  `timing.spec` passed (1 passed, 1 skipped by project). `rowcomplete.spec` did not finish inside the
  window and is not a result either way.

  Hover, the next check and what it already told me: the probe I wrote to read `lastScale` and the box
  in the same turn failed to find the tape's box at all (`boxes()` returned no entry for the id the
  sweep found), which is itself a clue - the debug box list and the hover's own id space may not be
  the same list. The spec's own helper reads boxes by id and its earlier assertions pass, so the
  difference is in how the probe looked, not yet a finding about the game. Next run: use the spec's
  `readBox` helper verbatim in a probe, print `lastScale` beside the height, and settle whether the
  height grows by 5% at all.

  Hover, what the numbers actually say (2026-12-14): the gate on `lastScale` is in place and the
  shortfall is unchanged, so the nudge really does reach 1.05 before the box is read. A seated tape
  is 0.092 m tall, so the expected top rise is 0.015 + 0.0023 = 0.0173 m, and the measured rise is
  0.00115 m short - exactly half of 0.0023. In other words the box's height grew by 2.5% where the
  scale says 5%. That points at the box, not the nudge: `tapeBox` almost certainly returns the
  axis-aligned box of a *rotated* instance, and an AABB grows by less than the scale on a rotated
  cassette. The next check is one read of `tapeBox` on a deliberately rotated instance, or a
  comparison of the box's height before and after with the instance's own scale printed beside it.

  `readingsurface.spec` passed, 2/2.

  Hover is GREEN, both projects (4 passed). The cause was the test's own assumption, not the nudge and
  not the AABB: it decided the tape was seated from `target.id < 512` and then expected a 0.092 m
  tape's rise, while the tape the sweep actually found is 0.046 m tall. Expected 0.015 + 0.025 x
  0.046 = 0.01615 m, measured 0.01615 m. The test now takes the height from the box it just read
  (`base.max.y - base.min.y`), which is the instance's own pose rather than a nominal number.

  Recorded for the other tests that may share the assumption: an axis-aligned box of a rotated
  instance does grow by less than the scale factor in general, but a rotation about Y leaves a box's
  height alone, so here the AABB was never the problem. What bit was a nominal height standing in for
  a measured one, which is the same class of mistake as a caption written from a state log.

  `tray.spec` passed 7/7 at 1280x800 (the 1920 pass was cut off mid-run, so it is unrun there).
  `rowcomplete.spec`: one of its two tests is green after two real fixes, the other still red.

  - Fixed in the source, not the test: a row that pays with nothing else to say showed its second
    line as "· +1 spool" - a separator with nothing in front of it - because the string was built by
    concatenation and then trimmed. The line is now the parts joined with " · ", so it reads
    "+1 spool" alone, or "A tape in it still needs the bench · +1 spool" together.
  - Fixed in the test: "a reload grants nothing" expected `rows: 0` after a reload, which predates the
    paid set living in the record half of the save. It now expects the same count as before the
    reload, which is what "grants nothing" means (T9.1).
  - Still red: `expect(Math.max(...state.heights)).toBeGreaterThan(0)` reads -2.5e-8. The ripple
    reports `active: true` and the banner is up, and `ripple` writes `y + lift` into the tape's own
    matrix (`shell.ts:1055-1065`), so either `tapeMatrix` reads a different pool entry than the one
    the ripple writes, or the ids the test samples are not the ids the ripple lifted. Two things I
    tried and reverted because neither changed the number: telling the page motion is welcome, and
    waiting 180 ms before the read. Next check: print `ripple().ids` beside the ids the test samples
    in the same turn.

  `walk.spec`: one of its two tests is green, one red - "default player camera picks up and drops a
  tape on separate clicks" fails at `expect(picked).not.toBeNull()`, i.e. the sweep never found a
  shelved tape more than 2.5 m away whose centre it could aim at in one frame. It is the legacy room
  route and it fails the same way twice, so it is not flake; the next check is to print how many
  shelved tapes are in range and what `hoverAt(0, 0)` returns after the aim.

  More of the matrix at 1280x800: `input.spec` 3/3 passed, `shell.spec` 5/5 passed, `debug.spec`
  2/2 after one fix - it asserted five pool meshes and the scene holds six, the sixth being the
  outline pool the row ripple lights; the comment now names all six. `drag.spec` is 1 passed and 2
  red, both with the same shape: the sweep found no tape to grab ("a desk tape is on screen and a
  drag started on it", received null), one of them mid-resize.

  That makes three reds of one shape today - `walk`'s pick-up test and both `drag` tests all fail to
  find a tape where they expect one in the legacy room, while the shop route's own pick tests pass.
  That is worth reading as a single lead rather than three coincidences: something about where the
  legacy room puts its tapes (or how many it stocks) has moved since those sweeps were written. The
  next check is to print the shelved/desk tape count and the first few world points on `/` and
  compare them with what the sweep expects.

  The shared lead, decided (2026-12-14): on `/` the legacy room boots with **all 512 tapes in state
  `loose` and none `shelved`** - `model.board().tapes` reports `{loose: 512}`, and a sweep for shelved
  tapes further than 2.5 m from the player finds none, which is exactly why `walk`'s pick-up test and
  both `drag` tests come back null. It is not a rename: `'shelved'` is still the state the model
  writes in `file()`, and the save type still lists it. So the legacy route's board is not being
  seated at boot, and every sweep-based legacy test that expects a shelf tape fails on that.

  This is the one finding today I would call a real defect rather than a stale expectation, and it is
  on the legacy room, not the shop. Next check: find what seats the board at boot in `shell.ts`
  (a `file()` loop or a worldgen pass) and whether it is skipped on a fresh profile now.

  Confirmed as a defect rather than a design choice, from two sources: the plan's §1 starts the room
  with "an open sorting surface, a few short stacks", and `worldgen.ts` has an explicit loose budget
  ("a seeded number of each group's 16 tapes starts loose", weight 1..3 per group, every group
  keeping at least one filed). All 512 loose is neither. So the seating pass is not running on a
  fresh profile, and the fix direction is "seat the board at boot", not "decide how the room starts".

  Correction, same day, and it is the more careful answer: the all-loose room is **not** a seating
  regression. `generateBoard(seed, startOnFloor)` takes that flag, and the two settings differ
  exactly as the room does - `startOnFloor: false` gives 143 loose and 369 shelved, `startOnFloor:
  true` gives 512 loose. `shell.ts:188` resolves it as `options.startOnFloor ?? playerControls`, and
  `main.ts:278` passes `startOnFloor: fromSave?.startOnFloor ?? playerCamera`, so the walkable player
  route is deliberately started with every tape on the floor and the preset-camera route with the
  board stocked. My probe used `/`, which is the player route.

  So the three sweep failures are stale expectations, not a defect: `walk`'s pick-up test and both
  `drag` tests look for a shelved tape on a route that deliberately has none. The right repair is to
  open those tests on the stocked arrangement (the preset-camera route, or `startOnFloor: false`)
  rather than to change the room.

  What remains a genuine design question, and not mine to settle: the plan's §1 asks for "an open
  sorting surface, a few short stacks, one available cabinet", which is neither 512 loose nor 369
  shelved. That belongs with the look and the room's opening, i.e. P05/P07 and the owner.

  The sweeps, moved onto what the route actually has (2026-12-14). `drag.spec` is now GREEN 3/3: both
  failing tests searched for a tape with `id >= 524`, "a standing tape on the desk (ids past the 512
  seated ones)", which is an id ordering that only exists on a stocked board. The pile camera looks at
  loose tapes, so they now take whatever the ray finds there - the camera is the filter, not an id
  range. `walk.spec`'s pick-up test now accepts a loose tape as well as a shelved one, but it is still
  red and for a different reason, recorded below.

  `walk`'s pick-up test, the conflict in it: the room has 512 tapes all loose, 512 with world points,
  and 138 of them more than 2.5 m from the player, so the sweep has candidates - but `hoverAt(0, 0)`
  returns null after aiming at a loose tape, so a floor tape is not hoverable from the player camera.
  The test's intent is the *default player camera*, and the route it needs (player camera, stocked
  board) is not the route that boots: `startOnFloor` is true exactly when the player camera is on. So
  this one is not a test tweak - it needs either a save that carries `startOnFloor: false` with the
  player camera, or a decision that loose tapes are hoverable in walk mode. Recorded rather than
  guessed.

  Open question for him, not settled here: the plan's §1 wants the room to open with "an open sorting
  surface, a few short stacks, one available cabinet". The code offers two arrangements - 512 loose
  (player route) and 369 shelved with 143 loose (preset route) - and neither is that. It belongs with
  the room's opening and the look, so P05/P07.
