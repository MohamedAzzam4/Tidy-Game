# Milestone 3 — Repair: implementation plan

State: **revision 8, 2026-12-06**. Nothing in this milestone is built.
Covers tasks **T3.1a to T3.6** of `tasks.md`; it is Milestone 3 of `plan.md` §12.

Revision 2 folded in the user's design correction of 06:05 (no automatic camera,
no forced transition; the player carries the tape or leaves it on the floor;
repair only at the bench, entered by walking there; several tapes at once).
Revision 3 applied the 25 merged findings of the three-persona review and, in
the same pass, adopted the surfaces `plan.md` §6 and `debug.ts` already declare
instead of inventing parallel ones. Revision 4 applies the 21 findings of the
delta review (6 blockers, 14 majors, 1 nit) and answers every one of them in
the appendix, D1 to D21.

Revision 5 folded in the parent's own read of revision 4. Revision 6 folds in
the closure check (17 of 21 closed, D9 and D20 not closed, D7 partly, eight new
problems of which four blocking) and the parent's correction of his own premise
about the floor test. What changed: the floor test is decoupled from the reach
and lands where the tape is held (§3.5.1), `PLAYER_REACH_M` is derived from the
desk and eye geometry (§3.2), the mat becomes a real drop surface with its own kind and a refusal for a
second tape (§3.3.1), `REPAIR_OUT`'s y is the bench top 0.873 not the mat
(§3.3), the fall has an owner (§3.5.1), `isComplete` uses the form that fits
`rowComplete` (§3.11), `debug.ts` joins T3.1b, and three more passages join the
rewrite list (§3.11).

Revision 7 closes the four items from the check on revision 6: the transit now
ends (§3.3.1 - the session's `tick` returns `repair.phase` to `'idle'` and
pickability keys on `phase !== 'idle'`), the floor test's third condition adds
"not over a declared surface" and the tuck becomes a shape flag (§3.5.1),
`PLAYER_REACH_M` is 1.05 with the usable band stated (§3.2), and the rewrite
list gains eight passages. The parent's decision on `floor-room` is implemented
as a code change, not a spec rewrite: `SURFACES` gains it and
`SCATTER_SURFACES` is pinned to the six so the 200-seed sweep does not move
(§3.5.1).

Revision 8 fixes the four things the check on revision 7 found: condition 3 is
`kind !== 'floor'` rather than "not over a declared surface" (which rejected
every floor drop, since the floor patches are declared surfaces too), two more
`spec.md` passages join the list (`:105-109`, `:637-641`, now twenty-four), a
`'mat'` drop branches before the desk settle, and three citations are corrected
(`ROOM` for the half extents, the pin's real assertion, `settleFrame` taking the
shape).

Finding numbers cited inside sections 1 to 8 are the round-1 review's 25, and
the appendix reconciles those. The delta review's 21 are cited as D1 to D21 and
nothing else. Every line number this revision touches was re-read against the
tree at `7fdd105`; the earlier claim that every line had been checked at
`5820350` was not true of `layout.ts:195` and `room.ts:911` (D6).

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
  zero-scales on release (`:279-299`); `writeMatrix` copies a mark onto its
  tape's body matrix (`:200-209`) but flags only the shell and label buffers,
  not the defect pool's, so on the CPU the mark follows the tape and on the GPU
  it does not until the next `setDefect` (§3.3, T3.1). `get drawCalls()` returns 5 (`:164-166`), asserted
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
  `status: 'later'` (`input.ts:90-91`): `bench.escape` flips in T3.2 and
  `bench.r` in T3.4 (corrected 2026-12-06 - "enter repair" needs T3.3's mat and
  T3.4's machine, and the glide beside it is dead by the user's 06:05 call). The reducer's `Mode` is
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
declares WASD walking, and the input matrix already lists `walk-locked.wasd` as
`live` (`input.ts:84`). What is missing is the consumer. **The collision and the
feel are the deliverable**, not the plumbing: a controller that moves but walks
through the bench has not done the task.

- **Spec** (`plan.md` §8.1): eye 1.62 m, walk 2.6 m/s, acceleration 12, look
  0.0022 rad/px, pitch clamp +-1.2 rad. Sprint is not carried. Look and pitch
  are in scope, not deferred.
- **Spawn**: the home station's x and z (`layout.ts:193`, `-0.1, 1.56, 0.6`),
  with the eye at 1.62 m and yaw from that station's look-at. `:195` is
  `shelves`, which is the wrong station and was a wrong citation.
- **Camera ownership, settled.** The walker owns the camera while
  `cameraMode === 'player'`: it writes position and rotation every frame.
  `setCamera` switches to `'preset'`, which suspends the walker's writes without
  moving the player; switching back to `'player'` snaps the camera to the eye on
  the next frame. Boot stays `'preset'` at `01_room`, so the diagnostic frames
  are unaffected. `applyPreset` (`cameras.ts:35-43`) keeps writing all four
  fields; nothing else touches the camera (`shell.ts:179-180` sets it once at
  boot, and the render loop does not, `shell.ts:318-323`).
- **One fov per thing.** The player's is `PLAYER_FOV` 60; the bench zoom eases
  `PLAYER_FOV` to `BENCH_FOV` 34 and back to `PLAYER_FOV`, not to a preset's 62.
  The presets keep their own fovs (62, 58, 70, ...) because they are diagnostic
  cameras, and that is why the look gate uses `REPAIR_VIEW` rather than a preset.
- **One pitch clamp.** `PITCH_CLAMP` (`input.ts:98`) becomes 1.2 rad, the matrix
  row's text (`input.ts:83`) becomes "+-1.2 rad", and `input.spec.ts:154-157`
  asserts 1.2. The walker reuses the exported `clampPitch` (`input.ts:203-205`)
  rather than carrying a second clamp.
- **Two reaches, named, because they are two different things** (parent's
  decision G, 2026-12-06). `PLAYER_REACH_M` **1.05 m** is the player's: an arm
  belongs to a body, and a first-person player who can file from six metres is
  not first-person. `DRAG.maxReachM` **6.0 m** is retained, and it is
  **diagnostic only**: a preset camera frames a shot, it is not a body, it has
  no shoulder to measure from, and a diagnostic camera that cannot file from
  2.5 m is a broken diagnostic. The value is chosen at the call site from the
  camera mode, never defaulted in a parameter, so a future caller cannot
  inherit 6.0 by accident; the unit test asserts both, a drop at 1.10 m refused
  under the player camera and the same drop accepted under a preset. One number
  that silently means two things is the shape of the floor-rule near-miss, and
  this is the same guard against it.

- **The drag's reach comes back to arm's length, and it is derived.**
  `DRAG.maxReachM` is 6.0 today because "ours does not yet [walk]" (`drag.ts:26-45`),
  and it is a **camera-to-target** distance. T3.1b gives the player
  `PLAYER_REACH_M` **1.05 m**, still camera-to-target, and `drag.ts` joins the
  allowlist; 6.0 stays as the preset cameras' diagnostic allowance, per the
  paragraph above. The arithmetic, because 0.8 came from a comment and a comment is
  not a derivation: the desk surface is at y 0.82 (`layout.ts:233`) and the eye
  at 1.62, so the drop to it is 0.80 m and the ray length to reach that plane is
  `0.80 / |dirY|` - 0.80 straight down, **1.0444** at 40 degrees off vertical,
  **1.131** at 45. So 1.05 accepts 40 and refuses 45, where 1.04 would have
  refused its own accepted case by 4.4 mm. The mat has to be reachable too, and it
  is: from the closest legal stance (0.675 m in XZ, bench half-depth 0.425 +
  `PLAYER_RADIUS` 0.25, `room.ts:914`) and 0.735 m below the eye (`matTop`
  0.885), the ray length is `sqrt(0.675^2 + 0.735^2)` = **0.998 m**. The far end of the bench is 1.2 m in XZ and 0.75 m down, 1.42 m of ray,
  so it is out - he walks round. The drag's comment is corrected to 1.05 and to
  the two surfaces it has to reach.
- **What 1.05 buys on the ground, and what it costs.** The desk plane is
  reachable only within `acos(0.80 / 1.05)` = **40.4 degrees** of straight down,
  which is a disc of radius `sqrt(1.05^2 - 0.80^2)` = **0.68 m** around the eye,
  or 0.43 m into the desk from the collision stance (`PLAYER_RADIUS` 0.25).
  Beyond that disc an aim at the desk falls back, and where the tape lands then
  depends on where the tape is held: `dragAim` (`drag.ts:26-45`) returns the
  held tape's own position, so a tape held over the desk footprint gives a desk
  drop and a tape held outside it gives the floor. **Accepted, and the reason is
  that the rule is one rule**: a release that hits no plane puts the tape where
  it is. The grab distance changes where the tape is, not which rule applies,
  and a player who wants a particular spot on the desk stands where the disc
  reaches it. The alternative - making the landing ignore the held position -
  would put a tape metres from the hand, which is worse.
- **Acceptance**: a unit test on the integrator at a fixed step (walk,
  accelerate, stop, pitch clamp 1.2, no drift when idle, `MAX_STEP` clamping); a
  page test that walks from the home station to the bench and sees `mode`
  become `'bench'` **on arrival** - no tape needed, because he said the bench
  answers when he stands there (§3.2) - and back to `'walk'` past the hysteresis
  (§3.2.1); a collision test per §3.2.2; a test that a preset switch leaves the
  player where they stood and that the camera returns to the eye; and a test
  that `PLAYER_REACH_M` is 1.05 m, that a 40-degree look-down at the desk is
  accepted and a 45-degree one refused, and that a drop at his feet on the floor
  lands.
- **Files**: `threejs/src/three/player.ts` (create),
  `threejs/src/game/shell.ts`, `threejs/src/three/input.ts`,
  `threejs/src/three/debug.ts` (`colliderCount`; `instanceBox` exported, it is
  module-private at `debug.ts:105`),
  `threejs/tests/unit/input.spec.ts`, `threejs/src/three/layout.ts` (spawn, eye
  height, `PLAYER_FOV`, `BENCH_REACH_M`), `threejs/src/game/constants.ts`,
  `threejs/src/three/drag.ts` (`maxReachM`), `threejs/src/three/cameras.ts`
  (`cameraMode` hand-off only), `threejs/tests/unit/player.test.ts`,
  `threejs/tests/e2e/walk.spec.ts`.
- **Not in it**: sprint, crouch, jumping, head bob, footsteps, gravity, step-up.
  None is asked for and each is a tuning surface. The eye height is constant:
  there is no stair anywhere in the room.

##### 3.2.1 "In reach" has a number

`BENCH_REACH_M` = **1.2 m**, a radius in the XZ plane measured from the mat
centre (x 2.75, z 1.75). Derived, not picked: the furthest a 0.25 m body can
stand from the mat centre while still touching the bench is the bench half
length plus the body radius, 0.95 + 0.25 = 1.20 m (`room.ts:913`). So the
whole bench perimeter counts and a step away does not.

Hysteresis `REACH_HYSTERESIS_M` = 0.1 m: `mode` becomes `'bench'` at a distance
`<= 1.2 m` and returns to `'walk'` only past `1.3 m`, so standing on the
threshold cannot flicker the zoom. Both numbers are in §5, and the page test
asserts the pair rather than one distance.

##### 3.2.2 Collision

**Which meshes block.** A collider set built once at boot from the room group by
name, never a hand-kept list and never a blanket traversal:

| Blocks | Names (from `room.ts`) |
| --- | --- |
| Structure | `wall-left`, `wall-right`, `wall-front`, `wall-back` (`room.ts:536-538`, `:580`) |
| Desk | `desk-top`, `desk-apron-*`, `desk-leg-*` (`room.ts:721-740`) |
| Side tables | `side-left-top`, `side-right-top`, and their `-leg-*` (`room.ts:689-700`) |
| Bench | `bench-top`, `bench-apron`, `bench-leg-*` (`room.ts:921-932`) |
| Shelving | `shelf-*-back`, `shelf-*-side-*`, `shelf-*-divider-*`, `shelf-*-top`, `shelf-*-plinth` (`room.ts:830-852`), plus **every instance of `shelf-boards`** (66 boards, `room.ts:788-791`) |
| Does **not** block | `room-floor`, `room-ceiling`, `bench-mat`, `bench-return-spot`, `bench-return-chevron-*` (4 mm and 6 mm proud), `window-*`, `decor-*`, plants (`*-pot`, `*-soil`), `row-labels`, the tape pools and the board pools |

The rule behind the table: furniture, structure and shelving block; decoration,
trim and any surface thinner than 10 mm do not. A chevron must not stop a player,
and a blanket traversal over `room.group` would have him collide with one.

**Instanced meshes** are boxed per instance, the way `instanceBox`
(`debug.ts:105`) already does it for tapes and boards; one `Box3` per
`InstancedMesh` would sit at the origin in local space and block a cube in the
middle of the room.

**Resolution**: circle against AABB in the XZ plane, axis-separated. Move X,
push out of any box it now overlaps along X; then move Z, push out along Z. That
gives sliding along a face for free, which a single combined push does not. The
push-out distance is the overlap on the axis being resolved. The player's y does
not change: no gravity, no step-up, no vertical motion.

**What a collision does**: it stops that axis of movement and nothing else. No
sound, no bump, no camera shake, no speed penalty. Walking into the bench simply
stops you, and the fov zoom is already on because you are in reach.

**Accessor**: `player.colliders()` returns the set; `__TIDY_DEBUG__` gains
`colliderCount` so a page test can see the set is built and non-empty.
`boxes()` (`debug.ts:219-240`) is untouched - it boxes tapes, boards and the
declared surfaces, and the player is not a tape.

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
| A finished tape on the right-hand stack | nothing; the mat is the only repair surface | T-BENCH f |

### 3.3 The bench is a conveyor: left in, mat, right out

**Owner: the shell.** A `RepairSession` in `game/shell.ts` holds the tape on the
mat, the current phase and progress, and the finished stack. There is no queue
object and no carry machine: under D1 the player puts each tape on the mat
himself, so a queue would only ever be observed and never consumed, which is the
dormant-API shape §3.11 calls out. A tape waiting to be repaired is in his hand
or on the floor.

- **The flow** (user, 06:09): tapes come in from the left - from his hand, at the
  mat's left side. One tape is on the mat at a time and he repairs it. On
  completion the finished tape is placed on the bench's right-hand end and the
  repaired ones stack there. When he leaves the bench the stack goes with him if
  the M4 tray exists (§3.5).
- **`REPAIR_OUT`, with a number**: x **3.10**, z **1.75**, y **0.873**, the
  bench top - not the mat. Derived: the mat's right edge is x 2.93
  (`room.ts:935`, 0.36 m wide centred at 2.75) and the bench top runs to
  x 3.70, so at x 3.10 the surface under the tape is `benchTop` = `matTop` -
  `matThickness` = 0.885 - 0.012 = **0.873** (`room.ts:905-909`,
  `ROOM_DIMS.matThickness` at `room.ts:102`); a tape centred on it sits at
  0.873 + `TAPE_H/2` = 0.8809. A stack centred at 3.10 spans 3.054 to 3.146 -
  clear of the mat and clear of the return pad, 2.92 to 3.02
  (`room.ts:939-941`). **Anchor y is a surface height**: anchors are surfaces,
  tapes are centred on them. The earlier revision said `matTop` here, which
  would have floated the stack 12 mm - three quarters of a tape thickness -
  above the bench in the one close-up he will look at hardest.
- **The state-to-pose path, stated.** `TapeView.state` gains `'held'` and
  `'repair'`, the two the spec already declares (`spec.md:362`; the pose module
  already names five, T1.4). `syncInstance` (`game/shell.ts:151-161`) gains one
  branch: `'repair'` draws through `poseFor('repair', matPose, REPAIR_YAW)`,
  whose basis is `REPAIR_TURN` times `FLAT` (`cassettes.ts:54-64`) and whose yaw
  argument is applied outside that basis. So the tape's long axis lies along the
  mat's short axis, turned a further 0.15 rad - not 0.15 rad total, and not a
  second quarter turn. `'held'` is drawn by the drag, which already writes the
  instance matrix directly. **No pose override exists**: appendix row 4 and
  T3.3's Ships column said "the pose override", which contradicted this section
  and is corrected.
- **Transit**: a placed tape eases to the repair pose over 0.25 s,
  `TRANS_QUAD`/`EASE_OUT` (`repair_bench.gd:52-58`), during
  `repair.phase = 'entering'` - the declared phase, which nothing has ever set.
- **One pose writer**: `model.setLoosePose(id, {x, y, z, yaw, surfaceId,
  supportId})` sets the `BoardTape` fields the view already reads
  (`worldgen.ts:54-78`). Callers: the drag's drop, the session, and the floor
  landing (§3.5). This is the fix for the latent defect in §2c - today nothing
  writes those fields after `worldgen`, so any `resync()` puts a moved tape back
  where it was generated (`game/shell.ts:345-347`). That is M2's defect, found
  while checking this plan's claims, not new M3 behaviour.
- **Pickability composes, it does not replace.** The shipped rule is that a tape
  with another resting on it cannot be picked (`isLoaded`, `game/shell.ts:249`;
  `pickTopmost` returns `null`, `interaction.ts:105-118`). `setPickable(id,
  boolean)` is a second gate checked first:
  `pickable(id) = setPickable(id) !== false && !isLoaded(id)`. So on the right
  stack **the top tape is pickable and the ones under it are not** - the earlier
  wording "pickable like any loose tape" was false and is corrected - and the
  mat tape is `setPickable(false)` **while a repair phase is live**, not for
  ever (§3.3.1).
- **A defect mark follows its tape.** `writeMatrix` (`cassettes.ts:201-210`)
  copies the body matrix into the defect pool but sets `needsUpdate` only on the
  shell and label buffers; the defect pool's buffer is flagged only inside
  `setDefect` (`:286`, `:298`). So a damaged tape moved on the CPU leaves its
  mark behind on screen. T3.1 adds the one line and a test: move a damaged tape
  0.5 m and assert the mark's instance matrix moved with it.
- **If the tape came out of a row**: it was unfiled when picked up, so the row
  shows a hole and `rowState().correct` drops. Nothing is frozen.
- **Esc mid-gesture**: progress is discarded and the tape stays on the mat. The
  right-hand stack is unchanged.

##### 3.3.1 The mat is a drop surface

Without a plane of its own the bench is not a surface at all: an aim at the mat
today crosses the desk plane at y 0.82 (`drag.ts:140`) 65 mm *below* the mat,
fails `overDesk` because the point is not over the desk, and falls through to
`'return'` - so a tape aimed at the mat would land on the floor. The mat needs
five things, and the earlier revision named none of them.

- **The plane.** `surfaceAim` (`drag.ts:109-143`) gains a mat plane at `matTop`
  0.885, tested **before** the desk plane because it is above it and a downward
  ray meets it first, and bounded to the mat rectangle: x 2.75 +- 0.18, z
  1.75 +- 0.14 (`room.ts:935`, 0.36 x 0.28). Outside that rectangle the plane
  does not exist, so the rest of the bench top stays un-droppable in M3: the mat
  is where a tape is repaired, and the bench's right-hand end is where the
  repaired stack goes.
- **The kind.** `dropTarget` (`interaction.ts:419`) returns `kind: 'mat'` for a
  point inside the rectangle and within 0.01 m of `matTop`.
- **The landing pose, and who ends the transit.** x 2.75, z 1.75,
  y `matTop + TAPE_H/2` = 0.8929, yaw `REPAIR_YAW` on the `REPAIR_TURN` x `FLAT`
  basis (the state-to-pose path above), reached over `TRANSIT_MS` 250 with
  `repair.phase = 'entering'`, and written by `setLoosePose` at the start so a
  `resync()` mid-transit leaves the tape on the mat. **A `'mat'` drop does not
  run the drag's settle tail**: `endDrag`'s `else` (`interaction.ts:527-534`) is
  the desk settle, with `deskRest` height and the 15 degree yaw snap, and a mat
  drop branches before it - the destination is the repair pose and the 250 ms
  transit above, owned by the session, exactly as the floor drop has its own
  shape instead of the desk settle. **The session owns the
  transit**: `RepairSession.tick(dtMs)` runs from the same frame hook that calls
  `interaction.update(now)` (`game/shell.ts:320`), and its last frame sets
  `repair.phase = 'idle'` and `setPickable(id, true)`. The drag's own settle
  cannot do it: `settleFrame` takes only `elapsedMs` (`drag.ts:199`) and the
  drag's tail ends at `drag.phase = 'idle'` (`interaction.ts:675`), which knows
  nothing about the shell's phase. Esc ends it the same way. Without that
  return, `repair.phase` stays `'entering'` for ever and the first tape placed
  on the mat is unpickable for the rest of the session - a dead end on the
  milestone's centrepiece.
- **One tape on the mat.** A `'mat'` drop while the session already holds a tape
  returns `kind: 'mat-busy'`, handled exactly like `'return'`
  (`interaction.ts:486`): the tape stays in his hand, the drag stays live, the
  `invalid` sound plays, and `onDrop` still reports it. One member, one
  producing condition, one consuming branch; the test that keeps it honest is a
  second tape dropped on an occupied mat, which must stay in the hand.
- **Getting off the mat.** The rule is one test, not a list of phase names:
  the mat tape is `setPickable(false)` **while `repair.phase !== 'idle'`**, and
  pickable when it is `'idle'`, where picking it up **cancels** the repair:
  progress is discarded, the phase stays `'idle'`, and the tape is `held`
  again. Keying on the declared union (`debug.ts:35`) rather than on four names
  means a phase added later cannot silently leave the tape unpickable. Without
  the idle case a tape put on the mat could never leave it except by being
  repaired.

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

### 3.5 Where a repaired tape goes, and the floor

Q3 is answered (user, 06:09), and it is none of the three options offered: a
repaired tape goes **onto the bench, on the right**, and the repaired ones stack
there. It does not return to where it came from and it does not go to the corner
return spot.

- The destination is `REPAIR_OUT` (§3.3); the finished tape lands there and
  stacks, an ordinary `supportId` chain with the per-layer yaw jitter `plan.md`
  §8 already specifies.
- **The flight has an owner and a phase.** The shell runs it, during
  `repair.phase = 'finishing'` (the other declared phase nothing sets). The model
  pose is written at the **start** with `setLoosePose` to the stack position, and
  the view animates the instance matrix from the mat matrix to it over 0.7 s
  eased. Consequence, stated: a `resync()` during the flight snaps the tape to
  its destination rather than to the mat, and T-REPAIRED asserts the stack is
  where the model says once it lands. Writing the pose at the end instead would
  leave the model and the view disagreeing for 0.7 s.
- **The return spot is not a destination and not a surface.** The cream pad and
  its chevron are approved M1 geometry (`room.ts:936-944`) and stay in the frame;
  no tape lands on it, no rule reads it, and it is **not** registered as a
  surface (T3.2 no longer says it is). If the right-hand stack ends up near the
  pad, that is a look question for the first bench frame, not a rule.
- **The stack, and leaving the bench.** He takes the stack with him when he
  exits, and the thing that would carry it is the 5-slot tray of US4
  (`spec.md:296-299`, the tray FR, `loadTray`), which is M4 work. **Until that
  tray exists, the stack stays on the bench when he leaves** - which is what he
  described anyway. One rule, two futures.
- **The floor, for every tape** (user, 06:17). Any tape left anywhere on the
  floor falls and stays where it lands - a general rule, not a damaged-tape
  exception.

##### 3.5.1 How a floor drop actually works

The rule is one sentence; the mechanism is four things, and the earlier revision
named none of them.

1. **The floor test lives in `dropTarget`'s `'return'` branch, and it is
   decoupled from the reach.** Two earlier drafts of this section were wrong and
   both are worth recording, because each looked right. Keying the test on
   "`surfaceAim` returned the fallback" fails at the shipped `maxReachM` 6.0:
   the desk plane at y 0.82 (`drag.ts:140`) is unbounded in XZ, so every
   downward aim within reach meets it first and the fallback never fires. It
   *works* at `PLAYER_REACH_M` 0.8, but for the wrong reason and with a worse
   effect: at 0.8 the desk plane is out of reach (0.80 m straight down,
   `0.80 / |dirY|` along the ray), every downward aim falls back, the floor cast
   hits y 0 under the desk, and `overDesk` (`interaction.ts:398-406`, XZ inside
   the footprint and y < 1.6) passes - so a player placing a tape on the desk
   gets a **desk drop evaluated at floor level**. Lengthen the reach until the
   desk is reachable again, 1.04, and the desk plane wins and the floor rule
   dies instead. The reach value would be silently deciding whether the floor
   rule exists, which is not a property to ship.
   So `dropTarget` (`interaction.ts:419`, called at `:482`) takes the pointer
   ray, and its `'return'` branch (`interaction.ts:429`) - no free slot, not
   over the desk, not on the mat - runs the floor test. Three conditions, and
   **no distance among them**: the ray points down (`dirY < -1e-6`); its
   crossing of the floor plane `y = 0` (the slab's top, `room.ts:525-530`) is
   inside the room footprint; and the held tape's XZ is inside the room **and
   not over a declared surface whose top plane is above the floor**, tested as
   `kind !== 'floor'` - a tape held over the desk whose aim missed `overDesk`
   must not land at y 0.0079 under the desk. The `kind` test is the whole
   condition: the three floor patches are declared surfaces too
   (`layout.ts:236-238`) and this revision adds a fourth, so "not over a
   declared surface" as first written rejected every floor drop and made
   `'floor'` unproducible. The third condition is
   load-bearing, not redundant: the tape sits at `grab.distance`, so its XZ is
   not the crossing's, and a tape grabbed at 3 m is metres beyond its own aim
   point. A pass is `kind: 'floor'`.
   - **The landing XZ is where the tape is in his hand**, the point
     `dragPosition` already computes (`drag.ts:145-152`), not the ray's
     crossing: a release is a drop, not a throw. The ray decides
     floor-versus-nothing and nothing else, which is what removes the reach from
     this rule entirely.
   - `endDrag` (`interaction.ts:477-486`) recomputes the ray at release from the
     last pointer position, the same `aim(x, y)` `updateDrag` uses at `:467`;
     `drag.aim` is a point and all the call has today.
   - **Behaviour change, named:** today an aim past the desk edge gives
     `'return'` and the tape stays in his hand. After this, the same aim, if it
     points down with the floor inside the room, puts the tape on the floor.
     That is the rule he gave at 06:17, and it is tested by aiming past the desk
     edge as well as at open floor.

2. **The drop carries its landing pose.** `DropResult` (`interaction.ts:187-199`)
   gains `pose: {x, y, z, yaw}`, filled by `endDrag` for every kind that lands
   (slot, desk, mat, floor). The shell subscribes `onDrop` (`installInteraction`,
   `game/shell.ts:243-297`, passes none today) and calls `setLoosePose` from it.
   Reporting the aim point is not enough, which is why the field is new.
3. **The landing pose**: y = `TAPE_H/2` = 0.007875 (a tape lying on the floor),
   XZ = where it was held, yaw = the drag's yaw **unchanged** - a dropped tape
   lies as it fell, so no snap and no `deskYaw` (`drag.ts:184-186`). It is
   **not** routed through the desk settle (`interaction.ts:527-534`), which
   starts at desk-centre height and snaps yaw to the 15 degree grid. The reach
   limit is about his arm, not about which parts of the floor count: the whole
   floor is a surface, and he walks to the part he wants and drops there.
4. **The fall, and its owner**: `FALL_MS` 200, the tape's y easing from its
   release height to `TAPE_H/2` with XZ fixed. The owner is the drag's own
   settle loop, `advance` (`interaction.ts:659-682`), driven by `update` and
   never by a timer: `settleFrame` gains a fourth shape, `fall`, 200 ms ease-out
   with no hop, and `endDrag` sets `drag.phase = 'settling'` with `settleDest`
   at `TAPE_H/2` on the same tail the slot and desk settles use (`:535-537`).
   The `tuck` sound at `:674` is gated on a **shape flag**, not on the phase:
   the fall uses `'settling'` too, so a phase test would play the tuck on a
   dropped tape. `settleFrame` takes the shape as well as returning it, chosen
   at the call site from the drop kind, and `advance` reads it, playing `tuck`
   only for the slot and desk shapes. The
   model pose is written at the start by `onDrop` -> `setLoosePose`, so a
   `resync()` mid-fall puts the tape on the floor immediately.

**Which surface a floor tape names.** FR-2 requires a `surfaceId`, and the
declared list has three floor patches and no whole-room floor
(`layout.ts:232-239`), while `supportGraphSchema` rejects any id not in it
(`layout.ts:254`). The earlier revision wrote the nearest patch, which was the
code talking: `spec.md:713` declares **`floor-room`** - the room's half extents,
top plane 0.00 - and `spec.md:715-719` states the ownership rule that a tape
outside every patch belongs to it, so FR-21 is checkable. **The spec is right
and the code is short one entry**, so the code gains it:

- `SURFACES` gains `{ id: 'floor-room', kind: 'floor', centre: 0, 0, half: the
  room's half extents, y: 0 }` (`layout.ts:232-239`), extents from `ROOM` (`layout.ts:15`: halfX 4.0, halfZ 3.5), not from `ROOM_DIMS` at
  `room.ts:77-109`, which carries thicknesses and no extents. Last in the list, so `SURFACES[0]` stays the desk
  (`probe.ts:315`).
- A floor drop writes the patch whose rectangle contains the landing point, and
  **`floor-room`** when it contains none - the ownership rule, not a nearest-
  patch guess. A tape can never be on no surface.
- **`SCATTER_SURFACES` is pinned to the six scatter ids** (`game/constants.ts:60`
  aliases `SURFACES` today, which is why this matters): with the alias, adding a
  seventh entry makes `layout.int(SCATTER_SURFACES.length)`
  (`game/worldgen.ts:295`) draw a different number and **every seed's board
  changes**, moving the 200-seed sweep, the approved `01_room` and `02_pile`
  frames and the six-shot set. Pinned to the same six entries in the same order,
  the draw is identical and the sweep does not move: the change is the schema
  accepting an id and the type widening, nothing else. The assertion that does
  the work is a new one: `SCATTER_SURFACES.length` is 6, and its ids are the same
  six in the same order. `worldgen.test.ts:128` and `spatial.spec.ts:68` do not
  assert the pin - they check that every generated tape's `surfaceId` is in
  `SCATTER_SURFACES`, which passes either way - so citing them for it was
  wrong.
- `spec.md` joins T3.3's allowlist for the edit that removes the last
  code-versus-spec disagreement in this area.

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
is what changes. A damaged tape files and groups normally. The behavioural
difference is at the group. Detection is M4, so M3 surfaces no indicator beyond
the visible marks the look gate covers.

**It is its own task, `T3.1a`, not a widening of T3.1.** The change reaches five
code files, three test files and three documents; T3.1's allowlist carries none
of them but `game/shell.ts`. A change to shipped behaviour with its own owner,
its own allowlist and its own commit is the only version a reviewer can check.

**What it touches.** Every line read at `7fdd105`.

| Where | What it is now | What changes |
| --- | --- | --- |
| `constants.ts:42-47` | `defectBlocksFiling(defect)` returns `defect !== null`; the comment cites OQ-3 | replaced by `tapeNeedsRepair(tape)` (truth table below); the old name stops being true and is deleted, not left as a second way to ask |
| `worldgen.ts:51`, `:63` | `TapeState` is `'shelved'` or `'loose'` | widened with `'held'` and `'repair'` as well (§3.3) |
| `model.ts:132` | `'blocked-defect'` is a member of `FileOutcome.reason` | removed |
| `model.ts:196` | `tapeIsSound` = not blocked or repaired | kept, and it moves from the filing guard to the row-completion predicate |
| `model.ts:207`, `:267` | `correct` counts a tape only if its group matches **and** it is sound | **the soundness term comes out of both**, so a correctly placed damaged tape counts: it is correctly placed |
| `model.ts:217` | `complete = filled === 8 && correct === 8` | gains `&& every seated tape is sound` - reading (i) |
| `model.ts:274-277` | `isComplete` = filed 512, misfiles 0, correct 512 | **rebuilt on row completeness**: `board.rows.every((row) => rowComplete(row.index))`, the form that fits `rowComplete(index)` (`:221`) and the one `cabinetComplete` already uses (`:230`); `rows.every(rowComplete)` would pass a row object where an index is expected. Without this the job milestone fires at `:251` on a full board with a damaged tape seated, while the row holding it never completes - the rule would be expressed at row level and never reach the thing that ends the game |
| `model.ts:291` | `file()` returns `blocked-defect` | deleted |
| `game/shell.ts:236-241` | `canFile` re-composes the defect rule | becomes "the slot is free and the tape is loose" |
| `interaction.ts:189-194, 424, 486, 496` | a `blocked-defect` drop kind with a comment and three branches | deleted - a branch that can never be produced is the dormant-API mistake (LESSONS 27) |

**`tapeNeedsRepair`, defined, because four states exist and they differ:**

```
tapeNeedsRepair(tape) = tape.defect !== null && !tape.repaired
```

| `defect` | `repaired` | needs repair | where it happens |
| --- | --- | --- | --- |
| null | false | no | a sound tape |
| set | false | **yes** | every damaged tape on the board |
| set | true | no | between `markRepaired` and `clearDefect` inside the completion seam (§3.4); FR-8 saves both fields, so a load can land here |
| null | true | no | after `clearDefect` |

The third row is why the expression is not `defect !== null`: that reading would
make a repaired-but-not-cleared tape block its row for ever.

**What breaks, and is not edited without a note.** Nine assertions across three
tests, plus one title:

- `model.spec.ts:148-161` - the whole test is rewritten, not one assertion:
  `:157` (`ok: false`), `:158` (state stays `loose`), `:159` (slot stays empty)
  and `:160` (progress unchanged) all flip.
- `model.spec.ts:204-223` - rewritten: `:218` asserts the damaged filing returns
  `ok: false` and `:219` asserts `progress().correct` is unchanged. Its shape
  (repair, then file, then count) no longer tests what its name says.
- `model.spec.ts:352-369` - `:365` flips, and the test's **title** says "which
  `file()` would refuse", which becomes false. Retitled.
- `journey.spec.ts:224` (J-defect) - becomes the positive journey: a damaged
  tape seats in its own row and the row's report is the assertion.
- `tray.spec.ts` is not affected: it injects its own `canFile` (`:83`, `:92`,
  `:108`).

**New assertions.** A damaged tape files into its own row and `ok` is true;
`filled` rises and the tape is `shelved`; `correct` counts it, so the row's tally
reaches 8/8 while `complete` stays false and no ripple, sound or milestone
fires; **a full board with one damaged tape seated does not fire the job
milestone and `isComplete()` is false, and repairing that tape and filing it
again fires it** - because a tape cannot be repaired without leaving its row
(picking it up unfiles it, which is the hole the row shows during the repair),
so the recording happens on the re-file and `markRepaired` deliberately records
nothing; the assertion pins the job-level leak; a misfiled damaged tape is still a
silent misfile; a repaired tape behaves exactly like a sound one, so its row
completes; `resync()` leaves the seated damaged tape where it is.

**The documents move with the code, in one commit, and the message names them.**
Twenty-four `spec.md` passages and seven `test-plan.md` rows:

- the blocked rule: `spec.md:141` (the `correct` definition - "a tape counts only
  when it is sound"), `:142`, `:272` (US3), `:290` (US3 acceptance scenario 2,
  not US2), `:318-320` (US4 tray), `:383-384` (FR-4), `:467` (the matrix row),
  `:957` (the OQ-3 note);
- the old completion rule, false under D17: `spec.md:144-146` (Row, Combo and
  Cabinet "full and correct", the same paragraph), `:148-149` ("Job Complete:
  all 512 slots filled, zero misfiles"), `:959-960` (OQ-3's progress-count
  half), `:997` and `:901-903` (greedy filing reaching completion, full-board
  completion by scripted play), `:999` (the same sentence in the worldgen
  section), and `test-plan.md:75` (T-MODEL) and `:91` (E2E-COMPLETE, "filing to
  512/512 then Job Complete");
- the surface inventory and FR-21(a), false once `floor-room` exists:
  `spec.md:105-109` ("six of them: the desk, two side tables, three floor
  patches") and `:637-641` ("`surfaceId` naming the floor patch it landed on",
  false for a landing outside every patch, which names `floor-room`);
- the glide and the return spot in US2's own acceptance: `spec.md:154-155`
  (station buttons glide the player), `:249-251` (US2 acceptance 2, the
  glide-back);
- the design this milestone abolishes, which the earlier list omitted entirely:
  `spec.md:260-262` (US3: camera glides to the bench preset, 3-slot tool tray),
  `:275-276` (US3: flies to the outlined return spot), `:390-394` (FR-5: return
  flight, "R entry plus return flight are authoritative"), `:441-443` (FR-11:
  3-slot repair tool tray), `:446-449` (FR-12: camera glide 0.7 s, station
  buttons glide the player, **and "the player has no physics: no collision with
  furniture"** - which T3.1b reverses), `:464-473` (FR-13: the pitch row, the
  "no player physics" parenthetical, the bench rows);
- `test-plan.md:72` (T-FEEL: camera glide), `:75` (T-MODEL: the completion
  sentence), `:81` (T-DEFECT), `:82` (T-BENCH:
  "restores camera and mode; correct tools in slots"), `:85` (T-PAINT), `:86`
  (T-REPAIRED: "landing inside return-spot outline");
- `plan.md:312` (the file-inventory row).

Section 7 adopts `test-plan.md:81-86` as the acceptance set, which is exactly why
T-BENCH and T-REPAIRED cannot keep asserting a camera restore and a return-spot
landing that this plan removes.

**Sequencing.** `T3.1a` lands first, before the marks (T3.1) and before anything
that stands a tape on the mat, because every later task's tests assume a damaged
tape files.


## 4. Tasks, their files and what each ships

The `Files` column is the write allowlist; `tasks.md` carries the same lists and
is edited in this commit (finding 1). "Ships" is the delta only (finding 21).

| Task | Files | Ships |
| --- | --- | --- |
| T3.1a | `game/constants.ts`, `game/model.ts`, `game/worldgen.ts`, `game/shell.ts`, `three/interaction.ts`, `tests/unit/model.spec.ts`, `tests/e2e/journey.spec.ts`, `specs/001-tidy-tapes-3d/spec.md`, `plan.md`, `test-plan.md` | damaged tapes file: `blocked-defect` gone, `tapeNeedsRepair`, `correct` without the soundness term, row completion with it, `isComplete` on row completeness, the twenty-four spec passages and seven test-plan rows |
| T3.1 | `cassettes.ts`, `game/shell.ts` (wiring, mask), `debug.ts`, `tests/unit/cassettes.spec.ts`, `tests/e2e/defects.spec.ts` | real marks replacing the placeholder, `setDefect` wired, marks in the ink mask, `defectMarks()`, the defect pool's `needsUpdate` so a mark follows its tape, the look gate |
| T3.2 | `game/shell.ts`, `input.ts`, `layout.ts`, `game/constants.ts`, `debug.ts`, `tests/unit/input.spec.ts`, `tests/e2e/bench.spec.ts` | `mode`/`repair.phase` set and read, `GameHooks.state()` implemented, `REPAIR_VIEW` with fov 60 and an explicit up, the bench zoom (`PLAYER_FOV` to `BENCH_FOV`), `BENCH_REACH_M` and its hysteresis, `bench.escape` flipped to live (`bench.r` moved to T3.4), the bench frame |
| T3.3 | `game/shell.ts`, `game/model.ts`, `game/worldgen.ts` (`TapeState`), `three/interaction.ts`, `three/drag.ts` (the mat plane, `PLAYER_REACH_M`), `three/layout.ts` (`REPAIR_OUT`, `FALL_MS`, `floor-room`), `game/constants.ts` (`SCATTER_SURFACES` pinned), `specs/001-tidy-tapes-3d/spec.md`, `repairModel.ts` (create: session types), `tests/unit/repairModel.test.ts`, `tests/unit/model.spec.ts`, `tests/e2e/carry.spec.ts`, `tests/unit/worldgen.test.ts`, `tests/e2e/floor.spec.ts`, `tests/e2e/bench-mat.spec.ts` | `setLoosePose` and every caller, pick up, carry, the floor as a drop surface (`'floor'` kind, the floor test in `'return'`, the held-XZ landing, `DropResult.pose`, the fall owned by `advance`), the mat as a drop surface (`'mat'`, `'mat-busy'`, the repair landing pose), the mat tape pickable when idle, the state-to-pose branch, `setPickable` composing with `loaded` |
| T3.4 | `repairModel.ts`, `game/constants.ts`, `interaction.ts`, `game/shell.ts`, `sfx.ts`, `tests/unit/repairModel.test.ts`, `tests/e2e/rewind.spec.ts` | `rewindMachine`, the pencil gesture, ratchet sound |
| T3.5 | `repairModel.ts`, `game/constants.ts`, `interaction.ts`, `game/shell.ts`, `sfx.ts`, `tests/unit/repairModel.test.ts`, `tests/e2e/sticker.spec.ts` | `stickerMachine`, the sticker stack, foley |
| T3.6 | `repairModel.ts`, `game/constants.ts`, `interaction.ts`, `game/shell.ts`, `model.ts`, `sfx.ts`, `layout.ts`, `tests/unit/repairModel.test.ts`, `tests/e2e/paint.spec.ts`, `tests/e2e/repaired.spec.ts` | `paintMachine`, the completion seam, the way back, the repaired end state |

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
| `REPAIR_OUT` | x 3.10, z 1.75, y **0.873** (`benchTop`) | m | chosen here (user's right-out, 06:09); derivation in §3.3 | `layout.ts` |
| `BENCH_REACH_M` | 1.2 | m | derived: bench half-length 0.95 (`room.ts:913`) + `PLAYER_RADIUS` 0.25 (§3.2.1) | `layout.ts` |
| `REACH_HYSTERESIS_M` | 0.1 | m | chosen here: no flicker on the threshold | `constants.ts` |
| `PLAYER_FOV` | 60 | deg | `plan.md` §8 (default gameplay fov) | `layout.ts` |
| `PLAYER_REACH_M` | 1.05 | m, camera-to-target | derived: desk 0.80 m below the eye (`layout.ts:233`); 0.80 / cos 40 = 1.0444 in, 0.80 / cos 45 = 1.131 out; the mat is 0.998 m from the closest stance (§3.2) | `drag.ts`, applied only while `cameraMode === 'player'` |
| `DRAG.maxReachM` | 6.0 | m, camera-to-target | kept, diagnostic only: a preset camera is not a body (decision G, 2026-12-06). Chosen at the call site from the camera mode, never a parameter default | `drag.ts` |
| `BENCH_FOV` | 34 | deg | chosen here | `constants.ts` |
| `ZOOM_MS` | 350 | ms | chosen here | `constants.ts` |
| `FALL_MS` | 200 | ms | chosen here: a dropped tape falls and settles (§3.5.1), owned by `advance` (`interaction.ts:659-682`) | `constants.ts` |
| eye height | 1.62 | m | `plan.md` §8.1 | `constants.ts` |
| walk speed | 2.6 | m/s | `plan.md` §8.1 | `constants.ts` |
| acceleration | 12 | m/s^2 | `plan.md` §8.1 | `constants.ts` |
| look sensitivity | 0.0022 | rad/px | `plan.md` §8.1 | `constants.ts` |
| pitch clamp | +-1.2 | rad | `plan.md` §8.1 | `constants.ts` |
| `PLAYER_RADIUS` | 0.25 | m | chosen here: bench half-depth 0.425 m (`room.ts:914`) + 0.25 = the eye stands 0.68 m from the mat centre, which frames the mat at fov 34 | `constants.ts` |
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

  `correct` keeps counting a correctly placed damaged tape, which means **the
  soundness term comes out of `model.ts:207` and `:267`** - the same edit the
  3.11 table describes, not "unchanged" as an earlier revision of this entry
  said. The row's tally can then read 8/8 while the row is not complete; the
  ripple, the row-complete sound and the milestone do not fire, and `isComplete`
  is rebuilt on row completeness so the job milestone cannot fire either. The
  (ii) reading is dropped.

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
- the six entry-condition rows of §3.2, the reach pair (1.2 in, 1.3 out) and the
  collision set of §3.2.2 (a walk into the desk, the bench, a shelf and a wall
  stops outside each; a walk over the mat and the return pad does not);
- the camera hand-off: a preset switch leaves the player where they stood and
  the camera returns to the eye on the next frame;
- a damaged tape's mark follows it after a move of 0.5 m;
- the floor drop, stated as the rule he gave: a **downward** aim at open floor
  lands with `kind: 'floor'`, at the held position, at three places in the room:
  inside a patch it names that patch, outside every patch it names
  `floor-room`; an aim at a wall, out of the room or at the
  ceiling keeps the tape in his hand; a downward aim over the desk lands on the
  desk and never on the floor under it;
- the mat: a tape aimed at the mat lands in the repair pose; a second tape
  dropped while one is on the mat returns `'mat-busy'` and stays in his hand;
  the mat tape is unpickable while `repair.phase !== 'idle'` and pickable when
  it is idle, and picking it up cancels the repair; a placed tape is pickable
  again once the 250 ms transit ends;
- a full board with one damaged tape seated does not fire the job milestone;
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
| 4 | §3.3: owner, transit, `setLoosePose` as the one writer, the state-to-pose branch through `poseFor('repair', ...)`, `setPickable` composing with `loaded`, the Esc rule, the `resync` assertion. **Corrected in the delta revision:** the "pose override" this row used to name does not exist and §3.3 says so (delta 10) |
| 5 | §3.4: five-step seam with one owner and an order |
| 6 | §3.5: `REPAIR_OUT` with coordinates; the return spot is **not** a surface and no rule reads it; pose through `setLoosePose`. **Corrected in the delta revision:** "return spot declared as a surface" is withdrawn - it would have been a `Box3` nothing reads (delta 9) |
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
| 21 | §2 rewritten as three file:line lists. **Corrected in the delta revision:** the `5820350` pass was not complete - `layout.ts:195` is `shelves`, not `home` (`:193`), and `room.ts:911` is `benchCentreX`, not the half-depth (`:914`); both fixed here, and every line this revision touches was re-read at `7fdd105` (delta 6) |
| 22 | §7: acceptance stays in `test-plan.md`; only the new items listed |
| 23 | §4: chain broken; T3.4 and T3.5 in either order |
| 24 | §3.7: functions, not an interface; no `dtMs` |
| 25 | §8: departures table with authorities; the celebration cut to one line in §6 |
| R1 | **Rule change, 06:15:** a damaged tape files like any other and does not earn its group's completion. Sized in §3.11 - five code files, **nine assertions across three tests plus one retitle**, J-defect, **fifteen `spec.md` passages, five `test-plan.md` rows**, 1 `plan.md` row, and `isComplete` rebuilt so the rule reaches the job milestone. The earlier "2 unit assertions" undercounted (delta 19); the completion rule is answered (06:17) as reading (i) and written in §6. |
| Q1 | Answered 06:17: the whole floor, for every tape, and the model keeps what it is given (§3.5). The boundary between "aimed at the floor" and "hit nothing" is declared as D2. |
| Q4 | **Blocker found while applying the 25, answered 06:10:** no player controller existed; the user chose to build it properly. T3.1b is unconditional, with the four §8.1 constants plus the three it did not carry, and collision and feel as the deliverable. |
| Q2 | Answered 06:09 as sequential: left-in queue, one at a time, finished tapes accumulate right. Section 3.3 rewritten as the conveyor. |
| Q3 | Answered 06:09 as none of the three offered options: onto the bench, on the right, stacked. Section 3.5 rewritten; the return spot is no longer a destination. |
| B2 | **M2 defect found while checking the plan's own claims:** nothing writes a loose tape's pose after `worldgen`, so `resync()` resets a moved tape. Stated as M2's, not M3's, in §2c and §3.3; T3.3 fixes it first. |

### Delta review, 21 findings, each answered

Fixed means the plan now states it, with the section that carries it. Rebutted
means the finding was checked against the tree and is wrong, with the file:line
that says so. No requirement is weakened to close a finding. Three findings were
confirmed by the parent against the tree before this revision (17, 13, 1).

| # | Verdict | Where, or why not |
| --- | --- | --- |
| D1 | Fixed | §3.2.2: collider set built by name from `room.group` (walls, desk, side tables, bench, shelving), `shelf-boards` boxed per instance through `instanceBox` (`debug.ts:105`), decoration and trim excluded by a stated rule, resolution as axis-separated circle-vs-AABB in XZ, `player.colliders()` plus a `colliderCount` debug field. `boxes()` (`debug.ts:219-240`) is explicitly left alone: the reviewer is right that it boxes tapes, boards and the two declared surfaces, not the room |
| D2 | Fixed | §3.2.1: `BENCH_REACH_M` 1.2 m, derived as bench half-length 0.95 (`room.ts:913`) + `PLAYER_RADIUS` 0.25, with `REACH_HYSTERESIS_M` 0.1 m; both in §5; the page test asserts the pair (in at 1.2, out at 1.3) |
| D3 | Fixed | §3.2 "Camera ownership, settled": `cameraMode` `'player'`/`'preset'`, a preset suspends the walker's writes and does not move the player, switching back snaps the camera to the eye next frame; one fov per thing (`PLAYER_FOV` 60, presets keep their own 62/58/70); FR-12 `spec.md:446-449` and FR-13 `:464-473` are in §3.11's rewrite list, including "no player physics", which T3.1b reverses |
| D4 | Fixed | §3.2 "One pitch clamp": `PITCH_CLAMP` (`input.ts:98`) becomes 1.2 rad, the matrix row (`input.ts:83`) follows, `input.spec.ts:154-157` asserts 1.2, and the walker reuses the exported `clampPitch` (`input.ts:203-205`). No second clamp |
| D5 | Fixed | §3.2 "The drag's reach comes back to arm's length, and it is a horizontal limit": `maxReachM` 6.0 becomes `PLAYER_REACH_M` camera-to-target, derived from the desk 0.80 m below the eye at 40 deg off vertical (1.05 after C13), `drag.ts` joins T3.1b's allowlist. **Corrected twice:** revision 4's 0.8 came from the comment; revision 5's 1.0 m XZ came from the mat and is withdrawn in revision 6 for the 1.04 arithmetic |
| D6 | Fixed | `layout.ts:193` is `home` and is the spawn (§3.2); `room.ts:914` is `benchHalfZ` and is the half-depth (§5); `room.ts:913` is `benchHalfX` 0.95 and is the half-length (§3.2.1, §5). Both corrections are right |
| D7 | Fixed | `game/constants.ts` is on T3.1a, T3.1b, T3.2, T3.3, T3.4, T3.5 and T3.6; `game/worldgen.ts` is on T3.1a (`TapeState`) and T3.3 (the `BoardTape` pose fields `setLoosePose` writes). `tasks.md` carries both |
| D8 | Fixed by removal | §3.3: no queue object and no `carryMachine` - under D1 the player puts each tape on the mat himself, so a queue could only be observed and never consumed, the dormant-API shape LESSONS 27 names; `REPAIR_IN` is gone with it. §3.7 still defines three machines, and T3.3 no longer names a fourth |
| D9 | Fixed | §3.3: `REPAIR_OUT` = x 3.10, z 1.75, y `matTop` 0.885, derived from the mat's right edge 2.93 (`room.ts:935`) and `TAPE_W` 0.092, clear of the return pad 2.92-3.02 (`room.ts:939-941`). One convention: **anchors are surface heights, tapes are centred on them**. `REPAIR_IN` deleted, T3.2 no longer ships the return spot as a surface, and revision 6 adds §3.3.1: the mat as a drop surface with its own plane, kind, landing pose, `'mat-busy'` refusal and idle pick-up, which is what the closure check found missing |
| D10 | Fixed | §3.3: "**No pose override exists**". The state-to-pose path is one `syncInstance` branch, `poseFor('repair', matPose, REPAIR_YAW)`, whose basis is `REPAIR_TURN` x `FLAT` (`cassettes.ts:54-64`) with yaw applied outside it, so the tape is turned 90 degrees and then 0.15 rad - stated, rather than left to be read two ways. Appendix row 4 and T3.3's Ships column corrected |
| D11 | Fixed | §3.3 "Pickability composes": `pickable(id) = setPickable(id) !== false && !isLoaded(id)`, so on the right stack the top tape is pickable and the ones under it are not; the false sentence is withdrawn and named as withdrawn |
| D12 | Fixed | §2a corrected (true of the CPU array, false of the frame, and the section now says which), §3.3 states it, and T3.1 ships the `needsUpdate` line with a 0.5 m test |
| D13 | Fixed | §3.5.1: the floor test is a raycast at `y = 0`, run in `dropTarget`'s `'return'` branch (`interaction.ts:429`), which is the seam that already knows nothing was hit; `dropTarget` (`:419`, called `:482`) takes the pointer ray, because `surfaceAim` never returns floor height (`drag.ts:140-142`) and `DropResult` carries only the aim point (`interaction.ts:187-199`); the landing pose travels out in a new `DropResult.pose`; landing y is `TAPE_H/2` 0.007875 with yaw unchanged over `FALL_MS` 200, not the desk settle. **Corrected in revision 5:** keying on the fallback could never fire for a downward aim; `:484`/`:486` withdrawn for `:419`/`:429`/`:482` |
| D14 | Fixed | §3.5.1: `surfaceId` is **the patch the tape landed in, else `floor-room`** (`floor-back`, `floor-left`, `floor-right`, `layout.ts:232-239`). `floor-room` is added to `SURFACES` because `spec.md:713` declares it, `SCATTER_SURFACES` is pinned to the six so the 200-seed sweep does not move, and `null` is not written because FR-2 requires an id (`spec.md:363-364`) |
| D15 | Fixed | §3.5: the shell owns the flight, `repair.phase` is `'finishing'` while it runs, and the model pose is written at the start, so a `resync()` mid-flight lands the tape on the stack instead of snapping it back to the mat |
| D16 | Fixed | New task **T3.1a** in §4 and `tasks.md`, with the five code files, three test files and three documents on its allowlist. T3.1 is now the look only |
| D17 | Fixed | §3.11: `isComplete` (`model.ts:274-277`) is rebuilt on `board.rows.every((row) => rowComplete(row.index))`, the form that fits `rowComplete(index)` (`:221`), so the job milestone cannot fire while a row never completes; the assertion that pins it is named in "New assertions" and in T3.1a's Verify |
| D18 | Fixed | §6 now says "the soundness term comes out of `model.ts:207` and `:267`", matching the 3.11 table; `tapeNeedsRepair(tape) = tape.defect !== null && !tape.repaired` is written with its four-row truth table, including the repaired-not-cleared state FR-8 can load |
| D19 | Fixed | §3.11 lists nine assertions across three tests (`model.spec.ts:148-161` rewritten whole, `:204-223` rewritten whole, `:352-369` with `:365` flipped) plus the retitle of `:352-369`; J-defect becomes the positive journey; `tray.spec.ts` is stated as unaffected, for the reason the reviewer gives |
| D20 | Fixed | §3.11 lists twenty-four `spec.md` passages: it adds `:141`, adds `:272`, relabels `:290` as US3, and adds the seven design passages the earlier list omitted (`:260-262`, `:275-276`, `:390-394`, `:441-443`, `:446-449`, `:464-473`), plus seven `test-plan.md` rows (`:72`, `:75`, `:81`, `:82`, `:85`, `:86`, `:91`), including the three that stated the old completion rule (`spec.md:148-149`, `:999`, `test-plan.md:75`), which the closure check found missing. The conflict the reviewer notes between §7 adopting `:81-86` and the plan removing what T-BENCH and T-REPAIRED assert is exactly why those rows are rewritten in the same commit |
| D21 | Fixed | `tasks.md`: T3.2's Depends is now `T3.1b`; the "Blocked on Q4" sentence and the "until Q4 is answered" clause are deleted; the return-spot-surface clause is gone; T3.1b carries `drag.ts`, `cameras.ts`, `constants.ts` and `input.spec.ts`; T3.3 loses the queue, the carry machine and the pose override |

**Nothing in this delta needs a decision from the user.** The three that would
have (job-level completion, the floor as a real drop surface, which meshes block)
were answered by the parent against the tree, and the rest are facts about the
tree or consequences of the answers already given.

### Closure check on revision 4, and the parent's correction

The closure pass returned 17 of 21 closed, D9 and D20 not closed, D7 partly, and
eight new problems of which four blocking. All of it is folded in above; this
table says where. It also records the correction the parent made to his own
premise, because that correction changed the floor rule's design.

| # | What was open | Where it is answered |
| --- | --- | --- |
| C1 | D9/D7: the mat had no placement mechanism - no drop surface, no rectangle, no settle height, no rule for a second tape | §3.3.1: the mat plane bounded to 0.36 x 0.28, `kind: 'mat'`, the repair landing pose over `TRANSIT_MS` with `phase='entering'`, `'mat-busy'` for a second tape (handled like `'return'`, tape stays in his hand), and the mat tape pickable when idle, which cancels the repair |
| C2 | D20: three passages stating the old completion rule were missing | `spec.md:148-149`, `spec.md:999`, `test-plan.md:75` added to §3.11's list; the counts are now eighteen `spec.md` passages and six `test-plan.md` rows |
| C3 | `debug.ts` was not on T3.1b's allowlist although §3.2.2 needs a `colliderCount` field there, and `instanceBox` (`debug.ts:105`) is module-private | `threejs/src/three/debug.ts` added to T3.1b's files in §4 and in `tasks.md`, with `instanceBox` exported |
| C4 | `REPAIR_OUT`'s y was `matTop` 0.885, but at x 3.10 the surface is `benchTop` 0.873, so the stack floated 12 mm | §3.3 and §5: y **0.873**, derived from `matTop - matThickness` (`room.ts:905-909`, `:102`), tape centred at 0.8809 |
| C5 | the 200 ms floor fall had no owner | §3.5.1 item 4: the drag's `advance` (`interaction.ts:659-682`) via a fourth `settleFrame` shape, `drag.phase='settling'`, no `tuck` sound |
| C6 | `rows.every(rowComplete)` does not fit `rowComplete(index)` (`model.ts:221`) | §3.11, §6, T3.1a and D17: `board.rows.every((row) => rowComplete(row.index))`, the form `cabinetComplete` already uses at `:230` |
| C7 | **The parent's correction:** the fallback *does* fire for a downward aim at `PLAYER_REACH_M` 0.8, because the desk plane is 0.80 m below the eye and out of reach; and the combination is worse than the original worry - the floor cast hits y 0 under the desk and `overDesk` passes on XZ alone, so a desk placement becomes a desk drop evaluated at floor level; at any reach long enough to make the desk reachable, the desk plane wins and the floor rule dies | §3.5.1 item 1: the floor test moves into `dropTarget`'s `'return'` branch with the pointer ray, and its three conditions contain no distance, so the reach no longer decides whether the floor rule exists; the landing XZ is where the tape is held, so the ray decides floor-versus-nothing and nothing else |
| C8 | `PLAYER_REACH_M` was taken from a comment (0.8), then derived from the mat (1.0 m in XZ) | §3.2 and §5: 1.04 m camera-to-target, `0.80 / cos 40`, with the mat checked at 0.998 m from the closest stance; superseded by C13, which takes it to 1.05 because 1.04 refused its own accepted case |
| C9 | wrong line citations in the floor section | `dropTarget` is defined at `interaction.ts:419`, called at `:482`, its `'return'` branch is `:429`; `surfaceAim`'s desk plane is `drag.ts:140` and the fallback `:142`; `:484`/`:486` are withdrawn as change sites |

### Check on revision 6, four items

| # | What was open | Where it is answered |
| --- | --- | --- |
| C10 | §3.3.1: `repair.phase` goes to `'entering'` and nothing returns it, so with pickability keyed on a live phase the first tape placed on the mat is unpickable for ever and the flow dead-ends | §3.3.1: the session owns the transit (`RepairSession.tick(dtMs)` from the frame hook at `game/shell.ts:320`), its last frame sets `phase = 'idle'` and `setPickable(id, true)`, Esc does the same, and the rule is `phase !== 'idle'` against the declared union (`debug.ts:35`) rather than four names |
| C11 | the floor test's third condition did not exclude a surface above the floor, so a tape held over the desk whose aim missed `overDesk` could land under it | §3.5.1: condition 3 is "the held tape's XZ is inside the room **and not over a declared surface**", and the text says why it is load-bearing rather than redundant (the tape sits at `grab.distance`, so its XZ is not the crossing's) |
| C12 | the tuck was gated on `phase === 'settling'` (`interaction.ts:674`) while the fall now uses that phase | §3.5.1 item 4: `settleFrame` returns a `shape` and `advance` plays `tuck` only for the slot and desk shapes - a flag, not a phase test |
| C13 | `PLAYER_REACH_M` 1.04 refused its own accepted case by 4.4 mm, and the usable band was unstated | §3.2 and §5: **1.05**, 40 deg in at 1.0444, 45 deg out at 1.131, the usable disc `acos(0.80/1.05)` = 40.4 deg of radius 0.68 m (0.43 m into the desk), and what happens beyond it, accepted with its reason |
| C14 | the rewrite list was short eight passages and its own count was wrong | §3.11: `spec.md:144-146`, `:154-155`, `:249-251`, `:901-903`, `:959-960`, `:997` and `test-plan.md:91` added; twenty-two `spec.md` passages and seven rows at that point, taken to twenty-four and seven by C16 |
| C15 | **The parent's decision:** `spec.md:713` and `:715-719` declare `floor-room` and its ownership rule, and the plan had rewritten the spec down to the code | §3.5.1: `SURFACES` gains `floor-room`; a floor drop writes the patch it landed in, else `floor-room`; `SCATTER_SURFACES` is pinned to the six scatter ids so `layout.int(SCATTER_SURFACES.length)` (`worldgen.ts:295`) draws the same number and the 200-seed sweep, the `01_room`/`02_pile` frames and the six-shot set do not move; the pin is asserted (`worldgen.test.ts:128`, `spatial.spec.ts:68`, plus a length check); `spec.md` joins T3.3's allowlist |

### Check on revision 7

| # | What was open | Where it is answered |
| --- | --- | --- |
| C16 | Condition 3 as written ("not over a declared surface") rejected every floor drop, because the three floor patches are declared surfaces and `floor-room` is a fourth, so `kind: 'floor'` could never be produced and §7's acceptance was unsatisfiable | §3.5.1: "not over a declared surface **whose top plane is above the floor**, tested as `kind !== 'floor'`" - the guard against a landing under the desk or a side table survives, and the floor patches and `floor-room` stay landing areas |
| C17 | two more passages: `spec.md:105-109` ("six of them: the desk, two side tables, three floor patches", false at seven) and `:637-641` (FR-21(a), "surfaceId naming the floor patch it landed on", false outside every patch) | §3.11: both added; the count is now twenty-four `spec.md` passages and seven `test-plan.md` rows |
| C18 | a `'mat'` drop would have run the drag's settle tail, which is the desk settle (`interaction.ts:527-534`) | §3.3.1: a mat drop branches before that `else`, and its destination is the repair pose over the 250 ms transit owned by the session, exactly as the floor drop has its own shape |
| C19 | the room half extents were cited to `ROOM_DIMS`, which has none | §3.5.1: from `ROOM` (`layout.ts:15`: halfX 4.0, halfZ 3.5) |
| C20 | the pin was said to be asserted by `worldgen.test.ts:128` and `spatial.spec.ts:68`, which only check each tape's `surfaceId` is in `SCATTER_SURFACES` | §3.5.1: the citation is withdrawn and the sentence corrected; the length-and-order assertion is the one doing the work |
| C21 | `settleFrame`'s shape was described as an output only, while `advance` reads it | §3.5.1 item 4: the shape is chosen at the call site from the drop kind and passed in |
