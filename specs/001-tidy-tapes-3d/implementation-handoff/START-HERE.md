# Start here | Tidy Tapes

**Job** · Implement the desktop Three.js game on `threejs-experiment` once the owner assigns it to you. The work recorded here is planning and review. All implementation checkpoints start open.

**Read first** · [Execution plan 1.1](PLAN.md) · [Source manifest](BASELINE.md) · [Checkpoint template](CHECKPOINTS.md) · [EGM findings and corrections](review/consolidated_review_report.md)

## Message to paste into the implementing AI

> I authorize you to implement Tidy Tapes on the Three.js branch using this handoff. Start at START-HERE.md and use PLAN.md edition 1.1 as the execution plan. The twelve decisions are approved. Preserve the existing work and the original game and saves. Verify the source with BASELINE.md, read the branch instructions and lessons, and complete P00 before editing gameplay. Work in phase order and record every result in EXECUTION.md using CHECKPOINTS.md. Continue through eligible work on your own. Show me the required visual, sound, hardware and release evidence when due. Keep missing evidence pending. Never grant your own approvals. After an interruption recheck the files, rerun the last relevant check and resume at the first unmet dependency. Do not deploy the game.

## Locate the correct project

| Check | Expected starting point |
|---|---|
| Original worktree | `C:/Users/LOQ/.codex/worktrees/threejs-experiment/Tidy-Game` |
| Package | `threejs/package.json` named `tidy-tapes-3d` |
| Base revision | `5da1257856966f33c6311016ebb00e2d1d464f33` plus 14 modified text files |
| Handoff folder | `specs/001-tidy-tapes-3d/implementation-handoff/` |
| Different project | `D:/Programming/Antigravity-Projects/TidyUp Game` is the Godot workspace. Leave it alone. |

On another machine, provide the repository at the base revision and this package. The ZIP is a handoff, with only the pre-existing source differences. Follow [BASELINE.md](BASELINE.md) before considering the patch. On the original machine check for the changes first. **Never apply the patch over a matching or modified working tree.** A new assignment on a later revision needs a documented comparison, preserving newer work.

The portable ZIP also contains six historical scene screenshots in `reference/` and an offline `listening/Listening-room.html` with a WAV companion. Open the HTML locally. These are comparison material. They grant no appearance, asset licence or runtime approval. The repository contains the full art references and branch instructions.

## Working order

1. Read the repo’s `AGENTS.md`, `LESSONS_LEARNED.md` and relevant branch tasks and tests. Read [decisions](PLAN.md#decisions), [constraints](PLAN.md#limits), [handoff rules](PLAN.md#contract) and [verification](PLAN.md#checks). Follow current owner instructions. Only the twelve decision rows encode approved product direction. The pacing numbers, controls, workload limits and test fixture designs are proposed execution defaults.
2. Check branch, HEAD, status and the manifest. The orchestrator creates `EXECUTION.md` from [CHECKPOINTS.md](CHECKPOINTS.md) once in this folder. Never overwrite an existing record. Record the current phase, allowed paths and proof owed. Keep the existing branch task log current.
3. Read the active phase in full, including its substeps. Convert its instructions into a numbered checklist in the live record. Include each negative case, governing decision and first applicable check from G. For every item record its exact test, observed outcome and evidence location. Close each item explicitly. No silent omissions.
4. Before editing, locate the named symbols and reproduce the starting behavior. If a symbol or path is missing, search the tree and record the actual equivalent. Distinguish files marked `+` for creation. If behavior differs, record the discrepancy and correct the work boundary before editing. Stop only the work that depends on an unresolved decision.
5. For each change, keep the smallest relevant failing example, make the change, rerun it and exercise the real game path. Use the branch tester and reviewer sequence. A claim requires an exit status, counts and retrievable evidence for this exact revision. Record failures, skips, unavailable reviewers and pending human checks separately. Check the actual diff against the allowlist. Preserve unrelated work.
6. Before stopping or resuming, update the resume card with one next command or input action. After a context reset inspect the diff and evidence afresh. A chat summary never clears a gate. Reopen any claim whose proof belongs to a different build or no longer reproduces.

## Phase map

| Open | Deliverable before moving on |
|---|---|
| [P00](PLAN.md#p00) | Confirm branch, local changes, backups, known failures, routes and baseline evidence |
| [P01](PLAN.md#p01) | Fix legacy save loss, protect the editor and establish trustworthy tests |
| [P02](PLAN.md#p02) | Derive the board, inventory, deliveries, awards and full legal path in pure logic |
| [P03](PLAN.md#p03) | Protect profile, connect opt-in game, demonstrate playability and render budget |
| [P04](PLAN.md#p04) | Compare lighting, surfaces and legibility at G1 |
| [P05](PLAN.md#p05) | Place usable furniture, dress the scene and present G2 evidence |
| [P06](PLAN.md#p06) | Prove tactile controls, optional hands and motion preferences |
| [P07](PLAN.md#p07) | Tune synchronized sound and optional radio, demonstrate rights and audition |
| [P08](PLAN.md#p08) | Complete accessible UI and show the hands and HUD comparison |
| [P09](PLAN.md#p09) | Verify candidate, obtain G4, switch entry, rerun and document rollback |

Keep the classic route live during rollout. The gate table in [G](PLAN.md#checks) explains exactly what each approval releases. Independent work may continue while a decision is pending. The archive under `review/` retains an earlier draft with known defects. Use it only to trace a finding, never as the implementation checklist.

## Short progress report

```text
Phase and revision
Completed items and changed paths
Checks actually run, counts and evidence
Failed, skipped or unverified items
Owner decision needed, if any, and exactly what it releases
Next action and rollback point
```
