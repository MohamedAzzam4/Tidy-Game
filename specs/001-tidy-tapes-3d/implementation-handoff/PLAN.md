# Tidy Tapes | Three.js implementation handoff

14 December 2026 · execution edition 1.1 · branch `threejs-experiment`. This is the forward plan after EGM review. The branch contains earlier work. Begin at P00 when the owner assigns implementation. Use [START-HERE.md](START-HERE.md), [BASELINE.md](BASELINE.md) and [CHECKPOINTS.md](CHECKPOINTS.md) in this directory.

## Problem and outcome

Tidy Tapes is a first-person, untimed cassette sorting game for desktop browsers. A player picks up a cassette, identifies its format, colour and printed symbol, finds a shelf, slides it home and hears the stop. They can pull it back out, repair it and return later without losing progress. The repeated act of placing one tape must feel comfortable even after hundreds of placements.

The playable room and the editable archive are currently separate. The game has physics, a five-slot carrying hand, a notebook, repairs and a local save tied to 512 tapes. The walkable shop preview demonstrates stocking, lighting and variable cabinets. The aim is one complete shop game with understandable progression, durable local progress and verified visuals and sound. Keep the legacy room available during the transition.

**Out of scope**

Keep the shop door fixed. Exclude network accounts, telemetry, paid assets, monetization, countdowns, mobile controls, new engines, library upgrades and unrelated refactors.

<a id="decisions"></a>

## Accepted decisions

The owner selected these twelve outcomes. Numbers, bindings and sequencing specified below are implementation defaults chosen for this plan unless explicitly identified as existing project rules. Log changes to defaults with evidence. Refer any change to an accepted outcome to the project owner.

| ID | Owner decision | Acceptance evidence |
|---|---|---|
| D01 | Illustrated realism, tactile surfaces, readable print | P04 materials, label contrast and camera comparisons |
| D02 | Permanent golden afternoon | P04 fixed sun, warm window and consistent time of day |
| D03 | Mix procedural content and licensed free assets | P04–07 provenance, local files and fallback tests |
| D04 | Begin small, open additional cabinets progressively | P02–03 first delivery, unlock and reload journey |
| D05 | Cabinet dimensions determine capacity | P01–03 variable rows, cabinet and tape identity checks |
| D06 | A combo requires every existing row of that label group | P02–03 repeated and missing group fixtures |
| D07 | Light inertia and magnetic alignment | P06 motion timing, reach and cancellation tests |
| D08 | Optional illustrated first-person hands | P06, P08 on/off, no occlusion or hit-test change |
| D09 | Soft realistic ASMR | P07 synchronized recordings, repetition and listening tests |
| D10 | Environmental sound with optional radio music | P05, P07–08 independent controls, persistence and mute |
| D11 | Desktop browser, 60 FPS at 1920 × 1080 | P03, P09 measured rendering and hardware timings |
| D12 | Proceed autonomously in phases with visual checkpoints | P00–09 independent proof, resumable log and owner approvals |

## Player experience

- Start in a warm archive with an open sorting surface, a few short stacks, one available cabinet and clear first actions. Blinds mark later cabinets. Keep a direct path to the bench and notebook. Teach with a short contextual hint on first use, then recede.
- Read shape, colour, symbol and two-digit face number. Aim at a vacant bay. Require exact format identity even when standard and transparent have equal dimensions. An incompatible tape stays in hand with a short reason. For a wrong group in a compatible slot, show a mismatch symbol, allow seating with the physical contact sound and give zero match credit or reward. A small tab on the row label marks an unrepaired defect. Repairs remain optional.
- A row is one labelled compartment with a variable number of slots. A label group is one colour/symbol pair, shared across formats. One cabinet can contain several rows with the same group. All physical rows of that group in the chosen job count toward its combo, including rows scheduled for later. Blinds indicate future work. The notebook shows both open and future rows. An absent row never counts as a requirement.
- Start with up to 24 loose tapes. Issue from the current cabinet’s queue only when every issued tape is seated and arrivals have finished. Misfiles count as seated. Once that cabinet’s supply is exhausted, matching all its rows and returning all outstanding tapes opens the next cabinet. A future row, combo, purchase or repair can never gate an unlock. Prove a legal first-to-last run using P02c.
- A player sees small deliveries, earns spools from completed rows, buys existing furnishings, progresses through the shop and can revisit earlier shelves. Keep successful play possible with music off, all sound muted, reduced motion and hands hidden. Preserve desktop mouse and keyboard interaction and right-drag when pointer lock is unavailable.
- The owner chose the illustrated first-person look. Use the three first-person references and the approved engine captures listed in `AGENTS.md`. Third-person images guide palette and set dressing only. Keep the printed symbols, line treatment and colour identity. Reserve clear work areas on tables. Use warm light, cool green accents and contact shading to distinguish working surfaces.

## Proposed architecture and trade-offs

Keep the existing TypeScript, Vite, Three.js, Rapier, Web Audio, Vitest and Playwright stack. Feed a validated layout through one capacity calculation to build an ordered inventory of slots. Give each tape an immutable home and a separate current location. Use one game model for filing and milestones. Rendering, input, physics and the notebook consume the same model.

Keep records under stable cabinet and tape identities when render buffers move. Version the new local save separately. Share scene construction with the editor preview. Make the game reachable through a temporary opt-in route before switching the normal entry. Freeze the job’s inventory and combo requirements. Compare the job fingerprint separately from scene edits.

Revalidate moved supports and preserve valid placements and awards. A missing home or unsalvageable position opens recovery with the original bytes intact. See P03a.

| Considered alternative | Decision and cost |
|---|---|
| Rebuild the Godot prototype or merge its trial files | The selected browser branch already has collision handling, tools and original artwork. Use the Godot trial only as a visual reference. A second runtime would also need input, save and rendering integrations. |
| Keep fixed eight-slot rows or identify tapes by array position | Resizing a bay or inserting a repeated format would corrupt progress. Stable storage keys require a lookup at the model boundary. |
| Place thousands of loose physics bodies at startup | A small intake at a time limits clutter and physics work. Unissued tapes require a saved pending state and explicit restocking. |
| Count only the rows visible so far for a combo | Later unlocks would invalidate permanent awards. Fix the goal set when the job begins and show the remaining rows. |
| Full-detail geometry everywhere and a new lighting pipeline | The tray can expose many shells at once. Count all passes there against the limit in G. Use detail near the player, baked shading and the existing ink pass. Measure before adding passes. |
| Replace every sound with one pitched sample or musical reward | Repetition and overlapping impacts can mask placement. Use short varied recordings and reserve music for milestones and the radio. |

<a id="limits"></a>

## Constraints and failure policy

At 150% the working `threejs/src/three/shop-layout.json` contains eight cabinets and 200 physical rows, including those behind blinds. The P02a fixture specifies per-size counts. Narrow aisles and repeated formats need explicit coverage.

**Supported first-release workload** (proposed limits). Accept 1–8 playable cabinets, 1–200 rows total and 1–5,000 physical slots, subject to all existing structural and reach checks. Allow at most 64 loose cassette bodies, including sleepers and reserved loose origins, plus static furniture and shelf colliders. Check the counts before allocating.

Show the offending count and limit for an oversized import. Keep the last valid playable layout and save intact. The editor can hold a draft for correction. Verify exact boundaries and one beyond each in P02–03.

**Performance.** Test the fully open, stocked job at 1920 × 1080, including the 100% high-density fixture. Keep ≤400 draw calls and ≤900,000 submitted triangles per complete frame. Profile visibility and level of detail first. A failed gate keeps the previous route available. See G for hardware and journey criteria.

**Trust and recovery.** Treat saves, URLs and editor imports as untrusted. Keep the dev editor loopback-only, bounded, revision-checked and absent from the production build. Preserve local data on failure. Performance, spatial reach, readability, sound preference and hardware behavior each need their own evidence.

## Detailed Implementation Plan

<a id="contract"></a>

### Handoff contract

**Identity.** Repository root on the original machine is `C:/Users/LOQ/.codex/worktrees/threejs-experiment/Tidy-Game`. The package is `threejs/`. Base HEAD is `5da1257856966f33c6311016ebb00e2d1d464f33` plus uncommitted changes. The folder named TidyUp Game contains a separate Godot project. A fresh checkout of HEAD alone misses the user's current work. Use [the input manifest](BASELINE.md) alongside this document. Verify current paths and behavior before each phase.

**Authority.** Follow the current owner's instructions, applicable host rules and branch `AGENTS.md`. Read `LESSONS_LEARNED.md` before each pass. Read the matching local skills under `.agents/skills/`, especially `ponytail` for implementation and `threejs-testing` for tests. The twelve decisions settle product direction. They supersede the fixed count and old combo assumptions for the shop.

Preserve the historical room fixtures. Earlier task documents live under `specs/001-tidy-tapes-3d/`, including `egm-step2/plan.md`. Record which rule was superseded and where it is exercised. Keep unresolved conflicts visible. The newer optional repair rules in `game/repair.ts` and tested T8.1 behavior take precedence over stale damage comments for this plan.

**Roles.** The implementing AI's orchestrator records the next phase task and its paths in the project task log before code changes. Only that role maintains `specs/001-tidy-tapes-3d/tasks.md`, the append-only lessons and the handoff execution record. Run the branch sequence from `AGENTS.md`.

The implementer instruments the feature, the tester runs the mapped `specs/001-tidy-tapes-3d/test-plan.md` suites and phase tests, then the reviewer compares fresh frames only after 100% of active tests pass. Return failures to the implementer with a reproducer. Record a pending independent review if that role is unavailable.

Use the existing branch checkpoint policy for verified changes only. Never mark your own visual gate approved. The owner delegated phase execution and retained visual checkpoints. Confirm actual historical G1/G2/G4 status from evidence. Preserve pending gates. Publish only verified increments under the branch rules and actual owner authorization. A request to write this plan grants no implementation or publication permission by itself.

**Files.** All paths in phase file lists are relative to `threejs/` unless rooted with `../`. In those lists only, `G/` means `src/game/`, `T/` means `src/three/`, `U/` means `tests/unit/` and `E/` means `tests/e2e/`. Braces enumerate exact names, `+` means create. Reuse an existing named file if a newer checkout already supplies it.

Phase tests may extend `tests/unit/shop-game.spec.ts` after P02 and `tests/e2e/shop-play.spec.ts` after P03b. Add documented, narrowly scoped corrections to the task allowlist before editing an omitted dependency. Record reasons, exact paths, risk and the regression test. Pause a conflicting product or destructive change for the owner.

**Resume.** At every start or context reset, read [START-HERE.md](START-HERE.md), this contract, D01–12, current phase and its gates, `EXECUTION.md` (copy [CHECKPOINTS.md](CHECKPOINTS.md) to the same folder on first assignment) and the actual diff. Reproduce the most recent passing check and the first outstanding failure. Find the first unmet dependency.

Never trust a previous summary over the tree. Write an evidence entry after each increment and before stopping. Keep a failed, unavailable, skipped or unrun check distinct from PASS. Three failures from the same cause trigger branch replanning with EGM. Save a reproducible case and stop changing that area until its failed assumption is resolved.

<a id="p00"></a>

### P00 • Establish the baseline

**Files**

Orchestration records only. Run these PowerShell commands from the worktree root. Use installed locked dependencies when present. Run `npm.cmd ci` only in a clean disposable copy that lacks a working install. Use the package lock and system Chrome. Record Node, npm, Chrome, OS, branch, revision, dirty paths, hashes and exact launch directory.

```powershell
git rev-parse --show-toplevel
git branch --show-current
git rev-parse HEAD
git status --short --branch
git diff --stat -- threejs
git diff --cached --stat -- threejs
Get-FileHash -LiteralPath threejs/src/three/shop-layout.json
Set-Location -LiteralPath threejs
node --version
npm.cmd --version
npm.cmd ls --depth=0
npm.cmd run build
npm.cmd test
npm.cmd run test:e2e -- --list
```

- Preserve the original staged and unstaged changes, untracked work and any running server. Do not reset, stash everything, switch branches, clean directories, stage unrelated files or kill an unknown process. For editor write tests use an isolated copy of the exact current inputs. `shop-editor.spec.ts` can replace `src/three/shop-layout.json` and attempts restoration.

  Verify before/after hashes. A session on port 3100 must finish or be isolated before Playwright starts its own strict-port server. Prevent HMR edits during tests.
- Inventory `/` (playable), `/?camera=preset`, `/?probe=1`, `/?factory=1`, `/?shop=1`, `/?shop=1&formats=all` and local `/editor.html`. Identify the loaded code by branch/revision, layout hash and observed cabinet IDs. Use clean disposable browser storage. Save baseline frames, console/network failures and test output outside source.

  For production lighting use `/?shop=1` and `/?shop=1&formats=all` with no `capture`, `bare` or light overrides. Current `src/shop-view.ts` gives the sun a 1024² map. `capture=1` drops lights and shadows. Adding `rig=1` restores lights but retains a 512² map. Label both diagnostic only.
- **Unverified historical reproduction targets.** No original raw test or renderer log accompanies these numbers. Re-run them before drawing conclusions. build passed, 465 of 469 unit tests passed. Failures covered the number of acrylic cabinets, two Z-axis assumptions and the first cabinet's approach strip.

  Changing 150% to 125% reset 145% sensitivity and the next boot removed the rejected copy. A real misfile was saved with `everMisfiled=false`. At 1280×800 the reported full-shop figures were 297,372 triangles at overview and 1,104,232 at the trays. The old playable scene's graph estimate omitted passes.

  Reproduce with `/?shop=1&formats=all&tapeSize=150`, all shelves, production shadows and no tuning. Log actual route, station, renderer resets, pass totals and differences. The original counter scope and options are uncertain.
- Exit when the target and pre-existing failures are identified and backed up. A baseline can be red. Carry each failure into P01 or the named corrective phase. Never bless a red baseline as a passing product.

<a id="p01"></a>

### P01 • Save safety, test credibility and layout editing

**Files**

`src/main.ts`, `G/{save,shell}.ts`, `T/{game-tuning,shop-layout,shop-layout-rules,cabinets}.ts`, `src/editor.ts`, `editor.html`, `U/{save,game-tuning,acrylic,cabinets,shop-layout}.spec.ts`, `E/{shop,shop-lod,shop-editor,shell}.spec.ts`, `+E/save-regressions.spec.ts`, `U/mute.spec.ts`. Complete 01a through 01c in order. Run focused tests after each. Treat the three as one baseline recovery checkpoint.

1. **01a.** In `src/main.ts` own pre-boot recovery. Guard access to both storage objects, including their getters. Read the original v1 bytes once and validate without deleting, migrating or replacing them. On blocked access start a non-writing recovery screen with Retry. Expose Export only when there are bytes to retrieve.

   On mismatch or rejection retain the exact bytes under the original key, suspend all persistence and show the reason, Retry, Export and a confirmed restart after a successful backup. Retry re-reads the original key. For a valid file at a different size, offer Resume at saved size. Correct only the URL, restart in that size and validate again before enabling writes.

   Never silently restart the run to fit the URL. A second boot must preserve the same bytes and warning. Boot the writable shell only after validation or a verified reset. Test denied getters, malformed records, two consecutive boots and retry after permissions recover. Click Export on both rejected boots. Compare the downloaded bytes with the original v1 payload byte for byte, including whitespace. Assert the original key is unchanged after each export and after page hide. A denied read must never export an empty replacement.

   Change the size form in `game-tuning.ts` to pass a validated destination percent to a `prepareSizeChange(percent): Promise<boolean>` hook owned by `shell.ts`. Disable duplicate submits, handle errors, cancel on false or rejection and navigate only on true. Keep the existing flush hook for ordinary saves. In `shell.ts` save `actLog.acts()` from the live copy.

   Reuse the existing New Game record-only operation for intentional size changes. Write an empty run tagged with the destination size and a fresh seed, preserving settings, ordered purchases, lifetime paid rows and achievements. Stop competing timers and page-hide flushes before the write. Read back, parse and validate using the destination size. Navigate only after success.

   On write failure keep the current run, restore prior bytes if the write succeeded but validation failed, resume saving only on confirmed recovery and display retry/export. A URL size mismatch or invalid save must keep original bytes and suspend replacement until explicit recovery. Keep the recovery copy after a transient warning expires. Keep legacy range 75–150 on the original route.
2. **01b.** Rewrite assumptions as independent fixtures. Verify both tray cabinets, their distinct bases and every facing. Test along-axis pitch and zero cross-axis change, next shelf height, end-slot containment, a blocked approach and the clear one. Use an explicit initial facing in rotation tests.

   Update shop E2E expectations for IDs, counts, both standard cabinets, current camera/spawn, preview order, undo/redo and stale writes. Preserve separate unit coverage of the original five-format factory. Each deleted expectation needs a named replacement and reason.
3. **01c.** Correct `changeProp` and all scatter consumers. Extend each zone with optional `space: 'support' | 'world'` and `yawDeg`. Missing values mean world and 0°. On read, express an attached zone centre and orientation in the support's local frame by inverse transform, with y offset above its top. Keep its two lengths along its own axes. Normalize only in memory until explicit save.

   Serialize attached zones in local space, floor zones in world space. On resize multiply local centre coordinates by the independent host width and depth ratios. Scale both zone lengths uniformly by the smaller ratio. Preserve local yaw, anchor to the new top, and reject offsets above 1 mm in magnitude. Revalidate the actual rotated rectangle without shear.

   Reject out-of-bounds edits atomically. One shared transform projects local corners to world for validation, SVG drawing, drag handles, editor preview and intake. Inverse-project edits. Check all four corners, top height within 1 mm, finite orientation, usable host and in-bounds floor. Reject floating, missing or planned supports.

   Keep POST loopback and same-origin only, retain the 128 KiB body limit, require the current revision and serialize writes through the existing editor endpoint. Account for the SVG yaw sign. Preserve import/undo/redo and legacy reads, including a rotated host and its existing world-aligned zone.

   Example in metres. On a 2 × 1 support set local centre (0.30, −0.10), size (0.40, 0.20), yaw 45°. Resize to 3 × 0.8. Expect centre (0.45, −0.08), size (0.32, 0.16) and the same yaw. Check all four corners at centre + R(45°) × (±0.16, ±0.08), then project by the host transform, round-trip through export and re-import and compare to 1 mm.
4. **Prove.** A wrong but accepted placement, correction, save and second reload must disqualify Clean Finish. Test size change with a purchase, 145% sensitivity, mute and spool balance, two reloads, direct URL mismatch, malformed bytes, quota failure and immediate exit.

   Show an off-centre zone on 90° and 45° tables following its support, including a false positive inside the bounding box but outside the rotated top. Verify 403/409/413/422/428 and unchanged bytes on rejected editor writes. Resolve the baseline failures through behavior or justified fixture corrections. Report any new failures separately.

   Re-run build, complete unit suite and affected browser suites at P01c. Restore the full applicable test baseline before the first visual gate. Keep a failing regression active until fixed.

<a id="p02"></a>

### P02 • Define the variable board, inventory and progression

**Files**

`vite.config.ts`, `E/shop-editor.spec.ts`, `T/{board,cabinets,formats,layout,shop-layout-rules}.ts`, `src/editor.ts`, `editor.html`, `src/shop-view.ts`, `G/{constants,worldgen,model,milestones,skills,achievements,notebook,rng}.ts`, `+G/shop-job.ts`, `U/{board,cabinets,formats,model,milestones,skills,achievements,notebook}.spec.ts`, `U/worldgen.test.ts`, `+U/shop-game.spec.ts`. Build and test as pure logic before wiring the page.

#### P02a • Compute one catalogue

- Validate `SHOP_LAYOUT`. Use `cabinetId(c)` (explicit ID or format for the original cabinet), existing `deriveCabinet`, `slotWorld` and `planCabinetSlots`. Each ID must be unique and preserved on edit. New duplicates need distinct persisted IDs. Never select a cabinet by format alone. Do not infer identity from array order, slot pitch, material, position or a mesh instance.
- **Size dependency.** Introduce a size-explicit format catalogue in `formats.ts` built from the unscaled constants in `layout.ts`. Thread that catalogue through `deriveCabinet`, footprint, compartment, slot, `inspectLayout`, pool, physics, placement and editor calculations. Preserve the old factory and room defaults.

  Eliminate eager use of URL-derived `CABINETS` in the shop path, including any module initializer that can throw before recovery. Resolve one percentage before geometry. Verify preview, editor and playable plan produce identical slot tuples at that percentage.
- **Editor contract.** Preview at the selected percentage. Before saving, validate every integer from 100 through 150 inclusive in both `src/editor.ts` and the loopback `/__dev/shop-layout` POST in `vite.config.ts`. Use the same pure rules for geometry, placement and supported workload. Return 422 with size and cause on a blocking issue and preserve the current revision.

  Retain the current warning and conflict rules. Test an import that fits at one size only. The planning check on the supplied JSON found no blocking `inspectLayout` issue or row/slot overrun at any of the 51 sizes. Recheck with the new rules.
- Extend the existing board-plan row with cabinet ID, local bay, slot count and stable row key. Resolve local bays in shelf-major order, columns along the shelf, then up. Group = local bay modulo 32. Colour = floor(group/4). Symbol = group modulo 4 in star, heart, moon, bolt order. Print group + 1 as 01–32. A row key is `cabinetId/bayIndex`. A home key is `cabinetId/bayIndex/slotIndex`.

  Indices start at zero. Valid IDs use the editor's restricted alphabet. Every physical slot owns one home key forever within a compatible job.
- Extend `tapesFromSlots`, `checkOneToOne` and `chooseLoose` to carry explicit stable keys for cabinet plans. Keep dense numeric handles for array, tray, physics and render access. Build bijective key↔handle maps from sorted cabinet IDs (ordinal string order), then numeric bay and slot. The dense handle is local to this load. Persist keys. Resolve the seated destination separately from home. Preserve the older factory helper path and isolated fixed board.
- Reference fixture below uses the present working JSON. Each cell gives slots per row. Read sizes as percent. Compute using the current size once. Restrict new shop size to integer 100–150 with default 150. The editor uses the same dimensions for preview and validation at the selected size. Invalid or zero capacity must fail before spawning. Freeze reference counts in independent tests for this fixture, and use property tests for edits.

| Campaign order / cabinet ID | Rows | 150 | 125 | 100 |
|---|---:|---:|---:|---:|
| standard-2 | 16 | 18 | 22 | 28 |
| double_wide | 32 | 9 | 11 | 14 |
| transparent-2 | 16 | 17 | 21 | 26 |
| standard | 32 | 18 | 22 | 28 |
| double_wide-2 | 8 | 19 | 23 | 28 |
| transparent | 32 | 17 | 21 | 26 |
| slipcase | 32 | 9 | 11 | 14 |
| micro | 32 | 26 | 31 | 39 |
| Six-cabinet preview, total tapes | 136 | 2,120 | 2,600 | 3,264 |
| All eight, total tapes | 200 | 3,240 | 3,944 | 4,960 |

The 150% first cabinet has 288 slots. The regular preview stocks the first six listed here. Preserve `?shop=1&formats=all` for eight and format filtering for every matching cabinet. The playable campaign order above is a proposed pacing default. Include all existing job cabinets once, skipping absent IDs and appending unknown ones in ordinal ID order. Keep the order frozen on save. An empty plan fails validation.

#### P02b • Introduce small deliveries

1. Build `createShopJob(plan, seed)` in `shop-job.ts`. Build the immutable catalogue, issue order, defect assignments and pure rules for advancing the cursor. `createModel` owns all mutable locations, occupied and reserved destinations, issued cursors and open prefix. The job helper takes a read-only model view and returns a proposed delivery. Only the model validates and commits it.

   Preview, physics, notebook and restore never maintain separate authoritative counts. The first cabinet is open. Later ones have blinds, disabled targets and solid collision. Within each cabinet sort by local bay and slot then shuffle with `new Rng(seed).fork('issue-' + cabinetId)`. For defect selection shuffle a separate sorted copy with `fork('defect-' + cabinetId)`.

   Fork independently for defects and placement. Assign `round(0.11 × cabinet capacity)` defects without replacement per cabinet, cycling a shuffled order of rewind, sticker and paint. Preserve determinism across reloads. New Game creates a fresh seed. Resolve the reserved P02c keys after shuffling but before cursor slicing or packing. On reconstruction use the same order and the actual issued count.
2. Within each cabinet issue up to 24 tapes at a time in regenerated order using an issued-count cursor. Initially issue one batch. Keep all other keys pending, outside rendering and physics. The notebook and intake card show remaining count and open cabinet. Reveal the next batch automatically when every issued tape is seated, including misfiles, and settlement has finished.

   Within an open cabinet this rule concerns physical occupancy alone. A label error does not pause an unfinished delivery queue. New issues cannot overlap or replace existing loose tapes. A full but misfiled cabinet stays open for corrections. With two mutually swapped tapes the player can put one in the five-slot hand, move the other, then restore the first. Demonstrate the swap.
3. Advance only after the current cabinet has issued its entire queue, every row in it matches, all issued tapes are seated and the last animation has settled. On that transition open the next cabinet exactly once if one remains. Recheck all predicates after a reload and after issuing the final batch. A full cabinet with pending stock still receives its remaining stock.

   An earlier cabinet can be revisited without revoking any unlock. Defer issuing the next batch while any previously issued tape is out or any arrival is still animating. Once all are seated, earlier misfiles affect combos and final completion only. Show “Return outstanding tapes” for loose, held or carried stock. Show “Check cabinet labels” for an exhausted, mismatched current cabinet.

   Offer a notebook lookup by label and location. A completed cabinet with an outstanding older tape waits for that tape to return. Re-evaluate the same conditions after every completed transaction and load. A saved pending advance runs at most once without replaying awards. If returned stock fills a different cabinet, recompute the current queue and advancement predicate after that return as well.
4. Extract and reuse `worldgen.ts` cell generation, occupancy and stack links. Keep shop-specific ordering and caps in `shop-job.ts`. Use designated `scatterSurfaces` in the saved layout. For every delivery try `table-1`, `table-2`, any other eligible table zones in ordinal ID order, then floor zones in ordinal ID order. Skip missing optional zones. Sort cells by increasing local z then x.

   Match support IDs and use the rendered top. Pack from local min corner in rows of equal-format cells sized to the footprint plus 10 mm on each side. Up to four tapes per vertical stack, aligned and level. Keep the top selectable. Seed the stack order, vary heights by filling each cell once before the second layer. The P02c reserved stack takes priority over this fill order.

   Keep each stack contiguous in the support graph. Check orientation and all corners. Withhold props from these zones. Do not scatter on cart or bonus tray. If fewer than 24 fit, issue the fitting prefix and keep the remainder queued. Preflight at least one safe cell on an empty intake for every cabinet format before accepting the layout or replacing a save.

   Name the failing format and zone. Repeat before each issue. If conditions change, retain the cursor and inventory, explain the blocked zone and offer Retry or recovery. Never discard the remainder.
5. Keep stable simulation state for pending, loose, shelved, held, carried and bench tapes. A repair reserves its carry slot. Treat held and bench poses as temporary views over a recoverable origin. For each tape exactly one durable location is authoritative. Each free, occupied or reserved destination has at most one owner. Pending + issued = physical capacity. Every issued item can be returned without fabricating a tape.

#### P02c • Rules, rewards and counters

- Parameterize `createModel` with the job's row membership and lengths. Keep legacy behavior for legacy callers. Replace shop uses of global `ROWS`, `SLOTS_PER_ROW`, `CABINET_BLOCKS`, `TAPES_TOTAL` and two-row assumptions. Make `milestones.ts` consume actual row membership for the shop and have model, HUD, notebook and achievements use that single evaluation. Avoid independent milestone calculators. Populate per-cabinet and per-group membership at construction.
- A vacant slot accepts any tape of the same format ID, including damaged tapes. Colour and symbol determine match. A matching group can file in any compatible duplicate cabinet. A wrong group shows a mismatch symbol and seats with contact sound only. It gives no match credit. Reject standard ↔ transparent in both directions despite equal dimensions.

  Check hover, single, batch, save validation and awards against the same rule. Wrong format, locked, occupied, out-of-reach or obstructed targets refuse without consumption. Preserve the existing move back to origin on cancellation. Match by actual placement, never by the tape's home ID alone.
- Progress = matching seated tapes / entire job capacity. Also display current cabinet progress and remaining deliveries. A row is complete when every slot matches. Tidy additionally requires zero unresolved defects. Damaged tapes visibly mark a row, and still count toward completion. A combo requires a nonempty group and every planned row for it to be complete.

  Track shelf correctness separately from supply. Cabinet completion and its one-time award require the P02b advancement predicate, including an exhausted queue. Report a physically full cabinet with pending stock as awaiting delivery. The job completes when all its cabinets match and no inventory is outstanding. Empty requirements award nothing.
- With all eight cabinets at 150%, group 0 spans eight rows, group 8 spans seven, group 16 spans five. Assert these independently. Evaluate eligible awards in row → combo → cabinet → job order on each transaction. If a placement changes earlier rows, re-evaluate all affected rows and both cabinets. An already earned tier stays paid.

  Store per-run fired row keys, group IDs, cabinet IDs and job flag. Current progress can fall after removal. Earned milestones and open cabinets remain. Restore/cancel and reload are silent. No duplicate grants.
- Pay one lifetime spool per distinct completed row key. Replace fixed shop ceilings with the catalogue's distinct rows. Keep far-tray 6, cart 16, lamp 30, five carry slots and notebook purchases. The cart and second tray are surfaces. Show totals from paid keys minus owned prices. Never spend the same balance twice. Preserve the original prices and achievement IDs. Separate lifetime rows and per-run milestones.
- Audit `achievements.ts` against variable row lengths. For shop By Hand use the full row. For One Trip count five matching tapes from one uninterrupted five-slot carry load into one row, or its entire length if smaller. For One Stack use four matching tapes from one original stack seated together in one row. Make these opportunities deterministic once per job.

  Choose the earliest cabinet in campaign order with a row of at least five slots and two safe intake cells, breaking ties by lowest local bay. Reserve home slots 0–4 of that row in ascending order. Prefix these keys to that cabinet’s shuffled queue once, retaining the relative order of every non-reserved key. Stack the first four on the first usable cell and put the fifth on the next.

  Save the original stack membership when issuing. Keep other deliveries ordinary. A custom job lacking an eligible row with two available footprints displays the affected badges as unavailable and never blocks progression. Update badge descriptions and predicates.

  Use two distinct cabinet IDs for Two Walls (display “Two Cabinets”), and distinct highest/lowest levels within one cabinet for Top and Bottom. Keep current other thresholds and actions. Clear Floor requires the last delivery issued, at least one actual tape removed from a floor-rooted stack, and zero remaining floor-rooted tapes, including stacked children.

  Register removal on a committed move from the floor into carry or a non-floor location. A grab and cancel earns nothing. A legal test deliberately puts a loose tape on a free floor cell, carries it off, then completes all deliveries. Reload both before and after the last removal. A job that never uses the floor earns no floor badge. Disqualify Clean Finish on any actual misfile. Preserve earned history across restarts. These achievement adaptations are plan defaults.
- Test sizes 100, 125 and 150, repeated cabinet IDs rejected, duplicates by format accepted, added and reordered cabinets, one-row micro fixture, unequal row sizes, wrong format, partial and silent misfiles, pull/restore, overfull tray, duplicate payment and exact final totals. A deterministic model test must finish the full job via legal moves, without writing counters directly.

  Demonstrate at least one path to every listed reward. In this exact eight-cabinet fixture group 16 needs `standard`, `double_wide`, `transparent`, `slipcase` and `micro`. `standard-2`, `double_wide-2` and `transparent-2` have no group 16. The second cabinet in campaign order (`double_wide`) does participate. Prove group 0 waits across all eight unlocks. Skip empty requirements and prevent false combos during intake.

**Mandatory early-fill regression** (synthetic, independent of the editor fixture)

1. Give A and B one row each, same format and label, 25 slots each. Put a third cabinet C after B. Complete A normally. Open B. Of its first 24 tapes, seat 23, carry the 24th, move one tape from A to B, then file the carried 24th.
2. Assert A has 24 matches, B has 25, B has issued only 24 and C stays closed. Save at the committed transition before the refill callback. Reload. Issue exactly B’s remaining tape once, with C still closed. Reload immediately after issue as well. Expect no duplicate, skipped queue, award or lost tape. Check the same path without reload.
3. Seat that final B tape in the vacancy in A. Now both rows match, B has issued all 25, and all outstanding B stock has returned. Award B once, open C and finish. Assert all home keys occur once throughout. Reverse the A/B swap and check the same awards remain unique.

<a id="p03"></a>

### P03 • Connect a playable shop behind a reversible route

Run 03a–03d as green increments. Keep the original play route and v1 intact. Until P09 use `/?playShop=1` for new gameplay. Keep existing factory, preview and probe routes separate. Keep `?camera=preset` diagnostic behavior. Avoid creating a second renderer, loop or audio context. Verify each increment through its real entry as soon as available.

#### P03a • Storage and migration boundary

**Files**

`src/main.ts`, `+G/shop-save.ts`, `+U/shop-save.spec.ts`, `G/{save,save-v2,shop-job,skills,achievements,model,worldgen}.ts`, `U/{save,save-v2,skills,achievements}.spec.ts`. Develop the reader/writer independently before enabling the route.

- The existing `save-v2.ts` is a preliminary format-based helper. Use a new version 3 exported from `shop-save.ts` and tested in `tests/unit/shop-save.spec.ts`. Both new paths are in the 03a allowlist. Leave the v1 room key and experimental v2 type readable by their own tools. New key `tidy-tapes-3d-shop-v3`. No automatic transfer of old rows, positions or progress.

  On first shop visit with a v1 record, explain the separate profiles and offer the legacy route. Preserve v1 bytes. Keep profiles separate during rollback.
- **Boot order.** Select route, guard the storage getters and acquire the profile lock before any writer runs. Read the v3 envelope first. Start with a proposed 4 MiB UTF-8 limit per v3 record before parsing. Check the worst full job fits, log measured bytes and test smaller browser quotas. Reject an oversized write before replacing existing bytes.

  Check version, revision and integer size without building a scene. A valid saved size wins when no explicit size is present. A conflicting or invalid explicit `tapeSize` enters recovery without writing. Offer Resume at saved size as in P01a. With no existing record use a valid requested size or 150.

  Build size-specific formats, validate layout, derive slots, compute hashes, validate the full record, then create model, restore and start rendering. No geometry from a rejected size may remain cached. A size restart preflights the destination and atomically replaces the run only after successful validation. Preserve the original room’s separate size range.
- Store one JSON record. Required top fields are `version=3, rules=1, revision, savedAtMs, layoutHash, jobHash, sizePercent, seed, settings, lifetime, run`. Integer revision starts at 1. Use SHA-256 of UTF-8 compact JSON with recursively sorted object keys. For diagnostic `layoutHash` use the validated layout, normalize cabinet and prop order by ID.

  For `jobHash` use rules version, generator version, size, ordered cabinet IDs, format IDs and dimensions and sorted (row key, group, capacity) tuples. A job hash mismatch goes to recovery. A changed diagnostic hash alone revalidates the camera, loose poses and surfaces. Keep valid poses. Reset an obstructed player to verified spawn.

  Translate and rotate an attached stack from support-local data if it still fits. Move an invalid stack intact to the first free validated scatter cell in intake order. If any stack cannot fit or its owner is ambiguous, preserve bytes and enter recovery. Verify camera-only and decorative changes retain every key, placement, reward and progress count.
- Lifetime records contain unique `paidRowKeys`, owned skill IDs and on/off flags, earned achievements with timestamps, progress and play seconds, notebook last-read time. Settings include sensitivity, mute, channel gains and P06–08 preferences.

  Run holds elapsed seconds, cabinet order and open prefix length, issued count by cabinet, repaired home keys, five ordered carry keys or nulls, seated pairs (home key, destination key), loose poses (key, support surface, optional parent key, xyz and unit quaternion relative to support frame), original stack membership, camera position/yaw/pitch, live action log, per-run milestone sets and pending delivery state.

  Regenerate initial defects and pending tails from seed, catalogue and issued cursors. Persist committed placements at their destinations. Restore uncommitted grabs to their saved origins, bench tapes to their carry slots and airborne loose tapes at their last safe rest or validated recovery surface.

**Durable run evidence**

- Define `acts` using the v1 meanings and strict field types for `everMisfiled` (boolean), `misfileRecovered` and `longCarryFiled` (nonnegative integers). Use unique row-key lists for `handFiledRows`, `batchRows` and `stackRows`. Replace two fixed walls with per-cabinet top/bottom flags. Persist per-seated-key placement facts for the current placement only.

  Each holds a path enum (hand, carry or batch), a nullable integer carry-load ID and finite nonnegative carried distance in metres. Clear on removal. Track prior mistakes for the affected tape with a boolean until corrected. Count a recovery only on correcting that tape.
- Save a monotonic next load ID, the active load ID or null, the five ordered carry slots, keys originally loaded and their credited row or null. Freeze a load on first filing. Refilling the hand after filing starts a new ID. Record the original stack as an ordered list of unique issued keys per stack ID. Stack membership survives movement.

  Store a nullable last floor removal key and derive current floor occupancy from support roots. Validate all references against issued stock and active placement, lengths, unique membership and permitted paths. Restore without replaying presentation.
- Store `pendingDelivery` as null or a record of kind `refill` or `advance`, current cabinet ID and expected prior issued count. Recheck the predicate on restore, apply once and clear. The authoritative model and its cursors govern. A stale token never overwrites an applied delivery.

  Save a committed batch as one transaction, including all accepted destinations, credits and reservations released. Before commit the entire batch serializes at its origins. After commit all accepted tapes serialize at destinations even during animation. Persist no tween, voice or delayed award callback.
- Validate structure before reads, numeric finiteness, bounds, known IDs, capacity, unique membership and occupancy, format-compatible placement, valid repair flags, legal prefix, inventory conservation, carry order, support acyclicity and surface existence.

  Check all coordinates and quaternions on arrival, require unit length within 0.001 and reject invalid shape or missing placement evidence without executing callbacks. Unknown future, legacy, truncated, quota-limited or layout-incompatible data enters a recovery view with explanation, Export original, Retry and explicitly confirmed fresh job. Suppress every automatic write in recovery.

  A reset requires a working backup/export first. Preserve compatible lifetime records and settings on intentional New Game or size restart. Keep prior paid keys as history if a later layout lacks that row. No reroll on normal navigation.
- Commit model changes and increment a dirty generation together in memory. Keep one serialized writer. Reuse settled physics notifications. Flush after 250 ms quiet or 1 s from the first dirty edit, whichever comes first, and immediately on hidden, pagehide, controlled navigation, confirmed restart or cabinet unlock. Precompute immutable hashes before play.

  Keep immutable placement records or a copy-on-write snapshot keyed by generation so a seat never copies the whole board. Persist and verify the newest generation, acknowledging only that generation. Recheck revision before replacement. A stale writer freezes autosave and offers reload or export.

  Use one exclusive browser lock named after the profile key, held from write-capable boot through the final flush. Release on teardown. On page restoration reacquire and compare revisions before enabling play. A read-only view disables mutation. A temporary session writes only to isolated memory.

  With a second writer or unavailable lock support, offer a read-only view or an explicitly temporary session with export. Show saving, saved and failed state. On a write or verification failure keep the committed move, credit and earned awards together in memory. Finish presentation.

  Freeze further mutations and the next delivery until Retry has persisted the same state or the player exports the unsaved copy and explicitly selects recovery. Preserve the last verified bytes for export and compare current storage before restoring any failed replacement. Never overwrite another writer. No ordinary placement waits for disk.

  A required flush locks the next transition until verified. Never navigate on failed controlled writes. A killed process may revert to the last verified revision. Test rapid near-full placement while saving, interrupted seat, bench cancel, damaged state, after purchase and unlock, malformed input, changed layout, failed writes, two writers and replay without duplicate credit.

  Force write failure after an ordinary seat and a partial-accept batch. Verify Retry after animation and reload without Retry separately. Each reload must recover one coherent revision with awards and cursor in agreement.

#### P03b • Scene, physics, access and rendering

**Files**

`T/{interaction,bench-view}.ts`, `U/{interaction,bench-view}.spec.ts`, `src/{main,shop-view}.ts`, `G/{shell,worldgen,shop-job,shop-save}.ts`, `T/{shop-room,shop-layout,shop-lighting,shop-lod,player,cabinets,layout,board,formats,tape-physics,cassettes,debug,ink,dispose}.ts`, `+T/shop-scene.ts`, `U/{cassettes,spatial,spatial-room,tape-physics.micro}.spec.ts`, `U/player.test.ts`, `+E/shop-play.spec.ts`, `E/{shop,shop-lod,debug}.spec.ts`.

1. Extract the shared shop scene construction from `bootShop` into `shop-scene.ts`. Reuse `buildShopScene`, `createShopRig`, `SHOP_SPAWN`, `InkPass` and layout stations. For this increment expose opt-in walking, passive inventory and diagnostics. Enable interactive inventory mutations only after 03c. The game shell owns the loop, active player, model and input.

   Give it a shop mode supplied with validated plan, job, room surfaces, obstacles, pools and storage. Keep old callers working. Only preview uses `__SHOP__` stocking controls. Gameplay exposes the existing `__shell` and typed `__TIDY_DEBUG__`. Add shop state, cabinet keys, issued/pending counts, aim target, event sequence and frame counters to debug. Never grant progress by switching a preview URL.
2. Extend the controller with shop dimensions and physical furniture, including jump ceiling and walkable tops. Use actual surfaces and local transforms for props, doors, cabinets and walls. Resolve the bench via `shop-bench` support and notebook on the right of `table` at its true top. Bind lamp base, shade and light target to that table.

   Provide pickup and drop collision surfaces for purchased furniture. Use camera stations and editor layout, including changes to room dimensions. Preserve crouch, jump and ground contact. Derive camera yaw from home lookAt. Test the 1.00–1.30 m narrow aisles, every top and bottom row, both sides of paired cabinets, navigation to the bench and notebook, and access with all skills.
   - P01c establishes the local transform helpers. In P03b expose each support and solid from `shop-room.ts` as ID, centre, yaw, horizontal half-extents, bottom and top, with shared local/world transforms. Axis-aligned world bounds serve broad-phase lookup only.

     Resolve player-circle contact in the unrotated box frame, transform the separation vector back and verify the actual footprint for landing. Use the same orientation for rigid colliders, surface queries and pick rays in `player.ts`, `tape-physics.ts` and `interaction.ts`. Convert all four drop corners into the host frame.
   - P03c binds bench and notebook targets and tool anchors in `bench-view.ts` to the same frame. P05 uses those anchors for decoration. Test 0°, 45°, 90° and resized tables. A point inside the outer bounding box but outside the rotated top cannot support a tape, foot or tool. Verify reach and rotation against rendered anchors.
3. Route every tape lookup through home key → logical handle → format pool/instance, with reverse lookup for picks. Keep `CassettePools` as the sole geometry, decal, draw-list and instance map owner. Never use `pools.shell` alone for a multi-format board.

   Compact active instances per format with explicit reverse maps, and propagate matrix, colour, atlas UV, mask, defect and flash on move, swap, hide, repair and LOD change. Fix `setDefect` allocation by reusing released indices and updating moved owners. Size pool capacity from planned defects. Test repeated allocate/clear beyond capacity, empty after full repair and no stale marks.
   - Replace the one-pool mask assumption in `shell.ts`. Feed a shared mask path through `shop-scene.ts` to `InkPass` on both shop routes. Mirror the live packed counts and transforms for every visible format and detail tier before each mask pass. Include moving, held and inserting objects without duplicate instances. Preserve transparent hull ink. In P04 compare preview and play across pickup, swap, cull and detail boundaries. Include mask work in frame totals.
4. Extract one seated-pose helper from `src/shop-view.ts` for both routes, mapping +x, −x, +z, −z to yaw π/2, −π/2, 0, π and subtracting π/2 for tape depth. `slotWorld` supplies centre. Keep width vertical, thickness along the row. Loose and carried poses use format dimensions applied once. Pass per-tape dimensions to Rapier and set the smallest thickness before launch.

   Preserve 12 mm collider minimum and thin-format continuous collision detection. Use format-specific moving and stationary bodies, sleep settled ones, remove on pickup and restore on drop. Preserve both floor and shelf barriers, prevent tunnelling past closed cabinets, suppress opening impact noise. No pending-body simulation.
   - Count every loose or reserved loose origin exactly once against 64, in flight or at rest. At the limit block only a drop or throw that would add a 65th loose tape. Retain the item and show “File a loose tape to make space”. Always allow pickup, carrying, shelving and restoring a reservation. Static seated items use shared shelf collision and selectable instances. Test 63 → 64, refusal, cancellation, reload, freeing capacity and successful retry.
5. Use one clamped `Timer` loop, maximum 50 ms. Disable automatic statistics resets for the multipass renderer, reset once before all passes, read after the composite. Keep resources explicitly owned and disposed on shutdown/rebuild. Keep the approved tape mask through the normal, depth and final ink passes.

   Test repeated navigation, resize, context loss/restoration, one canvas, listener cleanup and stable GPU counters over ten cycles. Instrument actual matrices by moving an instance and checking the reported box moves. A separately recomputed layout box cannot prove placement.

#### P03c • Play, repair and progression

**Files**

`src/main.ts`, `+E/fixtures/shop-mini.ts`, `G/{shell,model,shop-job,shop-save,worldgen,achievements,skills,notebook,milestones,bench,repair,ripple}.ts`, `T/{interaction,drag,tray,input,shop-scene,shop-room,player,debug,bench-view,hud,notebook-view,game-tuning,tape-physics,cassettes}.ts`, `U/{interaction,drag,bench,bench-view,repair,tray,ripple,hud,notebook-view}.spec.ts`, `E/{bench,walk,shell,journey,swap,tray,rowcomplete,save-regressions}.spec.ts`, `T/shop-layout.json` for evidence-backed access corrections only.

- Replace shop use of `findSlotPreview`'s fixed X plane and fixed slot count. Intersect the ray with each front plane, use the local along-axis and vertical coordinate for its actual channel. Require front-side approach, the nearest unoccluded hit and a compatible free slot. Reject back-face and through-wall picks.

  Use existing player reach, 1.05 m horizontally for shelves, and the same predicate on hover, click and commit. Nearest vacant slot within the targeted bay wins, tie by lower slot. Recheck occupancy on commit. Preserve diagnostic preset reach only in its diagnostic route.
- Preserve WASD, Tab/right-click look, right-drag fallback, C crouch, Space jump, left-click pick/place, E contextual notebook then five-slot carry, 1–5 retrieval, Q throw, M mute and Esc cancel/free. Keep tray batch behavior where exposed.

  For the shop add B while aiming at a bay with a free main hand to file compatible carry slots, starting at the nearest vacant slot then taking the next nearest by distance from the aim, breaking ties by slot number. Show the key in the contextual hint. A held item owns an origin reservation.

  An ordinary refusal or a failed final occupancy check keeps the tape in hand with its reservation and reports the reason once. Deliberate free-space drops remain possible. Esc, blur or an interrupting modal restores an uncommitted item to its reserved origin once, then releases the reservation. Walking out of reach cancels a preview and closes the relevant station.

  Carrying a held tape while walking remains valid. A successful placement commits to the model once, then animates. Batches consume eligible tapes in tray order into available slots, keeping refused items in their original positions. Use the same action path for single, batch and debug controls. Never fabricate a second tray or expand hand capacity on purchase.
- Move the notebook, bench triggers and purchased props off old world constants. Use 1.2 m horizontal bench and notebook range with existing hysteresis, aimed E for the notebook. Resolve `shop-bench` from surfaces instead of the old `bench-top` name. Enter the bench with a damaged carried tape. Prefer the selected eligible slot, then carry order. Lock its slot during repair.

  Keep `beginBenchRepair`, `fetchAtBench`, `crankTurn` and the existing one-turn requirement. Rewind fetches its own loose end, sticker uses the strip, paint requires the matching marker. All finish via one winding gesture. Wrong tool and partial movement preserve state. Esc/exit releases the unfinished item unchanged. Success clears its visible defect once, updates the tab and notebook and returns the same ID to its hand slot.
- Drive the notebook, row tabs, rewards, unlocks and saved state from the model. Test 6/16/30-spool purchases, insufficient funds, repeat buy, persistent objects, active lighting and clear surfaces. A full E2E journey takes real inputs through the new route, makes and corrects a misfile, repairs, files, saves and reloads.

  Also drive a small deterministic fixture through every unlock and final completion. Show all existing routes still start. Existing fixed-board tests keep their original test intent on the legacy route.

**Small browser fixture • P03c**

- Define `tests/e2e/fixtures/shop-mini.ts` as a test-only clone of the baseline shop layout. Keep the two standard-format cabinets `standard-2` and `standard` with their original facing, Z bounds, ID rules and base y=0. Remove other cabinets. For each set min.x = −2.83, max.x = −2.47, max.y = 1.04, cupboard = 0.80, shelfHeight = 0.20 and compartments = 2.

  Retain the room, six cameras, all stations and props, repair view and scatter surfaces. Validate before starting. At 150% expect one shelf × two bays × five tapes per cabinet, 20 total, two groups, four rows, two cabinets, four row spools and one job. This geometry returned zero issues in the planning check using `inspectLayout` and `deriveCabinet`. Reconfirm in tests.
- In `tests/e2e/shop-play.spec.ts` inject that validated clone and seed 123 with a Playwright init script on an isolated browser context before any module loads. Gate the transient fixture reader in `src/main.ts` on `import.meta.env.DEV`, loopback and an explicit test flag in that init script. Use a distinct fixture storage namespace. Carry the same seed across reloads.

  No test fixture in a production import, normal URL selector or public save. Check a production build ignores the injected override. No direct progress writes or virtual input bypasses. Use actual keys, pointer events and the route `/?playShop=1&tapeSize=150` at 1280×800 and 1920×1080.
- Exercise a legal misfile between groups, correction, optional repair, first unlock, reload, second cabinet and completion. Check both group awards wait for cabinet two. Assert row, combo, cabinet, job and lifetime counts before and after a final reload. Capture full input logs and final state. This short run cannot afford the purchases. Cover those in a separate earned-balance journey on the full fixture.

#### P03d • Control geometry cost before decoration

**Files**

`T/{shop-lod,cassettes,tape-art,shop-room,ink,debug}.ts`, `src/shop-view.ts`, `G/shell.ts`, `+U/shop-lod.spec.ts`, `E/shop-lod.spec.ts`, `+E/shop-budget.spec.ts`.

Reuse `partitionShopLod` and `makeShopProxy`. Use per-cabinet and shelf bounds to select visible instances, then pack into shared format buffers. Retain the existing 3.5 m transparent proxy boundary. Test the existing two levels with culling first. If G still fails, start high detail at ≤1.5 m, medium through 3.5 m (shell, strip, simple reels), and 62-triangle distant bodies beyond.

Use 0.15 m hysteresis and immediate refresh on camera preset change, pickup and teleport. Force held, inspected and moving-insertion targets to high detail. Preserve the clear shell hull and opaque internals for shadows. Cull hidden backs only when an opaque back panel covers the tape and verify edge and side views. A culled body still participates in physics and keeps its ID.

Maintain a cheap distant path for opaque bodies if needed. Avoid full buffer rewrites while stationary. Test boundary crossings, reverse maps, side views, shadows, hidden rows, compacted picks, fresh frame counters and budget G below. If a target is missed, profile, reduce invisible work and remeasure before decorative additions.

<a id="p04"></a>

### P04 • Illustrated materials and permanent afternoon

**Files**

`T/{materials,tape-art,decals,cassettes,shop-room,shop-scene,shop-lighting,ink,shop-lod,dispose}.ts`, `src/shop-view.ts`, `U/{materials,lighting,cassettes,decals,acrylic}.spec.ts`, `E/{factory,shop-wood,shop-tune,shop-lod,shop-budget}.spec.ts`, `+E/shop-look.spec.ts`, `../docs/CREDITS.md`.

1. Capture the reference views before changes. Keep the approved #2C1B15 ink, #f6ecd8 cream, eight `GAME_COLORS`, approved tag cells, one depth-edge pass, thickness 1.30, strength 0.74, luminance gate 0.02–0.26, grade line strength zero, ACES 0.80 with sRGB output. The grade pass owns the conversion once. Preserve unlit printed art and translucent-shell alpha.

   Keep opaque tapes clear of outlines, except deliberate hover feedback. The clear shell keeps its permanent ink hull and only opaque internal shadows. Reuse the mask in the preview and the game. Compare matched frames for double ink and label bleed.
2. Keep the original symbol atlas. Each format gets its existing face shape, symbol and two-digit number, plus a spine with colour and symbol only. Keep the strip coverage of the transparent shell. Add paper texture outside the glyphs with low amplitude. Use a restrained satin highlight on plastic, matte label, small metallic screw accents and darker reel wells.

   Prefer shared shader channels and the existing atlas for distant detail. Derive tiny scuff offsets from home key in local UV space so the marks follow a moving tape. Avoid per-tape material and texture creation.
3. Preserve the editable walnut finish. On exposed outer furniture edges start with a 2 mm chamfer bounded by a quarter of panel thickness. Keep support planes and clearances exact. Orient grain along boards, bake soft recess shadows into static geometry or textures, add a small footprint shadow under loose stacks.

   Keep the late sun direction, window view, warm/cool balance and existing exposure. Keep blind, glass, print and acrylic layers distinct. Test using the current render targets first. Compare an anti-aliasing variant only on measured edge issues within G. No new postprocessing dependency.
4. Submit side-by-side shelf, desk, clear and macro views, plus all gated cameras. Measure glyph contrast on actual pixels after grading for all 32 combinations at the G reading pose, title legibility, shell separability and frame cost. A changed global colour pipeline or approved reference requires explicit visual approval before adoption.

<a id="p05"></a>

### P05 • Make the shop and repairs readable

**Files**

`T/{shop-room,shop-scene,shop-layout,shop-layout-rules,shop-lighting,bench-view,player,debug}.ts`, `T/shop-layout.json`, `src/{editor,shop-view}.ts`, `editor.html`, `G/{shell,bench,notebook}.ts`, `U/{shop-layout,bench-view,bench,spatial-room}.spec.ts`, `E/{shop-editor,shop,bench,shop-look}.spec.ts`, `../docs/CREDITS.md`.

- For the first visual comparison frame one occupied bay, one table and the bench. The first playable cabinet remains fully open. Preserve a clear centre, open tray and short stacks. Give each bay a fixed cream group placard independent of occupancy. Use `groupNumber` and the symbol, sized to fit the narrowest bay. Add cabinet format signs. Show cloth blinds for locked cabinets and a small clue to the next one.
- Use support anchors for all objects. Derive the green grid mat from the bench top, centre the original spindle, keep crank, sticker strip and marker rack within reach. Fit one task shade, pegboard, tweezers and pencil silhouettes around the working area. Keep the fixed lamp housing and use the purchased lamp's light for its upgrade.

  Keep enough baseline illumination to read every tool without purchasing it. A damaged held tape shows an unobtrusive bench icon and the route to the bench. Provide the same information with sound off.
- Activate the existing clock and pegboard entries only when they render and validate. Use the existing cart and `tray-2` entries only after their associated skills. Preserve the reserved access paths and update editor “planned” expectations accordingly.

  Fit a small original hi-fi with a physical radio switch on `table-3`, at the rear edge within the top footprint, away from scatter and sightlines. Add restrained original poster designs, hanging greenery and labelled storage. Use the existing window/sunset assets. Avoid decorative tapes in playable slots. Use a restrained amount of existing dust and disable drifting motion in reduced mode.
- Check every added item's support/contact, cabinet approach, shadow, label visibility, collider consistency and editor transforms. Anchored props follow rotated or resized parents. Use ray blockers for solid props and exclude decoration from target selection. Verify the four purchase states (none, each newly bought in price order) and all three defect flows through normal inputs.

  Reject a layout edit that leaves required stations without support. Re-run the checks that apply through P05 in G.

<a id="p06"></a>

### P06 • Pickup, seating and optional first-person hands

**Files**

`T/{interaction,drag,tray,input,cassettes,shop-scene,hud,game-tuning,debug}.ts`, `+T/hands.ts`, `G/{shell,ripple,shop-save}.ts`, `U/{drag,interaction,tray,ripple,game-tuning}.spec.ts`, `E/{hover,drag,walk,tray,rowcomplete,shop-look}.spec.ts`, `+E/shop-handling.spec.ts`.

| Event | Visual behavior | State and audio trigger |
|---|---|---|
| Hover | Reuse the nudge, ease toward a 15 mm lift over 100 ms where clear | Target change only, silent |
| Pickup | Smooth 120 ms transition to the existing 0.75 m hold point | One pickup per accepted grab |
| Carry | Damp tilt from pointer velocity, max 4°, return to rest in 120 ms | Visual transform only |
| Aim | Outline the eligible slot, symbol for match, separate mismatch cue | Same target resolver as commit |
| Seat | Interpolate orientation and position over 170 ms, cubic ease out | One slide start, one contact at the final pose |
| Batch | Start each accepted insertion 110 ms after the preceding one | Contact per arrival, announce awards after the final contact |
| Refusal | Gentle 5 mm recoil returning over 100 ms and short reason | Hold retained, no positive cue |
| Completion | Reuse row ripple in physical slot order, restrained cabinet flash | Once per newly earned tier |

- Make one authoritative event sequence per transaction. Notify render and sound with sequence ID, type, logical tape/row, contact time, position and strength. Commit model and mark the in-memory revision dirty before presentation. Copy the committed state into the dirty generation before presentation. Persistence follows P03a and never gates contact animation. Deduplicate frame catch-up.

  Clear pending effects on disposal. An interrupted presentation must never refile a tape. Reserve batch destinations in order, keep input available for camera movement and guard further inventory changes until the short batch ends. Preserve a quiet physical placement on misfiles, with no error or success jingle.
- Build an original pair of low-poly hands from connected palm, thumb and articulated finger segments. Keep sleeves subdued. Pose from format dimensions and camera-relative grip anchors. Rest thumb against a lower edge and curl fingers behind. Follow the held pose without touching pick layers, physics or save data. Hide for notebook and repair close-up. Default off.

  Keep the optional appearance behind the visual gate until approved. Expose both settings now. Reduced motion defaults from the OS when unset. It suppresses tilt, bounce, camera easing, particles and flash, preserves immediate final poses and static status marks, and synchronizes contacts to the displayed stop.
- Test 20 successive grabs/files, rapid direction changes, full and partial batches, two matching and one incompatible format, cancel mid-grab, Esc after placement, pointer loss, modal entry and reload. Check no duplicate owner, stale click, hand penetration, obscured group, grip drift or change to drop coordinates. Test both views, all formats, hand and reduced-motion combinations.

<a id="p07"></a>

### P07 • Material sound and optional radio

**Files**

`src/audio/sfx.ts`, `+src/audio/shop-audio.ts`, `G/{shell,shop-save,bench,repair,save}.ts`, `T/{interaction,tape-physics,game-tuning,input,debug,shop-scene,hud}.ts`, `U/{sfx,mute,game-tuning}.spec.ts`, `+U/shop-audio.spec.ts`, `+E/shop-audio.spec.ts`, `../docs/CREDITS.md`. New assets use `+public/audio/shop/` with the finite names below. Existing `public/audio/tapes/` originals stay traceable.

- First reproduce the current pickup and seat. Compare the three offline examples in the handoff's listening room. The selected character is soft realistic ASMR. Use the soft slide as the initial audition candidate. Preserve the existing recordings for comparisons. The comparison WAV mixes three demonstrations and is unsuitable as a runtime sample.

  Record or source local free licensed alternatives, or generate original layers offline. Document title, author, source, licence, edits and packaged filename for every asset. Accept CC0, original work or free assets with explicit game redistribution rights and satisfied attribution. No unlicensed tracks, hotlinked sounds or purchase requirement.
- Use each basename plus two-digit index from 01 through the stated count and `.wav`, mono 48 kHz PCM for one-shots. Use `pickup-` ×5, `wood-` ×6, `clack-` ×6, `slide-` ×6 and paired `seat-` ×6, `tray-` ×4, `blocked-` ×3, `ratchet-` ×5, `peel-` ×3, `marker-` ×3. Additional named loops are `room.ogg` and `radio.ogg` with seamless boundaries and a local rights record.

  Start with one usable take per action and expand before final audio acceptance. If a rights-cleared loop is unavailable, create an original instrumental loop and original room tone. If the set is incomplete, report the exact missing assets.
- Preserve `createSfx` and `createAchievementQueue`. Reuse the existing Web Audio context, cached decode and limiter. Route pickup, shelf, tray, surface impacts, tape collisions, repairs, rewards, ambience and radio through category gains to master and limiter. Preserve existing controls and mute levels.

  Add a dedicated radio switch with keyboard E when aiming at its physical control within 1.2 m and no tape held. Add a settings toggle. Persist user choice, default off. Start audio only after an eligible gesture. Ambience defaults low, with no permanent high hiss. Duck it about 3 dB during awards. Fade music over 300 ms.

  Stop loops on mute/hidden page and resume only enabled loops on return. No catch-up playback. Implement mono in P07 inside the mixer with tests in `shop-audio.spec.ts`. Sum post-spatial left and right at half gain each and send the same result to both channels ahead of the master limiter. Retain distance attenuation exactly once, category levels and the listener. Test a panned source, centre source, mute, radio and toggling back to stereo. P08 binds the saved switch.
- Process one semantic event per contact. Schedule the quiet friction over the last 140 ms of travel. Align the measured main seat transient to the displayed stop within one rendered frame at 60 FPS. Trim or compensate leading silence and playback rate.

  The original `public/audio/tapes/seat.wav` is 48 kHz mono signed 16-bit PCM, 7,872 frames, SHA-256 `d57ce1065871e3a12cfd31fb1e0a7c94c0d3922e2d66c624a41bda305055d2c0`. Its maximum absolute sample is 31,495 at zero-based frame 1,243, 25.90 ms after file start. Verify each candidate by decoding and locating its intended audible stop.

  For a first mix, let a short wood layer decay within 70 ms after contact. This is a listening target. Cap pitch drift at ±3% and gain drift at ±1.5 dB. Shuffle takes without immediate repeats. Vary strength by impact energy and distinguish wood, floor, tray and tape. Keep hover silent.

  Use the marker/adhesive sounds on the corresponding fetch and ratchet clicks on forward winding progress only. Keep different chime, arpeggio, cabinet and job rewards. Missing or late samples must fall back immediately to a cached or generated cue or silence and never play after the event.
- Keep one listener tracking the player viewpoint. Pan impacts and radio from world positions with distance attenuation once. Keep held sounds close and UI centred. Limit simultaneous short voices to 12 with quiet oldest impacts discarded first. Protect final placement and awards. Suppress repeated same-contact noise, pause and opening collisions. All sources, handlers and nodes must release on teardown.
- Prove onset alignment, voice cap, variation, clipping headroom, no ringing while idle, no missing fallback, no stuck loop, re-entry and gain restoration using deterministic audio tests and event timestamps. Render a five-tape sequence including a reward through the actual mixer. Target peak ≤ −1 dBFS with no clipped samples. Log measured output and any missed events.

  Deliver matched-volume A/B listening samples to the owner, 20 repeats on headphones and speakers, and a longer sorting session. Human preference requires human evidence.
- For the audition, make A the current branch and B the candidate with the same five moves, level-matched and presented in varied order. Log the device, mix version, audible timing, material recognition, fatigue, preferred version and reasons. Include quiet and fast play. Fix harsh or tiring repeats before adding extra cues. Keep the quieter accepted version if preferences split.

  Preserve both renders and record which version the owner chose. A listening result never substitutes for the mixer checks.

<a id="p08"></a>

### P08 • HUD, accessibility and onboarding

**Files**

`index.html`, `T/{hud,game-tuning,notebook-view,input,hands,interaction}.ts`, `G/{notebook,shell,shop-save}.ts`, `U/{hud,game-tuning,notebook-view,notebook,mute}.spec.ts`, `E/{walk,input,shop-handling,shop-audio}.spec.ts`, `+E/shop-ui.spec.ts`.

- Replace the permanently expanded tuning panel with a compact gear and keyboard-accessible drawer. Keep aim, visible carry occupancy, contextual hints and a compact current-cabinet progress indicator. Use warm cream labels, dark ink, restrained wood trim, one readable type family and consistent focus outlines. Check at 1280×800 and 1920×1080 at 100% and 150% browser zoom. Reflow or scroll controls. Keep the crosshair and held tape clear.
- Keep notebook pages Unlocks, Collected and This run. Display match, misfile, pending, repair, row, cabinet, combo and lifetime spool facts from the same model. Keep purchases at the notebook. Use keyboard focus return and ordered Escape handling for overlays, held item and look mode. Avoid capturing gameplay shortcuts while using form controls.

  Add first-use prompts for target, E, 1–5, notebook, repair, size restart and next cabinet. Allow dismissal, store acknowledgement in settings and provide replay help.
- Include a size control with an explicit restart explanation, sensitivity, separate master and category gains, mute, radio on/off, mono mix, reduced motion and hands. Keep each preference across New Game. Add readable text alternatives for colour and sound. Verify keyboard-only menus, mouse fallback, no pointer-lock trap, quiet misfile, no rapid flashing and a muted full journey. Test save failure and recovery notices without hiding Export or Retry. Confirm prior inputs still work.

<a id="p09"></a>

### P09 • Release verification and controlled default switch

**Files**

`src/main.ts`, `G/shell.ts`, `T/{debug,shop-lod,cassettes,ink}.ts`, `README.md`, `../docs/perf/README.md`, `../docs/CREDITS.md`, `E/{shop-play,shop-budget,shop-look,shop-ui,shop-audio,shop-handling,save-regressions,walk,shell,journey,bench,rowcomplete,debug,swap,tray,input,hover,drag,timing,readingsurface,webgl-capture}.spec.ts`. Keep original tests on their intended fixtures. Preserve the separate legacy, preview, factory, probe and editor tools. Change only evidenced bottlenecks here. Return fixes to owning tasks as necessary.

1. First run the complete matrix G on the candidate. Confirm all D01–12 evidence, current user visual decisions, rights and branch gates. Measure a production build of playable shop and fully stocked stress views. Collect user hardware and listening results. Resolve every blocker before the default changes. Require both recorded input journeys in P03c and the full model journey. Occupied preview racks and editor screenshots prove layout only.
2. Route `/` to the playable shop after approval, with `/?classic=1` serving the original room and original save. Keep `?playShop=1` as the explicit shop alias. Preserve factory, shop preview, probe and old preset diagnostics, in that priority order before play selection. Keep debug camera selectors out of normal player progress.

   Run the same suite again against the final routing, including clean browser, existing v1, valid shop profile and rejected profile. Check built assets, nested base URLs where supported and absence of the dev write endpoint. Document controls, progression, routes, save behavior, limits and measured numbers.
3. Rollback by reverting the route selection in an isolated follow-up change, retaining the shop profile and old reader. Never rewrite a new save using a previous schema. Reproduce the failing check before retrying. Record revision, exact failure, gate and next safe step. No deployment is implied.

<a id="checks"></a>

### G • Verification shared by all phases

**When a check applies**

Use this table cumulatively. Every phase keeps the previous checks active. During P00–P01 record expected failures under repair. From P02 onward new failures block the affected increment. A later feature is “not yet applicable” until its first phase. An unavailable check that is already due stays pending.

| First due | Evidence added to earlier checks |
|---|---|
| P00 | Original tree, version and route checks, backup, historical failures and baseline measurements |
| P01a–c | Save regressions, old room behavior, editor and geometry tests as each fix lands. All active tests at the end of P01c |
| P02a–c | Catalogue, determinism and model-only journeys. Test the early-fill state here and actual storage in P03a |
| P03a | Save contract, migration refusal, corruption, interruption and concurrency, using isolated fixtures first |
| P03b | Passive playable route, render counters, physics, access and camera probes. Record over-budget views for P03d |
| P03c | Actual input, delivery, bench, rewards, browser reload, profile locking, small-job completion and full model journey |
| P03d | Enforce whole-frame geometry budgets on the playable and preview routes before new decoration |
| P04–05 | Art probes, six cameras, label readings, spatial proof, G1 and G2 hardware and owner checks as mapped below |
| P06 | Grip and hands, contact events, reduced motion, precise cancellation and batches |
| P07 | Mixed audio, rights, cue alignment, radio, silence, clipping, A/B audition and repetition |
| P08 | Final settings, input focus, onboarding, accessible and muted journeys, owner hands/HUD comparison |
| P09a and P09b | Full matrix below before and after route switch, all hardware views, listening, recovery, release and rollback evidence |

Run package commands from `threejs/`. Exact targeted examples follow. Use the current phase's named files only once they exist. Record each command, exit code, relevant output and counts. Check the discovered suite list before claiming coverage.

```powershell
npm.cmd test -- tests/unit/cabinets.spec.ts tests/unit/shop-layout.spec.ts tests/unit/acrylic.spec.ts
npm.cmd run test:e2e -- tests/e2e/shop-lod.spec.ts --project=1280x800 --workers=1
npm.cmd run test:e2e -- tests/e2e/shop-play.spec.ts --project=1920x1080 --workers=1
npm.cmd run build
npm.cmd test
npm.cmd run test:e2e -- --workers=1
git diff --check
```

- **Test integrity.** Run affected tests for every incremental change. At checkpoint run build, all unit and active browser suites on both configured projects, then independent visual review only after active tests pass. List intentional project-specific skips with the other project's proof. Missing artifacts, unexpectedly skipped tests, stale runs and partial output are unverified.

  Never weaken a threshold, hide a failure, update expected images to silence a mismatch or count a debug-only path as successful gameplay. Work in a disposable copy for tests that edit assets or overwrite captures. Keep test artifacts outside the tracked source and transfer them to the checkpoint evidence directory before the next suite.
- **Functional.** Fixed seeds 1, 123 and 8148, plus one genuinely fresh start. Sizes 100, 125 and 150. Use a new isolated profile per case except resume. Preserve normal controls. Prove a complete small job through actual UI and a full model job. Use reproducible fixtures with known capacities and hand-calculated expectations.

  Include cancellation, swap, defect, batch capacity, size changes, simultaneous actions, unfile/refile, last slot and reload. Assert one home per slot and one location per tape after each operation. Check every exposed path against the model. Instrument waits via readiness, frame, lock, phase and settled state without wall-clock sleeps.
- **Spatial.** Read rendered per-instance transforms. Check world-space oriented footprints and contact surfaces within 5 mm, no slot overlap within a 0.1 mm numerical tolerance, support continuity, closed-door collisions, boundary reach, no picks through furniture and no interaction blocked by decorative assets. Test all four orientations, rotated support edits and all sizes.

  Move one instance and show the reported box and actual pick follow it. Test all cabinet approaches from spawn with real player radius and movement standing and crouched. If access fails, document the blocked route and use editor adjustments with owner-visible comparison before treating a layout as ready.
- **Visual.** Capture `01_entry`, `02_bank`, `03_islands`, `04_trays`, `05_bench`, `06_overview` plus close-up `07_row`, hands on/off, first delivery, a completed row, all three defects, bench success, notebook and settings. Keep the six historical room views for regression. Use the same seed, shader readiness, pose, DPR 1 and 1280×800 and 1920×1080 viewports.

  Capture extra 1280×720 and 1920×1080 baselines for entry, bank, trays and bench. Compare against previous checkpoint and approved first-person references. Save both HUD and unoccluded canvas. For each visual claim cite fresh image, camera, sample rectangles in top-left pixels and measured RGB.

  Compute relative luminance from linearized sRGB and verify at least 7:1 symbol-to-paper contrast in true glyph interiors, across all 32 groups at the fixed reading pose. Check eight shell identities together under the same light. Never compare samples from different cameras as if equally lit.
  - Add `07_row` as a derived debug view in `src/three/debug.ts` in P03b. Keep exactly six serialized cameras. Use `standard-2`, local bay 0, middle slot (lower index on ties) in a stocked preview. Look straight at the centre of its printed spine from 0.90 m along the outward normal, world up, ordinary player FOV. Derive camera position from placed geometry.

    Use equivalent poses at other rows and a face-on card at 0.90 m for matching glyph samples. Keep scale, lighting and exposure fixed per pair. If an interior cannot be sampled at 1:1, record that failure. No upscaled substitutes.
  - At P04 present the owner with same-scale original and candidate single-bay and held-face shots, plus the eight shell colours under one rig. Ask the owner to identify the printed number, symbol and shell identities without a legend. Log misreads and adjust. Keep this legibility judgment separate from the 7:1 pixel test. Use P00 shadow settings.
- **Performance.** Keep every measured full frame ≤400 draws and ≤900,000 submitted triangles including shadow, mask, normals and postprocessing. Report the five-format 19 tape draw target separately. Measure from navigation start to the first presented scene with working controls, collision and, on playable routes, inventory input (interactive readiness under 5 s on reference hardware).

  Report first visible frame separately. Use three cold launches of the local production build per case with a clean HTTP cache. Keep test profile bytes isolated and record the slowest boot.
  - Use the production light rig, 1920×1080 at DPR 1 and no diagnostic render overrides. Check trays and overview in `/?shop=1&tapeSize=150` (six preview cabinets), `/?shop=1&formats=all&tapeSize=150` and `/?shop=1&formats=all&tapeSize=100` (eight). Verify the counts in P02a. Apply geometry limits to each, and to the actual playable cases below.
  - On `/?playShop=1` test a new 150% first delivery and a fully unlocked, stocked, all-format job at both 150% and 100%. Use a validated isolated profile generated by legal model actions. Compare real access and visible content. Check close shelf, tray and overview. Exercise hands and radio off, then on when available. Repeat on `/` after the switch. No preview control may grant a live player progress.
  - Software Chrome can verify draw counts. On the owner’s hardware-accelerated browser record a 15 s warm-up and then 60 s each idle and active carry/drop at each playable size. Target p95 frame time ≤16.7 ms and mean FPS ≥60 for each run. Include the hardest view, repeated saves, walking and shelf placement.

    Record GPU, CPU, driver, browser, refresh rate, frame count, p50, p95, worst frame, loading, GC and input observations. Take comparison frames proving geometry survived optimization. Treat each miss separately.
- **Evidence and authority.** Use the checkpoint record after every attempt. Preserve earlier owner approvals only for their documented scope. An old screenshot alone cannot approve a new baseline. The implementing AI may continue independent work while waiting for a visual decision.

| Owner review | Present this evidence | Decision releases |
|---|---|---|
| G1 look • P04 | Original and candidate ink, material and sunlight probes, showcase bay with samples | Apply a proposed change to locked look values only if explicitly approved. Until then keep the baseline treatment. |
| G2 room • P05 | Completed shop, six cameras, layout comparison, measured idle hardware run and manual pointer lock | Freeze the new room comparison set and continue dependent art integration. |
| Hands and HUD • P06/P08 | Held, shelf and repair views with hands on and off, settings and reduced motion | Approve the optional appearance and UI for release. Keep hands off by default. |
| G4 release • P09a | Candidate playthrough, save/restore, hearing tests, full hardware run and results | Approve the default route change. P09b repeats checks on the switched build. |

The intermediate hands/HUD checkpoint implements D12. G1, G2 and G4 remain owner decisions under branch rules. Record the owner's dated decision, revision, accepted images and scope in `EXECUTION.md`. Missing evidence stays pending.

### Completion definition

The next AI's final report must link revision and working-tree state, each D01–12 proof, all test outcomes including failures/skips, fresh renders and sampled values, physical interaction journeys, audio examples and provenance, save-recovery tests, performance traces, gate decisions, residual issues and rollback route. Mark an unfinished task as such and name the next executable check.
