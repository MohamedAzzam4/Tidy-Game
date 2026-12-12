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

9. **Oversized tape after unshelving.** (2026-12-04, 2D build)
   Symptom: an unshelved tape came back larger than it went in.
   Root cause: implicit sizes per pose.
   Prevention: explicit pose specs (loose/seated/tray/held/repair) with
   canonical dimensions, origin and hitbox; extraction restores the exact
   pose; unit test round-trips insert/remove cycles.

10. **E2E timing flakes.** (2026-12-04, 2D build)
    Symptom: 6 of 28 browser tests failed in the throttled headless page
    while the features worked by hand.
    Root cause: fixed-sleep test pacing.
    Prevention: E2E waits on state (`__TIDY_DEBUG__` values, events),
    never on wall-clock sleeps; keep the suite green at ~5 fps rendering.

11. **Re-granted milestone rewards after reload.** (2026-12-04, 2D build)
    Root cause: achievements derived, not recorded.
    Prevention: milestone grants are persisted permanently; save/load
    roundtrip tests assert no re-grant (also after remove+reinsert).

## Seeded from the Phase 1 planning reviews (2026-12-05)

12. **Document vs build drift.** Symptom: the spec, plan and test plan all
    cited look constants (ink, outline mechanism, tone mapping) taken from a
    prose art-direction document instead of the build that rendered the
    approved images; three reviewers caught it and one called the look
    "contradicted by the pipeline". Root cause: the old orthographic
    art-direction doc stayed in `docs/references/` after the first-person
    build superseded it, and nobody opened `style.gd`/`room.gd`. Prevention:
    look constants live in `docs/references/look-godot-fp.md` with file:line;
    the superseded doc is deleted; any constant without a source citation is
    a review FAIL.
13. **Spatial tests derived from config pass on a floating scene.** Symptom
    (caught at review, not in a run): the plan's `__TIDY_DEBUG__` was to
    re-derive Box3 from layout data, so glb pivot offsets, wrong instance
    matrices or a wrong scale constant would pass every invariant.
    Prevention: debug geometry reads rendered meshes (per-instance
    matrices); T-DEBUG includes a "move the instance, box must move" case.
14. **Approved build's own geometry fails its invariants.** Symptom: the
    Godot shelf pitch (0.0135 m) is smaller than the tape thickness
    (0.01575 m), so seated spines interpenetrate ~2.25 mm. Root cause: pitch
    derived from the 2D screen footprint, not from thickness. Prevention:
    pitch derives from thickness + gap (0.0135 vs 0.0089 here); SP-3 asserts
    the gap; inclusive `Box3.intersectsBox` gets an epsilon rule.
15. **A user's number reclassified as a typo.** Symptom: the spec called the
    directive's "684" a typo while an open question said the same number was
    for the user to decide. Prevention: a user-stated number is never
    silently reinterpreted; state the conflict once, with both readings and
    consequences, and put it to the user.
16. **Unlicensed asset called CC0.** Symptom: the plan called `cassette.glb`
    "CC0" while `CREDITS.md` lists no cassette entry (it is generated
    in-project) and the props are CC-BY with authors "to confirm".
    Prevention: provenance task before asset work; attribution recorded
    before any public deploy.

## Open risks accepted at Phase 1 (see handoff report)

- Cassette footprint 92x60 vs 104x72 mm (2D config vs old art direction):
  undecided, OQ-1 for the user; one constant in the layout config.
- Board size: the user's fixed rule is tapes = slots exactly (16 per group,
  512 total). The directive's "684" is not expressible under that rule
  (684/32 = 21.375); OQ-2 asks whether to keep 512 or scale the cabinet
  count (e.g. 768).

## Added during T1.2 (2026-12-05)

15. **A grade applied in linear light destroys the ink.**
    Symptom: printed symbols rendered pure `#000000`, the cream paper drifted,
    and every shell lost its blue channel in shadow bands.
    Root cause: saturation/contrast applied to linear values. A 1.08 contrast
    about 0.5 clamps every channel below 0.037 to zero, and `#2C1B15` is
    `(0.0252, 0.0110, 0.0075)` in linear light.
    Prevention: grade and composite the line in display space, after tone
    mapping and the sRGB encode. Assert the printed ink from rendered pixels.

16. **Tone mapping that nothing consumes is not tone mapping.**
    Symptom: the desk rendered the raw shader value, 24/255 from its ACES
    value, while `renderer.toneMapping` was set and looked correct.
    Root cause: a pass that renders into a render target gets `NoToneMapping`
    from three, and a custom `ShaderMaterial` never receives the tone-mapping
    chunk. Hand-rolled sRGB encoding bypassed the output conversion as well.
    Prevention: the pipeline owns tone mapping explicitly in its grade pass,
    with the exposure as a uniform, and a test asserts a known shell's rendered
    colour differs from its authored hex.

17. **A tape mask without dilation still draws a tape outline.**
    Symptom: a 1 px `#2C1B15` line on every tape silhouette at strength 1.0,
    and a wall-coloured blend of it at 0.74, while `ink.ts` documented tapes as
    excluded.
    Root cause: at the outermost silhouette pixel no tape fragment rasterises,
    so the mask is 0 exactly where the line is drawn; and the mask scene was
    rendering the shaded toon material, not flat white.
    Prevention: mask with flat white and dilate the mask over the same taps the
    depth edge uses.
    Test, corrected 2026-12-05 (D4): the original check sampled one 6 px band on
    one row through the middle of the tape silhouette and compared against the
    ink colour. That cannot tell "no outline" from "the outline is somewhere
    else on the perimeter", and the 77/255 figure quoted from it does not
    reproduce. Replaced by `probe.bodyInk()`: every pixel of the tape's own
    face, inset 1 px so its antialiased boundary against the board is not
    counted, must be further than 6/255 per channel from `#2C1B15`. That is the
    hull test - an inverted hull or a depth line drawn on a tape shows up as a
    rim just inside the silhouette.
    The ring *outside* the silhouette is reported by `probe.perimeterInk()` as
    context and is deliberately not a gate: at `04_shelf` a row is about 5 px
    wide, so a 3 px ring is mostly shelf board and neighbouring geometry, and
    asserting zero ink there fails on the board's own line.

18. **"Back-wall" rows belong on the back-left shelf, not the z = -3.5 wall.**
    Symptom (raised by a reviewer, 2026-12-05): the 24 rows at x = -3.31 with
    slots advancing in Z were reported as "floating in the open along a plane
    parallel to the left wall".
    Root cause of the report: the bay family is named `back` in the ported
    data, which reads as the back wall.
    Source: `room.gd:1035-1036` builds "a tall tape shelf against the back-left
    wall, facing +X" at `x = -ROOM_X + 0.55 = -3.45`, spanning z -3.34 to -1.0,
    with tapes at `x + 0.14 = -3.31` stepping in z. `godot-look/01_room.png`
    shows the same big left-hand shelf wall.
    Prevention: the rows stay where they are. What was missing is the shelf
    carcass around them, which is room geometry (T1.6), not a layout error.

19. **A debug surface that re-derives from config cannot see the frame.**
    Symptom: the M3-class failure this milestone exists to prevent - a
    `boxes()` that computes placement from `layout.ts` keeps reporting the old
    position after the mesh moves, so every test built on it passes while the
    screen is wrong.
    Root cause: reading the source of truth for placement instead of the
    rendered result.
    Prevention: `boxes()` decomposes each instance matrix and the geometry
    bounding box; it never reads layout config. `tests/e2e/debug.spec.ts` moves
    one instance 0.25 m and asserts its reported box moved by 0.25 m, so a
    config-derived surface fails the test.
    Measured 2026-12-05 (T1.5, 1280x800): 530 boxes, worst box-centre drift
    from the instance matrix 0.0000 mm at print precision (gate 0.1 mm).

20. **A colour table that merges samples across cameras invents collisions.**
    Symptom: the probe's per-shell tape table reported cherry and honey 2.74 dE
    apart, which read as "two gameplay shells render the same". Carried for two
    checkpoints as "suspect attribution".
    Root cause, in two parts. The table kept the first sample per shell across
    four cameras, so two shells could be compared under two different lights;
    and the visibility ray tested only the tape mesh, so a sample could sit on
    the tag mesh, which is cream paper on the same face. Measured after the fix
    (2026-12-05, T1.7): the samples were on the right instances all along -
    cherry is instance 63 in both desk cameras - but the desk's warm key over
    the orange probe tabletop renders cherry (207,116,45) there while the same
    instance renders (150,39,27) at `04_shelf`. The collision is the desk
    light, not the palette and not the sampling.
    Prevention: `tapeSample()` records the instance index and requires the tape
    to be the first hit across *both* instanced meshes; the table is reported
    per camera and compared only within a camera, with the closest pair and its
    camera named. Context numbers get the same provenance as gates.

21. **An animation measured by sleeping measures the harness.** (2026-12-05, T2.2)
    Symptom: the hover nudge read 0.0011 m of lift against the approved
    0.015 m - a factor of fourteen, which reads as a broken animation.
    Root cause: the e2e slept 200 ms and then sampled one frame. Headless
    Chrome under swiftshader renders sparsely, and the first frame after the
    hover was at progress 0.0025, so the nudge had barely begun. Two test bugs,
    no page bug.
    Prevention: anything that measures an animation polls the animation's own
    reported state until that state says it finished or reached its value, and
    never sleeps. `interaction.stats()` and the drag's `dragState()` exist for
    exactly that and stay as permanent diagnostics - do not let a later cleanup
    delete them as debug cruft. The T2.3 drag spec waits with
    `waitForFunction(() => __probe.drag().phase === 'idle')`.

22. **A test that recomputes the implementation's formula proves nothing.**
    (2026-12-05, T2.3) Symptom: `dragPosition` subtracted the grab offset
    where it had to add it, so a dragged tape trailed the cursor by twice the
    offset. The unit test for grab-point fidelity passed anyway, because its
    expected value was built with the same `add`/`subtract` the implementation
    used - it agreed with whatever the code did.
    Root cause: the expected value came from the code under test.
    Prevention: the expected value has to come from an independent source -
    the page's own camera arithmetic, a hand-worked number, or the original
    build's formula written out separately. In T2.3 the page's ray-plane
    intersection (0.234 m of drift) caught what the unit suite could not, and
    that is now the pattern: the unit suite holds the constants, the page
    holds the geometry. When a test and its subject share a helper, the test
    is a tautology; check who computed the expectation before trusting a
    green.

23. **A measurement taken while the page is live is discarded, not explained.**
    (2026-12-05, T2.5 checkpoint) Symptom: the full Playwright suite reported a
    T-DEBUG failure that looked like a real regression.
    Root cause: I edited `src/` while the suite was running. Vite's HMR reloaded
    the page under test mid-run, so the measurement was taken against a page
    that changed while it was being measured.
    Prevention: no edits under `src/` while a browser suite is running. A
    contaminated run is thrown away and re-run clean, never explained away - the
    failure it produced was plausible, which is exactly what makes it expensive:
    a less careful reader spends an hour chasing a spec that was fine. Same
    family as #21 (poll state, do not sleep) and #22 (an expectation from the
    code under test proves nothing): the measurement has to be clean and
    independent before its result means anything.

24. **The test that was missing was not wrong, it was absent.** (2026-12-05,
    T2.3/T2.5 closeout) Symptom: the unit suite was green, the drag suite was
    green, the tray suite was green, and the game could not file a tape. Every
    rule had a test; nothing tested whether the rules together let the player do
    the one thing the game is about.
    Root cause: the tests checked rules one at a time, each against its own
    subject. A rule can be correct and still compose into a loop that cannot
    close, and no per-rule test can see that. The failing composition was
    lift -> carry -> file: the drag lifted the tape (T2.3 green), the tray
    carried it (T2.5 green), and the drop found no slot because the page's
    occupancy rule and the drop's distance rule never met.
    Prevention: for every milestone, write the player journeys as end-to-end
    tests through the real page before calling the milestone done, and say which
    journey each one is. A journey is not a rule test: it starts where the player
    starts and ends with the outcome the player wanted, and it counts the outcome
    (here: `filed()` returns the tape, row and slot). When a journey is
    impossible to write, that is the finding - the rules do not compose.

25. **The environment fails plausibly, and that costs more than a failing test.**
    (2026-12-05, independent verifier's write-up, recorded in its words because it
    found them) Five failure modes hit in one day. Every one produces a run that
    completes with a number that looks reasonable, and nothing raises an error.
    1. Stale dev server. A run that reuses an existing server can be serving a
       different checkout, and every number comes back plausible. Guard: print
       the shape of the state you read rather than only its value, and assert
       the commit under test inside the run.
    2. HMR mid-run. A suite long enough for a source edit to hot-reload produces
       a mix of two builds inside one result. Guard: no edits during a run, and
       prefer per-test invocations over one long suite.
    3. A killed run holds port 3100. With reuseExistingServer false the next run
       refuses to start and it looks like a config error; with true it silently
       reuses whatever is on the port, which may be another tree. Guard: kill the
       port at the start of a run, and never leave reuse on while switching
       checkouts.
    4. Full-page screenshots include DOM over the canvas. A cream panel at
       518,727 over the frame made an ink count four times too large while
       looking like real content. Guard: hide every element that is not the
       canvas or an ancestor of it before capturing, then prove frame identity
       against the probe's own mean colour over the probe's own rect.
    5. Probe rects in bottom-up rows. `labelInkStats` returns its sample rect as
       a buffer row, so the recorded rectangle is vertically mirrored and a
       reader that treats it as top-down measures elsewhere and gets a plausible
       number. Guard: never trust a recorded rect until a pixel at its centre
       looks like what the rect claims to hold.
    The common shape is the point: the run completes, the number looks
    reasonable, and nothing raises an error. Same family as #23 (a contaminated
    run is discarded, not explained) and #24 (the absent test), and the reason
    #22 matters: a plausible number is the one nobody re-checks.
26. **A render target that feeds an edge detector needs a depth buffer, or the
    edge detector sees through walls.**
    (2026-12-05, the outline-line defect the user caught in `02_pile` and
    `03_bench`) The normal target was created with `depthBuffer: false`. A pass
    with no depth buffer has no depth *test* either: every object writes its
    normals in draw order, so geometry hidden behind the desk, a shelf or a
    wall still lands in the buffer and overwrites what is in front of it. The
    line shader's crease term then finds a normal discontinuity along the
    silhouette of a body that is not in the frame, and draws ink there. The
    symptom is lines floating over bare desk top, and lines visible through
    solid objects, with nothing under them: the ink pass was the only pass
    affected, so the colour frame and the depth buffer both said "empty desk".
    Guards: (a) every target that is read by a term comparing neighbouring
    pixels gets a depth buffer; (b) when lines appear with no visible body
    under them, dump the buffer the term reads before touching the shader -
    the fault is usually in what the buffer contains, not in the threshold;
    (c) a raycast through the artifact is the cheap discriminator: it hits only
    the surface that is really there, so a hit list of "desk-top alone" rules
    out every object and points at the buffers.
    Same family as #23: the render completed, the frame looked plausible at a
    glance, and nothing raised an error.

27. **A counter that only goes up cannot report a released mark.**
    (2026-12-06, found by the M3 plan review, not by a failing test)
    `Cassettes.setDefect(id, defect | null)` allocates an instance from the
    type's pool when a defect is set and zero-scales one when it is released,
    but its free-list counter is only incremented. Nothing calls `setDefect`
    today, so the leak is invisible; the first caller - M3's repair completion,
    which must clear the defect - would push the count past the pool's capacity
    on the first repair and either overrun the instance buffer or start
    rejecting allocations silently.
    Guards: (a) a release path decrements what the allocation path increments,
    and a test repairs every one of the 56 defects and asserts the counter
    returns to zero; (b) when a pool has a capacity and a live count, assert
    `live <= capacity` on every mutation rather than only at construction;
    (c) a wiring task whose whole job is to make a dormant API live has to
    check that API's invariants first - the code was reviewed as "ships and is
    tested" while the only test drove it from outside the game.
    Same family as #22: the spec passed because it exercised the function, not
    the counter.


## Step 1: the five-format factory (2026-12-12)

**L-F1 A merged geometry that drops `uv` draws black decals.**
Symptom: every tape face rendered near-black in the first factory capture, with
the shell colour only on the rim. Root cause: `mergeParts` copied position,
normal and colour but not `uv`, so the decal shader sampled one texel for the
whole card. Prevention: a merge helper copies every attribute the shader reads;
the decal geometry test asserts the `aBlock` attribute, and the factory suite
reads the rendered face pixels, which is what caught it.

**L-F2 `toonMaterial()` makes a blended material invisible.**
Symptom: none yet, caught before it shipped. `toonMaterial` injects
`gl_FragColor.a = 0.0` so the ink pass can tell lit surfaces from printed art;
with `transparent: true` the blend multiplies the colour away. Prevention: the
translucent shell has its own constructor, and a test asserts it does not carry
that injection.

**L-F3 A silhouette metric normalised to the bounding box cannot tell two
rectangles apart.**
Symptom: the first IoU pass reported 1.0 for every pair. Root cause: the mask
was cropped to its own bounding box and resampled, which normalises size away.
Prevention: compare masks at one common px/m with no crop, and pick the view
where the discriminating axis shows (the spine, where the double album doubles).

**L-F4 The face was authored portrait on the 90 mm side.**
Symptom: every label read sideways and the words clipped, and the user caught it
before I did. Root cause: I sized the face cell as depth : width (90 : 138) and
rotated the quad to suit, instead of authoring the card landscape, 138 across by
90 down, which is what a cassette face is. Prevention: u always runs along the
tape's long side on both cards (`decals.ts`, `tape-art.ts`), the cell aspect test
asserts width : depth greater than one, and a standing tape showing the card
turned a quarter with it is correct, not a bug.

**L-F5 A colour decision is a material, not a vertex colour.**
Symptom: the transparent format's reels rendered pale grey instead of dark
brown. Root cause: the reels and the cream hubs shared one vertex-coloured
geometry, and the vertex colour was not reaching the surface. Prevention: the
reels and the hubs are two geometries with two materials. A shade multiplier can
be a vertex colour; a colour that carries meaning cannot.

**L-F6 A part that belongs to an opaque shell must be dropped for the clear one.**
Symptom: an unexplained orange block inside the transparent tape, at one end.
Root cause: the shell's bottom bridge is a shaded box that the opaque formats
need, and on a clear cassette it sits inside the glass and reads as a foreign
part. Prevention: a part added for the shell's look is conditional on the shell
being opaque, and the transparent format's internals are exactly two reels, two
hubs and the corner posts.

**L-F7 A decal that covers part of a face needs a cell of that part's aspect.**
Symptom: the transparent strip's symbol and number were squashed and clipped.
Root cause: the strip covers a fifth of the face but its atlas cell was a full
face tall, so the art was drawn for a cell five times too tall. Prevention:
`faceCoverage` on the format scales the cell height, and the aspect test reads it.
