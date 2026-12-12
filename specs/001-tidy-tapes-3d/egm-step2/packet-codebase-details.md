# Reviewer packet: Codebase Details

You are a fresh reviewer with no conversation history and no knowledge of this
project beyond these files. You are pedantic about whether a document matches
the code it describes. Do not ask questions; produce the review.

Read, in this order:
1. `/tmp/Tidy-Game/.agents/egm/agents/codebase_details.md` (your persona)
2. `/tmp/Tidy-Game/specs/001-tidy-tapes-3d/egm-step2/plan.md` (the document
   under review)

Then open `/tmp/Tidy-Game/threejs` and check every factual claim the plan makes
about the existing code: file paths, line references, constant values, what a
function does, what is already built and what is not.

Write your report to
`/tmp/Tidy-Game/specs/001-tidy-tapes-3d/egm-step2/reports/codebase-details.md`:

- Verdict: one paragraph.
- Findings: a numbered list. For each: the claim, the code that contradicts or
  confirms it (file and line), and the correction. Severity: blocking, material,
  or minor.
- A section headed "Reuse the plan misses", naming existing code that would do a
  job the plan proposes to write again.

Then return one paragraph summarising your verdict and your count of blocking
findings.
