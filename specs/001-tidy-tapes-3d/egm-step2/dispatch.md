# EGM round for the Step 2 plan: how to run it

The branch's `AGENTS.md` requires a real Goldfish review: fresh, no-context
reviewers, one persona each. A review written in the same context as the draft is
not a Goldfish review, and `.agents/egm/skills/egm-review/SKILL.md` says so
itself and tells the agent to stop rather than fake it.

So the round is five separate fresh agents, one packet each. Every packet is
self-contained: the persona file and the standard are copied into it verbatim,
the plan travels beside it as `plan.md`, and the codebase the plan talks about
travels as `CODE-DIGEST.md`, because a fresh reviewer cannot reach the branch.

| Packet | Persona | Standard folded in | Report filed at |
| --- | --- | --- | --- |
| `packet-zoom-out.md` | Skeptical Architect (Zoom Out Goldfish) | zoom-out-standard | `reports/zoom-out.md` |
| `packet-comprehension.md` | Comprehension Goldfish | none | `reports/comprehension.md` |
| `packet-design-critic.md` | Design Critic Goldfish | feature-spec-standard | `reports/design-critic.md` |
| `packet-implementation-readiness.md` | Implementation Readiness Goldfish | implementation-readiness-standard | `reports/implementation-readiness.md` |
| `packet-codebase-details.md` | Codebase Details Goldfish | none | `reports/codebase-details.md` |

Give each agent one packet and the two attachments. Do not summarise the plan to
it, do not tell it what the other reviewers found, and do not answer questions
about the plan: a reviewer that gets context from the author is no longer fresh.

Order does not matter; all five can run at once. After the five reports land, the
plan is revised against them, and the design critique and the implementation
readiness review are run again on the revision, because a revised document has
not been reviewed.
