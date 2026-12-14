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
| Last verified branch + HEAD + diff hash | `threejs-experiment` · `1ff029b` (baseline commit on `5da1257`) · clean tree except this handoff folder |
| Plan version and SHA-256 | `PLAN.md` edition 1.1, SHA-256 `2ba22a68b3eb4b6e32db16288bb2f3a832a108f7c0d93baca193f8800eee91cb` (verified with `SHA256SUMS.txt`, 20/20 files OK) |
| Last passing task and proof | P00 — source match 14/14 hashes; build exit 0; unit 465/469; routes 9/9 captured; 297,372 and 1,104,232 triangles reproduced exactly |
| Current task and exact allowed paths | P01a · `src/main.ts`, `G/{save,shell}.ts`, `T/game-tuning.ts`, `U/{save,game-tuning,mute}.spec.ts`, `+E/save-regressions.spec.ts` |
| Reproduction for next failure | `cd threejs && npm test` → 4 failures in `acrylic`, `cabinets` (×2), `shop-layout` |
| User edits to preserve | The 14 manifest files, now in commit `1ff029b`; `specs/001-tidy-tapes-3d/` history untouched |
| Pending owner decisions and stage evidence | None reached yet. G1 (P04), G2 (P05), hands/HUD (P06/P08), G4 (P09a) all unopened; no approval inferred |
| Next concrete action | P01a: pre-boot recovery in `src/main.ts` — read v1 bytes once without writing, guard storage getters, Export/Retry, size change through `prepareSizeChange(percent)` |

## Phase register

| ID | Outcome owed | State | Proof |
|---|---|---|---|
| P00 | Matching source and measured baseline | PASS | `evidence/P00/5da1257-patch14/` — see entry P00-1..P00-4 below |
| P01a | Save loss and misfile regressions | TODO | — |
| P01b | Cabinet and editor fixtures | TODO | — |
| P01c | Oriented supports and editor persistence | TODO | — |
| P02a | Catalogue and stable identity | TODO | — |
| P02b | Deliveries and deterministic restarts | TODO | — |
| P02c | All rewards and counts | TODO | — |
| P03a | Save schema and conflict protection | TODO | — |
| P03b | Real scene, controls, collisions and draw mapping | TODO | — |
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
