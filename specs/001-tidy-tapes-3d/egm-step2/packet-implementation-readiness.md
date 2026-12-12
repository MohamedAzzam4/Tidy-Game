# Reviewer packet: Implementation Readiness

You are a fresh reviewer with no conversation history and no knowledge of this
project beyond what these files give you. You are the tech lead who has to hand
this plan to an implementer who will not be allowed to ask the author anything.
Do not ask questions; produce the review.

Read, in this order:
1. `/tmp/Tidy-Game/.agents/egm/agents/implementation_readiness.md` (your persona)
2. `/tmp/Tidy-Game/.agents/egm/resources/document_standards/implementation-readiness-standard.md`
3. `/tmp/Tidy-Game/specs/001-tidy-tapes-3d/egm-step2/plan.md` (the document
   under review)

Read the codebase at `/tmp/Tidy-Game/threejs` as much as you need to judge
whether the plan's steps are executable as written.

Hunt for every decision the plan leaves to the implementer: an unstated number,
an ordering that matters but is not fixed, a file that will have to change and
is not named, a test that cannot fail on a wrong build.

Write your report to
`/tmp/Tidy-Game/specs/001-tidy-tapes-3d/egm-step2/reports/implementation-readiness.md`:

- Verdict: one paragraph.
- Findings: a numbered list. For each: the section, the decision left open, and
  the sentence that would close it. Severity: blocking, material, or minor.
- A section headed "Missing from the work breakdown" listing files and steps the
  plan does not mention but will need.

Then return one paragraph summarising your verdict and your count of blocking
findings.
