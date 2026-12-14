# EGM stage 9 · Implementation readiness

EGM 0.2.0 · 2026-12-13 · GPT-6.2 Sol High · fresh native contexts. Target [PLAN-reviewed.md](PLAN-reviewed.md), SHA-256 `ccb276be8d753074a3e7381e4ae5065d534fc83216bbc4034a29c11119d91741`. All line references are to that snapshot. See the consolidated report for dispositions.

Detailed scope, lines 55–274. Readiness and codebase details reviewers applied the implementation-readiness standard. The third reviewer applied the style persona. All three completed. Findings condensed from the returns, including supplemental observations. The readiness reviewer judged the snapshot insufficient for direct execution. No reviewer ran game tests or approved a release.

## Implementation readiness · completed

- **A1 Blocker · P01a, 97–102.** Startup recovery needs `src/main.ts`. It loads v1 before the shell and passes problems only. Retain the bytes, suppress replacement, assign Retry and Export and test consecutive launches and blocked getters.
- **A2 Major · P01c, 101–102.** A nonuniform resize can shear a rotated zone. Specify yaw, elevation, both extents and an off-centre 45° import/export case.
- **A3 Major · P02c, 117–124, 143–146.** “Without any second-cabinet rows” conflicts with campaign cabinet two. Name the five contributors and three excluded IDs. Also define saved Clear Floor eligibility and a reachable path.
- **A4 Major · P03a/P06, 157–160, 215–222.** Specify event evidence for achievements, delivery, committed or interrupted actions, read-only tabs and failed-write precedence. Test a failed write after accepting a batch.
- **A5 Major · P03c/G, 174–179, 266–268.** Supply a small fixture with capacity, seed, path, input strategy and production isolation. Define `07_row` without adding a seventh serialized camera. Gate captures by phase.

## Codebase details · completed

- **K1 Major · P02a/P03a–b, 110–113, 157–159, 166.** Import-time `TAPE_SIZE`, `CABINETS` and default derivation can disagree with saved size. Give one boot order, size-aware functions and the size range enforced on editor writes.
- **K2 Major · P01a, 97–102.** Specify the pre-shell rejected state and Retry at a mismatched URL. The current `game-tuning.ts` hook takes no destination and navigation is unconditional.
- **K3 Major · P02b–c, 132–135, 145.** Give all deliveries a deterministic surface and reserved-stack order. Validate placement for later formats before accepting the job.
- **K4 Major · P03b/P03c/P05, 167, 178, 201–203, 267.** Rotated prop bounds become world boxes in `shop-room.ts`. Player, drop and tool consumers need a common oriented transform and an explicit adoption phase.
- **K5 Major · P03a/P06, 160, 220.** Debouncing in `shell.ts` conflicts with the stated synchronous save. Specify failed seat, award and next-delivery handling.
- **K6 Major · P08, 237, 241.** Assign mono routing and its tests to the phase that owns the mixer. Define attenuation and gain behavior.
- **K7 Major · P03b/P04, 168–170, 191.** The preview does not use a tape mask, and the original shell masks one pool. Specify synchronization for all formats, compacted detail levels and held objects.

## Style · completed

- **T1 Major · P00/P07, 92, 231.** Either provide measurement evidence and capture conditions or identify historical results as unverified. Separate baseline audio measurements from mix targets.
- **T2 Major · P06, 160, 220.** Identify when the mutation, snapshot, persistence and presentation happen.
- **T3 Major · P00/G visual, 91, 268.** `capture=1&rig=1` still halves the shadow map. Give production queries.
- **T4 Major · P04/G visual, 194, 268.** Specify the pose, distance, viewport dimensions, glyph criterion and owner comparison.
- **T5 Major · G performance, 269.** Name the boot endpoint and exact routes, sizes and options for each frame measurement.
- **T6 Nit · Completion definition, 274.** Remove the redundant closing caveat.
