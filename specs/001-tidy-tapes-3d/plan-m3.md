# Milestone 3 — Repair: implementation plan

State: **revision 3, 2026-12-06**. Nothing in this milestone is built.
Covers tasks **T3.1 to T3.6** of `tasks.md`; it is Milestone 3 of `plan.md` §12.

Revision 2 folded in the user's design correction of 06:05 (no automatic camera,
no forced transition; the player carries the tape or leaves it on the floor;
repair only at the bench, entered by walking there; several tapes at once).
Revision 3 applies the 25 merged findings of the three-persona review and, in
the same pass, adopts the surfaces `plan.md` §6 and `debug.ts` already declare
instead of inventing parallel ones.

Every line number below was checked against the tree at `5820350`.

## 1. The milestone, in one paragraph

A tape can be damaged in one of three ways. A damaged tape files and groups
like any other tape (user, 06:15); what it does not do is earn its group's
completion. The player decides what happens to it: carry it, or leave it on
the floor. Repair happens only at the bench and only because the player walked
there, and the bench works as a conveyor: tapes in from the left, one on the mat
at a time, each finished tape placed on the right, where the repaired ones stack
until he leaves and takes them. A repaired tape is afterwards identical to a
clean one in every rule. The milestone is the whole loop: the rule that a defect
blocks filing (already in the model), carrying a damaged tape, a floor that
keeps what is dropped on it, the bench, the three tools, the way back, and the
marks that show a tape is damaged.

## 2. Inventory: what ships, what is declared, what does not exist

Three lists, because the previous revision's prose "what exists" section is what
let five findings through. Only the third list is new work.

**2a. Ships today, with its line.**

- The **old** rule, which this milestone removes: `defectBlocksFiling`
  (`constants.ts:45-47`), `tapeIsSound` (`model.ts:196`), `file()` returning
  `blocked-defect` (`model.ts:291`), `rowState().correct` filtering on it
  (`model.ts:207`, `:267`), proven by `model.spec.ts:157` and `:365` and by
  J-defect (`journey.spec.ts:224`). Section 3.11 is the whole change.
- Kept as is: `markRepaired`, idempotent (`model.ts:333-337`).
- The board: 56 defects, three types, seeded (`worldgen.ts:360-366`; types are
  round robin, `typeOrder[index % 3]` at `:361-365`, so 19/19/18). Swept over
  200 seeds by `worldgen.test.ts:203-216`.
- Three defect pools: `readonly defectPools: THREE.InstancedMesh[]`
  (`cassettes.ts:95`), built one per type at `:128-139` with capacity
  `DEFECT_TOTAL` = 56; `setDefect(tapeId, defect | null)` allocates and
  zero-scales on release (`:279-299`); `writeMatrix` keeps a mark on its tape's
  body matrix (`:200-209`). `get drawCalls()` returns 5 (`:164-166`), asserted
  at `cassettes.spec.ts:27` and `:126`, with three pools at `:30`. **Nothing in
  `src/` calls `setDefect` yet**; only the spec does.
- A `'repair'` tape pose already exists in the pool vocabulary
  (`cassettes.ts:36`, `REPAIR_TURN` at `:57-60`).
- The bench, mat and return spot are built (`room.ts:901-944`), with `matTop`
  0.885 and `matCentre` y 0.879 (`room.ts:907-909`); `buildBench()` returns a
  `surfaces` map holding exactly one entry, `bench-mat` (`room.ts:946-952`).
  Nothing consumes that map today; the debug surface map registers only `floor`
  and `desk` (`game/shell.ts:403-406`), and the return spot is in no map at
  all. The return spot's geometry is built at `room.ts:936-943`.
- The bench camera station `STATIONS.bench` (`layout.ts:196`) and the
  `03_bench` preset (`layout.ts:203`), beside `DIAGNOSTIC_CAMERAS`
  (`layout.ts:192-207`).
- The read-distance instrument: `readingDistance()` (`probe.ts:777`),
  `readingSurface()` (`:848`), 55 px floor per mark (`layout.ts:210-215`).
- Six sounds including `ratchet` from T2.6 (`sfx.ts:51-52`), and `invalid`
  (`sfx.ts:16`).
- `canFile` is already a callback into the interaction layer
  (`interaction.ts:161,182,423`), which never inspects a defect. The shell's own
  copy of the rule sits at `game/shell.ts:236-241`.
- A loose tape's pose **is** in the model: `x`, `y`, `z`, `yaw`, `surfaceId`
  and `supportId` on `BoardTape` (`worldgen.ts:54-78`), read back by
  `syncInstance` (`game/shell.ts:151-161`) and by `resync()`
  (`game/shell.ts:345-347`).

**2b. Declared but not built.**

- `DebugState.mode: 'walk' | 'bench'` and
  `repair.phase: 'idle' | 'entering' | 'rewind' | 'sticker' | 'paint' |
  'finishing'` (`debug.ts:30-38`) - typed, never set: `__TIDY_DEBUG__.state()`
  returns the constants at `debug.ts:200-216` (`mode: 'walk'`,
  `repair.phase: 'idle'`), because `game/shell.ts` does not implement
  `GameHooks.state()` (`debug.ts:52-58`).
- The `'repairDone'` event in `TidyEvent` (`debug.ts:21`); nothing emits it.
- The tape pool's ink mask (`game/shell.ts:170-173`) clones the shell pool
  only; the defect pools are not in it.
- The two bench input rows, `bench.r` and `bench.escape`, both
  `status: 'later', task: 'T3.2'` (`input.ts:90-91`). The reducer's `Mode` is
  `'walk-free' | 'walk-locked' | 'drag'` (`input.ts:14`) and has no `bench`.
- `plan.md` §8.1's repair thresholds: wind 3.0 rad, peel 0.35 m, 3 marker
  strokes (`repair_bench.gd:19-21`). The 0.7 s camera glide that used to sit
  beside them is **dead**: the user removed it on 06:05, and `plan.md` §8.1 now
  records it as not carried.
- `test-plan.md:81-86` already defines T-DEFECT through T-REPAIRED with their
  files and assertions.

**2c. Does not exist.**

- Any owner for the tape between the pile and the mat, and any model state for
  a tape in repair (`TapeView.state` is `'shelved' | 'loose'`, `model.ts:91`).
- Any pause or per-tape pickable flag on the interaction layer
  (`interaction.ts:245-276`).
- **A player controller.** There is no walking: the camera is only ever set by
  `applyPreset` (`game/shell.ts:179`), `main.ts:28` places it once, and the
  input reducer's `walk` effect has no consumer (the shell consumes
  `cancelDrag` and nothing else, `game/shell.ts:306`). The input matrix marks
  `walk-locked.wasd` as `live` with "collision keeps player in room"
  (`input.ts:84`), which nothing implements. The user's 06:05 design says the
  player walks to the bench and walking is not built; Q4 is answered as "build
  it properly" (06:10), so it is task T3.1b (§3.2).
- A camera read on the normative surface: `setCamera` takes the six presets only
  (`layout.ts:200-207`), so a test cannot assert "the camera was restored".
- A repair transform with an fov and an up vector.
- Any consumer of the machine results: `markRepaired`, `setDefect(id, null)`,
  the completion sound and `repair.phase` have no owner.
- Any defect-mark look gate, any debug accessor for the marks (`boxes()` skips
  the pools deliberately, `debug.ts:225-230`), any repair audio, and any
  progress or completion feedback on the tape.
- **A writer for a loose tape's pose.** The field exists and the view reads it,
  but nothing outside `worldgen` ever writes it: no `setLoosePose`, and the
  drag moves the instance matrix only. So a tape the player has moved is put
  back at its generated scatter position by the next `resync()`
  (`game/shell.ts:345-347`). **This is a defect in what M2 already ships, not
  new M3 work**: M2's drag test asserts the instance matrix after a drop and
  never calls `resync()`, which is why it passed. T3.3's first job is to fix it,
  and it would need fixing whether or not M3 existed.
- A declared return spot, and any surface a mat tape can rest on other than
  `bench-mat` (`room.ts:946-952`).

## 3. Design

### 3.1 Adopt the declared surface, do not invent one

The game has `mode: 'walk' | 'bench'` and the six `repair.phase` values already
declared. This milestone sets them; it does not add a parallel `'play' |
'repair'` vocabulary. Concretely:

- `game/shell.ts` implements `GameHooks.state()` so `__TIDY_DEBUG__.state()` reports
  the truth instead of `debug.ts:200-216`'s constants.
- `game/shell.ts` emits `'repairDone'` on the event stream (`debug.ts:21`) at the
  moment a tape's defect clears.
- A page test reads the game's state through `__TIDY_DEBUG__.state()` and the
  reducer's through `__shell.input()`. There is no `__shell.mode`.

### 3.2 The bench is a place, not a screen

Nothing moves the camera on its own, and no tape pulls the camera. `mode`
becomes `'bench'` when the player is standing in the bench station's reach. A
tape on the mat is not required - he stands at the bench, and the bench answers.

**The close-up is a lens, not a move** (user, 06:09: "once he is standing there
the camera zooms in on the bench surface"). While `mode` is `'bench'` the fov
eases from 60 to `BENCH_FOV` 34 over `ZOOM_MS` 350 and eases back when he walks
out of reach. The camera's **position does not change** and its yaw and pitch
stay his: nothing turns his head and nothing travels. That is what keeps 06:05
intact while giving him the close-up: the zoom follows from standing there, not
from a tape, an R press or a repair event, and walking away is what undoes it.
If he wants the aim eased toward the mat as well, that is one more constant
(`BENCH_LOOK`) and it is deliberately not in this plan.

**Two things this depends on, stated rather than assumed.** (1) `STATIONS.bench`
(`layout.ts:196`) is the approved wide shot `03_bench` at `1.55, 1.45, 0.55`
looking at `2.6, 0.95, 1.6`, fov 62: it photographs the bench from across the
room and is **not** the repair view. The repair view in the approved build is
`2.86, 1.55, 1.78` looking at `2.86, 0.87, 1.75`, fov 60
(`repair_bench.gd:16-17`, `probe_repair.gd:42`); with the glide gone nothing
applies it, and the view a player has at the bench is their own eye.
(2) "Standing in reach" needs a player position, and there was no player
controller (§2c). Q4 is answered below and T3.1b builds it; the reach test goes
through a `playerPosition()` accessor either way, so it does not change when the
controller lands. A `REPAIR_VIEW` constant carrying the approved repair
transform and fov 60 lives in `layout.ts` for the look gate and the tests; it is
**not** applied to the camera at runtime.

**Q4 is answered (user, 06:10): build the controller, and build it properly.**
His words are that this mechanic is the foundation now and has to exist, so it
is not a stub, not deferred, not minimal. It is task **T3.1b** below, it lands
before T3.2, and it owns its own acceptance criteria and write allowlist.
`playerPosition()` stays the single accessor the bench reads - with the
controller it returns the walker's position, and the reach test does not change.

#### T3.1b Player controller

Why it is a missing implementation rather than new scope: FR-13 already
declares WASD walking with room collision, and the input matrix already lists
`walk-locked.wasd` as `live` (`input.ts:84`). What is missing is the consumer.
**The collision and the feel are the deliverable**, not the plumbing: a
controller that moves but walks through the bench has not done the task.

- **Spec** (`plan.md` §8.1): eye 1.62 m, walk 2.6 m/s, acceleration 12, look
  0.0022 rad/px, pitch clamp +-1.2 rad. Sprint is not carried. Look and pitch
  are in scope, not deferred.
- **The constants §8.1 does not carry, added with their sources** (all in §5,
  none picked silently): `PLAYER_RADIUS` 0.25 m - the body that collides, chosen
  so that a player standing against the bench has the eye **0.68 m from the mat
  centre**: the bench half-depth is 0.425 m (`room.ts:911`) and the mat sits at
  the bench centre, so 0.425 + 0.25 = 0.675 m. At `BENCH_FOV` 34 that frames the
  0.36 x 0.28 m mat comfortably; `MAX_STEP` 1/30 s - the integrator's clamp, so a long frame cannot
  tunnel through a wall; deceleration is the same 12 m/s^2 as acceleration
  (symmetric, stated rather than a second number); spawn at the home station's x
  and z (`layout.ts:195`) with eye 1.62 m and yaw from its look-at.
- **Camera is the eye.** Position is the player's, at eye height; rotation is
  yaw and pitch. The six presets stay available for diagnostics and tests, and
  selecting a preset does not move the player.
- **Collision comes from the room's own geometry**, traversed and boxed the way
  `boxes()` already does it (`debug.ts:225-230`), never from a hand-kept list
  in `layout.ts` - a collider list that drifts from the meshes is LESSONS 19
  again.
- **Acceptance**: a unit test on the integrator at a fixed step (walk,
  accelerate, stop, pitch clamp, no drift when idle, `MAX_STEP` clamping); a
  page test that walks from the home station to the bench and sees `mode`
  become `'bench'` **on arrival** - no tape needed, because he said the bench
  answers when he stands there (§3.2); a collision test that walks into the
  desk, the bench, a shelf and a wall and stops outside each, measured against
  the room's own boxes; and a test that a preset switch leaves the player where
  they stood.
- **Files**: `threejs/src/three/player.ts` (create),
  `threejs/src/game/shell.ts`, `threejs/src/three/input.ts`,
  `threejs/src/three/layout.ts` (spawn point and eye height),
  `threejs/tests/unit/player.test.ts`, `threejs/tests/e2e/walk.spec.ts`.
- **Not in it**: sprint, crouch, jumping, head bob, footsteps. None is asked
  for and each is a tuning surface.

**Esc, which belongs to the bench and not to the controller.** Esc leaves the
bench: it puts the tool down, discards the gesture in progress, and returns
`mode` to `'walk'`. It never moves the player and never moves the camera; the
fov eases back because he is no longer in reach, not because he pressed a key.

**Entry conditions, each with its T-BENCH row** (finding 13):

| Situation | R does | Test row |
| --- | --- | --- |
| Standing at the bench, tape on the mat, free cursor | starts the phase the tape's defect needs | T-BENCH a |
| Standing at the bench, nothing on the mat | nothing, silently | T-BENCH b |
| Standing elsewhere | nothing; `mode` stays `'walk'` | T-BENCH c |
| Pointer locked | the crosshair tape is the target; lock does not block R | T-BENCH d |
| A tape is held in the hand | nothing: no input drops a held tape (US2 AC4) | T-BENCH e |
| A tape in the carry tray | nothing; it must be put on the mat first | T-BENCH f |

### 3.3 The bench is a conveyor: left in, mat, right out

**Owner: the shell.** A `RepairSession` in `game/shell.ts` holds the queue (tape
ids in the order he placed them), the tape on the mat, the current phase and
progress, and the finished stack.

- **The flow** (user, 06:09): tapes come in from the left. One tape is on the
  mat at a time and he repairs it. When it completes, the finished tape is
  placed on the bench's right-hand end, and the repaired ones stack there on top
  of each other. The next tape is the one he puts on the mat. When he leaves the
  bench the stack goes with him (section 3.5).
- **Left and right are declared anchors**, `REPAIR_IN` and `REPAIR_OUT` in
  `layout.ts`, on the bench top, one tape-width either side of the mat's centre.
  The finished stack is an ordinary stack: `supportId` chain, per-layer yaw
  jitter, resting on `REPAIR_OUT`.
- **He places each tape; completion places the finished one.** Nothing else
  moves on its own - a tape does not slide from the left to the mat, and no tape
  leaves his hand. Recorded as decision D1 in section 6.
- **Transit**: a placed tape eases to the repair pose over 0.25 s,
  `TRANS_QUAD`/`EASE_OUT` (`repair_bench.gd:52-58`), resting at
  `matTop + TAPE_H/2` = 0.8929 with a 0.15 rad yaw about up
  (`repair_bench.gd:54`). The rest height is `matTop` (0.885), never "mat
  centre" - the centre's y is 0.879.
- **Model state, adopted from the spec**: the spec already declares the
  vocabulary - `loose | shelved | tray | held | repair | falling | on-the-floor`
  (`spec.md:362`) - and the code has two of the seven. The pose module already
  names `loose | seated | tray | held | repair` (T1.4), so only the model's
  `TapeView.state` is narrow. M3 widens it with `'held'` and `'repair'` instead
  of inventing a pose override: a tape on the mat is `'repair'`, a tape in his
  hand is `'held'`. `rowState().correct` already counts only `'shelved'`, so
  neither can file or count.
- **One pose writer**: `model.setLoosePose(id, {x, y, z, yaw, surfaceId,
  supportId})`, which sets the `BoardTape` fields the view already reads
  (`worldgen.ts:54-78`). Two callers only: the drag's drop, and the session.
  This is the fix for the latent defect in section 2c - today nothing writes
  those fields after `worldgen`, so any `resync()` puts a moved tape back where
  it was generated (`game/shell.ts:345-347`). That is M2's defect, found while
  checking this plan's claims, not a new M3 behaviour. T3.3 adds the writer, the
  drag's drop calls it, and T-BENCH asserts `resync()` leaves a dropped tape, a
  mat tape and a stack exactly where they are.
- **Pickability**: add `setPickable(id, boolean)` to `Interaction` (there is no
  pause and no per-tape flag today, `interaction.ts:245-276`). A tape on the mat
  is not pickable while it is being worked; a finished tape on the right stack
  is pickable like any loose tape.
- **If the tape came out of a row**: it was unfiled when picked up, so the row
  shows a hole and `rowState().correct` drops. Nothing is frozen.
- **Esc mid-gesture**: progress is discarded and the tape stays on the mat. The
  queue and the right-hand stack are unchanged.

### 3.4 The completion seam: five lines, one owner, one direction

When a machine reports completion, the shell runs, in this order:

1. `model.markRepaired(id)` - keeps `repaired = true` as history.
2. `model.clearDefect(id)` - sets `defect = null` (new; see 3.8).
3. `pools.setDefect(id, null)` - releases the mark.
4. the completion sound, then the `'repairDone'` event.
5. the finished tape to `REPAIR_OUT` and its stack (see 3.5), then
   `repair.phase = 'idle'`.

`markRepaired` fires at completion, not at landing. The machines' `events`
carry `{ kind: 'progress', value }`, `{ kind: 'step' }` (for the ratchet),
`{ kind: 'refused', reason }` and `{ kind: 'complete' }`; the shell consumes
them and nothing else does.

### 3.5 Where a repaired tape goes, and the way back

Q3 is answered (user, 06:09), and it is none of the three options that were
offered: a repaired tape goes **onto the bench, on the right**, and the repaired
ones stack there on top of each other. It does not return to where it came from
and it does not go to the corner return spot.

- The destination is `REPAIR_OUT` (section 3.3); the finished tape lands there
  and stacks.
- **The return spot is not a destination.** The cream pad and its chevron are
  approved M1 geometry (`room.ts:936-943`) and stay in the frame; no tape lands
  on it and no rule reads it. If the right-hand stack ends up covering the pad,
  that is a look question for the first bench frame, not a rule.
- **The stack, and leaving the bench.** He takes the stack with him when he
  exits, and the thing that would carry it is the 5-slot tray of US4
  (`spec.md:296-299`, the tray FR, `loadTray`), which is M4 work. **Until that
  tray exists, the stack stays on the bench when he leaves** - which is what he
  described anyway. One rule, two futures: with the tray, he carries it; before
  the tray, it waits where he left it. Recorded as O1 in §6; no carry system is
  invented here.
- **The flight**: 0.7 s eased from the mat to `REPAIR_OUT`, then the stack's own
  per-layer settle. It is the only tape motion the milestone performs without
  him, and it is the one he asked for.
- **The floor, for every tape** (user, 06:17). Any tape left anywhere on the
  floor falls and stays where it lands - a general rule, not a damaged-tape
  exception, and the model keeps the pose it is given through `setLoosePose`.
  The floor is therefore a drop surface across the whole room, not the bench's
  cream pad and not the desk alone: `dropTarget()` (`interaction.ts:416-425`)
  gains a floor test beside `overDesk` (`:399-406`); a `'floor'` drop kind
  replaces the `'return'` outcome for a release aimed at the floor; and
  `endDrag` (`interaction.ts:486`) writes the landing pose instead of keeping
  the tape in his hand. **Boundary, declared here as D2:** the 2026-12-05 rule
  that "a click that lands on nothing does not drop the tape" still holds for a
  release that hits no surface at all - a wall, a window, the ceiling - because
  the floor now counts as a surface. If he meant every release anywhere to land,
  that is one more branch, and it is stated rather than assumed.

### 3.6 Defect marks: replace the placeholder, do not add a pool

Three pools already ship and the draw-call count is 5. **No new pool, no
change to the count.** T3.1 is:

- Replace the placeholder geometry and material (`cassettes.ts:128-134`: a
  `BoxGeometry(TAPE_D*0.4, TAPE_W*0.2, TAPE_H*1.4)` in flat `#7a6a5a`, a colour
  in no approved set) with the three approved marks drawn on the tape face in
  the label area: a brown ribbon spiral, a cream torn sticker, dark scuff
  streaks, per `docs/references/godot-look/rep_defects.png` and the three
  approved `rep_*` renders listed at `AGENTS.md:47-73`.
- Wire `setDefect` from the generated board in the population path - one call;
  nothing calls it today.
- The marks join the **ink mask scene** (`ink.ts:301-315`; today `game/shell.ts:170-173`
  clones only the tape pool into it). Without that the ink pass draws a depth
  edge round every mark - the perturbation T1.4 measured at 843 px of a
  `05_macro` frame.
- **Look gate**: a side-by-side frame at the repair transform and at 0.9 m
  against `rep_defects.png`, with a measured px floor per mark using
  `readingSurface()` and the 55 px floor at `layout.ts:210-215`. The placeholder
  does not pass.
- A `defectMarks()` accessor on the debug surface (tape id, type, instance
  index, visible) so a page test can see them; `boxes()` keeps its one-box-per-
  tape rule untouched (`debug.ts:225-230`).

### 3.7 The three machines: functions, not an interface

Drop the `Machine` interface (finding 24). Three exported functions in a new
`repairModel.ts`, each with its own state type and named constants, no `dtMs`,
no `three` import - the shape `ripple.ts` already uses.

**Rewind (T3.4)** - the rule, defined exactly, because the obvious reading
rejects a triangle (finding 9):

```
d = wrapToPi(angle(pointer about hub, now) - angle(pointer about hub, last))
if |d| < JITTER (0.02 rad): ignore
winding += d                      // net signed, so a scrub takes back
progress = clamp(winding / WIND_NEEDED, 0, 1)
```

Net signed winding is what makes an oval, a triangle and a sharp corner all
progress and a scrub take progress back; the reference does the opposite
(`repair_bench.gd:89` accumulates `absf(d)`), so the reference supplies the
number only and the spec's rule wins. T-REWIND states a triangle as concrete
sample points with expected progress.

**Sticker (T3.5)** - supply and comparison, none of which the reference has
(finding 10):

- Supply: a stack of fresh stickers on the mat beside the bench, its symbol
  order taken from the board's own RNG stream so it is seeded and reproducible,
  one consumed per accepted repair, and a refill when it empties.
- Comparison: the fresh sticker's `symbolId` must equal the damaged tape's
  `symbolId` (0-3). A wrong symbol is refused with no state change, the
  `invalid` sound (`sfx.ts:16`), and the sticker returned to the stack.
- Phases: peel (drag distance, `PEEL_NEEDED` 0.35 m, `repair_bench.gd:20`),
  wipe residue (a second drag pass over the same area - new, the reference has
  no wipe), place (drop the fresh sticker within the label area), press
  (click, `repair_bench.gd:97-104`).

**Paint (T3.6)** - one rule, not a third variant (finding 11): **three marker
strokes**, `plan.md` §8.1 and `repair_bench.gd:21`, unchanged. A stroke is a
drag that crosses the scuff's rectangle, counted once per entry. The marker must
**match the tape's colour** (US3: "the matching marker"), and a mismatched
marker is refused like a wrong sticker.

**Progress and completion feedback (finding 18)**: the ribbon shortens as wind
accumulates (`repair_bench.gd:126-131`), the scuffs fade per stroke
(`:141-148`), and completion fires the existing sparkle plus a chime
(`:169-170`, `sfx.chime`).

### 3.8 "Repaired" has one end state

`markRepaired` sets `repaired = true` and leaves `defect` set
(`model.ts:333-337`); `test-plan.md` says completion clears the defect. Both now
hold, with distinct meanings: **`defect` is the current state and becomes
`null`; `repaired` is history and stays `true`.** `clearDefect(id)` is added to
the model. T-REPAIRED asserts `defect === null && repaired === true`, that
`tapeNeedsRepair` says false, and that the group rule now treats the tape like
any other.

**The rule lives in one place.** `game/shell.ts:236-241` re-composes the defect
rule locally; with §3.11 there is nothing left for the local copy to say (a free
slot and a loose tape is the whole of `canFile`), so it is deleted and
`interaction.ts` keeps taking `canFile` as a callback. The assertion that
catches drift is a unit test that asks the model and the view the same question
for every damaged and every repaired tape and requires one answer.

### 3.9 Tools are objects the player holds, with one gate

The tools are three objects on the bench (a pencil for rewind, a scraper and a
fresh sticker for the sticker defect, a marker for paint), picked up and put
down like anything else. They are not a menu and they are not modal keys.

- **Gating rule, in one place:** a gesture is accepted only when the held tool
  is the one the current phase needs (`repair_bench.gd:62-72`). A wrong tool
  does nothing to the tape, plays `SFX.invalid`, and is never silent.
- **One tool at a time.** Picking up a second tool puts the first down.
- **Esc** puts the held tool down and clears the gesture; the tape stays.
- The held tool is the only thing that decides which phase may advance, so the
  three machines never inspect the input layer.

### 3.10 Audio belongs to this milestone

FR-6 is unconditional and names the tool sounds; `plan.md` §12's M3 line is
corrected to say so (finding 17). Assignment, one line per event: rewind ratchet
reuses `SFX.ratchet` (`sfx.ts:51-52`, shipped at T2.6); peel, wipe, place and
press get one short foley each; a marker stroke gets a tick; a wrong tool or
sticker plays `SFX.invalid`; completion plays `SFX.chime`. Constants live in
`sfx.ts` beside the existing six.

### 3.11 Damaged tapes file: a change to shipped behaviour (user, 06:15)

**The rule, in his words, in order:** a damaged tape is like any other tape in
everything. The difference is that if it is placed inside a group it does not
earn the completion of that group. He does not need to know a tape is damaged
now, because a skill will tell him later. The tape is not prevented from being
put inside the shelves.

So **filing is not blocked**, and `blocked-defect` - which M2 ships and asserts -
is the thing that changes. A damaged tape files and groups normally. The one
behavioural difference is at the group, not at the tape. Detection is M4, so M3
surfaces no indicator beyond the visible marks the look gate already covers.

**What it touches.** Every line was read at `5820350`; this is the whole of it.

| Where | What it is now | What changes |
| --- | --- | --- |
| `constants.ts:42-47` | `defectBlocksFiling(defect)` returns `defect !== null`; the comment cites OQ-3 | the name stops being true: replaced by `tapeNeedsRepair(tape)`, which is what the bench and the marks actually ask |
| `model.ts:132` | `'blocked-defect'` is a member of `FileOutcome.reason` | removed |
| `model.ts:196` | `tapeIsSound` = not blocked or repaired | kept, and it moves from the filing guard to the row-completion predicate (§6, reading (i)) |
| `model.ts:207` and `:267` | `correct` counts a tape only if its group matches **and** it is sound | the soundness term comes out, so a correctly placed damaged tape counts: it is correctly placed. One expression in two places, unchanged by the completion rule |
| `model.ts:291` | `file()` returns `blocked-defect` | deleted |
| `game/shell.ts:236-241` | `canFile` re-composes the defect rule | becomes "the slot is free and the tape is loose"; the local copy of the rule goes away |
| `interaction.ts:189-194, 424, 486, 496` | a `blocked-defect` drop kind, with a comment and three branches | deleted - a branch that can never be produced is the dormant-API mistake (LESSONS 27) |

**What breaks, and is not to be edited without a note.**

- `model.spec.ts:157` and `model.spec.ts:365` both assert
  `{ ok: false, reason: 'blocked-defect' }`. Both flip to a seat, and the second
  also asserts what the row reports afterwards.
- `journey.spec.ts:224` (J-defect) asserts the drop is refused by its own kind
  rather than treated as a miss. J-defect becomes the positive journey: a
  damaged tape seats in its own row, and the row's report is the assertion.
- `test-plan.md:81` (T-DEFECT) and `:85` (T-PAINT) state the blocked rule and are
  rewritten with the code, not before it.
- `spec.md` states the blocked rule in six places: `:142` (the sorting story),
  `:290` (US2 acceptance), `:318-320` (US4 tray acceptance), `:383-384` (FR-4),
  `:467` (the input matrix's drop row) and `:957` (the OQ-3 answer note). They
  are rewritten **in the same commit as the code**, with the two assertions and
  J-defect, because a spec that states half a rule is worse than one that still
  states the old rule and is listed here as owed.
- `plan.md:312` (the file-inventory row) repeats the blocked rule and is
  rewritten with them.

**The new assertions.** A damaged tape files into its own row and `ok` is true;
`filled` rises and the tape is `shelved`; `correct` counts it, so the row's tally
reaches 8/8 while `complete` stays false and no ripple, sound or milestone
fires; a misfiled damaged tape is still a silent misfile; a repaired tape
behaves exactly like a sound one, so its row completes; and `resync()` leaves
the seated damaged tape where it is.

**The completion rule is known (06:17, reading (i)) and is written in §6:** a
row holding a damaged tape never completes while it holds one, so the predicate
at `model.ts:217` gains the soundness conjunct while `correct` keeps counting a
correctly placed damaged tape.

**How the documents move, so none of them drifts:** the six `spec.md` passages,
`model.spec.ts:157`, `model.spec.ts:365` and J-defect (`journey.spec.ts:224`)
change **in one commit, with the code**, and that commit's message names all
nine.

**Sequencing.** T3.1 already owns the defect rule, so the change lands in T3.1,
but it is a change to M2's shipped behaviour and it is named as such in
`tasks.md` rather than folded in silently.

## 4. Tasks, their files and what each ships

The `Files` column is the write allowlist; `tasks.md` carries the same lists and
is edited in this commit (finding 1). "Ships" is the delta only (finding 21).

| Task | Files | Ships |
| --- | --- | --- |
| T3.1 | `cassettes.ts`, `game/shell.ts` (wiring, mask), `debug.ts`, `tests/unit/cassettes.spec.ts`, `tests/e2e/defects.spec.ts` | real marks replacing the placeholder, `setDefect` wired, marks in the ink mask, `defectMarks()`, the look gate |
| T3.2 | `game/shell.ts`, `input.ts`, `layout.ts`, `debug.ts`, `tests/unit/input.spec.ts`, `tests/e2e/bench.spec.ts` | `mode`/`repair.phase` set and read, `GameHooks.state()` implemented, the bench transform in `layout.ts` with fov 60 and an explicit up, `bench.r`/`bench.escape` flipped to live, the return spot declared, the bench frame |
| T3.3 | `game/shell.ts`, `model.ts`, `interaction.ts`, `repairModel.ts` (create: `carryMachine`, session types), `tests/unit/repairModel.test.ts`, `tests/unit/model.spec.ts`, `tests/e2e/carry.spec.ts` | `setLoosePose` and the drag's drop calling it, pick up, carry, drop on the floor, place on the mat, the bench queue, `setPickable`, the pose override |
| T3.4 | `repairModel.ts`, `interaction.ts`, `game/shell.ts`, `sfx.ts`, `tests/unit/repairModel.test.ts`, `tests/e2e/rewind.spec.ts` | `rewindMachine`, the pencil gesture, ratchet sound |
| T3.5 | `repairModel.ts`, `interaction.ts`, `game/shell.ts`, `sfx.ts`, `tests/unit/repairModel.test.ts`, `tests/e2e/sticker.spec.ts` | `stickerMachine`, the sticker stack, foley |
| T3.6 | `repairModel.ts`, `interaction.ts`, `game/shell.ts`, `model.ts`, `sfx.ts`, `layout.ts`, `tests/unit/repairModel.test.ts`, `tests/e2e/paint.spec.ts`, `tests/e2e/repaired.spec.ts` | `paintMachine`, the completion seam, the way back, the repaired end state |

**The serial chain is not required.** T3.3 creates `repairModel.ts` with the
shared types and three stubs; T3.4 and T3.5 touch no common behaviour and may
run in either order or together (finding 23). T3.6 depends on the completion
seam, not on which tool was built first.

## 5. Gate constants

Every number the machines use, in one place (finding 8). Existing values are
cited, not restated; new ones are marked.

| Constant | Value | Unit | Source | Lives in |
| --- | --- | --- | --- | --- |
| `WIND_NEEDED` | 3.0 | rad | `repair_bench.gd:19` | `constants.ts` |
| `PEEL_NEEDED` | 0.35 | m | `repair_bench.gd:20` | `constants.ts` |
| `STROKES_NEEDED` | 3 | strokes | `repair_bench.gd:21` | `constants.ts` |
| `JITTER` | 0.02 | rad | chosen here | `constants.ts` |
| `RATCHET_STEPS` | 6 | steps | chosen here | `constants.ts` |
| `WIPE_PASSES` | 2 | passes | chosen here | `constants.ts` |
| `TRANSIT_MS` | 250 | ms | `repair_bench.gd:52-58` | `constants.ts` |
| `REPAIR_YAW` | 0.15 | rad | `repair_bench.gd:54` | `constants.ts` |
| `BENCH_FOV` | 34 | deg | chosen here | `constants.ts` |
| `ZOOM_MS` | 350 | ms | chosen here | `constants.ts` |
| `REPAIR_IN` / `REPAIR_OUT` | one tape-width either side of the mat centre, y `matTop` | m | chosen here (user's left-in/right-out, 06:09) | `layout.ts` |
| eye height | 1.62 | m | `plan.md` §8.1 | `constants.ts` |
| walk speed | 2.6 | m/s | `plan.md` §8.1 | `constants.ts` |
| acceleration | 12 | m/s^2 | `plan.md` §8.1 | `constants.ts` |
| look sensitivity | 0.0022 | rad/px | `plan.md` §8.1 | `constants.ts` |
| pitch clamp | +-1.2 | rad | `plan.md` §8.1 | `constants.ts` |
| `PLAYER_RADIUS` | 0.25 | m | chosen here: bench half-depth 0.425 m (`room.ts:911`) + 0.25 = the eye stands 0.68 m from the mat centre, which frames the mat at fov 34 | `constants.ts` |
| `MAX_STEP` | 1/30 | s | chosen here: a long frame must not tunnel through a wall | `constants.ts` |
| deceleration | 12 | m/s^2 | chosen here: symmetric with acceleration, stated rather than a second number | `constants.ts` |
| repair camera | pos `2.86, 1.55, 1.78`, look `2.86, 0.87, 1.75`, fov 60, up `(0,1,0)` | m, deg | `repair_bench.gd:16-17`, `probe_repair.gd:42` | `layout.ts` |
| mat rest height | `matTop + TAPE_H/2` = 0.8929 | m | `room.ts:907-909` | derived |

## 6. Decisions, each with the answer it came from

Every entry here is settled. None is filled by inference. Each carries the
question, the answer with its time, and where the plan applies it.

- **Q1 - answered 06:17: the whole floor.** Any tape left anywhere on the floor
  falls and stays where it lands. It is a general rule for every tape, not a
  damaged-tape exception, so the drop surface is the whole floor and the model
  keeps the pose it is given. Section 3.5 carries it.
- **Q2 - answered 06:09: sequential, not simultaneous.** Tapes come in from
  the left, he repairs them one at a time, and the finished ones accumulate on
  the right. This also reconciles his earlier "more than one group together": several tapes
  on the bench, repaired in sequence, not all on one press. The queue is the
  order he placed them.
- **Q3 - answered 06:09: onto the bench, on the right.** A repaired tape does
  not return to where it came from and does not go to the corner return spot; it
  lands at `REPAIR_OUT` and stacks (§3.5). The stack stays until he exits the
  bench, and he takes it with him once the M4 tray exists; until then it waits
  on the bench (§3.5).
- **The bench close-up - answered 06:09: a lens on his own eye**, tied to
  standing at the bench, not a mode change and not a travel (§3.2).
- **Q4 - answered 06:10: build the controller, properly.** His words are that
  the mechanic is the foundation and has to exist, so T3.1b is unconditional,
  not minimal, and look and pitch are in scope (§3.2). The finding it answers,
  kept because it is why the task exists: walking did not exist at all - the
  camera was only ever set by `applyPreset` (`game/shell.ts:179`) and the
  input's `walk` effect had no consumer.
- **Completion rule - answered 06:17: reading (i).** A group holding a damaged
  tape **never completes while it holds one**: no completion sound, no progress
  advance. The expression, at `model.ts:217`:

  ```
  complete = filled === SLOTS_PER_ROW
          && correct === SLOTS_PER_ROW
          && every seated tape is sound
  ```

  `correct` keeps counting a correctly placed damaged tape (`model.ts:207`,
  `:267` unchanged), so the row's tally can read 8/8 while the row is not
  complete; the ripple, the row-complete sound and the milestone do not fire.
  The (ii) reading is dropped. It is one predicate and two assertions.

**Decided here, checked against the spec rather than asked:**

- **O1 - "the inventory" is the M4 carry tray.** `spec.md:296-299` is US4: "a
  5-slot carry tray holds tapes for batch carrying", with the tray FR and
  `loadTray` (`plan.md` §6). So the system he means exists in the spec and is M4
  work. Until it is built the repaired stack stays on the bench when he leaves,
  which is what he described anyway; M3 does not invent a carry system, and the
  stack is pickable one tape at a time like any loose tape.
- **D1 - he places each tape; completion places the finished one.** Decided
  here, not asked: a tape does not slide from the left to the mat on its own,
  because 06:05's rule is that nothing moves without him. The only tape motion
  M3 performs without him is the finished tape going to the right stack, which
  is what he described. If he wants the queue to feed itself, that is a change
  to one line.

**Decided, with the spec as the authority:**

- **Buried damaged tapes are acceptable.** FR-19 lets a player pull any tape
  they can see, including one under a pile, so a damaged tape under a pile is
  reachable and needs no reachability rule. T-DEFECT adds a board-level
  assertion instead: how many of the 56 are reachable at hover on the initial
  board, and that at least one tape of each type is.
- **Audio is in this milestone** (§3.10).
- **The cabinet celebration** is shipped M2 work. None of its three options
  touches the bench, the carry state, the machines, the marks or the way back,
  so it does not block M3 and can land as its own change whenever the user
  picks one.

## 7. Acceptance and tests

The acceptance tests are `test-plan.md:81-86` (T-DEFECT, T-BENCH, T-REWIND,
T-STICKER, T-PAINT, T-REPAIRED); this milestone adds no parallel set. What is
**new** and not covered there:

- mark presence per type, and the 55 px look floor per mark;
- a damaged tape filing into its own row through the page, and the row's report
  after it, per whichever completion reading is chosen (§6); `resync()` not
  moving a mat tape;
- the six entry-condition rows of §3.2;
- the conveyor: one tape on the mat at a time, a finished tape at
  `REPAIR_OUT`, the second finished tape resting on the first, and the stack
  unchanged by `resync()`;
- the floor: a tape released over the floor at three places in the room lands
  and stays (and survives `resync()`), while a release that hits no surface at
  all still keeps the tape in his hand (D2);
- the zoom: fov 34 while standing at the bench, back to the preset value when
  he walks out, and the camera position identical throughout;
- the machine gates at exact angles, distances and stroke counts;
- `defect === null && repaired === true` after a repair, and one answer from the
  model and the view for all damaged and repaired tapes;
- the ink check: a frame diff at `05_macro` against a tape-only frame, with the
  regression threshold stated before the change.

The 200-seed sweep is `worldgen.test.ts:203-216`; it is not rebuilt. Its defect
mix is 19/19/18 (round robin, `worldgen.ts:361-365`), so the assertion is "all
three types present, counts within one of each other", or a `DEFECT_MIX`
constant if an exact mix is wanted later.

## 8. Departures from the approved build

`repair_bench.gd` is look-and-feel only. Each departure, with its authority
(finding 25):

| Departure | Authority |
| --- | --- |
| Repair is entered by walking to the bench and pressing **R** on a tape on the mat, not by dropping a tape on the mat and being flown there | user, 06:05; FR-5 |
| A wipe-residue phase exists | FR-5 and US3's sticker flow |
| A fresh sticker must match the tape's symbol | US3 ("the same symbol") |
| Scrubbing takes winding back; the reference accumulates `absf(d)` (`:89`) | US3 and FR-5 |
| The tape leaves the mat on completion and lands on the right-hand stack; the reference leaves it on the mat (`:171-175`) | user, 06:09 |
| The return spot is not a destination; no tape lands on it | user, 06:09 |
| The bench is entered by standing at it, and the close-up is a fov change on the player's own eye - no camera position changes and nothing turns his head | user, 06:05 and 06:09 |
| Several tapes may be on the bench at once | user, 06:05 |

## 9. Risks

- **R1 Gesture thresholds feel wrong.** Pure functions and named constants.
- **R2 The bench is hard to stand at.** A frame at the repair transform, with
  its fov and up vector, before the tools are wired.
- **R3 The ink pass outlines the marks.** Stated, measured, and given a
  threshold: a `05_macro` diff against a tape-only frame; fallback is the marks
  joining the mask scene as a separate pass.
- **R4 A repaired tape drifting from a clean one.** T-REPAIRED asserts the model
  view, and the model-and-view agreement test catches drift.
- **R5 The floor filling with dropped tapes.** A dropped tape is an ordinary
  loose tape, which the pile rules already handle; the counts instrument watches
  the draw calls and instances.

## Appendix: reconciliation of the 25 findings

| # | Outcome |
| --- | --- |
| 1 | §4 Files column rewritten; `tasks.md` M3 lists edited in this commit; `GameHooks.state()` named |
| 2 | §3.6: pools already ship, count stays 5, placeholder replaced, wiring is one call |
| 3 | §3.1: declared `mode`/`repair.phase`/`repairDone` adopted; no `__shell.mode` |
| 4 | §3.3: owner, transit, `setLoosePose` as the one writer, the pose override, `setPickable`, the Esc rule, the `resync` assertion |
| 5 | §3.4: five-step seam with one owner and an order |
| 6 | §3.5: return spot declared as a surface; `supportId`; pose through `setLoosePose` |
| 7 | §3.6: look gate with the approved render, the asset, the 55 px floor |
| 8 | §5: one constants table with values, sources and destinations |
| 9 | §3.7: exact accumulation formula, jitter floor, net signed winding |
| 10 | §3.7: sticker stack, seeded symbol order, comparison rule, refusal, thresholds |
| 11 | §3.7: three strokes per `plan.md` §8.1; marker must match the tape colour |
| 12 | §3.2: `REPAIR_VIEW` in `layout.ts` with fov 60 and an explicit up, for the look gate and the tests, not applied at runtime (the glide is gone); `STATIONS.bench` named as the wide approved shot it is; mat top not centre |
| 13 | §3.2: six entry-condition rows |
| 14 | §3.9: tools are objects on the bench, one gate, wrong tool refused audibly |
| 15 | §3.8: `defect` null, `repaired` history, `clearDefect`, drift assertion |
| 16 | §3.6: marks join the ink mask; measured risk and threshold |
| 17 | §3.10: audio assigned per event; `plan.md` §12 M3 line corrected |
| 18 | §3.7: progress feedback and completion beat |
| 19 | §3.6: `defectMarks()` accessor |
| 20 | §6: buried defects accepted via FR-19, with a board-level assertion |
| 21 | §2 rewritten as three file:line lists; every path and line re-checked at `5820350`, which corrected the `game/shell.ts` path to `game/shell.ts` and five line ranges |
| 22 | §7: acceptance stays in `test-plan.md`; only the new items listed |
| 23 | §4: chain broken; T3.4 and T3.5 in either order |
| 24 | §3.7: functions, not an interface; no `dtMs` |
| 25 | §8: departures table with authorities; the celebration cut to one line in §6 |
| R1 | **Rule change, 06:15:** a damaged tape files like any other and does not earn its group's completion. Sized in §3.11 - 7 code sites, 2 unit assertions, J-defect, 2 test-plan rows, 6 spec passages, 1 plan row. The completion rule is answered (06:17) as reading (i) and written in §6. |
| Q1 | Answered 06:17: the whole floor, for every tape, and the model keeps what it is given (§3.5). The boundary between "aimed at the floor" and "hit nothing" is declared as D2. |
| Q4 | **Blocker found while applying the 25, answered 06:10:** no player controller existed; the user chose to build it properly. T3.1b is unconditional, with the four §8.1 constants plus the three it did not carry, and collision and feel as the deliverable. |
| Q2 | Answered 06:09 as sequential: left-in queue, one at a time, finished tapes accumulate right. Section 3.3 rewritten as the conveyor. |
| Q3 | Answered 06:09 as none of the three offered options: onto the bench, on the right, stacked. Section 3.5 rewritten; the return spot is no longer a destination. |
| B2 | **M2 defect found while checking the plan's own claims:** nothing writes a loose tape's pose after `worldgen`, so `resync()` resets a moved tape. Stated as M2's, not M3's, in §2c and §3.3; T3.3 fixes it first. |
