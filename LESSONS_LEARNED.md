# LESSONS_LEARNED.md — Tidy Tapes failure ledger

Append-only during a milestone. Every agent reads this before acting.
Every new bug gets: date, symptom, root cause, prevention rule. Seeds below
come from the Godot 3D build (branch `3d-first-pass`) and the 2D Phaser
build (branch `tidy-tapes`); they are the failures this project must not
repeat.

## Seeded from the Godot 3D build (2026-12-04/05)

1. **Floating / misaligned placement.**
   Symptom: props and tapes floated above surfaces, clipped shelf frames,
   decorative tapes blocked playable rows.
   Root cause: hand-typed world coordinates per object.
   Prevention: one shared spatial layout config; every position derived
   from a support surface's `Box3` (`max.y` tops, wall plane anchors);
   automated contact/overlap tests with <= 0.005 m tolerance.

2. **"The render improved" claims without evidence.**
   Symptom: progress reported on vibes; regressions shipped.
   Root cause: no pixel measurement.
   Prevention: every visual claim carries a screenshot plus sampled pixel
   values with exact sample rectangles; compare against the approved
   baseline, never against memory.

3. **Symbols unreadable at gameplay distance.**
   Symptom: label glyphs vanished at desk/shelf zoom.
   Root cause: low ink/label contrast and small glyph budget.
   Prevention: `#2C1B15` ink on cream label, measured contrast >= 7:1
   (Godot worst case measured 16.5:1 after the fix); glyph sized to read
   at the farthest gameplay camera; verified on rendered pixels.

4. **Global material override cancelling per-surface materials.**
   Symptom (Godot): a scene-wide toon `material_override` wiped the
   cassette's printed-face materials.
   Root cause: one global material path instead of per-surface assignment.
   Prevention (three.js): assign materials per mesh/per group; shell color
   goes through `instanceColor` on the shell geometry only; the printed
   face keeps its own texture material.

5. **Lighting silently drives saturation.**
   Symptom: approved muted colors rendered neon-ish on the desk.
   Root cause: warm key light + ACES tone mapping multiply albedo.
   Prevention: evaluate palette under the final lighting rig, not in
   isolation; once the user approves a lighting checkpoint it is locked;
   palette constants live in one file.

6. **Stale renders presented as current.**
   Symptom: a probe re-used cached PNGs from an earlier scene state.
   Root cause: render script skipped re-render when files existed.
   Prevention: delete or version output images before rendering; check
   file timestamps; report the exact scene/commit the image came from.

7. **Headless audio cannot be verified by ear.**
   Symptom: SFX "done" but never actually heard.
   Root cause: sandbox has no ears.
   Prevention: verify audio parameters and scheduling programmatically
   (envelope, timing, polyphony guard), then hand the user an explicit
   by-ear audition checklist. Do not claim audible quality.

8. **Camera framing regressions from unrelated edits.**
   Symptom: a bench reframe pushed the desk lamp into the frame corner as
   a black blob.
   Root cause: framing verified only at one angle.
   Prevention: every checkpoint renders all diagnostic camera presets;
   the Reviewer diffs each against the previous checkpoint.

## Seeded from the 2D Phaser build

9. **Oversized tape after unshelving.**
   Root cause: implicit sizes per pose.
   Prevention: explicit pose specs (loose/seated/turn) with canonical
   dimensions, origin and hitbox; extraction restores exact pose; unit
   test round-trips insert/remove cycles.

10. **E2E timing flakes.**
    Symptom: 6 of 28 browser tests failed in the throttled headless page
    while the features worked by hand.
    Root cause: fixed-sleep test pacing.
    Prevention: E2E waits on state (`__TIDY_DEBUG__` values, events),
    never on wall-clock sleeps; keep the suite green at ~5 fps rendering.

11. **Re-granted milestone rewards after reload.**
    Root cause: achievements derived, not recorded.
    Prevention: milestone grants are persisted permanently; save/load
    roundtrip tests assert no re-grant (also after remove+reinsert).

## Open risks accepted at Phase 1 (see handoff report)

- Cassette footprint 92x60 vs 104x72 (2D config vs Godot art direction):
  undecided; one constant in the layout config until the user picks.
- Directive text mentions "684+ cassettes"; the rules source of truth says
  432 (seeded, >= 405). The README target wins; flagged for the user.
