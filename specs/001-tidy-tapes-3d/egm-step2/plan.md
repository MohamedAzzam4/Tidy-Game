# Step 2: the Vintage Tape Archive Shop

Plan for approval, revision 4. Nothing here is built; Step 1 is closed at `1b5a676` and pushed.

**Provenance.** Written against branch `threejs-experiment` at `8ba9848`. Every `file:line` in this document was taken at `41f34ef`, which is an ancestor of `8ba9848` and differs from it only in this folder (plan, packets, reports, digest). Nothing in `threejs/` changed between the two commits.

**What revisions 2 to 4 are.** Revision 1 was reviewed by five fresh no-context reviewers (zoom-out, comprehension, design-critic, implementation-readiness, codebase-details), whose reports are filed in `reports/`. Their verdicts were unanimous that revision 1 could not be built: six blocking findings from zoom-out, five from comprehension, five from design-critic, nine from implementation-readiness, five from codebase-details. Revision 2 resolved every one of them in the document rather than deferring them, and folded in the user's answers to all eight open questions. Revision 2 was then re-reviewed by design-critic and implementation-readiness, and revision 3 resolved their eleven findings. Revision 4 folds in five corrections from his own read of the plan, including a sign error in the worked slot position that no reviewer caught. Section 18 maps every finding to what changed, and lists what was deliberately not fixed.

---

## 1. What Step 2 delivers

The starter room (8.0 x 7.0 x 3.2 m, 64 rows on two walls) is replaced by a walkable shop of 8.40 x 11.00 x 3.50 m holding **one cabinet per cassette format**, with the five-format board wired to the cabinets, the acrylic display trays, a golden-hour lighting rig, and the props.

In scope, and named because revision 1 wrongly called these furniture:

- the room shell, the five cabinets and the props;
- the board, re-keyed from 64 rows on two walls to 32 rows per active cabinet;
- **the milestone ladder**, because one row per group per format removes the second row that "combo" was defined by (section 9.4);
- **save version 2**, because the board's tape ids and the room's surface rectangles both change (section 10);
- **the lighting rig**, replaced whole, with one existing light deleted and one kept as a shadow caster (section 8);
- **the diagnostic cameras and all eight visual baselines**, re-shot once (section 14).

Out of scope: new mechanics, new skills, new audio, a settings menu, a shop door that opens.

---

## 2. What exists today, and what it costs to replace

| Today | Where | What Step 2 does to it |
| --- | --- | --- |
| Room shell 8.0 x 7.0 x 3.2, one window in the back wall, door decor | `room.ts:510` `buildRoom`, `layout.ts:15` `ROOM` | Rebuilt at 8.40 x 11.00 x 3.50 with three window bays on +X and the door on +Z |
| 64 bays, 64 playable rows, two rows per group, on two walls. `DECOR_BAYS` is empty: 4 levels x 8 windows x 2 walls is exactly the 64 rows | `layout.ts:102-192` | Replaced by per-format cabinets, 32 rows each: 96 rows at the default three cabinets, 160 at five |
| Shelf boards and row channels | `room.ts:973` `buildShelfBoards`, `:998` `buildShelves`, `:1886` `rowChannels` | Rebuilt from the cabinet table; row channels become cabinet-derived |
| Row tags, one per row | `room.ts:1068` `ROW_TAG`, `:1071` `buildRowLabels` | One placard per group per cabinet, above its bay: 32 a cabinet, 96 at default, 160 at five (section 9.5) |
| Six diagnostic cameras, eight visual baselines (2 sizes x 4 shots) | `layout.ts:223` `DIAGNOSTIC_CAMERAS`, `tests/visual/probe.spec.ts` | Six new cameras proposed in section 14, baselines re-shot once, reviewed by eye first |
| Board: 512 tapes from `worldgen.ts` | `game/worldgen.ts`, `DEFAULT_ACTIVE_FORMATS = ['standard','micro']` (`formats.ts:168`) | `board.ts`'s slots-first plan, 256 tapes a cabinet; `worldgen.ts` deleted, its scatter seeding moved into `board.ts` |
| Save v1 keyed to 512 tapes and 64 rows | `game/save.ts:27` `SAVE_VERSION = 1`, rejected at `:358` | Version 2, with the tape ids re-keyed and the active set recorded (section 10) |
| Lighting: sun, sky, room fill, cool, bounce, two shelf fills, table fill, ambient, desk lamp | `lighting.ts:30` `LIGHTING` | New rig, per-light keep/delete table in section 8 |
| Repair station, four camera stations, scatter surfaces, skill surfaces | `layout.ts:216` `STATIONS`, `:278` `SURFACES`, `:242` `REPAIR_VIEW` | All re-placed in the new frame (section 6) |

**The largest hidden cost is the visual re-baseline.** Every visual assertion is pinned to the old room, so the checkpoint after the room lands is a full visual review, not a diff. It is scheduled in phase 5 with its own commit and its own frame-by-frame review, not left as "at the checkpoint".

---

## 3. Definitions this document uses

Revision 1's worst readability failure was one noun doing three jobs. These are fixed for the rest of the document.

- **The board** is the logical slot plan in `board.ts`: 32 groups per format, one row per group per format, 8 slots per row, 256 slots per format. The board is data. It is never furniture.
- **A cabinet** is the furniture that holds one format's board. A **shelf** is one horizontal level of a cabinet. A **column** is one row's position along the shelf. A **row** is one group's 8 slots, side by side. A **slot** is one tape's place.
- **The 1:1 invariant** is: an active cabinet holds exactly as many tapes as it has slots, every slot filled when the board is tidy, and `checkOneToOne` in `board.ts` returns empty. It applies to active cabinets only.
- **A bay** is one row's opening in the furniture (one column of one shelf). 32 bays a cabinet.
- **An aisle** is a walkable channel between two cabinet faces. A **gap** is the space between two cabinets in the same run, which is not walkable and has no width rule.
- **Kind** is the cabinet's front treatment, and it changes no slot volume: `cubby` open grid, `bay` reinforced uprights, `tray` an acrylic tray per bay, `bin` a low front lip, `pigeonhole` a small-cell grid. Every kind holds its tapes upright (section 7).
- **The user** is Mohamed Azzam. "His spec" is the Architectural & Visual Upgrade Specification, WhatsApp, 2026-12-12, Phases 2 to 4. "His decisions of 14:33" are from 2026-12-12, 14:33 EET.

---

## 4. The five cabinets, derived rather than typed

Revision 1 hand-typed shelf counts and three of the five did not divide 32. The counts are now the output of one derivation, and the table is a printout of it. A unit test recomputes the table from the constants and compares it with `CABINET_TABLE`, a constant in `cabinets.ts` that this table is copied from; the test never reads this markdown.

**The derivation.** For a format `f` and a cabinet of usable length `L`, usable height `H` and column count `C`:

```
rowLength(f)   = slotPitch(f) * SLOTS_PER_ROW          // formats.ts:136, already per format
shelfPitch(f)  = widthM(f) + SHELF_CLEARANCE           // SHELF_CLEARANCE = 0.075 m
S              = the largest divisor of 32 with S * shelfPitch(f) <= H
C              = 32 / S
assert  C * rowLength(f) <= L
columnPitch      = L / C
actualShelfPitch = H / S
```

**Shelves are maximised first, then columns.** That order is the design rule, not an accident: air above a shelf is what makes a cabinet read half empty, so the shelf pitch is driven as close to the tape's own height as the carcass allows, and the surplus goes horizontally, between groups, where it reads as display spacing and gives each group's placard its own place. Revision 2 maximised columns instead and produced 0.445 m and 0.550 m shelf pitches over a 0.138 m tape in cabinets 1 and 3, which is 0.31 m and 0.41 m of air on every shelf.

The divisors of 32 are 1, 2, 4, 8, 16 and 32, so `S` and `C` are always integers and every cabinet always holds exactly 32 rows. Where `columnPitch` exceeds `rowLength`, the bay stays `rowLength` wide and is centred in its column, so a placard reads as belonging to one group rather than to a gap.

**Why `SHELF_CLEARANCE` is 0.075 m.** It is the smallest value that clears a tape's full height (`widthM`) plus the shelf board (0.018 m) plus enough air for a hand to reach over a seated tape, and it reproduces the double-wide pitch the user computed himself (0.22 m) exactly: 0.1449 + 0.075 = 0.2199.

**The table, at the default tape size (150%).** Every number below is computed from the formulas above; the test asserts the last two columns.

| # | Format | Carcass (X, Z, height) | Cupboard | Usable L x H | `rowLength` | `shelfPitch` | Columns | Shelves | Column pitch | Shelf pitch | Rows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | standard | X -4.20..-3.65, Z -3.50..-0.30, 2.50 | 0.72 | 3.20 x 1.78 | 0.210 | 0.213 | 4 | 8 | 0.800 | 0.2225 | 32 |
| 2 | double_wide | X -4.20..-3.65, Z +0.50..+3.60, 2.50 | 0.72 | 3.10 x 1.78 | 0.399 | 0.220 | 4 | 8 | 0.775 | 0.2225 | 32 |
| 3 | transparent | X -2.15..-1.45, Z -3.50..-0.60, 2.20 | 0.60 | 2.90 x 1.60 | 0.210 | 0.213 | 8 | 4 | 0.3625 | 0.400 | 32 |
| 4 | slipcase | X -2.15..-1.45, Z +0.60..+3.30, 1.35 | 0.35 | 2.70 x 1.00 | 0.244 | 0.221 | 8 | 4 | 0.3375 | 0.250 | 32 |
| 5 | micro | X -3.50..-1.10, Z -5.50..-5.05, 2.40 | 0.72 | 2.40 x 1.68 | 0.157 | 0.151 | 4 | 8 | 0.600 | 0.210 | 32 |

Every cabinet closes at 32 rows and 256 slots, and every one now packs vertically: shelf pitches are 0.2225, 0.2225, 0.400, 0.250 and 0.210 m against tape heights of 0.138, 0.145, 0.138, 0.146 and 0.076 m, so the air above a shelf is 0.085, 0.078, 0.262, 0.104 and 0.134 m. **The shelves fill the usable height** (`actualShelfPitch = H / S`), so the top shelf sits against the top rail and there is no leftover band; the minimum check `S * shelfPitch(f) <= H` is the guard, and cabinet 2 at 1.759 m of its 1.78 m is the tightest, so it is the first the test walks.

Horizontally, `columnPitch = L / C` with the bay `rowLength` wide and centred, so the surplus is air between two groups, never a wider bay: cabinet 1 has four 0.800 m columns holding four 0.210 m bays, and each group's placard stands in that air.

**Cabinet 3 is now the loosest vertically at 0.262 m of air**, and the arithmetic says why: his 2.20 m carcass with the 0.60 m base cupboard he asked for leaves 1.60 m, which holds four shelves of 0.400 m, where eight shelves of 0.213 m need 1.704 m. A 0.45 m cupboard instead of 0.60 would fit eight shelves at 0.219 m, so this is a one-constant choice and it is his; the plan builds 0.60 as he specified.

**The four columns also match his reference.** A placard above a column of one group (`♥ 05`) needs a column that is one group wide, which is what C = 4 with S = 8 gives: eight groups stacked in a column, each with its own placard above its own bay.

The user's own arithmetic reproduces from these formulas: 4 groups a shelf x 8 shelves for double_wide, 0.22 m pitch, four groups across 1.60 m of the 3.10 m length; 8 groups a shelf x 4 shelves for slipcase, 8 x 0.244 = 1.95 m of the 2.70 m length; 8 x 4 for micro.

**Facing.** Every cabinet declares a facing, because `box` alone cannot tell `slotWorld` which way the slots run:

```ts
interface CabinetSpec {
  format: FormatId;
  box: { min: Vec3; max: Vec3 };   // carcass AABB, world
  facing: '+x' | '-x' | '+z' | '-z';  // the side the player opens
  cupboard: number;                 // height of the closed cupboard at the base
  kind: 'cubby' | 'bay' | 'tray' | 'bin' | 'pigeonhole';
}
```

Rows and slots are read from `formatOf(format)` and the board plan, never re-declared: `rows`, `slotsPerRow` and the pitches are computed (section 9.1). Cabinet 5's footprint is written X then Z like the other four.

Cabinets 1 and 2 stand against the -X wall and face `+x`. Cabinets 3 and 4 are islands and face `+x` as well, with a plain back panel toward the -X bank, so the room reads as one wall of stock behind two free-standing islands. Cabinet 5 stands on the back wall and faces `+z`.

**Aisle test.** Bank A's face is at X -3.65 and bank B's back at X -2.15: a 1.50 m service aisle, walkable, and the only aisle between two cabinet faces. Every other channel is between a cabinet face and open floor, which has no minimum. A gap between two cabinets in the same run (cabinet 1 to cabinet 2 is 0.80 m at Z -0.30..+0.50, cabinet 3 to cabinet 4 is 1.20 m at Z -0.60..+0.60) is not an aisle: it is closed by a carcass end panel and is not walkable. `cabinets.spec.ts` asserts the 1.50 m aisle and asserts that every cabinet's approach corridor (the bay volume extruded 0.30 m along the facing) is free of other geometry.

**The two inactive cabinets.** He asked that the room still read as a shop when a cabinet is not active. The inactive cabinets are **built and present, with their shelf structure empty and their front closed by a drawn fabric blind** carrying the format's name and a small "not in stock yet" line. That keeps the 1:1 feel (a real shop has a cabinet with the shutter down), costs two merged meshes and two decals, adds two draw calls, and needs no empty-slot geometry. The 1:1 invariant is asserted per active cabinet; a test asserts an inactive cabinet holds zero tapes and that its blind is present. The blind is a plane at the carcass face, so it hides the empty bays entirely.

**Default active set: `standard`, `transparent`, `double_wide`** (his decision). All five is a developer flag (`?formats=all`, alongside the existing URL-parameter channel; there is no settings module and this step does not add one). Save v2 records the active set anyway, because it is one field and it decides which tapes exist (section 10).

---

## 5. The room shell

| Element | Value |
| --- | --- |
| Interior | 8.40 wide (X -4.20..+4.20) x 11.00 deep (Z -5.50..+5.50) x 3.50 high; floor 92.4 m² against the old 56.0 m², **+65%** |
| Floor | honey oak parquet `#C98E4B`, staggered planks with dark seams, reusing `floorBoardTexture()` (`room.ts:203`) with a new base colour |
| Walls | warm plaster `#D9B47E` on +X, +Z and -Z, reusing `plasterTexture()` (`room.ts:237`); the -X wall behind cabinets 1 and 2 is the same plaster, with a 0.10 m painted skirting and no decor, because 6.30 m of it is hidden by two cabinets |
| Ceiling | `#EFE4CC`, reusing `plasterTexture()` at a lighter base |
| Right wall (+X) | three window bays at Z -2.80, 0.00, +2.80, each 1.80 wide, sill 0.95, head 2.70, plus a clerestory band 2.85..3.30 on this wall only |
| Glass | `castShadow = false` on the panes; only the mullions cast |
| Front wall (+Z) | shop door centred at X 0, glass upper pane, hanging CLOSED sign, doormat, 2-3 stacked boxes at (-3.40, +4.80). **Fixed scenery: no opening animation, no interaction surface** (his decision) |
| Back wall (-Z) | workshop bench at X +0.20..+2.00, Z -5.50..-5.00, clearing cabinet 5 (which ends at X -1.10); pegboard above it; wall clock at (2.60, 2.65, -5.45) |
| Spawn | (0.80, 1.62, +4.30), yaw 24 degrees west of -Z, so the first frame holds both islands and the -X bank rather than the back wall. First pass; the look gate confirms it |
| Outside | a flat sunset backdrop at X +8.5..+14.0 and **one** layer of tree and roof silhouettes (revision 1 had two; the second cannot be seen through three 1.80 m bays and is a polish item) |

**Reuse, stated so this is a re-arrangement and not a second copy of `room.ts`.** The new shell keeps `woodGrainTexture()` (`:162`), `floorBoardTexture()` (`:203`), `plasterTexture()` (`:237`), `sunsetTexture()`, `texturedToon()` (`:291`), the `Builder` class, `addMerged`, `PropRecord` and `PROP_IDS`. `ROOM_DIMS` (`room.ts:80`) is deleted so `layout.ROOM` is the only source of room size; `ROOM_COLOURS` (`:46`) stays as the colour table.

---

## 6. Furniture, props and collision

Revision 1 named props without placing them and left the keep-outs to the implementer, which is where a wrong rectangle silently breaks the opening pile. Every prop is now placed. Coordinates are first-pass and the look gate may move any of them; the *list* and the surface identities are fixed.

Every extent below is X then Z, the same convention as the carcass table, and every rectangle is written as the world interval it occupies so an implementer never has to apply a half-extent.

| Prop | Centre (x, y, z) | X interval | Z interval | Top | Collider |
| --- | --- | --- | --- | --- | --- |
| Table 1 (work table, notebook host) | (+1.50, 0.75, +1.50) | +0.60..+2.40 | +1.10..+1.90 | 0.78 | box |
| Table 2 (work table) | (+1.50, 0.75, -1.80) | +0.60..+2.40 | -2.20..-1.40 | 0.78 | box |
| Rolling cart (skill surface) | (+2.95, 0.45, +2.55) | +2.60..+3.30 | +2.20..+2.90 | 0.90 | box |
| Carry tray 2 (skill surface) | (+2.95, 0.45, -3.30) | +2.60..+3.30 | -3.65..-2.95 | 0.90 | box |
| Workshop bench | (+1.10, 0.85, -5.25) | +0.20..+2.00 | -5.50..-5.00 | 0.87 | box |
| Pegboard | (+1.10, 1.85, -5.48) | +0.30..+1.90 | -5.50..-5.46 | - | none (wall) |
| Step stool A | (-3.30, 0.22, +4.00) | -3.52..-3.08 | +3.82..+4.18 | 0.44 | box |
| Step stool B | (+2.90, 0.22, -0.40) | +2.68..+3.12 | -0.58..-0.22 | 0.44 | box |
| Plant A | (-3.90, 0, +4.60) | -4.15..-3.65 | +4.35..+4.85 | 0.90 | cylinder r 0.25 |
| Plant B | (+3.90, 0, -4.80) | +3.65..+4.15 | -5.05..-4.55 | 0.90 | cylinder r 0.25 |
| Plant C | (-0.20, 0, -4.55) | -0.45..+0.05 | -4.80..-4.30 | 0.90 | cylinder r 0.25 |
| Poster 1 | (-4.19, 2.95, -4.20) | -4.20..-4.18 | -4.55..-3.85 | - | none (wall) |
| Poster 2 | (-4.19, 2.95, +4.20) | -4.20..-4.18 | +3.85..+4.55 | - | none (wall) |
| Poster 3 | (-2.60, 1.90, +5.49) | -2.95..-2.25 | +5.48..+5.50 | - | none (wall) |
| Table clutter | on Table 1 and Table 2 | mug, pencil cup, screwdrivers, swabs, splicing tape | - | - | none (visual) |

Table 1 sits by the windows at (+1.50, +1.50), aligned with Table 2 at (+1.50, -1.80), so the centre aisle opens down the middle of the room and both tables catch the sunset light (his decision). It is clear of cabinet 4's approach corridor (X -1.45..-1.15) by 2.05 m, clear of the cart (X 2.60..3.30, Z 2.20..2.90) by 0.20 m in Z, and clear of every scatter rectangle. Every prop above was re-checked against every corridor and every scatter rectangle after the move.

**Scatter surfaces** (where the opening pile may land) replace the list wholesale, and `SCATTER_SURFACES` in `game/constants.ts` is **derived from `SURFACES`** by kind, not a second hand-written list, so it cannot drift from it:

| Id | Kind | X interval | Z interval | Y |
| --- | --- | --- | --- | --- |
| `table-1` | table | +0.70..+2.30 | +1.20..+1.80 | 0.78 |
| `table-2` | table | +0.70..+2.30 | -2.10..-1.50 | 0.78 |
| `floor-centre` | floor | -1.10..+1.80 | +2.00..+3.20 | 0 |
| `floor-back` | floor | -0.20..+2.40 | -4.20..-3.35 | 0 |
| `floor-right` | floor | +2.60..+4.00 | +0.30..+2.10 | 0 |

**Skill surfaces** (the two containers the skills add) are in `SKILL_SURFACES` and stay out of the scatter list, exactly as `layout.ts:288-299` records: a cart the player has not bought must not have tapes on it at boot.

| Id | X interval | Z interval | Top |
| --- | --- | --- | --- |
| `cart` | +2.60..+3.30 | +2.20..+2.90 | 0.90 |
| `tray-2` | +2.60..+3.30 | -3.65..-2.95 | 0.90 |

**Notebook host.** `NOTEBOOK_AT` and `NOTEBOOK_REACH_M` move onto Table 1 with it: `NOTEBOOK_AT` = (+2.10, 0.79, +1.50), reach 0.95 m measured from the standing spot at (+1.50, 1.62, +2.15), which is 0.88 m away. The old host was the right-hand side table, which does not exist in the new room; leaving the notebook at its old coordinates would float it 0.74 m above open floor.

**Every scatter rectangle re-checked after the move:** `table-1` is inside the new table top; `floor-centre` (Z +2.00..+3.20) clears Table 1's north edge (Z +1.90) by 0.10 m; `floor-back` clears plant C; `floor-right` clears the cart. No scatter rectangle contains any solid prop, which `cabinets.spec.ts` asserts by testing each rectangle against the prop AABBs.

**Stacks** are 5 to **8** tapes, not 5 to 10: `STACK_LIMITS.maxHeight` is 8 (`layout.ts:265`) and `supportGraphSchema` rejects anything deeper (`:347-349`).

**Collision** has one source: `roomColliders(): Collider[]` in `player.ts:66`. It is rebuilt from the cabinet table plus the prop table above, so a 2.50 m carcass the player could otherwise walk through is a box collider, and the cupboard fronts are part of it. `PropRecord` keeps its `mount` field but the three mount names become `wall-left | wall-right | wall-back | floor`, and no prop uses a wall mount except the posters and the pegboard.

**Stations and pinned views** all move, because all four look at old furniture:

| Name | Old | New |
| --- | --- | --- |
| `STATIONS.home` | (-0.1, 1.56, 0.6) | (0.80, 1.62, +4.30) looking (0.00, 1.40, -2.00), fov 62 |
| `STATIONS.desk` | (-0.75, 1.35, -0.55) | (-0.40, 1.40, +1.70) looking (-0.40, 0.80, +0.60), fov 58 |
| `STATIONS.shelves` | (1.7, 1.6, 0.35) | (-1.00, 1.55, +0.60) looking (-4.00, 1.45, +0.60), fov 70 |
| `STATIONS.bench` | (1.55, 1.45, 0.55) | (+1.10, 1.45, -3.60) looking (+1.10, 0.95, -5.20), fov 62 |
| `REPAIR_VIEW` | (2.86, 1.55, 1.78) | (+1.10, 1.55, -4.05) looking (+1.10, 0.87, -5.20), fov 60 |
| `BENCH_REACH_M` | measured to the +X bench | re-measured to the -Z bench; the value is set by the same test that measures it today |

---

## 7. The acrylic trays (cabinet 3)

The transparent tapes stand **upright** (his decision, subject to the design critique below). One tray per bay, 32 a cabinet, and the tray is the bay's own front: a clear acrylic panel 2.5 mm thick on three sides with a front lip, no lid.

**Sorting: the acrylic merges per shelf, and all of it draws before the tapes.** He settled this himself: an instanced tape pool cannot carry a per-instance `renderOrder`, a fixed per-tray band order flips when the cabinet is viewed from the other side, and the lip is only 19% of the face, so the ordering does not show. The acrylic is therefore **two merged meshes per shelf**, four shelves, eight meshes a cabinet:

- the **panel** (backs, sides and front lip of all eight bays on that shelf), merged per shelf: `renderOrder` 0;
- the **rim strips** of that shelf, merged: `renderOrder` 0 as well, and their own mesh because their material is unlit and 0.85 against the panel's 0.22.

All 256 tapes keep their three bands at 1, 2 and 3, so every tape draws after every acrylic panel in the cabinet. The acrylic is eight draw calls a cabinet, down from the ninety-six a per-tray split would cost, and section 11 counts eight.

**What that costs, stated plainly:** where a lip crosses a tape, the tape draws over the lip instead of under it. At 19% of the face, with a 2.5 mm rim, this is the trade he accepted; the acceptance frame in 14.4 photographs a seated tape behind a lip from 0.4 m so the choice is visible in a review rather than argued in prose.

**Materials, with the flags that revision 1 contradicted.** `transparent` is now stated for every row, because it decides which pass the mesh joins.

| Element | Material | `transparent` | `depthWrite` | Order | Shadows |
| --- | --- | --- | --- | --- | --- |
| Reels and hubs inside a transparent tape | toon, opaque | false | true | 1 | cast + receive |
| Transparent shell | `translucentShellMaterial()`, opacity 0.38, `FrontSide` | **true** | false | 2 | cast off |
| Printed strip and spine card | `printedArtMaterial()`, **opaque**, no alpha in the material | false | true | 3 | off |
| Acrylic panel, one mesh a shelf (backs, sides, lip) | toon, opacity 0.22, `DoubleSide` | true | false | 0 | off |
| Acrylic rim strips, one mesh a shelf | unlit `#F4ECE0`, opacity 0.85 | true | false | 0 | off |

The strip's `faceCoverage` is 0.2 (`formats.ts:95`) and the printed art is baked into the strip's own atlas cell, so the strip is a solid opaque quad of the right aspect. Revision 1's "opaque, alpha 0.625" was two materials in one row; there is no alpha.

**The shell's missing back face.** `FrontSide` with `depthWrite false` means a transparent tape's far side is not drawn, so what shows through is the tape behind it. That is correct for a cassette whose reels are opaque geometry inside the shell: the eye sees shell, then reels, then the next shell. It is wrong only if a reel is missing from the line of sight, which the reel geometry covers at every angle the player can reach (the reels are 80% of the face's height). The acceptance frame in section 14.4 checks it.

**The lip and the tape.** The lip covers the bottom 25% of the tape's height as he specified, and it stops below the printed strip: the strip's bottom edge is at 20% of the face, so the lip's top is at **19% of the tape's height**, in metres per format: 0.0262 (standard, transparent), 0.0275 (double), 0.0278 (slipcase), 0.0144 (micro). For the micro format 25% would have been 0.0190 and would have covered the strip, which is why the number is per format and not a percentage.

**The risk this plan accepts, stated as a risk.** A tape behind a lip it should be in front of will draw wrong, because the order is fixed by band, not by depth. The mitigation is geometric: the lip never crosses a tape's face, only its lower edge, and the tray is open at the top, so nothing a player can place sits behind a lip. Section 13 carries it as a limit with its acceptance frame.

**Ink pass.** Both blended layers are excluded from the ink pass's depth-and-normal target, as the transparent shell already is: the pass renders opaque geometry only, so the acrylic and the shells add nothing to it. That keeps the ink pass's cost tied to opaque geometry, which is what section 11's budget assumes.

---

## 8. Lighting

Revision 1 gave no energies, no frustum, no disposition of the existing lights, and demoted the one shadow-casting practical. All four are fixed here. Every value below is first-pass and is re-measured at the look gate; what is fixed is the structure and the method.

**What happens to today's ten lights:**

| Light (`lighting.ts`) | Disposition |
| --- | --- |
| `sun` | **Replaced.** New position (+9.00, +7.50, +2.00), target (0.00, 1.20, 0.00), colour `#FFBC75`, energy **2.10**, shadow map 2048 |
| `sky` | **Replaced and renamed `skyBounce`**: the room's only `HemisphereLight` (sky `#FFF2DC`, ground `#A86E42`, energy 0.65). `LightingRig.sky` is retyped and renamed |
| `roomFill` | **Deleted.** Its own comment says it must go when the window lands, and this step lands three |
| `cool` | **Kept**, re-valued: colour `#A8BCD6`, energy 0.55, position (-4.00, 2.50, +3.00) |
| `bounce` | **Kept and renamed `floorBounce`**: still a `DirectionalLight`, colour `#FFC79A`, energy 0.30, position (+0.50, -3.00, +1.50) |
| `shelfFill` | **Kept and re-aimed** at cabinet 1: colour `#FFD9B0`, energy 1.6, position (-3.20, 1.60, -1.90), distance 4.2 |
| `shelfFillRight` | **Kept and re-aimed** at cabinets 3 and 4: colour `#FFD9B0`, energy 1.3, position (-1.20, 1.60, +1.40), distance 4.0 |
| `tableFill` | **Kept**, re-placed over Table 2: (-1.35, 1.75, -1.05) -> (+1.50, 1.75, -1.80), distance 3.2 |
| `ambient` | **Kept**, energy 0.22 |
| `lamp` (desk/architect lamp) | **Kept as a shadow caster.** It is the user's own direction of 2026-12-06 ("the engine computes the pool instead of the room painting one") with a measured shadow camera. New numbers: position (+0.60, 1.62, -5.30), target (+1.10, 0.86, -5.20), colour `#FFE0B0`, energy **0.85**, angle 0.60 rad, penumbra 0.35, distance 1.60, `castShadow = true`, shadow map 1024, **near 0.10, far 1.60**. The old near 0.15 / far 1.20 were pinned because a wrong far plane silently killed the pool, so the new pair is measured against the bench top at 0.87 and the `lighting.spec.ts` rewrite asserts both |

**The new rig:**

- **Key:** `DirectionalLight` at (+9.00, +7.50, +2.00) aimed at (0.00, 1.20, 0.00), `#FFBC75`, energy **2.10**, the only *directional* shadow caster, `PCFSoftShadowMap`, 2048. **Shadow frustum 7.0**, up from 5.5: the room's diagonal grew with the floor, and 7.0 is the smallest half-extent that covers every surface the sun can reach in the new frame (5.5 was measured for 8.0 x 7.0; the new room is 8.40 x 11.00, and the far corner is 6.94 m from the light's axis). At 2048 that is 6.8 mm per texel, so a 60 mm mullion still reads as a bar. `near` 0.5, `far` 40, `bias` -0.0004, `normalBias` 0.02.
- **Bounce:** two lights, two names, no shared noun. `skyBounce` is the single `HemisphereLight` (energy 0.65) and `floorBounce` is the kept `DirectionalLight` (energy 0.30). The returned rig is exactly `{ sun: DirectionalLight, skyBounce: HemisphereLight, cool: DirectionalLight, floorBounce: DirectionalLight, shelfFill: PointLight, shelfFillRight: PointLight, tableFill: PointLight, pendantA: PointLight, pendantB: PointLight, terracotta: PointLight, lamp: SpotLight, ambient: AmbientLight }`, twelve nodes, and `roomFill` is not in it. `lighting.spec.ts` asserts those twelve names and their types, so a renamed or missing node fails the build.
- **Practicals, `castShadow = false` except the lamp:** two pendants over the centre aisle at Y 2.75, positions (-1.20, 2.75, +1.20) and (-1.20, 2.75, -2.20), energy 0.9, distance 5.0; the terracotta shelf lamp on Table 1, energy 0.5, distance 2.4.
- **Atmosphere:** `FogExp2` `#F2D5B1` at **0.006**, down from revision 1's 0.010, because an 11 m room at 0.010 puts about 1% haze on a tape at arm's length and 10% on the far wall. Fog does not reach `ShaderMaterial`s (the printed art and the decals), which is why it stays low: the far wall may haze, a printed symbol may not.
- **Dust motes:** one `Points` cloud, 400 points, 0.8-1.6 mm, colour `#FFE9C9`, opacity 0.35, bounds X -4.0..+4.0, Y 0.3..2.8, Z -5.2..+5.2, drift 0.02 m/s on a 12 s loop, owned by `lighting.ts`, animated on the existing single loop.

The ink pass and the ACES 0.80 tone curve are untouched. If the room reads dark, the rig moves, not the curve. **The look gate is the check**: four frames (spawn, bank, tray close, bench) sampled for mean luminance in three bands, and the rig is re-tuned before the baselines are shot, never after.

---

## 9. The board, wired to the cabinets

### 9.1 Where the numbers live

`CabinetSpec` (section 4) declares only what the furniture owns: box, facing, cupboard, kind. Rows, slots and pitches are read from `formatOf(format)` and the board plan. The old drift, three numbers written three ways, cannot occur because there is one number.

`planSlots(activeFormats)` in `board.ts` already returns rows and slots keyed by (format, group, slot). Step 2 adds `cabinetOf(format)` in a new module, `cabinets.ts`, and `slotWorld(cabinet, row, slot)` replaces `slotWorld(row, slot)` (`layout.ts:194`).

```ts
export function slotWorld(cabinet: CabinetSpec, row: number, slot: number): Vec3
```

**Row order is fixed: rows are numbered along a shelf first, then up the shelves.** For cabinet `c` with `C` columns and `S` shelves, row `r` sits at column `r % C` and shelf `floor(r / C)`; with C = 4 and S = 8, rows 0-3 are the bottom shelf and rows 28-31 the top. Within a column, slot `j` runs left to right in the direction of the facing's right-hand vector. This is the mapping the reference placard implies (a placard above a column of one group), and it is asserted by a test that walks all 32 rows of every cabinet.

**One worked result**, cabinet 1 (standard, facing `+x`, carcass X -4.20..-3.65, Z -3.50..-0.30, cupboard 0.72, C 4, S 8, column pitch 0.800, shelf pitch 0.2225):

```
columnCentreZ(r=0) = -3.50 + 0.800 * (0 + 0.5)          = -3.10
shelfCentreY(r=0)  =  0.72 + 0.2225 * (0 + 0.5)         =  0.83125
slotZ(j)           = -3.10 - (7 * 0.02625)/2 + j*0.02625 = -3.1919 + 0.02625j
tapeX              = -3.65 - 0.09/2 - 0.02               = -3.715   (recessed 20 mm behind the face, toward -X)
```

`slotWorld(cabinet1, 0, 0)` = (-3.715, 0.83125, -3.1919). Row 5 is column 1, shelf 1: Z -3.10 + 0.800 = -2.30, Y 0.72 + 0.2225 * 1.5 = 1.05375.

The sign matters: cabinet 1's face is at X -3.65 and its interior runs toward -X, so a tape recessed behind the face is at a **more negative** X, not a less negative one. Revision 3 had this inverted.

**The test that would have caught it.** `cabinets.spec.ts` walks all 32 rows and 8 slots of every cabinet and asserts, for each result: the point lies inside the carcass AABB inset by half a tape, and its component along the facing normal is on the interior side of the face plane. A sign error fails on the first slot of the first cabinet.

**What is deleted or retyped.** `Row`, `Bay`, `BAYS`, `BAYS_FINAL`, `ROWS`, `GROUPS`, `ROW_LEN`, `RIGHT_LEVELS`, `RIGHT_WINDOWS`, `BACK_LEVELS`, `BACK_SLOT_X`, `rowChannel()` and `rowChannels()` all go; `rowChannel` and `rowChannels` come back cabinet-derived in `cabinets.ts` (the grab volume and the corridor test read them). `Group.rowIds: [number, number]` becomes `rowIds: Record<FormatId, number>`, which is the type change revision 1 never mentioned. `model.ts` and `game/shell.ts` read `rowIds` and are updated with it.

### 9.2 Tape identity

A tape's id stays a **number**, because `checkOneToOne`, `chooseLoose`, `TrayState.slots`, `canFile`, `SlotDrop.tape` and `supportGraphSchema` are all typed on numbers and retyping them would be a much larger change than this step needs. What changes is the derivation:

```ts
id = FORMAT_IDS.indexOf(format) * SLOTS_PER_FORMAT + slot    // 0..1279, stable
```

**What he approved, what this revision does, and why he should rule on it.** He approved decision 13 as a string id, `format:group:slot`. This revision uses the numeric `format * 256 + slot` instead, and the intent is preserved: an id no longer depends on a tape's position in the active list, so dropping or adding a cabinet cannot renumber a surviving tape. The reason for the numeric form is that six typed consumers hold ids as numbers, and a string id changes every one of them: `checkOneToOne`'s slot lookup, `chooseLoose` returning `number[]`, `TrayState.slots` as `Array<number | null>` and `canFile(tapeId: number)`, `SlotDrop.tape`, and `supportGraphSchema`'s positive-integer rule, which would reject every stacked tape. The numeric form is one line in `board.ts`; the string form is a type change across six files and the save schema. **If he wants the string, say so and revision 5 does it**, at the cost of those six signatures and a `id: string` in `SaveV2`.

An id is now a function of (format, slot) and not of the position in the active list, so dropping a cabinet cannot renumber a surviving tape. `PlannedTape.id` stays `number`, `group` stays `number`, `supportGraphSchema`'s positive-integer rule still holds, and `tray.ts`, `drag.ts` and `interaction.ts` keep their numeric types.

**The lookup changes with it.** `checkOneToOne` (`board.ts:156-161`) resolves a tape's home as `plan.slots[tape.id]`, which is only correct while an id is a slot index. It becomes `plan.slotsByFormat[tape.format][tape.slot]`, built once by `planSlots`. That is the one place the id change is more than arithmetic, and the 1:1 invariant in section 3 depends on it, so `board-live.spec.ts` asserts `checkOneToOne` returns empty after a cabinet is dropped from the active set. Section 16's entry for `board.ts` is "id derivation and the `checkOneToOne` lookup".

### 9.3 The board is live

The cabinet's slot list is what the tapes are created from: `planSlots(activeFormats)` produces 256 rows-slots per active format and `board.ts` creates exactly one tape per slot. A cabinet cannot be declared with a different count because it has no count of its own.

### 9.4 The milestone ladder, settled

One row per group per format means a group has one row in one cabinet, so revision 1's "combo = both rows of a group" had nothing to complete. His definition replaces it:

| Kind | Completes when | Count at default (3 cabinets) | Count at five |
| --- | --- | --- | --- |
| `row` | one group's 8 tapes are seated in one cabinet | 96 | 160 |
| `combo` | **the same group is closed in every active cabinet** (heart 05 closed in standard, transparent and double_wide) | 32 | 32 |
| `cabinet` | all 32 rows of one cabinet are complete | 3 | 5 |
| `job` | every active cabinet is complete | 1 | 1 |

The jump from `row` (8 tapes) to `cabinet` (256) is 32-fold, which the design critique called out; `combo` is what fills it, and at three cabinets it lands every third row on average. `MilestoneKind` in `hud.ts:13` keeps its four names and changes only its `combo` predicate. A test asserts each kind's completion count for both configurations.

### 9.5 Placards

One placard per group per cabinet, above its bay: 32 a cabinet, **96 at the default set**, 160 at five. All placards are one `InstancedMesh` (one draw call for the whole shop), each instance carrying the group's symbol and colour, with the number as the row's slot-count. They replace `ROW_TAG` and `buildRowLabels` (`room.ts:1068`, `:1071`).

---

## 10. Save version 2

Revision 1 said "version 2, old files rejected" and nothing else, while the ids under it changed. This is the schema.

```ts
export const SAVE_VERSION = 2;

interface SaveV2 {
  version: 2;
  activeFormats: FormatId[];          // the set the save was made with
  tapes: Array<{
    id: number;                       // FORMAT_IDS.indexOf(format) * 256 + slot
    format: FormatId; group: number; slot: number;
    home: 'cabinet' | 'surface' | 'tray' | 'cart' | 'floor';
    surfaceId?: string;               // for the non-cabinet homes
    traySlot?: number;                // 0..4, only when home === 'tray' or 'cart'
    pose: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
    defect?: string;
  }>;
  stacks: Array<{ surfaceId: string; layers: number[][] }>;   // SupportGraph, base first
  skills: Record<string, boolean>;
  milestones: { rows: string[]; combos: string[]; cabinets: string[]; job: boolean };
  achievements: string[];
  notebook: unknown;                  // unchanged shape from v1
  camera: { x: number; y: number; z: number; yaw: number; pitch: number };
}
```

**Rejection, exactly.** `game/save.ts:358` already returns `unknown save version N` when `value.version !== SAVE_VERSION`. In v2 that path returns the same error, `loadSave()` returns `null`, and `game/shell.ts` shows the existing "could not load save" banner with the reason string appended. There is no migration and no silent reset: the old file is left on disk untouched, so a player who returns to an older build still has it.

**Why no migration.** A v1 save names a row by index in a 64-row room whose rows no longer exist, and a tape by its slot index; the mapping from a v1 row to a (format, group) pair is not defined by anything in the old data. A guess would put tapes in the wrong homes and look like corruption. The cost is stated as a limit in section 13.

**Tray order and stacks.** `traySlot` is saved because the carry tray's five slots are ordered and a header drop files "in tray order" (`tray.ts`); without it a restored tray files arbitrarily. Stacks are saved as `SupportGraph` membership rather than rebuilt from poses, because a stack's layers cannot be recovered from six floats a tape: `worldgen.ts` seeds them today, `board.ts` seeds them after this step, and the save stores the graph. A stack whose `surfaceId` no longer exists is dropped and its tapes return to their cabinet homes.

**Validation** reads `SURFACES` and `SKILL_SURFACES` from the new frame (section 6), so a surface id that no longer exists is dropped with the tape returned to its cabinet home rather than rejected wholesale.

---

## 11. Performance

Revision 1's gate left out the shadow pass and its three-cabinet figure was not derived. Both are fixed. The gate is a **frame time of 16.6 ms at 1920 x 1080 on the user's own machine** with the ink pass on; triangle counts are the planning proxy, and the shadow pass is counted as its own column because a 2048 shadow map re-renders every caster.

**Per-format cost, measured in Step 1:**

| Format | Triangles a tape | Tapes a cabinet | Cabinet total |
| --- | --- | --- | --- |
| standard | 30 | 256 | 7,680 |
| double_wide | 54 | 256 | 13,824 |
| micro | 30 | 256 | 7,680 |
| slipcase | 42 | 256 | 10,752 |
| transparent | 586 | 256 | 150,016 |

**The budget at each configuration.** Room geometry is an estimate (260k) and is the first thing the perf suite measures; the tapes are counted, and the shadow pass re-renders the tapes plus the ~38k of room geometry that casts (cabinets, props, mullions), because walls and floor receive only.

The LOD figures below assume one column (32 tapes) of the transparent cabinet is inside 3.5 m; the rest draw the 62-triangle proxy.

| Configuration | Tapes | Tape tris | Room tris | Base pass | Ink pass | Shadow pass (casters) | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Default: standard + transparent + double_wide (768 tapes) | 768 | 171,520 | 260,000 | 431,520 | +431,520 | +209,664 | **1,072,704** |
| All five (1,280 tapes) | 1,280 | 189,952 | 260,000 | 449,952 | +449,952 | +228,096 | **1,128,000** |

Both configurations are **over** the 900k planning figure once the shadow pass is counted, and the default set saves only 55k, because the transparent cabinet alone is 150k of the tape cost. Cutting cabinets therefore cannot fund the gate, which is exactly the design critique's point: the lever is the transparent format's interior.

**The lever: a distance LOD on the transparent interior.** A transparent tape's 586 triangles are 30 of shell plus 556 of reels and hubs. Beyond 3.5 m from the camera the reels and hubs are under 12 px and read as two dark discs, so a second transparent pool draws a 62-triangle proxy (shell plus two flat discs). In a cabinet at most one column (32 tapes) is inside 3.5 m.

| Configuration, with the LOD | Tape tris | Base + ink | Shadow | Total |
| --- | --- | --- | --- | --- |
| Default three | 54,144 | 628,288 | 92,288 | **720,576** |
| All five | 72,576 | 665,152 | 110,720 | **775,872** |

That is inside 900k with 124k of headroom at five cabinets, and it does not cut a single cabinet or a single tape. **Cost of the LOD:** one extra draw call per active transparent cabinet (2 pools instead of 1), and a distance check over 256 instances on a 0.25 s cadence rather than every frame. The reel detail he approved stays at every distance a player can read it from.

**Named machine and measurement.** The perf suite (`tests/unit/perf.spec.ts` and the e2e run) records `renderer.info.render.triangles`, `.calls`, and a 120-frame mean frame time at 1920 x 1080 with the ink pass on, at both configurations, and prints the numbers into the checkpoint report. The user's GPU is recorded in that report; the gate is judged on his machine, not on a spec sheet.

**Draw calls.** Step 1 measured 19 for five formats' merged pools, so a format is about 3.8 calls (shell, decal, spine). At the **default three cabinets**: 12 tape pools + 1 transparent LOD pool + 1 placards (instanced) + 8 acrylic + 2 inactive blinds + the room's own ~14 = **38**. At **five cabinets**: 19 + 1 + 1 + 8 + 0 blinds + ~14 = **43**. The acrylic is eight calls for the one active transparent cabinet, not ninety-six, because it merges per shelf and all of it draws before the tapes (section 7); there is one strategy in this document and the earlier counts that added both are withdrawn.

**Fragment cost, and what is not modelled.** The rig grows from ten lights to twelve in a forward renderer, and every light is paid per fragment on three passes (base, ink, shadow). This plan does not pretend to model that: it states the count, keeps it to twelve, and judges the result on the measured frame time, which the perf suite records alongside the triangles and draw calls. If the frame time misses with the triangles inside budget, the light count is the first thing to cut (the two pendants and the terracotta are the cheapest to lose), and the look gate decides whether they were earning their cost.

**Fallback ladder if five cabinets miss 16.6 ms:** 1) transparent LOD distance 3.5 -> 2.5 m; 2) per-cabinet frustum culling (five merged room meshes instead of one); 3) drop the acrylic lip mesh and keep the backs only, which removes one call a cabinet and loses the lip's read; 4) report to the user with measured numbers and ask which cabinet set he wants. The default set is his decision and is not a perf mitigation.

---

## 12. Alternatives considered and rejected

| Alternative | Why rejected |
| --- | --- |
| Instance every tape | 1,280 instances, each with its own decal atlas and spine, cannot be merged for the ink pass; Step 1 measured 19 draw calls for merged pools, and instancing would multiply the ink pass's caster count. Merged pools with an LOD pool keep the pass's geometry contiguous |
| Cut to three cabinets to fund the gate | His modular rule makes the active set the game's length, and the numbers show the cut buys 55k of 1.15M. The transparent interior is 79% of the tape cost and is the real lever |
| Reduce reel and hub tessellation globally | He approved the detail pass (24-sided reels, 16-sided hubs, eight teeth) this morning; the LOD keeps it where it is seen and removes it where it is not |
| Angled trays for the transparent cabinet | He chose upright. Angled needs a wedge, changes the slot volume, and would break `slotWorld`'s single volume per slot |
| Per-tray tape ordering | Needs 32 tape meshes a cabinet, which breaks the ink pass's single contiguous pool and costs 32 draw calls; the split tray (backs at 0, lips at 4) gives the ordering a player sees for two calls |
| Migrate v1 saves | A v1 row index has no defined mapping to a (format, group) pair; a guess looks like corruption. A notice plus an untouched file is honest |
| A settings menu for the active set | No settings module exists anywhere in `src`; the only configuration channel is a URL parameter. A menu is a feature, not a step-2 item |
| Build the inactive cabinets as empty bays with no front | Reads as unfinished furniture and breaks the shop feel he asked for; a drawn blind is two meshes and reads as stock not in yet |
| Keep `roomFill` | Its own comment says it must go when the window lands, and this step lands three windows |

---

## 13. Risks and limits

1. **Old saves are lost.** A v1 file is rejected, not migrated, and the player starts a fresh board. His decision, and the cost is a save he cannot carry forward. The file is left on disk.
2. **A tape knocked behind a cabinet is unrecoverable today.** No existing system returns an out-of-bounds tape to play. Step 2 adds a bounds check to the physics step: a tape whose centre leaves the room AABB, or falls below Y -0.2, returns to its cabinet home with its pose reset, and a test drives a tape through a wall to prove it.
3. **The acrylic draws before the tapes, so a lip loses to a tape where they overlap.** He chose this over per-tray sorting: the overlap is 19% of the face and a 2.5 mm rim, so the difference does not read, and the alternative costs ninety-six draw calls and flips when the cabinet is seen from the other side. The acceptance frame in 14.4 photographs it from 0.4 m so the choice is visible.
4. **Five cabinets may miss 16.6 ms on his machine.** The LOD is designed to land at 772k triangles, but the room's 260k is an estimate until measured. The fallback ladder is in section 11, and the last rung is asking him rather than silently cutting content.
5. **The look gate can fail.** A new rig on a room 65% larger may not read as golden hour. The rig is re-tuned before the baselines are shot; the baselines are the gate, and no baseline is committed until the frames are reviewed by eye.
6. **Eight baselines are a full visual review, not a diff.** Every frame must be looked at, and that is the largest single block of review time in the step.
7. **Per-tray sorting costs 32 draw calls.** If the frame time misses, the fallback changes the sorting granularity and accepts the ordering limit in risk 3.
8. **The micro format sits under the collider floor below about 106% tape size.** `MIN_COLLIDER_THICKNESS` is 0.012 m (`tape-physics.ts`) and the microcassette is 0.0113 m at 100% and 0.0170 m at 150%. With the slider clamped to 100-150% (his decision), the band 100-106% relies on the existing guard, which clamps the collider to the floor and is what the game already does at 75%. The guard is tested at both ends of the new range.

---

## 14. Tests, cameras and baselines

### 14.1 Test files

| File | Status | What it asserts |
| --- | --- | --- |
| `threejs/tests/unit/cabinets.spec.ts` | new | The derivation in section 4 reproduces the table; every cabinet closes at 32 rows and 256 slots; every slot's world position is inside its carcass; `slotWorld` row order walks 32 rows in order; no two cabinets overlap; the 1.50 m aisle holds; every approach corridor is clear; inactive cabinets hold zero tapes and have a blind |
| `threejs/tests/unit/board-live.spec.ts` | new | The live board is the plan: 256 tapes an active cabinet, ids are `format:group:slot`, `checkOneToOne` returns empty at both configurations, and 31 non-empty cabinet sets are exercised (the 31 non-empty subsets of five formats) |
| `threejs/tests/unit/room.spec.ts` | rewrite | Walls, windows, door and the clerestory at his coordinates; glass does not cast; `ROOM_DIMS` is gone and `layout.ROOM` is the only size |
| `threejs/tests/unit/lighting.spec.ts` | rewrite | Every light in section 8 exists with its energy and position; `roomFill` is absent; the lamp casts shadows; the key's frustum is 7.0 and its shadow camera covers the room's far corner |
| `threejs/tests/unit/acrylic.spec.ts` | new | Each material's `transparent`, `depthWrite` and order band; the acrylic is two meshes a shelf at band 0, so every tape draws after every panel; the tapes are one pool per format and no tape carries a per-shelf or per-tray order; the lip's top is at 19% of each format's height and below the strip's bottom edge |
| `threejs/tests/unit/save-v2.spec.ts` | new | A v1 file is rejected with `unknown save version 1`, `loadSave` returns null, the file on disk is untouched; a v2 round-trip restores ids, active set and milestones; a tape whose surface id no longer exists returns to its cabinet home |
| `threejs/tests/unit/milestones.spec.ts` | new | Each kind's completion count at both configurations: 96/32/3/1 and 160/32/5/1 |
| `threejs/tests/unit/perf.spec.ts` | new | Draw calls and triangles at both configurations, with the LOD on, against the section 11 table; fails if the transparent LOD pool is missing |
| `threejs/tests/unit/spatial-room.spec.ts` (SP-4) | rewrite | Every bay's approach corridor is clear against the built room |
| `threejs/tests/visual/probe.spec.ts` (SP-5) | rewrite | The six cameras in 14.2 are declared and the legibility floor (`tapeWidthPxAt900mm.min` 55) still holds at the new framing; if it does not, the floor is re-derived with the new camera set rather than quietly relaxed |
| `threejs/tests/e2e/*.spec.ts` | update | `walk`, `journey`, `rowcomplete`, `tray`, `drag`, `hover`, `swap`, `factory` all reference the old room; each is re-pointed at the new furniture and `rowcomplete` is rewritten for the new combo |

### 14.2 The six cameras, proposed

He names them; these are the positions the plan proposes and the framing each is for.

| # | Name | Position | Look at | fov | Frame |
| --- | --- | --- | --- | --- | --- |
| 1 | `01_entry` | (0.80, 1.62, +4.30) | (0.00, 1.40, -2.00) | 62 | the first frame, the spawn view |
| 2 | `02_bank` | (-1.00, 1.55, +0.60) | (-4.00, 1.45, +0.60) | 70 | the -X wall, standard (Z -3.50..-0.30) and double_wide (Z +0.50..+3.60) side by side along Z |
| 3 | `03_islands` | (+1.60, 1.55, +2.20) | (-1.80, 1.30, -0.20) | 68 | both islands and the aisle behind them |
| 4 | `04_trays` | (-0.65, 1.40, -1.20) | (-1.55, 1.20, -1.20) | 46 | the acrylic trays and the transparent format close |
| 5 | `05_bench` | (+1.10, 1.45, -3.60) | (+1.10, 0.95, -5.20) | 62 | the bench, the lamp's pool, the pegboard |
| 6 | `06_overview` | (+3.60, 2.90, +4.60) | (-2.20, 1.10, -1.60) | 74 | the whole shop from the front-right corner |

**Every camera is checked against the facing column before the baselines are shot.** Cabinet 3 faces `+x` with its face at X -1.45, so revision 2's `04_trays` at X -2.60 stood in the service aisle photographing a plain back panel. It now stands at X -0.65 (his position), 0.80 m in front of the face, looking back at X -1.55. The captions were re-read against the room as well: `02_bank` frames cabinets 1 and 2 **side by side along Z** on the same -X wall, which revision 3's caption had as "standard above double_wide" and was simply wrong. `probe.spec.ts` asserts, for each camera, that its position is on the facing side of the cabinet it frames (the dot product of the position minus the carcass centre with the facing normal is positive), so a camera behind a cabinet fails the test rather than the review.

They are exported as `SHOP_CAMERAS` from `layout.ts`, replacing `DIAGNOSTIC_CAMERAS` in place, so `cameras.ts:18` (`PRESETS = DIAGNOSTIC_CAMERAS`), `probe.ts` and `debug.ts` keep one import and only its name changes.

### 14.3 Baselines

Eight, as today: two sizes (1280 x 720 and 1920 x 1080) x four shots (`01_entry`, `02_bank`, `04_trays`, `05_bench`). They are shot once, after the look gate passes, reviewed frame by frame, and committed in one commit that names the old baselines it replaces.

### 14.4 Acceptance frames beyond the baselines

- a transparent tape seated under a tray lip, from the player's eye at 0.4 m, so the draw-over-the-lip trade is visible (risk 3);
- a knocked tape recovered from behind cabinet 1 (risk 2);
- the same cabinet at 100% and at 150% tape size (risk 8).

---

## 15. Work breakdown

Five phases. Each leaves the build green and testable; each ends in one commit on `threejs-experiment`.

**Phase 1: the shop, built beside the old room.** Entry: this plan approved. Work: `cabinets.ts` with `CabinetSpec`, `CABINETS`, `CABINET_TABLE`, `cabinetOf`, `slotWorld`, `rowChannel`, `cabinetColliders`; the new shell in `room.ts` behind `?shop=1`; `player.ts` `roomColliders` handling both rooms. **Nothing is deleted in this phase**: `ROWS`, `BAYS`, `GROUPS`, `ROW_LEN`, `rowChannel` and `worldgen.ts` stay, because `model.ts`, `game/shell.ts` and `interaction.ts` still read them and the build must stay green. Exit: `cabinets.spec.ts` green, the new room builds and walks under the flag, the old room unchanged by default. Commit: `Step 2.1: the shop, built beside the old room`.

**Phase 2: the board on the cabinets, and the old room retired.** Entry: phase 1 green. Work: `board.ts` id derivation, `formats.ts` `DEFAULT_ACTIVE_FORMATS` and `layout.ts` `TAPE_SIZE.min`, `model.ts` and `game/shell.ts` on `rowIds`, `interaction.ts` slots and `WALL_CLEARANCE`, `cassettes.ts` pools per format, placards, `worldgen.ts` deleted, the old constants deleted and `?shop=1` removed because the shop is now the room. Exit: `board-live.spec.ts`, SP-4 and the e2e `walk`/`drag`/`hover` green; a tape can be picked, seated and swapped in every cabinet. Commit: `Step 2.2: the board lives on the cabinets`.

**Phase 3: light and the acrylic.** Entry: phase 2 green. Work: `lighting.ts` rig, `materials.ts` and `decals.ts` for the tray, `cassettes.ts` the two acrylic meshes and their bands. Exit: `lighting.spec.ts` and `acrylic.spec.ts` green; the four look-gate frames captured and re-tuned until they read as golden hour; the acceptance frames in 14.4 shot. Commit: `Step 2.3: the golden-hour rig, and an acrylic front that sits in front`.

**Phase 4: save and the ladder.** Entry: phase 3 green. Work: `game/save.ts` v2, `hud.ts` combo, `game/shell.ts` milestones, achievements and notebook readers. Exit: `save-v2.spec.ts` and `milestones.spec.ts` green; `rowcomplete` rewritten; a v1 file rejected by hand in the running game. Commit: `Step 2.4: save v2, and a combo that spans the cabinets`.

**Phase 5: cameras, baselines and the gate.** Entry: phase 4 green. Work: the six cameras, the eight baselines, `perf.spec.ts`, the e2e sweep. Exit: all 437 existing unit tests plus the new ones green; the e2e suite green at 1920 x 1080; both configurations measured; the checkpoint report with frames, numbers and the perf table. Commit: `Step 2.5: the shop's cameras, its baselines, and its measured budget`.

**Checkpoint.** Phase 5's report goes to him with the frames, the triangle and draw-call table at both configurations, and the frame times. Nothing in Step 3 starts before he has seen it.

---

## 16. File boundary

**Create:** `threejs/src/three/cabinets.ts`; `threejs/tests/unit/{cabinets,board-live,acrylic,save-v2,milestones,perf}.spec.ts`.

**Modify, source:** `threejs/src/three/{layout,room,lighting,materials,decals,cassettes,tape-physics,cameras,debug,probe,factory-view,interaction,drag,formats,hud,tray,board}.ts`; `threejs/src/game/{save,shell,model,constants,achievements,notebook}.ts`; `threejs/src/main.ts`.

Named individually because a phase needs them and revision 2's list missed them: `hud.ts` (the combo predicate), `tray.ts` (numeric ids and `traySlot` order), `drag.ts` (the drag's tape id and drop target), `formats.ts` (`DEFAULT_ACTIVE_FORMATS`), `game/constants.ts` (`SCATTER_SURFACES` derived from `SURFACES`), `board.ts` (id derivation and the `checkOneToOne` lookup), `layout.ts` (`ROOM`, `TAPE_SIZE.min` 75 -> 100, `SHOP_CAMERAS`, `STATIONS`, `REPAIR_VIEW`, `SURFACES`, `SKILL_SURFACES`, `NOTEBOOK_AT`, `BENCH_REACH_M`, `NOTEBOOK_REACH_M`).

**Modify, tests:** `threejs/tests/unit/{room,lighting,spatial-room,board,save,tray,hud,interaction,cassettes,spatial,formats,model,materials,decals,achievements,notebook}.spec.ts`; `threejs/tests/visual/probe.spec.ts`; `threejs/tests/e2e/{walk,journey,rowcomplete,tray,drag,hover,swap,factory}.spec.ts`.

Every one of those specs compiles against a type this step changes, which is why they are listed: `board`, `tray`, `hud`, `save`, `model`, `cassettes`, `materials`, `decals`, `interaction`, `achievements` and `notebook` are the eleven the re-review caught, and `spatial` and `formats` assert geometry the derivation now produces.

**Modify, docs:** `AGENTS.md`; `specs/001-tidy-tapes-3d/spec.md`; `LESSONS_LEARNED.md`.

**Delete:** `threejs/src/game/worldgen.ts` (its scatter and stack seeding moves into `board.ts`); `ROOM_DIMS`, `BAYS`, `BAYS_FINAL`, `ROWS`, `GROUPS`, `ROW_LEN`, `RIGHT_LEVELS`, `RIGHT_WINDOWS`, `BACK_LEVELS`, `BACK_SLOT_X`, `rowChannel`, `rowChannels`, `DIAGNOSTIC_CAMERAS` (replaced by the six in 14.2), the eight old baselines.

---

## 17. Decisions, and on whose authority

**His, answered 2026-12-12 after the review round:**

1. Three cabinets by default: standard, transparent, double_wide. A developer flag opens all five.
2. The active set is a developer flag in Step 2, not a settings menu.
3. Combo = the same group closed across every active cabinet.
4. One placard per group per cabinet, above its bay: 32 a cabinet.
5. Re-baseline approved; the six cameras are proposed by this plan and named by him before the baselines are fixed.
6. The shop door is fixed scenery.
7. The tape-size slider clamps to 100-150%.
8. The acrylic trays hold transparent tapes upright.

**Mine, and attackable:**

9. `SHELF_CLEARANCE` = 0.075 m, and every shelf count derived from it.
10. The inactive cabinets are built with a drawn fabric blind rather than left empty.
11. The transparent interior gets a 3.5 m LOD (586 -> 62 triangles) instead of any cabinet cut.
12. (His, answered 2026-12-12 16:00.) The acrylic merges per shelf and all of it draws before the tapes, eight draw calls a cabinet, with the lip losing to a tape where they overlap.
13. Tape ids: he approved `format:group:slot`; this revision uses `format * 256 + slot` to keep six typed consumers unchanged. **Open for him to overrule** (section 9.2).
14. No save migration; a v1 file is rejected and left on disk.
15. The lamp stays a shadow caster and moves to the bench; `roomFill` is deleted.
16. Row order is columns along a shelf, then up.
17. The opening pile stays off the cart and the second tray.
18. The bench moves to the back wall's east end, clearing cabinet 5.
19. Cabinet 3's base cupboard is 0.60 m and cabinet 4's 0.35 m (his numbers), which leaves cabinet 3 at 0.400 m shelf pitch; a 0.45 m cupboard would fit eight shelves at 0.219 m, and that is his to choose.
20. Table 1 moves to (+1.50, +1.50) with the notebook on it (his decision), and the scatter rectangles and corridors were re-checked after the move.

---

## 18. The EGM round, and what this revision changed

Five fresh reviewers read revision 1 with no context: zoom-out (6 blocking), comprehension (5), design-critic (5), implementation-readiness (9), codebase-details (5). Reports are in `reports/`. Every blocking finding is resolved above; this is where.

| Finding | Raised by | Resolved in |
| --- | --- | --- |
| Three of five shelf counts do not divide 32; the "cabinet grows" clause contradicts the invariant | all five | §4, the derivation and the table |
| Double-wide's 11 shelves at 0.29 m do not fit a 2.50 m carcass; the clearance is undefined | zoom-out, comprehension, codebase-details, design-critic | §4, `SHELF_CLEARANCE` and the derived table |
| The perf gate omits the shadow pass; the three-cabinet figure is not derived | design-critic, comprehension, codebase-details | §11, the budget table with a shadow column and the LOD |
| The transparent format is 79% of the tape cost and is the real lever | zoom-out, design-critic | §11, the LOD |
| The acrylic table contradicts itself; trays merged per shelf cannot sort | design-critic, implementation-readiness, comprehension | §7 |
| The key light has no energy and no frustum for a bigger room | design-critic, comprehension, implementation-readiness | §8 |
| The lamp is demoted; `roomFill` and the other lights are unaccounted for | zoom-out, codebase-details | §8, the disposition table |
| The opening pile is spawned on a cart the code forbids from holding tapes | zoom-out, comprehension, codebase-details | §6, the scatter surface list |
| Stacks of 5 to 10 break `STACK_LIMITS.maxHeight` | codebase-details | §6 |
| Combo is left open while the ladder depends on it | zoom-out, design-critic, implementation-readiness | §9.4 |
| Save v2 is unspecified and tape ids are slot indices | design-critic, implementation-readiness | §9.2, §10 |
| No file boundary, no phases, no checkpoints | implementation-readiness | §15, §16 |
| No alternatives or risks section | design-critic | §12, §13 |
| "66 bays", "24 trays", "the 1:1 invariant", "the board" undefined or wrong | comprehension, codebase-details | §2, §3, §7 |
| 900k has no source; 19 draw calls are asserted | comprehension, codebase-details | §11 |
| Stations, `REPAIR_VIEW`, `BENCH_REACH_M` are not re-placed | codebase-details | §6 |
| `worldgen.ts`'s fate and `lighting.spec.ts` are unlisted | zoom-out, codebase-details | §16, §14.1 |
| The spawn does not look at the cabinets | zoom-out | §5, §14.2 |
| "his" with no name, and 14:33 with no date | comprehension | §3 |

### His own read, revision 4

He read revision 3 himself and found five things, all fixed here:

| His correction | Resolved in |
| --- | --- |
| `tapeX` sign inverted: cabinet 1's interior runs toward -X, so a recessed tape is at -3.715, not -3.585 | §9.1, recomputed, plus a test that every `slotWorld` result is inside its carcass and on the facing side |
| The worked example was stale from revision 2 (C 8, S 4, 0.400, 0.445) | §9.1, recomputed from revision 3's derivation (C 4, S 8, 0.800, 0.2225) |
| `04_trays` belongs at X -0.65 looking at -1.55, and `02_bank`'s caption was wrong about the two cabinets' arrangement | §14.2, both corrected, and every caption re-read against the room |
| Table 1 belongs by the windows at (+1.50, +1.50), aligned with Table 2 | §6, moved, and every corridor, scatter rectangle and the notebook host re-checked after the move |
| The acrylic cannot carry a per-instance order and flips from the other side, so merge per shelf | §7, eight draw calls a cabinet, with the trade stated |
| Cabinets 3 and 4 need base cupboards, 0.60 m and 0.35 m | §4, added, and the whole derivation and table recomputed |

### The R2 re-reviews

Revision 2 was re-reviewed by implementation-readiness and design-critic, on the same packets, because a revised document has not been reviewed. They returned six and five blocking findings, and revision 3 resolves them:

| Finding (R2 re-review) | Resolved in |
| --- | --- |
| Per-tray tape ordering cannot be built from one merged pool | §7, the acrylic split into backs (0), lip panels (4), rims (5) |
| The rim shares the tapes' band | §7, the band table |
| `04_trays` stands behind cabinet 3 | §14.2, moved, plus a facing assertion in `probe.spec.ts` |
| The write allowlist omits five source files and eleven specs | §16 |
| A string tape id breaks `checkOneToOne` and four typed consumers | §9.2, numeric ids and a rewritten lookup |
| Phase 1 cannot compile green | §15, phase 1 builds beside the old room and deletes nothing |
| Save v2 drops tray order and stacks | §10, `traySlot` and `stacks` |
| Two placement tables the save reads are missing | §6, `SKILL_SURFACES` and the notebook host |
| Shelves fill the height, or the leftover is display spacing | §4, one rule: shelves fill, and shelves are maximised before columns |
| Cabinets 1 and 3 read half empty at 0.445 and 0.550 m | §4, S-first derivation gives 0.2225 and 0.275 m |
| `floor-centre` contains Table 1 | §6, the prop table and the scatter table re-placed |
| The draw-call total counts two tray strategies | §11, one strategy, 33 and 38 |
| Two lights called Bounce | §8, `skyBounce` and `floorBounce`, twelve named nodes |

**What revision 3 does not fix, and why:**

- **v1 save migration.** Not attempted; a v1 row has no defined mapping to a (format, group) pair, and a guess would look like corruption. His decision, carried as risk 1.
- **The acrylic cross-shelf tint and the steep-angle rim.** Accepted as limits with acceptance frames rather than fixed, because fixing either costs a tape pool per shelf and breaks the ink pass's contiguous geometry.
- **Cabinet 4's 0.191 m of air.** Its 1.35 m carcass cannot hold eight shelves, so 8 columns x 4 shelves is the only arrangement; the height is his.
- **The room's 260k triangles.** Still an estimate. The perf suite measures it first, and the gate is the measured frame time, not the estimate.
- **A fragment-cost model for twelve lights.** Not modelled. The plan states the count, keeps the number small, names which lights go first if the frame time misses, and judges on measurement.

**Approvals carried from his read:** decisions 10, 11 and 13 to 18 are approved, and the six camera names. **Decision 9 is not approved** (the 0.075 m clearance and the derived counts): the plan keeps 0.075 because every shelf count depends on it and it reproduces his own 0.22 m double-wide pitch, but a different clearance changes the table, so it stays flagged. Decision 12 he answered himself and is recorded in section 7. Decision 13 he approved as a string id and this revision uses a numeric one, which section 9.2 puts to him plainly.

**Where two reviewers disagreed, and which way this revision went:**

- **The tape-size slider.** Comprehension read the 12 mm floor as crossing at about 106%, so almost the whole range is affected and the question should be re-asked; zoom-out read `MIN_COLLIDER_THICKNESS` as already covering it and the question as unnecessary. Both are right about different things: comprehension's threshold is correct, and the guard does clamp. His decision settles the range at 100-150%, so only 100-106% is in the band and the guard covers it as it does at 75% today. §13, risk 8, states both numbers.
- **Perf: cut cabinets or cut triangles.** Zoom-out and design-critic said the transparent interior is the lever and cutting the board cannot fund the gate. The user's default set is kept and the lever is the LOD. §11 shows the arithmetic for both readings, including that the cut buys only 55k.
- **Trays: per shelf or per tray.** Implementation-readiness accepted per-shelf merging for the draw calls; design-critic showed a merged shelf cannot sort against the tapes inside it. Neither survives contact with a single tape pool, so revision 3 splits the acrylic in two instead: backs before the tapes, lips after them, two draw calls a cabinet, and the cross-shelf tint accepted as a documented limit. The R2 re-review's finding 1 is what forced the split.
