# Tidy Tapes 3D — plan M4: unlocks & the notebook, saving, the achievement collection

This is a plan: it contains no code, and nothing was committed or pushed while writing it.
Written for reviewers with no prior context: every claim about the current state of the branch
carries a `file:line`.

**What the implementation is authorised to do:** commit and push to `threejs-experiment`, and to
nothing else. He told the main agent so in as many words; no other branch is read or written, and
nothing runs on his machine (§4).

**Branch:** `threejs-experiment`, planned against head
`b9ee10d8806f339b69fc03f19e302841c5d41f9d` ("Bring fourteen stale assertions onto the layout
the user's own commits set"), cloned read-only on 7 Dec 2026. The two commits that were in
flight (`ccd2e69` tiered achievement sounds, `b9ee10d` the stale-assertion sweep) are on that
head, so the tier queue (`sfx.ts:356-410`) and the outline flash (`cassettes.ts:106,160`,
`ripple.ts:85`) are the seam this plan builds on.

**Test constraint (current).** Unit suites (vitest) may be run while implementing. Playwright
and anything that drives the renderer may not: they need his GPU and render at about 1 fps
here. The documentation this plan produces lists, suite by suite, what was executed and what
was left for him.

---

## 1. What he approved

1. **Unlocks answer this room, and there is an upgrade to the tray capacity.** Not the 2D
   game's six, and not that list reshaped: he has rejected the 2D list as a source twice ("you
   go and steal the ideas from the 2D game; be creative"). **The unlock design itself is open:**
   he rejected the first draft of §5 outright and a genre-research pass is running, so §5 is a
   placeholder with what survives and what the redesign must settle. The tray upgrade (D2) is
   his and stands. **§5 is no longer a placeholder:** it is built and shipped (§5.4 is the
   catalogue as it stands, `skills.ts`), and where this section and §5 disagree, §5 is the
   current one.
2. **Unlocks live in a notebook you walk up to in the room, not a HUD panel.** §6.
3. **Achievements get names and a collection he can look back at.** §7.
4. **Repair (later, but it constrains this work): lenient — the row completes and is marked not
   tidy; repair is a reward, not a gate; one winding gesture with three preparations; a scuff
   gets coloured in with the marker.** Not implemented on this branch: today a row holding an
   unrepaired tape does **not** complete (`model.ts:226`). §14.2 states exactly what that will
   change underneath this plan, rather than claiming it is already insulated.

## 1.5 Decisions recorded in this revision

Each of these replaces a spec clause, so the next reader does not find two answers.

| # | Decision | Why | Supersedes |
| --- | --- | --- | --- |
| D1 | **The save is a snapshot of state, not a seed plus an action log.** **Named, because a reader would otherwise not notice them going:** FR-8's per-tape `velocity` (`spec.md:439`) is not stored, so a restored tape is at rest; and the ordered action log is not stored at all. | The loose tapes are Rapier bodies (`tape-physics.ts`); a log of actions cannot deterministically replay a physics board, and the log clauses predate the 3D port. A settled pose is the honest record of a physics body. | Every place the action log is part of the contract: `spec.md:436-452` FR-8 (its field list with `velocity` at `:439`, the log at `:441-442`, the replay-then-re-apply restore at `:444-446`, and the log-replay position check at `:450-452`), `spec.md:345` (after the first interaction the board is a function of seed **and** log), `spec.md:571-575` (FR-17's replay signature), and FR-20 at `spec.md:638-654`. All of it is marked superseded in `spec.md` when this lands. |
| D2 | **The tray goes from 5 to 8 outright**, keys 1–8, and the hint text changes with it. | A row is exactly 8 slots (`layout.ts:49`) and the tray is 5 (`tray.ts:18`), so a row costs two trips. | `spec.md:316` ("A 5-slot carry tray"), the hint at `game-tuning.ts:96`, `threejs/README.md:33-34` ("five-slot left-hand stack", "1–5"), and `tasks.md:621` ("the M4 5-slot tray"). |
| D3 | **No new global skill keys.** Whatever §5's redesign puts in the room is used at its own object with E, and M is mute. | An unlock that needs a hotbar is the HUD panel he rejected; the notebook (§6) is where unlocks are read. It also keeps E unambiguous: E acts on whatever the crosshair is on. | The whole of FR-7 and everything hanging off it: the six skills with their 10/20/35/40/120/200 thresholds, the 15 s / 60 s powers and the "Single HUD Skills panel" (`spec.md:422-435`), the 5-slot tray story (`spec.md:316`), and the skills-panel Esc row (`spec.md:496`). M was Misfile Finder's key and is free for mute. |
| D4 | **Progress moves out of the HUD into the notebook's *This run* page.** | He asked for a notebook, not a panel; the number belongs where the unlocks are read. | `spec.md:461` FR-11's "progress (correct / 512)" and "skills panel". The sound controls FR-11 names were never built: the mixer panel (`game-tuning.ts:80-94`) is five range sliders under a `<summary>` and has no toggle at all, which is why mute is new work (R17). The four station buttons were never built either. |
| D5 | **The banner shows the achievement's name on its first line and keeps the kind class.** `tests/e2e/rowcomplete.spec.ts:129`'s exact-text assertion is updated in the same commit, with a note saying why. | The name is the thing worth reading; the class is what the e2e test and the styling read. | Nothing; it settles R10 now instead of at test-writing time. |
| D6 | **The collection is lifetime, not per run.** Achievements earned, the notebook's *Collected* page and the unlocked list all survive "New game". New game resets the board, the tray and the run counters only. | He decided it. A collection that wipes itself is a run scoreboard, not a collection. | Nothing in the spec; it fixes the save's shape (§8: a `run` half and a `record` half) and R16 says which half each exit path clears. |
| D7 | **One counter per question, stated once.** `correct` is a seated tape whose group matches its row. `filed` is every seated tape, misfiles included. **Every unlock threshold and every count guard uses `correct`**; `filed` is only ever a display and the "has he done anything yet" guard on the two surface achievements. | Two words for one idea is how a plan drifts. `model.ts:267-281` computes both in one pass, with `misfiles = filed - correct`. | Nothing; it is the vocabulary the rest of this document uses. |
| D8 | **Unlock monotonicity lives in the loader, not only in the pure function.** The loader takes the stored `unlocked` list as truth and never recomputes it from `correct`. | A save with 3 correct filings and every unlock is legal, because he earned them in an earlier run and the collection is lifetime (D6). Recomputing on load would silently re-lock everything a pulled-back tape undid. | Nothing; it is what makes R2 true across a reload, and `save.spec.ts` asserts it. |
| D9 | **A rejected save is kept for one boot, then deleted.** The bad bytes are copied to `tidy-tapes-3d-save-v1-rejected`, the notice is shown, and the copy is deleted on the next boot. | One corrupt byte should not destroy hours with no export and no second slot. Keeping the copy for one boot leaves a recoverable file and still stops the notice becoming furniture. | R15's earlier "deleted when the notice is created". |
| D10 | **Sound and feel is its own step (§13), and its numbers are rules rather than adjectives:** pitch 0.9–1.1 per play, one-shots 80–200 ms with an attack under 5 ms, never the same recording twice in a row, a burst limiter, and categories with variants instead of 512 recordings. | Five recordings for 512 tapes is the audible version of the problem the save had: one asset pretending to be a system. The category approach is the one Unpacking used to get from 75,000 files to under 15,000 (§13.2). | `sfx.ts:3-9`'s "the random variation the 2D build applied per play is deliberately dropped here: a sound that cannot be reproduced cannot be asserted" — variation comes back, but as a seeded picker with a range the tests can assert, which is the part that comment was actually protecting. |
| D11 | **The skills are a spool economy with three permanent entries, and capacity is still not for sale.** One spool per finished row (`MAX_SPOOLS` = 64), a second tray at 6, a rolling cart at 16 and a bench lamp at 30 in that order, so the first thing he can afford is the one with a use; every entry permanent, no timers, no HUD panel, no entry stating a capacity, spent only at the notebook's order book. | He rejected the previous unlocks and never answered the redesign; Main took the decision on 7 Dec 2026 so the build was not blocked, recording that he never approved it. The shape follows his own D2 (capacity is not sold) and D3 (no new skill keys). | The whole of the previous §5's four unlocks, and `spec.md` FR-7's timed powers where they still stand. §5 records the reasoning and the one place the build departs from Main's wording. |

---

## 2. Current state, grounded

| Area | What exists on `b9ee10d` | What does not |
| --- | --- | --- |
| Unlocks | A scaffold only: `debug.ts:44` declares `skills`, `debug.ts:301-305` fills it from a hardcoded `['sort','stack','repair']` list, `debug.ts:106` exposes `unlockAllSkills()`. `input.ts:101` marks a "skills panel" row as `later`. | No unlock module, no thresholds, no evaluation, no effect in the room, no page. |
| Saving | `game-tuning.ts:75-78` keeps mouse sensitivity in `localStorage`; `game-tuning.ts:85-94` keeps the five mixer levels in `sessionStorage` (lost on reload). `model.ts:312-325` has `restore()`. `debug.ts:269` declares `waitFor('save.loaded')` as `() => true`, a placeholder that always passes; `debug.ts:21` declares `saveRejected` and nothing emits it. | No save file, no load on boot, no validation, no notice. Reload is a fresh board (`threejs/README.md`). |
| Achievements | `model.ts:121-126` exposes counts only; ids are private sets (`model.ts:200-203`). `shell.ts:622-641` turns a fired milestone into a banner (`hud.ts:124-137`) and a tier from the queue (`shell.ts:280`, `:636`, `:902`). | No names, no record of what was earned, no collection. |
| Tray | `TRAY_SLOTS = 5` (`tray.ts:18`). **The HUD builds its slot elements once at install from that constant** (`hud.ts:59-67`) and then indexes them per draw (`hud.ts:105-110`), so an 8-long tray state would index past the end and throw. In player mode the HUD tray is not drawn at all (`shell.ts:642-645` prefers `leftHand`), and `installLeftHand` captures the capacity in a closure at `shell.ts:242`, before any save could be read. The live tray state is `interaction.ts:390`, with the operations at `interaction.ts:748-825`. | Any capacity other than 5, and any capacity that changes during play. |
| Notebook | Nothing. Props live in `room.ts:1369` (`PROP_IDS` at `:469-484`) mounted on declared surfaces; stations at `layout.ts:215-220`; the one proximity precedent is the bench (`shell.ts:855-866`, `layout.ts:28`, `constants.ts:81-89`). | A prop, a reach, a page, an overlay. |
| Volume / mute | A mixer with master plus four channels (`game-tuning.ts:80-94`), read live by `sfx` through one gain closure, `createSfx(undefined, tuning?.gain)` (`shell.ts:271`, `audio/sfx.ts:253`), whose `gain` multiplies master by the channel (`game-tuning.ts:100-104`). `sfx.ts:247-251` exposes `play`, `unlock`, `dispose`. | Mute, a gain that is `muted ? 0 : level`, and any persistence past the tab. |

**The board's units, defined once** (every threshold below depends on these, so they are stated here and nowhere else):

- **slot** — one of the 8 positions in a row (`SLOTS_PER_ROW`, `layout.ts:49`).
- **row** — 8 slots in one bay, holding tapes of one group (`layout.ts:49-52`). 64 rows.
- **bay** — the shelf opening a row sits in. 64 bays, one row each, 0 decor
  (`tests/unit/room.spec.ts:163`).
- **group** — one colour crossed with one symbol: 8 x 4 = **32 groups** (`layout.ts:54-57`), 16
  tapes each. A group's tapes belong in its **two** rows, one on each wall (`layout.ts:155-177`).
- **block**, which this branch also calls a **cabinet** — **four consecutive rows on one level of
  one wall** (`CABINET_BLOCKS`, `model.ts:51-77`). 16 blocks, 32 tapes each. They are one thing:
  the model's milestone is named Cabinet and is keyed by block index (`model.ts:255`), so this plan
  says "block" and only says "cabinet" when it names the milestone.
- **level** — one shelf height on one wall: 8 rows = 64 tapes (`layout.ts:102-105`). **Four levels
  per wall, two walls**, so "one level = 8 rows = 64 tapes" is a statement about one wall. The
  room's 64 rows are eight levels' worth across the two.

**The room's measurements**, used throughout §5 and §7, read from source:

- Room 8.0 x 7.0 x 3.2 m (`layout.ts:15`); eye 1.62 m (`layout.ts:25`); walk 2.6 m/s
  (`constants.ts:71`); reach 1.05 m (`drag.ts:31`), so every row must be approached to arm's
  length.
- Two walls: right at x 3.7, back at z -3.31 (`layout.ts:108-109`); four levels and eight
  windows per level on each (`layout.ts:102-105`); right levels at 0.82 / 1.2 / 1.58 / 1.96 m.
  With `rowY` (`layout.ts:111-113`) and a 0.138 m tape at the default 150% (`layout.ts:44-45`),
  the top right row's centre is **2.054 m** (0.43 m above the eye) and the bottom right row's
  **0.914 m** (0.71 m below).
- **One level = 8 rows = 64 tapes; one block = 4 rows = 32 tapes; 16 blocks in the room**
  (`tests/unit/model.spec.ts:63-74`, `tests/unit/layout.test.ts:55-57`, `tests/unit/room.spec.ts:163`:
  64 bays, 64 rows, 0 decor). The prose is stale in three places and none of it is used here:
  66 bays and 18 blocks (`spec.md:132-133`, `plan.md:234`, and the code comment at
  `constants.ts:20`), and the claim that only 24 groups cross walls while 8 own two right-wall
  windows (`spec.md:129-131`), which contradicts the all-groups-cross premise the code implements.
  Every count in this plan was checked against the branch, not against the prose.
- 64 rows, 8 slots each. The slot pitch is 0.0175 m **times the tape-size scale** (`layout.ts:50`),
  so 0.026 m at the default 150%, and the 0.14 m row length at `layout.ts:52` is the unscaled
  constant. Two rows per group (`layout.ts:57`), **32 groups** (8 colours x 4 symbols,
  `layout.ts:54-56`), and **every** group takes one row on each wall (`layout.ts:155-177`), so every
  group's second row is a crossing away. `test-plan.md:66`'s "groups 0-23 span both walls" is stale
  too.
- 512 tapes, 143 loose at the start (`constants.ts:16,24-28`), 56 damaged (`constants.ts:31-32`),
  stacks up to 8 (`layout.ts:265-269`). Row tags are 0.030 x 0.058 m (`room.ts:907`).
- **The player's build has no desk.** `main.ts:110` sets `playerCamera` true on the plain page,
  `shell.ts:137` passes it as `openRoom`, `room.ts:1608` makes the desk an empty group, `:1633`
  deletes the `desk` surface and `:1634` builds props without the desk's four (desk-lamp,
  book-lower, book-upper, mug). The desk and its piles exist only in preset and probe mode, which
  is what the e2e suites boot.
- In player mode `startOnFloor` is true, so all 143 loose tapes scatter into **one** floor patch:
  `floor-centre`, 3.8 x 2.5 m at (0.05, 0.29) (`layout.ts:271-275`, selected at `worldgen.ts:307`).
  Its centre is ~3.8 m from the nearest right-wall row, **1.5 s** at walk speed.
- The two side tables are built in **both** modes (`room.ts:1613`): `side-left` (-3.1, 0.74, 1.2)
  and `side-right` (1.05, 0.74, 2.3), each 0.7 x 0.6 m with its top at 0.74 m (`layout.ts:273-274`).
  In player mode nothing is scattered onto either, so both are clear furniture.
- The defect marks are unlit: the three pools are `MeshBasicMaterial` (`cassettes.ts:162-167`), so
  no lighting value changes how a defect reads.

---

## 3. Requirements

**Unlocks**

- **R1** A pure module `game/skills.ts` holds the unlock catalogue. Each entry carries `id`,
  `name`, `unlockAt` (a count of correct filings), and **`unit`** — a string naming the piece of
  this room the threshold derives from, with its `file:line` — so the code says why 8 and not 10.
- **R2** **Unlocked is stored state and monotonic.** The save holds the set of unlocked ids; the
  evaluator is a pure function `newlyCrossed(correct, alreadyUnlocked) -> id[]` that returns only
  ids crossed for the first time. Nothing ever re-locks: a correct tape pulled back off a shelf
  lowers `progress().correct` (`model.ts:334`), and the unlock stays. The notebook shows it as
  unlocked, and its object stays in the room.
- **R3** An unlock whose effect is a room object spawns that object; an unlock whose effect is a
  number changes that number. No unlock adds a HUD element. (The catalogue declares each entry's
  effect as `object` or `number`, so a test can check the claim without a renderer.)
- **R4** A notebook object stands in the room and opens with E, not from a HUD button. Its pages
  are *Unlocks* (every entry, unlocked or not, with the plain-words condition for a locked one),
  *Collected* (§7), and *This run* (correct / 512, rows, groups, cabinets, misfiles, play time,
  whether the save is current — D4).
- **R5** **Capacity is one derived number, computed before the HUD exists.**
  `capacity = BASE_TRAY_SLOTS (8, D2) + one per unlock in the catalogue that grants one`; v1 grants
  none, so every run starts at 8. `installHud` takes it as an option (`hud.ts:43`) and builds that
  many slot elements (`hud.ts:60` today builds a fixed `TRAY_SLOTS`); `installLeftHand` takes a
  `capacity()` getter rather than the value captured at `shell.ts:242`, so its "Left hand n/8"
  title follows the number; `interaction.ts:390` holds the live tray, so it takes the capacity too,
  and `interaction.ts:748-825` clamps to it; `hud.tray` renders `state.slots` against the built
  count and raises a named error if the state is longer than the DOM, instead of indexing past the
  end (`hud.ts:105-110`). `hud.grow(n)` is built only if §5's redesign ships a capacity unlock; it
  is not needed at v1. The number keys bound at `shell.ts:720` become 1–8, and the in-game hint
  (`game-tuning.ts:96`) and `threejs/README.md:34` follow (D2).
- **R6** **No new panel**, which is not the same as no DOM change. The only DOM the HUD gains
  lives inside elements it already has: the tray may grow inside its existing container
  (`hud.grow`, R5), the banner gains a name line (R10), and the existing hint line changes its
  numbers (`hud.ts:112-122`, D2). Nothing new appears outside the notebook: no panel, overlay,
  button or counter. That is the line R3, R5 and R6 all mean.

**Achievements**

- **R7** A pure module `game/achievements.ts` holds a fixed catalogue. Each entry is an **act**:
  id, name, one line, a predicate over the input in §7, and a `reads` list naming the input
  fields it uses. **The `reads` list is checked against the code, not asserted:** the test runs
  each predicate against a `Proxy` that records every property path touched, and asserts the
  union of recorded paths equals the declared field set — so a field nothing reads fails, and so
  does an entry whose `reads` list is out of date. Each counter an act reads also gets its own
  **reducer test**, because that is where the real bugs are: what counts as a hand-filed row,
  how the five metres in `longCarryFiled` is measured, what "recovered" means for
  `misfileRecovered`. The input is exactly what an entry can read and nothing else: `correct` is
  not in it (no act is about a number that can fall), and neither is `misfiles`, which the *This
  run* page reads straight from `progress()` (`model.ts:267-281`).
- **R8** The model accepts milestone records on load:
  `restoreMilestones({ rowIds, groupIds, blockIds, jobComplete })` — the same four sets
  `recordMilestones` keeps (`model.ts:243-265`: `rowMilestones`, `comboMilestones`,
  `cabinetMilestones`, `jobComplete`), as ids rather than counts, because counts are derived from
  the arrays and cannot disagree with them. It is the one model change, and it is load-bearing:
  without it a reloaded run whose row is refilled fires that row's milestone again, which
  `spec.md:330-332` forbids. No predicate reads the ids; the loader is their only consumer.
- **R9** **Four triggers, not one.** The milestone seam (`shell.ts:622-641`) is the obvious one and
  it is not enough: four of the eleven acts fire where no milestone does. Achievements are
  evaluated after (a) every successful filing, whether or not it completed anything (the seam is
  that path, and the milestone case is a subset of it), (b) every unfile — `onUnfile`,
  `shell.ts:609-613`, for Second Thoughts, (c) every tray change — `onTrayChange`,
  `shell.ts:642-645`, for Three to Fix — and (d) **never at load**: a restore re-reads the earned
  list and evaluates nothing. `clear-floor`, `two-walls`, `top-and-bottom` and `long-way` all arrive
  through (a) on filings that record no milestone. The sound is the tier the queue already plays
  (`shell.ts:636`
  pushes, `:902` ticks); this plan adds no second push to it, and its only `sfx` change is the mute
  pair in R17. A boot that replayed eleven earned achievements as eleven chimes would sound like a
  playback, which is why (d) exists. **Naming hazard:** `shell.ts:280` already binds `achievements` to the sound
  queue, so the collection module and its local are named `collection`.
- **R10** Per D5: the banner's first line is the achievement's name, the kind class is
  preserved, and `tests/e2e/rowcomplete.spec.ts:129` is updated in the same commit with a note.
- **R11** A milestone that fires with no catalogue entry still shows its banner and sound; the
  collection lists only catalogue entries. **The banner's first line is defined in that case**
  too: it keeps the kind text the room already prints ("row complete", "cabinet complete") and
  the second line carries the act ("a row is tidy"), so the name line is never empty and D5's
  rule holds for catalogued and uncatalogued milestones alike.

**Saving**

- **R12** One `localStorage` key, `tidy-tapes-3d-save-v1`, holding the run **and** the settings —
  the mixer levels and mouse sensitivity move into it from `game-tuning.ts:75-78,85-94`. Contents
  in §8. No 2D key is read or migrated (`spec.md:58`). A snapshot, not a log (D1).
- **R13** **The save is read before the board is built, and the capacity travels with it.**
  `main.ts:104-113` reads and validates the key, derives the capacity from the unlocked set, and
  calls `bootGame` with the saved seed, the saved `startOnFloor` and that capacity — `ShellOptions`
  (`shell.ts:120`) gains `trayCapacity`, because the HUD is built inside boot (`hud.ts:43`,
  `shell.ts:242`) and reads the number at that moment. `generateBoard(seed, startOnFloor)`
  (`shell.ts:169`, signature at `worldgen.ts:193` — the second argument changes the board, so the
  rebuild must pass the same value; **one name for it everywhere: `startOnFloor`**, which player
  mode derives from the camera parameter today). The random per-boot seed at `main.ts:111` becomes
  the fallback when there is no save.
- **R14** Save automatically: debounced 400 ms after a change that matters (filing, unfiling,
  tray load/unload, an act recorded, an unlock, a switch flipped, a setting changed); **once the
  pile stops moving**, which is the trigger that matters because the save holds settled poses:
  `onPhysicsImpact` (`shell.ts:792-803`) arms a 400 ms timer, and the timer arms the same debounce
  only when no loose tape reports `moving()` (`tape-physics.ts:211-214`). `tape-physics.ts` has no
  settle callback, so this is a poll on `moving()`, not a new event. **The debounce is what keeps
  the write off the landing frame**: 60-90 KB of JSON written synchronously as tapes hit the floor
  is a hitch at exactly the wrong moment, so consecutive settles and ordinary changes inside the
  400 ms window coalesce into one write. `visibilitychange` to hidden bypasses the debounce and
  writes immediately, because there may be no next frame.
- **R15** A save that fails validation is **kept for one boot, not thrown away** (D9): the bad
  bytes are copied to `tidy-tapes-3d-save-v1-rejected`, the run key is removed so a fresh board
  starts, a visible notice says so, `__TIDY_DEBUG__` emits `saveRejected` (`debug.ts:21`), and
  `waitFor('save.loaded')` stops being hardcoded `true` (`debug.ts:269`). The `-rejected` copy is
  deleted on the next boot, so the same bytes cannot produce a second notice and the notice does
  not become furniture. He has no export and no second slot, so the copy is the only thing that
  makes a corrupt save recoverable.
- **R16** **Two exits, and the order inside each one, because a reload fires the flush.**
  "New game" (`game-tuning.ts:62`) clears **the `run` half only**: the board, the tray and the run
  counters go; **the settings, the volumes, mute and the whole collection stay** (D6). Set an
  in-memory `saveSuspended` flag, then write the save back with an empty `run` and the `record`
  half and settings intact (or delete the key if both are empty), then reload. Every flush path
  returns early while `saveSuspended` is set, so the `visibilitychange` the reload itself fires
  cannot rewrite the run that was just cleared. "Apply size" (`game-tuning.ts:66-73`, a
  `location.assign`) is the opposite case and wants the write: flush the whole save synchronously,
  then navigate.

**Audio**

- **R17** **Effective gain is `muted ? 0 : level`.** Mute is its own boolean in the save; mute
  never writes a slider, so the five stored levels are untouched and unmuting returns to exactly
  what he set. M is the key (free since D3); the boombox (`room.ts:478`) stays a prop and is not
  the control. **`sfx`'s construction changes:** `createSfx` today
  takes one gain closure (`shell.ts:271`, `audio/sfx.ts:253`, `game-tuning.ts:100-104`) and it takes
  the pair instead — the mute flag plus the five levels — so silence is decided where the gain is
  read and nothing has to zero a slider to get it.

---

## 4. Out of scope

- The repair loop, the bench machines, the winding gesture, the marker. Only `tapeNeedsRepair`
  is read.
- Changing the completion rule. That is the repair task's change; §14.2 says what it will move.
- A second save slot, cloud save, export/import, or save-file UI beyond the notice.
- Redesigning the room, the look, the lighting, the ink pass, the station presets.
- Anything that changes how fast the player walks, or moves a tape without a hand. §5 says why.
- Automation that sorts tapes for the player.
- Any branch other than `threejs-experiment`, read or written; any touch of his machine, its
  files or its browser. Committing and pushing to `threejs-experiment` **is** authorised (§12).

---

## 5. The skills — decided by Main, not by him

**Status: built (T4.3a, T4.3b).** He rejected the previous version of this section, was asked
twice for a direction, and never answered. Main took the decision on 7 Dec 2026 rather than leave
the build blocked, on the grounds that it is a reversible design detail inside work he had already
authorised, and that he would be told it is built this way so he can cut or add. **He has not
approved any of it.** The two things in §5.2 are his, and the catalogue was written to sit inside
them rather than around them.

### 5.1 What was wrong with the version he rejected

Recorded so the next draft does not repeat it:

- **All four were passive aids** — a lens, a chart, a lamp, a wider tray. Each removed a friction
  and none changed what the player could *do*.
- **No currency and no choice.** Every unlock arrived by itself at a filing count, so earning one
  was never a decision, and two players could not end a run with different rooms.
- **Three of the four were information overlays** with a prop in front of them, which is the HUD
  panel he rejected wearing a costume.
- One complaint from the genre's own players that the redesign must respect: **they dislike timed
  abilities on a cooldown, because the timer turns relaxing sorting into rushing.** Any timed
  ability in the next draft has to answer that directly.

### 5.2 What survives regardless, because he decided it

- The **tray holds 8 from the start** (D2), for everyone, with no unlock: capacity is not
  something the redesign can sell. If it wants a capacity unlock it has to argue for a ninth slot.
- The **notebook** as the place unlocks are read (§6), and the rule that no unlock adds a HUD
  panel (D3, D4).
- **Nothing the player carries may be anything but the tray.** The left hand *is* the tray
  (`game-tuning.ts:109`, `shell.ts:242`), so a bought thing has to be the tray or be somewhere in
  the room. This is what decides the shape of both containers below.

### 5.3 The room's frictions, measured — inputs the redesign has to answer

Facts about this board, not proposals. Kept so the next draft starts from numbers instead of
taste:

| Friction | The measurement |
| --- | --- |
| Identifying a row from a distance | a tag is 0.030 m (`room.ts:907`); at FOV 60 and an 800 px tall viewport that is **13.9 px at 1.5 m and 6.9 px at 3 m**. The repo's only legibility budget is tape width at 900 mm, minimum 55 px (`layout.ts:262-264`), and nothing establishes that 13.9 px of tag is identifiable, so the tag is only readable close to the row and any claim about reading it at a distance has to name its basis (§5.5) |
| Knowing where a group's *other* row is | 64 rows on two walls; every group is one row on each wall (`layout.ts:155-177`), so its second row is always a crossing away |
| Carrying | a row is exactly 8 slots (`layout.ts:49`); the tray is 5 today (`tray.ts:18`) and 8 after D2, so a row costs two trips today and one after. Nothing in §5.4 changes this number: the second trip is the hand's size, not the room's |
| Which tape needs the bench | 56 tapes carry a defect (`constants.ts:31-32`); the mark is drawn on the tape but is small and low-contrast at a metre |
| The walk itself | a crossing is ~5.4 m, **2.1 s** at 2.6 m/s (`constants.ts:71`); the room is 8 m wide (`layout.ts:15`). Transport is not the dominant cost |
| Digging the bottom out of a stack | stacks run to 8 (`layout.ts:265-269`), and his D2 decision of 30 Nov 2026 makes "lift one tape, discover another" core identity |
| Aiming at one slot in a dense row | 8 slots over 0.21 m at the default 150% (`layout.ts:49-52`, pitch x scale), with a crosshair and no cursor; the tray's batch drop already fills free slots in order (`tray.ts:103-117`) |
| Deciding where a tape belongs | the game |
| Height | a 1.05 m reach (`drag.ts:31`) from a 1.62 m eye (`layout.ts:25`) reaches the top row at 2.054 m from 0.95 m away, so the top shelf is an aiming problem, not a reach problem — the arithmetic that killed a step-stool answer |

### 5.4 The catalogue, as built

**The currency is a spool, and there is one per finished row.** `SPOOLS_PER_ROW = 1` and the
ceiling is the board: `MAX_SPOOLS = ROWS.length` = 64 ever, in whatever order he works
(`skills.ts:26-31`). The payment is the row milestone the model already records once
(`model.ts recordMilestones`), so a row broken and rebuilt pays once. Since T9.1 the income is a
**set of paid row ids** (`record.paidRows`) rather than a running total: paying is a membership
test, so every writer can pay and none can pay twice — including the debug door's `fileTape`,
which used to write a total the next boot rejected. It lives in the `record` half of the save, so
"New game" keeps it and a row re-filed in the next run pays nothing (D6, R16).

| # | Entry | Cost | What it is | What it answers (§5.3) |
| --- | --- | --- | --- | --- |
| 1 | **Second tray** | 6 | a tray table in front of the back shelves: a place to put tapes down near the far rows | "knowing where a group's other row is": the far wall gets somewhere to put tapes down that is not the floor. **Not a trip**: the hand holds 5 and a row is 8, and after D2 a row is one trip with or without it |
| 2 | **Rolling cart** | 16 | a rolling cart beside the right-hand shelves, to stage a row's worth of tapes by the wall he is working | "carrying", as a place to stage a row beside the wall rather than carrying it. **Not a trip**, for the same reason: the second trip is the hand's size |
| 3 | **Bench lamp** | 30 | a warm lamp on a stand behind the bench; light, no rule | nothing, and it says so: it is the one entry bought for the room rather than for the hands |

Prices total 52, and the order is the price order, so the first entry he can afford is the one that
does something. **They are even on purpose:** income arrives in twos — a group is two rows — and an
odd price makes the "N more" line jump by two against an odd target. The purchases land around
rows 6, 22 and 52 of 64, which leaves the back half of the board with something still coming; the
first pass (7, 9, 12) exhausted the shop at row 28 and opened with the lamp, which does nothing.
Re-pricing is safe by construction, because
what was spent is derived from the flags and this table rather than stored beside them
(`spoolsSpent`), so a price change re-prices every copy already sold instead of leaving two saves
disagreeing about what they own. A rise can never invalidate a save either: the balance clamps at
zero (`spoolsBalance`).

**The earning is said out loud (T9.3).** A finished row's banner carries `+1 spool` on its second
line, and a purchase lands with the seat sound rather than only a line of text: the shop is not
discoverable if the currency is invisible.

**Where it is spent: the notebook's order book (§6), and nowhere else.** There is no HUD panel and
no hotbar (D3, D4). Until the order book lands in step 5 the only door is the debug surface
(`__TIDY_DEBUG__.buySkill(id)`, `unlockAllSkills()`), which goes through the same `buySkill` the
order book will call, so a price can never be argued with in one place and honoured in another.

### 5.5 What the shop refuses

- **Capacity.** D2 stands: the tray is 8 for everyone, `CAPACITY_UNLOCKS` stays empty, and the two
  containers are room furniture that holds tapes the player carried there himself. **No entry
  states a size at all** — `SkillEffect` is `{ kind: 'storage' }` or `{ kind: 'light' }` and a test
  fails if an entry grows a number. The 5 to 8 change is its own unbuilt piece of work and this
  section does not do it.
- **Timers.** Nothing here expires, cools down or is held for a number of seconds. Every entry is
  permanent, which is the direct answer to the genre complaint in §5.1.
- **Legibility claims.** The lamp is not sold as making a defect easier to see. It could not: the
  marks are unlit `MeshBasicMaterial` pools (`cassettes.ts:162-167`), so no lighting constant
  reaches them, and the entry's line says "a warm lamp on a stand over the bench" and nothing
  about reading.
- **The three refusals the rejected draft already made:** the walk is the game, a stack you can see
  through is not a stack, and nothing tells you where a tape belongs.

### 5.6 The one place the build departs from Main's wording

Main's design was "a rolling cart that holds twenty tapes for 4 spools, a second tray on the far
wall for 3, and a lamp on a stand for 3", with the second tray following "the same rules as the
tray". (Neither the count nor those prices shipped: the entries state no capacity at all, and the
prices are §5.4's.) The cart and the tray are built as **flat tops that tapes rest and stack on**, not as slot
containers with the tray's five-slot, key-numbered, batch-drop rules.

The reason is §5.2: a slot container the player loads with keys is a second carry tray, and the
left hand is the tray. A flat top is furniture — you put tapes down on it and pick them up again —
which is what "staged beside the shelves" needs and what the rest of this room already does with
stacks. It also needed no new rule: the interaction's drop test finds the surface, so a tape
dropped on the cart lands on it (`surfaceTopUnder`, `interaction.ts`).

If he wants the slot rules, the work is: a slot layout per container, a save field for what is
parked where, a drop target that resolves to a slot rather than a surface, and a rendering pass for
the parked tapes. It is not a small change and it is his call, not a detail to be assumed.

### 5.7 Still open

- **Placement of all three props is mine and a first pass** (`SKILL_SURFACES` in `layout.ts`, and
  the lamp's post in `room.ts`). The cart stands at (2.2, −0.55), the second tray at (−2.75,
  −2.65), the lamp behind the bench at (3.3, 2.4). The room's own tests prove they stand on the
  floor and keep out of the desk and the two side tables; whether they are where he wants them is
  a matter of looking.
- **The prices** (6, 16, 30) are decided (three reviewers, 7 Dec 2026) and still tunable after he
  plays it.
- **The lamp's switch.** It is lit whenever it is owned. A switch is not built, and `switchedOn`
  in the save is the field it would use.

---

## 6. The notebook

**What it is:** a prop mounted on a declared surface, with a proximity reach — the bench's
mechanism (`shell.ts:855-866`), not a new one.

**Where:** **on the `side-right` table**, (1.05, 0.74, 2.3), 0.7 x 0.6 m of clear top
(`layout.ts:273-274`, built in both modes at `room.ts:1613`). The desk is not an option: the
player's build has no desk at all (`room.ts:1608,1633-1634`), and in player mode nothing is
scattered onto the side tables, so the top is empty when he walks up. **No keep-out is needed and
none is added.** The keep-out type only knows `'desk' | 'floor'` (`constants.ts:102`) and
player-mode scatter is a single floor patch (`worldgen.ts:307`), so the union does not grow: that
problem existed only because the earlier draft put the notebook on the desk. In preset and probe
mode the scatter can still drop tapes on that table; that mode is the e2e harness, not the
player's build, and this plan adds nothing for it. `side-left` (-3.1, 0.74, 1.2) is the swap if he
prefers the other table: one coordinate, no other change.

`tests/unit/room.spec.ts:49-50` asserts the props' ids equal `PROP_IDS` **and that there are
exactly 14 of them**, so the notebook — and any prop §5's redesign adds — must be added to
`PROP_IDS` (`room.ts:469-484`) and both assertions updated (§11). `:101-110` asserts no two props'
boxes overlap, so the notebook must also clear the plant nearest that table. In player mode ten of
the fourteen props are built (`buildProps(..., includeDesk = false)`), so the notebook makes it
eleven there.

**Enter:** stand within `NOTEBOOK_REACH_M` (1.2 m, the bench's reach) and press E with the
crosshair on it. The overlay opens; the camera does not move. **Exit:** Esc, or walking out of the
reach. **The player can always walk** — the notebook does not freeze movement, and leaving the
reach closes it, which is the same rule the bench uses. While it is open, E and the number keys
are ignored by the room so they cannot collect or file behind the page, and the held tape stays
held (`spec.md:328-329`'s rule). Esc closes the notebook before it cancels a drag (the ordering
`tests/unit/input.spec.ts` already asserts for panels).

**The pointer is released on open and taken again on close (T9.3).** A locked pointer hides the
cursor and sends every mouse event to the canvas, so without this the Buy buttons and the tabs
could never be clicked — the page would render and be unusable. `openNotebook` exits the lock and
remembers whether it was held; `closeNotebook` requests it again, and only if it was.

**Pages:** *Unlocks* (R4), *Collected* (§7), *This run* (D4: this is where progress lives now).
Styling is plain DOM in the spirit of `hud.ts:48-79`; it is a look decision for the approved look
gate. The page never covers the tray.

**If the redesign keeps a chart-like answer it is read at its own prop**, not in the notebook: it
would be the only place a player could see where a group's two rows are without walking to them.
Whether it exists is §5's call.

---

## 7. Achievements: things he did, kept

The rule for an entry: he could tell someone about it. "I finished eight rows" is a counter with a
sound; "I got the whole floor clear" and "I spotted a misfile and pulled it back out" are things
that happened.

**Predicate input** (the whole contract; R7 makes every field load-bearing):

```ts
interface AchievementInput {
  progress: { filed: number };
  milestones: { jobComplete: boolean };
  loose: { onFloor: number };
  tray: { damaged: number; capacity: number };
  acts: {
    everMisfiled: boolean;           // a tape was filed into a wrong row at some point this run
    misfileRecovered: number;        // tapes unfiled while seated in a wrong row
    handFiledRows: number[];         // rows completed with no tray filing
    batchRows: number[];             // rows completed by one batch drop
    stackRows: number[];             // rows completed entirely from one stack
    longCarryFiled: number;          // filings where the tape was picked up >5 m away
    wallExtremes: { right: { top: boolean; bottom: boolean }; back: { top: boolean; bottom: boolean } };
  };
}
```

One property of this contract is deliberate: `acts.everMisfiled` is **cumulative**, which is what
makes Clean Finish a thing he did rather than a free rider on Full House. `progress.filed` is
current, recomputed over the board (`model.ts:267-281`). The *This run* page also shows `correct`
and `misfiles`, both current, but neither is in this input: no act is about a number that can fall,
and putting them here would force R7's every-field-read test to keep an exemption list.

| id | Name | What he did | Reads |
| --- | --- | --- | --- |
| `second-thoughts` | **Second Thoughts** | noticed a tape sitting in a wrong row and pulled it back out | `acts.misfileRecovered` |
| `by-hand` | **By Hand** | finished a row with all eight tapes carried in his hand, never the tray | `acts.handFiledRows` |
| `one-trip` | **One Trip** | filled a whole row from a single tray load | `acts.batchRows`, `tray.capacity` |
| `one-stack` | **One Stack** | filled a row entirely from a single stack — eight tapes that were lying on top of each other when he started | `acts.stackRows` |
| `clear-floor` | **Clear Floor** | got every tape off the floor | `loose.onFloor`, `progress.filed` |
| `two-walls` | **Two Walls** | filed into a row on each of the room's two walls in one run | `acts.wallExtremes` |
| `top-and-bottom` | **Top and Bottom** | filed into a wall's highest row and its lowest row | `acts.wallExtremes` |
| `long-way` | **The Long Way** | carried a tape more than five metres by hand and filed it | `acts.longCarryFiled` |
| `three-to-fix` | **Three to Fix** | had three damaged tapes in the tray at once, on their way to the bench | `tray.damaged` |
| `full-house` | **Full House** | finished the whole board | `milestones.jobComplete` |
| `clean-finish` | **Clean Finish** | finished the whole board without ever filing a tape into a wrong row | `milestones.jobComplete`, `acts.everMisfiled` |

Eleven entries, one the ending and one a clean run of it. Every field of the input is read by at
least one entry. There is no desk achievement, because the player's build has no desk (§2): the
earlier draft's "Desk Again" would have fired on the first filing, since `loose.onDesk` is always
zero there. Clear Floor still requires `progress.filed >= 1`, so a board that happens to start
with an empty floor is not an award.

**The collection:** the notebook's *Collected* page. Earned entries show the name, the line, and
the moment ("earned at 137 tapes, 22 minutes in"). Unearned ones show a sealed line and the act in
plain words, so the page doubles as a map of what is left. Order is catalogue order; entries
earned since the page was last opened carry a **new** mark, and that mark is real: the save
carries `notebook.lastOpenedAt`, written when the page closes.

**Persistence:** the earned list (id, order, correct count, play seconds) is in the save, and the
act log is saved with it so an act recorded before a reload still counts. Re-earning is impossible
by construction: evaluation is set membership, and `model.ts:20-25` guarantees a milestone fires
once per run. `one-stack` reads the **generated** board's chains (`worldgen.ts:368`), not the
mutated one — a filed tape's `supportId` is cleared (`model.ts:306`) — so the roots are captured
at boot from the seed, which reproduces them on every load.

---

## 8. The save

**Key:** `tidy-tapes-3d-save-v1`, one key for the run and the settings (R12), plus a sibling
`tidy-tapes-3d-save-v1-rejected` that holds a rejected file for exactly one boot (R15).
**Version:** 1.
**Written:** on the triggers in R14. **Read:** in `main.ts`, before `bootGame` (R13).

```ts
export interface SaveFile {
  version: 1;
  savedAt: number;
  tapeSizePercent: number;      // TAPE_SIZE.percent (layout.ts:36-45); a mismatch is rejected
  seed: number;                 // generateBoard takes both (worldgen.ts:193)
  startOnFloor: boolean;        // the flag shell.ts:169 passes today, derived from the camera parameter

  run: {                        // cleared by "New game" (D6, R16)
    playSeconds: number;
    tapes: Array<{
      id: number;                 // 0..511
      state: 'shelved' | 'loose' | 'repair';
      row: number | null;         // 0..63
      slot: number | null;        // 0..7
      defect: 'rewind' | 'sticker' | 'paint' | null;
      repaired: boolean;
      pose: [number, number, number, number, number, number, number] | null; // settled pose, loose only
      supportId: number | null;   // the tape it rests on, loose only
      surfaceId: string | null;   // one of SURFACES ids (layout.ts:278-285)
    }>;
    tray: Array<number | null>;   // length must equal the capacity derived from record.unlocked
    acts: AchievementInput['acts'];
    milestones: { rowIds: number[]; groupIds: number[]; blockIds: number[]; jobComplete: boolean };
  };

  record: {                     // survives "New game" (D6)
    unlocked: Record<string, boolean>;   // monotonic (R2); capacity is derived from this
    switchedOn: Record<string, boolean>; // which unlock objects are switched on, by id
    achievements: Array<{ id: string; at: number; correct: number; playSeconds: number }>;
    notebook: { lastOpenedAt: number };
  };

  settings: {                   // his preferences: neither half clears these
    muted: boolean;
    volumes: Record<'master' | 'tape-pickup' | 'tape-impact' | 'tape-clack' | 'tape-seat', number>;
    sensitivity: number;
  };
}
```

Four shape decisions worth naming. **Capacity is not stored**: it is derived from `record.unlocked`
(R5), so the tray length and the unlock list cannot disagree. **Milestones are stored as ids, not
counts**, matching `restoreMilestones`'s four arguments (R8). **There is no `held` state**: a tape
in his hand is written as `loose` at its settled pose, so nothing would ever write `held` and the
enum does not carry it. **The defect ids map to what he sees**: `rewind` is a slack ribbon pulled
out of the shell, `sticker` a torn label corner, `paint` a scuff decal (`cassettes.ts:10`, pools at
`:162-167`).

**Load order**, which is also why the capacity has to arrive as an argument:

1. `main.ts` reads the key and validates it (`main.ts:104-113`).
2. Capacity is derived from `record.unlocked` (R5) — there is nothing stored for it to disagree
   with.
3. `bootGame({ container, seed, playerCamera, trayCapacity })`. `ShellOptions` (`shell.ts:120`)
   gains `trayCapacity`, because `installHud` (`hud.ts:43`, slots built at `:60`) and
   `installLeftHand` (`shell.ts:242`) are built **during boot** and read the number at that moment.
   A capacity applied after boot would arrive too late.
4. Inside boot, after `generateBoard(seed, startOnFloor)` (`shell.ts:169`) and `createModel`:
   apply each tape's mutable fields and, for a loose tape, its settled pose and support → re-seat
   shelved tapes with `model.restore` (`model.ts:312-325`, which bypasses the filing rule by
   design) → `restoreMilestones` → tray contents → switches, acts, achievements, notebook mark,
   settings. Nothing is pushed onto the tier queue (R9), and no milestone re-fires.

**Validation, structural, and only what can actually run** (supersedes `spec.md:447-449`'s list
where it differs):

- Every tape: id an integer in range, no duplicate id, state in the enum, row and slot in range
  when set, no slot holding two tapes, defect in the set, `repaired` a boolean.
- The tray: length **equal to the capacity derived from `record.unlocked`**, every id a real tape,
  no id both in the tray and seated in a row, no duplicates.
- Milestones: `rowIds` in 0..63, `groupIds` in 0..31, `blockIds` in 0..15, no duplicates within a
  list, `jobComplete` a boolean.
- `tapeSizePercent` equal to `TAPE_SIZE.percent` at load (`layout.ts:36-45`, which the `?tapeSize`
  parameter sets): every stored pose is in metres at that scale, so a save written at one size and
  loaded at another is rejected rather than rescaled.
- A missing `record` half is legal and treated as empty (a save written before the first
  achievement); a missing `run` half is the state "New game" leaves behind (R16).
- Poses: seven finite numbers, quaternion normalised within 1e-3.
- Support: `supportId` names a tape that is itself loose or null, no cycles, chain length within
  `STACK_LIMITS.maxHeight` (`layout.ts:265-269`); `surfaceId`, when set, is one of `SURFACES`.
- Unknown unlock, achievement, defect or version → reject. Any failure: the bytes are copied to
  `tidy-tapes-3d-save-v1-rejected`, the run key is removed, a fresh board starts and the notice is
  shown; the copy is deleted on the next boot (R15, D9).

**What this validation does not cover, said plainly.** It is a check of the file's own structure.
It cannot tell whether a restored pose is inside a table, under the floor, or floating, because
that needs the room's geometry and the walker's collider set at load time, and the existing
`supportGraphSchema` (`layout.ts:294-324`) cannot stand in: it checks surface ids, layer shape,
height and duplicates, and has no geometry, no containment and no y. Nor does it check that a
stack is stable. Those are left to a visual check on his machine, listed in §11. There is no
"clamp y to the surface" step, which would contradict `supportId`: a tape resting on another tape
is not on the surface.

**Not saved:** camera pose, player position, a held tape (saved as `loose` at its settled pose),
the notebook's open state, the ripple, and **velocity**: FR-8 lists `velocity` as saved content
(`spec.md:439`) and this snapshot drops it on purpose, so a restored tape is at rest (D1).

**Known cost:** 512 records with a pose each is roughly 60-90 KB of JSON, inside `localStorage`'s
5 MB, written on a debounce. If it measures slow on his machine, the fallback is to write only the
tapes whose state differs from the seed's, which is smaller than it sounds because the generator
reproduces the rest.

---

## 9. Volume and mute

**Status: built (T7.1).** R17's rule is in the panel, the flag is in the save, and **M** is the key.
The mixer's section now carries a *Muted* checkbox above the five sliders; the key and the checkbox
go through one `setMuted`, so they cannot disagree. Mute writes the flag and never a slider, which
`mute.spec.ts` asserts by reading every slider's value before and after and comparing the gain
after unmuting to the gain before.

- The five levels and the mouse sensitivity move out of `sessionStorage`/`localStorage` and into
  the save (R12), read at boot before the mixer is installed.
- A mute control in the mixer panel and M from the room (D3) flip one boolean. Gain is computed
  as `muted ? 0 : level` where `sfx` reads it, so the slider DOM keeps its position and the stored
  levels are never written by mute. The sliders' own values are what unmuting restores.
- `createSfx` takes the pair instead of a single closure: `createSfx(undefined, { muted, levels })`
  at `shell.ts:271`, with the flag read at play time so a mute mid-sound takes effect on the next
  one. That is the one change to `audio/sfx.ts` in this plan (`:253`).
- Mute and levels are saved, so a reload is silent if he left it silent.

---

## 10. Files touched

**New:** `threejs/src/game/skills.ts`, `threejs/src/game/achievements.ts`,
`threejs/src/game/save.ts`, `threejs/src/game/notebook.ts` (the pure page model),
`threejs/src/three/notebook.ts` (the DOM overlay for the notebook and, if §5 keeps one, the chart),
`threejs/public/audio/tapes/LICENSE.md` (the licence-and-source manifest R24 requires), and the
twelve test files in §11 (nine unit, three e2e).

**Modified**

| File | Change |
| --- | --- |
| `threejs/src/main.ts` | read the save before `bootGame`; pass seed, `startOnFloor` and capacity (R13) |
| `threejs/src/game/shell.ts` | boot from the save, save triggers (incl. the settle), unlock wiring, act log, the collection at the seam (`:634-640`), mute key, capacity growth, E on props (`:714-718`); the existing local `achievements` (`:280`) is the sound queue and keeps its name |
| `threejs/src/three/hud.ts` | capacity at install, `grow()`, a named error instead of an out-of-range index (`:59-67`, `:105-110`); banner name line (D5); `notice(text)` for the rejected save (R15) |
| `threejs/src/three/tape-physics.ts` | nothing changes; named because `moving()` (`:211-214`) is the settle poll the save trigger reads (R14) |
| `threejs/src/three/cassettes.ts` | nothing changes; named because the defect marks are unlit `MeshBasicMaterial` pools (`:162-167`), which rules out a lighting-based legibility answer (§5.4) |
| `threejs/src/three/tray.ts` | `TRAY_SLOTS` → `BASE_TRAY_SLOTS`; every function takes capacity (R5) |
| `threejs/src/three/interaction.ts` | the live tray (`:390`, `:748-825`) takes capacity |
| `threejs/src/three/game-tuning.ts` | mixer and sensitivity read from and written to the save; the mute control, with `gain` returning `muted ? 0 : level`; `installLeftHand` takes a `capacity()` getter (`:242`); "New game" clears the key (`:62`); "Apply size" flushes first (`:66-73`); hint text `:96` |
| `threejs/src/audio/sfx.ts` | `createSfx` takes `{ muted, levels }` instead of one gain closure (`:253`); §13 then replaces the `Math.random()` at `:298` and the intensity pick at `:327` with the seeded variant picker, the 0.9-1.1 range, the no-repeat rule and the burst limiter, and leaves the four milestone figures at `:17-64` untouched |
| `threejs/src/game/model.ts` | `restoreMilestones()` (R8); nothing else |
| `threejs/src/three/room.ts` | the notebook prop, plus any unlock prop §5's redesign adds; `PROP_IDS` (`:469-483`) |
| `threejs/src/game/constants.ts` | the notebook's keep-out rectangle and `NOTEBOOK_REACH_M`; any unlock constants once §5 settles |
| `threejs/src/three/debug.ts` | real `save.loaded` (`:269`), emit `saveRejected` (`:21`), unlock names from the catalogue, `achievements` in `state()` |
| `threejs/src/three/input.ts` | `panel.escape` row → the notebook; `walk-free.rightDrag`'s "or marquee once skill unlocked" (`:84`) is no longer true; E-on-prop and 1–8 rows added |
| `threejs/README.md`, `specs/001-tidy-tapes-3d/{spec.md,plan.md,tasks.md,test-plan.md}` | the update note, the supersessions (D1–D4), and the test ledger |
| `AGENTS.md` | not edited: nothing here changes a branch-wide rule. If the unlock vocabulary ever becomes one, that is a separate change with its own reason. |

---

## 11. Testing plan

**The baseline, and what this plan commits to running.** Before the first commit the whole vitest
suite is run on this box and its output pasted into the task log, with any test already failing at
`b9ee10d` named. It is run again after each step. That baseline is what makes the "knowingly
breaks" table below checkable instead of asserted: every test in it must pass at baseline and fail
after the change, and nothing else may newly fail. `bunx vitest run` is the command; the Playwright
suites need the renderer and are his.

**Runnable here (vitest), by suite:**

- `skills.spec.ts` (new, T4.3a) — T-UNLOCKS, 20 tests. The catalogue is the three decided entries
  in price order and totals 28; every effect is `storage` or `light` and none of them is a tray
  slot (D2); the ledger pays one spool a row, stops at 64, derives what was spent from the flags
  and the price table, and clamps the balance at zero so a re-price cannot make a save invalid; a
  purchase is at exactly the price, once, without mutating the record it was handed, and says how
  much is missing when it is short; an unknown unlock id is ignored and costs nothing; the order
  book lists every entry with its buyable flag and keeps an owned one listed.
- `achievements.spec.ts` (new) — T-ACHIEVE: each entry earns on its act and not before; no
  duplicates; a milestone with no entry adds nothing; **the `reads` lists are verified against the
  code**, by running every predicate against a recording `Proxy` and comparing the union of touched
  paths to the declared field set (R7); **one reducer test per counter** — `handFiledRows`,
  `batchRows`, `stackRows`, `longCarryFiled` (how the five metres is measured), `misfileRecovered`,
  `everMisfiled`, `wallExtremes`; `clean-finish` needs `!everMisfiled`; `clear-floor` flips when
  the last loose tape leaves the floor; `two-walls` needs a hit on each wall and `top-and-bottom` a
  top and a bottom row; catalogue order is stable.
- `save.spec.ts` (new) — T-SAVE: roundtrip identity; every rejection case in §8 (tray length
  against the derived capacity, a `tapeSizePercent` mismatch, a tape both in the tray and in a row,
  a support cycle, an unknown unlock, a 2D key ignored, a version mismatch); **the loader trusts
  the stored unlock list** — a save with `correct: 3` and every unlock loads with every unlock
  (D8, R2); `restoreMilestones` means a refilled row does not re-fire (R8); **`bootOptions()`**
  returns the seed, `startOnFloor` and the derived capacity from a stored save, which is R13's real
  claim; **the trigger schedule** under fake timers — a settle arms the debounce, three settles
  inside 400 ms produce one write, `visibilitychange` writes immediately (R14); **the rejected-save
  lifecycle** — the bad bytes are copied to `-rejected`, the notice flag is set, the run key is
  gone, and the next boot deletes the copy (R15, D9); **"New game" clears the `run` half and keeps
  `record` and `settings`**, and a flush with `saveSuspended` set writes nothing (R16, D6); the size
  of a real save measured and reported.
- `hud.spec.ts` (new) — the banner's first line is the achievement's name and its class is
  unchanged (R10); an uncatalogued milestone keeps the kind text on line one and puts the act on
  line two (R11); `grow(n)` adds slots inside the existing tray element and appends nothing outside
  the containers that already exist (R6, R5); a state longer than the DOM raises the named error.
  jsdom, no renderer.
- `notebook.spec.ts` (new, T5.1) — T-NOTEBOOK, 13 tests: the three pages in the order they are read;
  the Unlocks page as an order book, with every entry's price and effect kept even once it is owned,
  and what he cannot afford saying how far short he is; the collection in catalogue order with the
  new mark read against `lastOpenedAt`, including the exact moment he opened it; *This run*
  counting filed, correct, misfiled, rows, groups, cabinets and time against the board's totals
  (D4); the page it opens on; whether the spine carries a mark.
- **The panel he asked for at 1:13 AM — "skills, upgrades, and the panel that would show them" — is
  delivered as the notebook's Unlocks page, not as a HUD panel.** That page is the list of what he
  owns, what it cost and what it does, and step 5 is not finished unless it shows all three. This is
  the one place the request and his later refusal of a panel are reconciled, and it is recorded here
  so neither gets quietly dropped.
- `tray.spec.ts` (modified) — capacity as a parameter; five-slot rules at 5; eight at 8.
- `mute.spec.ts` (new, T7.1) — 5 tests, jsdom: the panel starts from the saved flag; with it on,
  every channel's gain is 0 while not one slider moves and `settings.volumes` is identical;
  unmuting returns the exact gain it had; the key and the checkbox go through one `setMuted`; the
  shell is told on every change, with the levels untouched in what it is handed; and master still
  multiplies the channel.
- `sfx-variants.spec.ts` (new) — T-FEEL (§13): the variant picker never repeats the same recording
  twice in a row and uses every variant before one comes round again; the pitch range over many
  draws; the burst limiter's window and ceiling; and a manifest test over `public/audio/tapes/`
  that reads each WAV and asserts 80-200 ms, no leading silence, a 5 ms attack, and a licence and a
  source for every file. It fails on four of today's five files, which is step 1 of §13.
- `input.spec.ts` (modified) — the matrix's `Object.keys(CASES)` must equal the live rows and its
  length assertion (`:46-53`) is updated for the new rows.

**The run after T4.3b (7 Dec 2026):** 23 suites, 329 tests, all passing; `tsc --noEmit` clean. The
suites this step added or changed are `skills.spec.ts` (new, 20), `save.spec.ts` (+9 for the
ledger in the file and the two new surfaces), `room.spec.ts` (+7 for the three props read off the
built scene graph: they stand on the floor, their tops are at the heights their surfaces declare,
they keep out of the desk and the side tables, and the two containers are not in `SURFACES`), and
`interaction.spec.ts` (+7 for `surfaceTopUnder`: a tape rests on the cart only once the cart is
owned, takes the highest top it is over, and needs to be inside the footprint).

**Left for him (Playwright, needs the renderer):**

- `e2e/notebook.spec.ts` — E opens, Esc closes before a drag cancels, walking away closes it, the
  three pages render, a switch survives a reload, and any page §5's redesign adds opens at its own
  prop.
- `e2e/save.spec.ts` — file a tape, reload, it is still seated and progress matches; earn an
  achievement, reload, it is still collected and **no tier sound plays on load**; corrupt the key,
  reload: fresh board, notice, the bad bytes sit under `-rejected` for that boot, and the next boot
  is quiet.
- `e2e/unlocks.spec.ts` — the shop's own browser pass, and the four things no suite here can see:
  a purchase at the order book (step 5) puts the prop in the room without a reload; **a tape
  dropped on the cart rests on it** and the same tape is still there after a reload (the save
  accepts `cart` and `far-tray` as surfaces, and `save.spec.ts` proves the file, not the drop);
  the lamp lights the bench and nothing about the room reads wrong afterwards; and **the three
  props are where he wants them** — the cart at (2.2, −0.55), the second tray at (−2.75, −2.65),
  the lamp behind the bench at (3.3, 2.4), all of them mine and a first pass (§5.7).
- A visual pass on a restored board: no tape inside furniture, under the floor, or floating.
- The sound and feel pass (§13): whether the room sounds better, whether pickup and seat are now
  balanced against each other, whether the reward reads as a reward rather than a louder chime, and
  whether the placement squash is visible without reading as a bounce. Ears and eyes only.

**Which requirement each test answers.** The question a reviewer actually has is which requirement
is unverified, so here it is, requirement by requirement:

| Req | Test | Runs |
| --- | --- | --- |
| R1 catalogue, units, effects | `skills.spec.ts` (shape, `unit` file:line, effect declared) | here |
| R2 monotonic unlocks | `skills.spec.ts` (pure `newlyCrossed`) and `save.spec.ts` (loader trusts the stored list, D8) | here |
| R3 an unlock changes the room or a number | `skills.spec.ts`: effect is `object` or `number`, no DOM import | here |
| R4 the notebook | `notebook.spec.ts` (pages, conditions) and `e2e/notebook.spec.ts` (the prop) | both |
| R5 capacity at install and growth | `tray.spec.ts`, `hud.spec.ts` (`grow`, named error), `e2e/tray.spec.ts` | both |
| R6 no new panel | `hud.spec.ts`: `grow` adds nothing outside the existing containers | here |
| R7 the act catalogue and its input | `achievements.spec.ts`: the `Proxy` access test and one reducer per counter | here |
| R8 milestones restored, not re-fired | `save.spec.ts` and `e2e/rowcomplete.spec.ts:171-172` (updated) | both |
| R9 four triggers, nothing at load | `achievements.spec.ts` (evaluation on filing, unfile, tray change) and `e2e/save.spec.ts` (no chime on load) | both |
| R10 banner name line | `hud.spec.ts` (jsdom) and `e2e/rowcomplete.spec.ts:129` (updated) | both |
| R11 an uncatalogued milestone | `hud.spec.ts`: kind text on line one, act on line two | here |
| R12 one key, one snapshot | `save.spec.ts`: roundtrip including settings | here |
| R13 read before boot | `save.spec.ts`: `bootOptions()` returns seed, `startOnFloor`, capacity | here |
| R14 the triggers | `save.spec.ts` (fake-timer schedule, debounce coalescing) and `e2e/save.spec.ts` | both |
| R15 a rejected save is kept one boot | `save.spec.ts`: the `-rejected` lifecycle | here |
| R16 two exits, one order | `save.spec.ts`: `run` cleared, `record` and `settings` kept, `saveSuspended` blocks the flush | here |
| R17 mute | `mute.spec.ts` | here |
| R18 a caused sound inside 100 ms | `sfx-variants.spec.ts` (the limiter window is set inside it) and his ears | both |
| R19 short, front-loaded one-shots | `sfx-variants.spec.ts` (length, leading silence, attack) | here |
| R20 pitch range and no repeat | `sfx-variants.spec.ts` | here |
| R21 the burst limiter | `sfx-variants.spec.ts` | here |
| R22 categories, not per-tape files | `sfx-variants.spec.ts` (the manifest) | here |
| R23 the placement animation | nothing automatic; his eyes | his |
| R24 licence and source per file | `sfx-variants.spec.ts` (the manifest) | here |

**Two things no test here can answer**, stated so they are not mistaken for covered: **the unlock
thresholds themselves** (nothing until §5 lands, and then `skills.spec.ts` plus his
`e2e/unlocks.spec.ts`), and **whether a restored pose is inside furniture, under the floor or
floating** (§8 says why the file alone cannot tell; his visual pass is the only check).

**Existing assertions this plan knowingly breaks — every one, and each is a test he must run:**

| Test | What breaks |
| --- | --- |
| `tests/e2e/rowcomplete.spec.ts:129` | exact banner text `'row complete'` (D5) |
| `tests/e2e/rowcomplete.spec.ts:171-172` | asserts `milestones()` is all zeros after a reload; the save now restores them, so the assertion inverts |
| `tests/e2e/tray.spec.ts:86-94` | loads five then expects the sixth to be `'full'`; at capacity 8 the sixth loads |
| `tests/unit/tray.spec.ts:26,41-46` | `TRAY_SLOTS === 5` and the five-slot behaviour |
| `tests/unit/input.spec.ts:46-53` | the matrix's row count and the case map |
| `tests/unit/room.spec.ts:49-50` | the props' ids must equal `PROP_IDS`, **and the count is asserted as exactly 14**; the notebook makes it 15, plus whatever §5's redesign adds |
| `tests/e2e/debug.spec.ts` | reads `state()`; additive fields are fine, but `save.loaded` stops being always true |

The unit rows are runnable here and are run as part of the change, against the baseline described
above. As of T10.3 the suite is 29 files and 402 tests, all passing here (`npx vitest run`),
`tsc --noEmit` clean; the e2e rows and the visual pass are still his, and so is every judgement
about how the room looks. The three e2e rows and the visual pass need his machine, and the documentation says so, row
by row.

---

## 12. Order of work

0. Run the whole vitest suite and paste the baseline into the task log, naming anything already
   failing at `b9ee10d` (§11). Everything below is judged against that list.
1. `save.ts` + `model.restoreMilestones()` + `debug.ts`'s real `save.loaded` and `saveRejected`.
2. `main.ts` reads the save before boot; save triggers incl. the settle; "New game" and "Apply
   size" paths; the settings move into the save.
3. ✅ **Built, split in two commits.** T4.3a (`01a5f97`) the spool ledger, the catalogue and the
   file; T4.3b (`42a6a0a`) the three props, the two support surfaces, and `buySkill` as the one
   door. **The D2 capacity work is not in it.** The tray 5 → 8, keys 1–8, the HUD's slot count and
   `grow`, the left-hand getter, the interaction clamp and the hint text are all still unbuilt and
   are now their own step (**3b**), because capacity is never sold (§5.5) and Main asked for it to
   stay separate.
4. ✅ **Built** (`ba09e6e`): `achievements.ts`, the act log, the banner's name (D5) and the
   collection's data.
5. The notebook. ✅ **The data half is built** (`notebook.ts`, T5.1): the three pages, the order
   book with prices and effects, the collection with its new mark, and *This run*. ✅ **T5.2 is
   built too:** the prop on `side-right` in `PROP_IDS` (the room's count assertion moves 14 to 15),
   the 1.2 m reach with E on it, Esc or walking out to close, the overlay in plain DOM with its
   three pages, E and the number keys ignored while it is open, and the buy button on `buySkill`.
   **The order book is the only place a skill is bought**, and a player can now reach it.
6. ✅ **Built as part of 3** (`42a6a0a`): the cart, the second tray and the lamp, read from the
   unlocked set and rebuilt when a purchase lands.
7. ✅ **The mixer and mute half is built (T7.1):** the *Muted* checkbox in the mixer, **M** as the
   key, one `setMuted` behind both, and `mute.spec.ts`. **Still to do:** sound and feel (§13) — the
   variant set, pitch randomisation and the burst limiter, the placement animation, then the reward
   tier — and the documentation pass, which is the last step and is partly done: §11 and §12 state
   suite by suite what ran and what is his, and the README describes the shop and the notebook.
8. Documentation pass: what shipped, the supersessions, the test ledger with what ran and what is
   his.
9. ✅ **Built on the way to the repair loop, from the three reviews:** T8.1 (`e8881aa`) a row
   completes with an unrepaired tape and says so; T8.2 (`7a020d8`) *This run* carries the count of
   rows with a red tab; T8.3 (`daa6813`) the red paper tab clipped over the shelf lip under the
   row, gone when every tape in it is sound; T9.1 (`0d371be`) `record.paidRows` as the ledger, so a
   row pays once ever and the save can no longer reject a file it wrote; T9.2 (`368dded`) the
   bought props in the walk and physics sets, `tape.surfaceId` set where a tape lands, and
   `hasSkillSurface` before a charge; T9.3 (`5096ef4`) the catalogue re-priced and re-ordered with
   no capacity in any effect, the pointer released for the notebook, `+1 spool` on the banner and a
   sound on a purchase. **T10.1** (`game/repair.ts`, §8.2) the repair loop as rules: one winding
   gesture, the three defects' fetches, and the marker's colour match, with its own suite.
   **T10.2** the station (`three/bench-view.ts`) with nine scene-graph tests; **T10.3** the session
   (`game/bench.ts`) with thirteen; **T10.4** the wiring - the tray's damaged tape onto the spindle,
   the crank drag, the marker and sticker clicks, and `markRepaired` at the end. The bench loop is
   closed; what is left is his judgement on how it looks and feels.

Each step is one commit on `threejs-experiment`, pushed once its tests pass. Pushing to that
branch is authorised and expected; nothing is pushed anywhere else, and no pull request is opened
without his word.

**How this maps onto `tasks.md`.** That file's rule 3 makes a task's Files list a write allowlist
and its rule 8 requires a `T<x.y>: <summary>` commit per task (`tasks.md:11,21`), so this plan does
not float above it. It **replaces T4.1, T4.2, T4.3 and T4.4** (`tasks.md:633-674`): those four
describe the six 2D skills with thresholds copied from the 2D build, three timed powers with
cooldowns, the marquee pickup, and a save that regenerates from the seed and replays a log. All
four are superseded here. **T4.5 and T4.6 stand**, with T4.5's dependency moving to the last step
above. The **Orchestrator** edits `tasks.md` (rule 5: implementer, tester and reviewer never do):
strike those four, add one task per step above, each with a Files allowlist taken from §10 and a
`T4.x:` commit message.

Repair stays untouched; when it lands, §14.2's two entries are the ones to re-check.

---

## 13. Sound and feel

**Why this step exists.** The room has five recordings for 512 tapes. `threejs/public/audio/tapes/`
holds `clack.wav`, `floor-hard.wav`, `floor-soft.wav`, `pickup.wav` and `seat.wav`, and
`sfx.ts:70-75` maps four categories onto them: `tape-impact` to the two floor files, and one file
each for clack, pickup and seat. Every tape in the room is picked up, seated and dropped with the
same sound, and the only variation that exists is chosen by intensity rather than by variety
(`sfx.ts:327` picks `clips[1]` when intensity is at least 0.72; `sfx.ts:298` shifts the playback
rate by `0.928 + 0.12 * intensity + Math.random() * 0.025`). This step is additive: the four
milestone figures that shipped in T2.6 (`sfx.ts:17-64`) are not touched, and neither is the ripple.

### 13.1 The rules, with numbers

- **R18 A caused sound lands inside 100 ms.** Anything the player did - a seat, a pickup, a
  clack, a landing - must be audible within about a tenth of a second of the thing happening, or it
  reads as lag rather than as a consequence.
- **R19 One-shots are short and front-loaded.** Attack under 5 ms to 10% of peak, total length 80
  to 200 ms, and no leading silence, so the sound fires the instant the tape lands.
- **R20 Every play is slightly different.** Pitch randomised between 0.9 and 1.1 per play, at least
  three recordings per category, and never the same recording twice in a row.
- **R21 A burst does not stack into a roar.** Eight tapes seating inside one second must not be
  eight times the loudness of one; a window-limited voice count keeps the sum bounded.
- **R22 Tape handling is a small set of categories with variants, not 512 recordings.** The
  categories are chosen by what the player hears (pickup, seat, clack, floor, slide, tray, repair),
  not by which tape it is.
- **R23 A placement has a shape.** Squash and stretch on contact, a spring settle rather than a
  linear ease, a small overshoot, and it must not fight the ripple that already ships.
- **R24 Every audio file carries its licence and its source.** No file lands in the repo without
  both, recorded next to it.

**What the five files measure today**, read from the PCM at 48 kHz mono 16-bit:

| File | Length | Peak | Reaches 10% of peak at |
| --- | --- | --- | --- |
| `clack` | 132.0 ms | 0.35 | 1.5 ms |
| `floor-hard` | 166.0 ms | 0.62 | 18.5 ms |
| `floor-soft` | 185.0 ms | 0.40 | 21.8 ms |
| `pickup` | 177.0 ms | 0.23 | 25.4 ms |
| `seat` | 164.0 ms | 0.96 | 23.2 ms |

Four of the five break R19's attack rule, and the peaks span 0.23 to 0.96 - a 12 dB spread, which is
why seating a tape sounds like a gunshot next to picking one up. Both are measurable, so a unit test
asserts them rather than an ear (13.6).

### 13.2 The category trick, borrowed from Unpacking

Unpacking is the reference because it had the same shape of problem at a larger scale: 500 objects
whose sounds had to work on 15 surfaces, which at 10 variations each is 75,000 files. Its audio team
cut that to under 15,000 with three ideas (`audiokinetic.com`, van Dyck, 4 May 2023):

1. **Generic soft surfaces.** Items on soft surfaces sounded the same, so they recorded generic
   light, medium, heavy and extra-heavy objects on carpet and on bed, and assigned those recordings
   across most of the game's items.
2. **Generic items.** Similar-sounding items shared recordings by material class - glass, metal,
   ceramic, plastic solid, plastic hollow - with the same four weight classes and plenty of
   variations each.
3. **Sweeteners for the unique ones.** An item that had its own sound was split into the generic
   placement plus its own layer, triggered together (a piggy bank is a generic ceramic placement
   plus coins).

That is the model here. The room's version of the 75,000 files is 512 tapes: it does not need 512
pickup sounds, it needs a few handling categories with several variants each - a soft and a firm
pickup, a shelf seat and a tray seat, a tape-on-tape clack, a soft and a hard floor landing, a
slide, and a repair tick - which is roughly 25 to 35 files for the whole room. Variety comes from
category plus variation, and the weight classes are what keep a light tape and a heavy stack from
sounding the same.

### 13.3 ASMR, and the part that contradicts instinct

The instinct with a reward sound is to make it louder. The ASMR literature says the opposite, and it
is the only research anyone has on why soft manipulation sounds are pleasant:

- What predicts the tingling response is not loudness. Tingling is predicted by the envelope of
  frequencies near 5 kHz in the second and a half before the response - crisp detail, not level
  (`royalsocietypublishing.org`, 2024).
- Irregular, unpredictable structure raises the response, and flattening it lowers it: overlapping
  crisp sounds with slightly varying onsets were read as unpredictable and raised tingling, while
  the same treatment of a bell flattened its temporal structure and reduced it (`pubs.aip.org`,
  JASA 158, 2025).
- The manipulation of objects is the strongest non-interpersonal trigger category: 51.2% of 127
  respondents rated it "extremely important", ahead of materials, symmetry and colour, and the most
  common complaint about ineffective content was harsh, badly mixed trigger sounds, at 16.5%
  (`pmc.ncbi.nlm.nih.gov`, Barratt & Davis, 2017). Lower-pitched complex sounds were preferred to
  high ones.

For this room that means: softness and variety beat volume and drama, the reward tier is not the
place to get louder, and a harsh seat sound is worse than a quiet one. It also means the pitch
randomisation in R20 is not decoration - the variation is part of what makes the sound pleasant.

### 13.4 What a placement should do

Squash and stretch on contact, a spring settle rather than a linear ease, and a small overshoot -
the animation vocabulary every hand-animated game uses for a heavy object meeting a surface. What
already ships for a completion is the ripple: the row lifts 0.022 m, 45 ms apart, 90 ms up and
120 ms down (`ripple.ts:24`), plus the outline flash for a group (`ripple.ts:85`). A row of eight
takes 525 ms to ripple through.

So the placement animation has to be smaller and faster than the ripple, or the two fight: the
proposal is 60 to 80 ms of contact squash at 4 to 6% along the impact axis, then a 120 to 180 ms
spring settle with 2 to 3% overshoot - over before the ripple reaches the third tape. It belongs to
the tape's own matrix, which the ripple already writes, so the two compose rather than compete; the
one thing to avoid is a second easing curve on the same object.

### 13.5 Sources and licensing

| What | Licence | What it means here |
| --- | --- | --- |
| Kenney (`kenney.nl/support`) | CC0, public domain | Free for commercial use, no attribution required. The safest default for anything new. |
| Sonniss #GameAudioGDC (`sonniss.com/gdc-bundle-license/`) | Unlimited user licence, v2.0 | Free to use in a project, no per-seat cost. Read the grant before shipping a file from it. |
| Freesound (`freesound.org/help/faq/`) | Per file: CC0, CC BY or CC BY-NC | The uploader chooses, so every file has to be checked one at a time; CC BY needs credit, CC BY-NC cannot be used here at all. |

**What is in the repo already:** the five files above, all 48 kHz mono 16-bit, no licence recorded
anywhere. R24 is why that has to change before anything new lands.

**Research cited above:**

- van Dyck, J. "'Unpacking' the Fun Behind the Foley", Audiokinetic blog, 4 May 2023 -
  https://www.audiokinetic.com/en/community/blog/unpacking-the-fun-behind-the-foley/
- "Predicting tingling sensations induced by ASMR videos based on sound texture statistics",
  Phil. Trans. R. Soc. B 379(1908), 2024 - https://royalsocietypublishing.org/rstb/article/379/1908/20230254/109546
- "Research on perceptual impression control based on acoustic modification of ASMR sounds",
  J. Acoust. Soc. Am. 158, A249, 2025 - https://pubs.aip.org/asa/jasa/article/158/4_Supplement/A249/3390226
- Barratt, E. L. & Davis, N. J. "Sensory determinants of the autonomous sensory meridian response
  (ASMR): understanding the triggers", PeerJ 5:e3846, 2017 - https://doi.org/10.7717/peerj.3846
  (open access at https://pmc.ncbi.nlm.nih.gov/articles/PMC5633022/)
- "Understanding Player Performance and Gaming Experience while Playing an FPS with Auditory
  Latency", ACM, 2022 - https://dl.acm.org/doi/fullHtml/10.1145/3505270.3558333 (the 100 ms figure
  in R18 comes from this line of work: trained listeners notice auditory latency from about 130 ms,
  and the paper's own FPS test found no performance penalty at 100 ms - so R18 is a feel rule, not a
  score rule, and it is set deliberately inside the boundary)
- "The anatomy of a good SFX", Wayline - https://www.wayline.io/learn/game-audio/1 (attack, body,
  tail; fast attack and short tail for gameplay one-shots)
- FMOD's round-robin answer - https://qa.fmod.com/t/how-do-i-do-round-robin-style-randomization-or-prevent-the-same-sound-from-playing-twice-in-a-row/12332 (random-no-repeat as the default playlist behaviour, which is what R20 asks for)

### 13.6 The work, in priority order

1. **More seat and pickup variants.** The two sounds the player hears most, and the ones with the
   worst measured spread. Four categories to eight or ten, three or four variants each, normalised
   to a common peak, front-trimmed to R19. Files, not code.
2. **Pitch randomisation and the burst limiter.** Replace `Math.random()` at `sfx.ts:298` with a
   seeded picker, widen the range to 0.9-1.1, add the no-repeat rule, and add the window limiter.
   Both are pure functions and are unit-tested here: the variant picker with no immediate repeat and
   full coverage before a repeat, the pitch range over many draws, and the limiter's window.
3. **The placement animation.** A contact squash and a spring settle on the tape's matrix, behind
   one easing function so the ripple and the placement cannot disagree.
4. **The reward tier.** Last, because it is the least certain: the completion sound is already
   approved and stays, and this is about whether the moment needs one more layer. Nothing here gets
   louder (13.3).

**Runnable here (vitest):** the variant picker (no immediate repeat, every variant used before one
repeats), the pitch range and its distribution, the burst limiter's window and its ceiling, and a
manifest test that reads each WAV in `public/audio/tapes/`, asserts 80-200 ms, no leading silence
and a 5 ms attack, and asserts every file has a licence and a source recorded. That last test fails
on four of today's five files, which is the point of step 1.

**His machine:** whether the room sounds better, whether the spread between pickup and seat is now
right, whether the reward reads as a reward rather than a louder chime, and whether the placement
squash is visible without looking like a bounce. All four are ears and eyes, and no test here can
stand in for them.

### 13.7 What this step does not do

No change to the four milestone figures, no change to the ripple's numbers, no music, no ambience,
no per-tape voice work, and no audio middleware. It also does not touch the `muted` rule from R17:
every new sound goes through the same `gain`, so mute and the five sliders cover it for free.

---

### 8.1 The row that is not tidy, and how he sees it (T8.1-T8.3)

The rule he approved on 6 Dec: a row holding an unrepaired tape completes, and says it is not tidy
instead of refusing to complete. `rowState` carries `tidy` and `unsound` beside `complete`, so the
row milestone, the combo, the cabinet and the job can all finish with defects still on the shelves;
repairing is a tidy-up, not a gate.

A lenient rule reads as a bug unless the player is told, so it is said twice:

- **A red paper tab** clipped over the shelf lip under that row's run of slots, gone the moment
  every tape in the row is sound (`buildRowTabs`). It is lit paper, not a glow and not a tint, it
  does not pulse, and it sits on the shelf furniture rather than on the tapes, because the tapes are
  what he looks at. It means *not tidy*, never *not finished*: a row that is complete and untidy
  keeps its tab until it is repaired.
- **A number in the notebook**: *This run* carries "Rows with a red tab", read from the same
  `unsound` field the tabs read, so the count and the tabs cannot disagree.

The row milestone's banner also says it in words at the moment it happens, for the case where he is
watching the row rather than the shelf.

### 8.2 The bench, as rules (T10.1)

The loop the tab points at. `game/repair.ts` holds it as data and rules, so the bench view can be
built against something testable rather than the other way round:

- **One winding gesture.** Every defect is mended by turning the spool — `wind(session, turns)` up
  to `WIND_TURNS = 1`, and a part turn is not enough. There is no second verb and no timer, which
  is the same refusal §5.5 makes about cooldowns.
- **The three defects differ in what has to be fetched first.** `FETCH_FOR` is total over
  `DefectType`, so a fourth defect cannot be added without saying what it wants: a rewind wants the
  tape's own loose end, a sticker wants a sticker, a scuff wants the marker. The wind refuses to
  move until the fetch is done, and that refusal is the whole of the difference between the three.
- **A scuff takes the marker that matches the tape's colour.** `fetchFor` refuses a marker whose
  colour is not the tape's (`wrong-colour`), so the bench holds a set and the tape decides which
  one is right. The other two take no colour at all.

**The station is built (T10.2):** `three/bench-view.ts` puts a spindle, a crank, a sticker strip and
a rack of eight markers on the bench top, placed from a `Box3` of the top rather than from
constants, so moving the bench moves the station. The markers are painted with `shellForColorId`,
the same function the tapes use, so "the matching marker" is the same colour by construction rather
than by a second palette. Nine scene-graph tests hold the structure: it stands on the top, stays
inside it, stays under the close-up camera, moves with the bench, and the rack holds one marker per
tape colour in that colour.

**The session's rules are built (T10.3):** `game/bench.ts` gates a repair on being at the bench
(`beginBenchRepair` returns null otherwise, so nothing is mended from across the room — the user's
condition on the rewind), turns a drag across the crank into turns by the knob's own circumference
(`turnsForDrag`, one circumference is one turn), and answers what the station should show
(`benchView`: which marker matches, whether the strip or the tape's own end is wanted, whether the
crank is live yet, and the crank's angle). Thirteen tests cover it.

**The bench is wired (T10.4).** Standing at the bench with a damaged tape in the tray puts it on the
spindle: the tray is the hand (D3), so nothing new has to be carried or stored, and the station shows
only while a session is live. Among the tapes in his hand the one under the crosshair wins, so two
damaged tapes is a choice rather than a coin toss, and with none aimed at the tray's own order
decides. A tape on a shelf or the floor is never a candidate, however squarely it is aimed at: only
what he is holding can go on the spindle. The fetch is a click - the strip for a sticker, the matching marker
for a scuff, with "That marker does not match" for the wrong one - and a rewind's fetch is taken at
once, because the end is already in his hand. The gesture is a drag round the crank: the angle he
sweeps times the knob's radius is the arc, and `turnsForDrag` turns that into turns, so one
circumference mends the tape. Finishing calls `model.markRepaired` and sets the cassette's own flag,
so the row's `unsound` clears, the red tab goes out, and the save carries it; the defect itself
still clears on re-file, which is the seam the model already had. Walking away drops the session
without mending anything.

**What is left is his to judge, not mine to build:** whether the station reads at the bench, whether
the drag is the right distance for one turn, and whether the marker set is legible at that angle.
None of it can be seen from this box.

---

## 14. Risks, biggest first

1. **The tray capacity is a constant that five files and two suites depend on, and the HUD bug is
   already there.** `TRAY_SLOTS` is imported at `hud.ts:1` and `shell.ts:46`, read at
   `tray.ts:25,29,72`, captured into `installLeftHand` at `shell.ts:242`, bounds the number keys
   at `shell.ts:720`, and is asserted at `tests/unit/tray.spec.ts:26`. Worse, the HUD's slot
   elements are built once (`hud.ts:59-67`) and indexed per draw (`hud.ts:105-110`), so a naive
   "8 slots in the state" change throws at the first draw. The left-hand panel is the one that
   actually draws in player mode (`shell.ts:642-645`), and it took its capacity before the save
   was read. Mitigation: capacity is a required argument everywhere, built into the DOM at
   install, with a named error if the state and the DOM ever disagree; the number itself is derived
   in `main.ts` before boot (R13) and never captured earlier.
2. **Milestones are recorded only through `rowState().complete`, so the lenient repair rule will
   change what two achievements mean.** `recordMilestones` (`model.ts:243-265`) asks
   `rowComplete` → `rowState().complete`, which requires every seated tape to be sound
   (`model.ts:226`). The day repair becomes lenient, a row with an unrepaired tape completes, so
   `jobComplete` can fire with damage still on the board: **`full-house` and `clean-finish`
   silently change meaning**, and so does the *This run* page's row/group/cabinet counts. The
   unlock thresholds are safe, because `progress.correct` counts a correctly placed tape whether
   or not it is sound (`model.ts:215`, `:267-281`). This is not a mitigation, it is a list of what
   to re-check: the plan names them so that change cannot be silent.
3. **A restored pose is not a valid board, and the plan can only check the file's shape.** Loose
   tapes are Rapier bodies (`tape-physics.ts`); a snapshot can hold a tape inside a table, under
   the floor, or mid-flight. §8 saves settled poses only (R14's settle trigger), checks the
   structural rules it can, and says plainly that containment, y and stack stability are not
   checked and need a visual pass on his machine. `supportGraphSchema` (`layout.ts:294-324`)
   cannot be reused for this: it has no geometry.
4. **The seam this rides was rewritten two commits ago, and one identifier is taken.** The tier
   queue binds `achievements` at `shell.ts:280`, the milestone loop moved to `shell.ts:634-640`,
   and a load must be silent: a save carrying eleven earned achievements must restore the record
   without pushing a single tier. Mitigation: restore writes the record and never calls `push`;
   the e2e save test asserts zero tiers on load.
5. **The unlock design is open (§5), and anything visual it puts in the room cannot be verified
   here.** This box renders at about 1 fps, so a lens, a lamp or any other look-dependent unlock
   is judged on his screen, against the number the design names for it. Whatever §5 settles, its
   acceptance check has to be writable down to a measurement, or it will be argued about.

---

## 15. Open decisions for him

1. **The unlock design** — pending the genre research (§5) — and the eleven achievement names in §7.
2. **The frictions the redesign may refuse** — the withdrawn draft refused the walk, a
   see-through stack and any hint of where a tape belongs; whether that stands is part of §5.

**Closed here, so they are not asked again:** mute is the M key (D3, R17) and the boombox stays a
prop; the collection is lifetime (D6); `correct` is the counter every threshold uses (D7); the
notebook stands on the `side-right` table (§6).
