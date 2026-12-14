# EGM stage 6 · Comprehension

EGM 0.2.0 · 2026-12-13 · GPT-6.2 Sol High · fresh native contexts. Target [PLAN-reviewed.md](PLAN-reviewed.md), SHA-256 `ccb276be8d753074a3e7381e4ae5065d534fc83216bbc4034a29c11119d91741`. All line references are to that snapshot. See the consolidated report for dispositions.

Comprehension reviewer completed. Target alone, lines 1–54 and 55–274, with no external reading or document standard. The two paraphrases and findings below are the reviewer’s output.

## What this proposes

Turn the browser shop preview into a complete, untimed cassette-sorting game. A validated cabinet layout defines the tapes, their destinations and the progression rules. The player sorts small deliveries, opens cabinets, optionally repairs tapes and resumes from a separate local profile. Introduce the shop through an opt-in route and make it the default after testing, performance measurement and owner approval.

## How the existing system works, per this document

The playable browser room has a fixed board of 512 tapes, physics, five carry slots, a notebook, repairs and a v1 local save. The shop preview and editor use a separate layout with variable cabinets, lighting and preview stocking. A preliminary v2 save helper exists. The new shop will share preview scene construction while retaining the legacy room and its save.

## Findings

- **Major — P02b · Introduce small deliveries, lines 133–134.** A misfile counts as seated for batch advancement, but the notebook is later told to identify a misfiled tape as outstanding when delivery pauses. Specify when a misfile blocks cabinet unlock versus restocking, particularly when an earlier cabinet is misfiled after a later cabinet has opened.
- **Major — P03c · Play, repair and progression and P06 · Pickup, seating and optional first-person hands, lines 176–177, 214–220.** The player-facing rule and handling table retain an incompatible tape in hand, while the implementation text restores the origin on failed placement. Distinguish an ordinary refusal, a failed commit after an acceptable aim and a cancellation. Each changes what the player can do next and whether the origin reservation is released.
- **Major — P02c · Rules, rewards and counters, lines 115–126 and 143–146.** The requested test completes group 16 without second-cabinet rows, but the reference campaign’s second cabinet has 32 rows and therefore includes group 16 under the stated formula. Name the reduced fixture and its expected membership so this test cannot be read as an exception to the full-job combo rule.
- **Major — Handoff contract and G · Verification shared by all phases, lines 59–67 and 265–270.** The plan identifies owner-only G1, G2 and G4 labels and names three visual checkpoints, but never maps the labels to those checkpoints or to the work each approval releases. It also names the input manifest, START-HERE, execution record and checkpoint record without paths. Give the next implementer direct links and an explicit phase-to-approval map so they can resume and distinguish independent work from dependent lock-in.
- **Nit — P05 · Make the shop and repairs readable and P03b · Scene, physics, access and rendering, lines 167 and 200.** P05 says to start with one “showcase bay,” although the player starts with an entire available cabinet. Clarify whether the showcase bay is a visual review fixture, a single highlighted compartment or a change to the starting inventory.
