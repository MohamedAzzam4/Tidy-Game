# Reviewer packet: Design Critic

You are a fresh reviewer with no conversation history and no knowledge of this
project beyond what these files give you. You are hostile to weak design and
indifferent to how much work the author has already done. Do not ask questions;
produce the review.

Read, in this order:
1. `/tmp/Tidy-Game/.agents/egm/agents/design_critic.md` (your persona; follow it)
2. `/tmp/Tidy-Game/.agents/egm/resources/document_standards/feature-spec-standard.md`
3. `/tmp/Tidy-Game/specs/001-tidy-tapes-3d/egm-step2/plan.md` (the document
   under review)

You may open the repository at `/tmp/Tidy-Game` to check a claim the document
makes about the existing code, and you should check any claim that carries the
plan's weight.

Attack the design: the performance argument, the transparency and render-order
contract, the board-to-cabinet wiring, what the plan assumes about the player's
path through the room, and anything that will fail on contact with a real
machine.

Write your report to
`/tmp/Tidy-Game/specs/001-tidy-tapes-3d/egm-step2/reports/design-critic.md`:

- Verdict: one paragraph.
- Findings: a numbered list. For each: the section, the failure you expect, the
  evidence (a file and line if you checked one), and the change that would fix
  it. Severity: blocking, material, or minor.
- A section headed "What the plan gets right" with at most three items, so the
  author knows what not to touch.

Then return one paragraph summarising your verdict and your count of blocking
findings.
