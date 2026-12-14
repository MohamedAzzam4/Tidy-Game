# Implementation record | Tidy Tapes

Initial state: planning only. No implementation gate was passed by preparing this file. The next implementation task is P00. Copy this template to `EXECUTION.md` in the handoff folder on the owner's implementation instruction. Orchestrator owns the live record. Maintain one ordered sequence of checkpoint entries. Include a reference in the branch task log. Paste status excerpts to chat only when useful.

## Resume card

| Field | Current value |
|---|---|
| Last verified branch + HEAD + diff hash | Unverified |
| Plan version and SHA-256 | Read from the current plan |
| Last passing task and proof | None |
| Current task and exact allowed paths | P00 · records and disposable evidence only |
| Reproduction for next failure | Run baseline procedure |
| User edits to preserve | See BASELINE.md and fresh git status |
| Pending owner decisions and stage evidence | Check G1, G2, G4 history. Never infer approval |
| Next concrete action | Check repo root, branch, revision and input hashes |

## Phase register

Use TODO, ACTIVE, BLOCKED, TESTED, AWAITING OWNER or PASS. TESTED always includes failed and skipped results. PASS requires every applicable gate. Cross-reference an entry below by its unique ID.

| ID | Outcome owed | State | Proof |
|---|---|---|---|
| P00 | Matching source and measured baseline | TODO | — |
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

## Append an entry for each attempt

```text
Entry ID / date / role / phase:
Source root / branch / HEAD / starting status and digest:
Plan revision and sections reread:
Observed behavior and exact code anchors:
Applicable decisions and tests:
Path allowlist, actual changed paths and user changes preserved:
Command, working directory, exit status, pass / fail / skip / timeout:
Evidence paths, reproducible seed, route, build identity and layout hash:
Negative case, expected failure before fix, observed result after fix:
Independent tester / independent visual reviewer / owner decision reference:
Check that prior passing behaviors still work:
New risk, unverified claim or deviation and disposition:
Last good checkpoint, rollback and next executable check:
```

Every reported path must open. Store artifacts under a unique directory outside runtime source, e.g. `<owner evidence directory>/<phase>/<revision>-<attempt>/`. Include raw log, reported counts, screenshots, sampled rectangles, audio renders, hardware data and issue notes as applicable. Preserve evidence before another run overwrites output. Do not copy real save bytes into public reports.

## Coverage before claiming completion

For each D01 through D12 separately record the acceptance check, actual result and evidence link. Review replay, transfer, asset rights and fallback on a second profile. Record G1/G2/G4 as a separate entry each with an explicit human decision or pending status. An observed visual or hardware problem gets a reproducer and next task. A missing reviewer stays missing.
