# EGM round for the Step 2 plan: how to run it

The branch's `AGENTS.md` requires a real Goldfish review: fresh, no-context
reviewers, one persona each. A review written in the same context as the draft
is not a Goldfish review, and the EGM skill says so itself.

So the round is run by five separate fresh agents, one packet each. Each packet
is self-contained: the persona file, the document, the standard where one
applies, and the output rules. Nothing else from this conversation goes in.

| Packet | Persona | Standard | Stage |
| --- | --- | --- | --- |
| packet-zoom-out.md | `agents/zoom_out.md` | `resources/document_standards/zoom-out-standard.md` | 5 |
| packet-comprehension.md | `agents/comprehension.md` | none | 6 |
| packet-design-critic.md | `agents/design_critic.md` | `resources/document_standards/feature-spec-standard.md` | 7 |
| packet-implementation-readiness.md | `agents/implementation_readiness.md` | `resources/document_standards/implementation-readiness-standard.md` | 9 |
| packet-codebase-details.md | `agents/codebase_details.md` | none | 7, technical |

Paths above are relative to the repo root. Give each agent its packet's absolute
path and nothing else; do not summarise the plan to it, and do not tell it what
the earlier reviewers found.

Each reviewer writes its report to `specs/001-tidy-tapes-3d/egm-step2/reports/`
under the name in its packet, and returns a one-paragraph verdict.

After the five reports land, the plan is revised against them, and the design
critique and implementation readiness packets are re-run on the revision,
because a revised document has not been reviewed.
