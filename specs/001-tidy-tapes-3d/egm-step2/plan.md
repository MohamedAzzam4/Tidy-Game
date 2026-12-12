# Step 2: the Vintage Tape Archive Shop

Plan for approval. Nothing here is built yet; Step 1 is closed at commit `1b5a676`.

Sources: the user's Architectural & Visual Upgrade Specification (WhatsApp, 2026-12-12, Phases 2 to 4), the six decisions he settled at 14:33, and a read of the branch at `1b5a676`.

---

## 1. What Step 2 delivers

The starter room (8.0 x 7.0 x 3.2 m, 64 rows on two walls) is replaced by a walkable shop, 8.40 x 11.00 x 3.50 m, with **one cabinet per format**, the five-format board wired to it, the acrylic display trays, the golden-hour rig, and the props. The five formats already exist; Step 2 is the furniture and the board that holds them.

Out of scope, deliberately: new mechanics, new skills, new audio.

---

## 2. What exists today, and what it costs to replace

| Today | Where | What Step 2 does to it |
| --- | --- | --- |
| Room shell 8.0 x 7.0 x 3.2, window in the back wall, door decor | `room.ts:510` `buildRoom`, `layout.ts:15` `ROOM` | Rebuilt at 8.40 x 11.00 x 3.50 with three window bays on +X and the door on +Z |
| 66 bays, 64 playable rows, two per group on two walls | `layout.ts:102-192` | Replaced by per-format cabinets; 160 rows when all five are active |
| Shelf boards, row channels, row tags, decor bays | `room.ts:973-1105` | Rebuilt per cabinet; tags become per-group placards |
| Six diagnostic cameras + 8 visual baselines (2 sizes x 4 shots) | `layout.ts:223`, `tests/visual/baseline/` | All eight baselines are invalid the day the room changes. Re-baselined once, at the checkpoint, with the new frames reviewed by eye first |
| Board: 512 tapes from `worldgen.ts` | `constants.ts:16` | Swapped onto the slots-first plan in `board.ts`, which Step 1 built and tested over all 31 cabinet sets |
| Save v1 keyed to 512 tapes and 64 rows | `save.ts:27` | Version 2. Old files rejected with the notice the game already has |
| Lighting: sun through one back window, lamp, shelf fills | `lighting.ts:30` `LIGHTING` | New rig per the specification, re-measured, look gate re-opened |

The re-baseline is the largest hidden cost: every visual assertion in the suite is pinned to the old room, so the checkpoint after the room lands is a full visual re-review, not a diff.

---

## 3. The board, wired to cabinets

**Cabinets are data, not geometry.** One table declares the five cabinets; the slot plan, the row tags, the geometry and the collision all read it:

```ts
interface CabinetSpec {
  format: FormatId;
  box: { min: Vec3; max: Vec3 };      // world AABB of the carcass
  rows: number;                        // 32
  slotsPerRow: number;                 // 8
  shelfYs: number[];                   // derived from the carcass and the format
  kind: 'cubby' | 'bay' | 'tray' | 'bin' | 'pigeonhole';
}
```

`planSlots(activeFormats)` from `board.ts` already returns rows and slots keyed by (format, group, slot). Step 2 adds `cabinetOf(format)` and `slotWorld(row, slot)` becomes `slotWorld(cabinet, row, slot)` using that format's own pitch. The 1:1 invariant stays structural: the cabinet's slot list is what the tapes are created from, so a cabinet with 256 slots gets 256 tapes and no more.

**The three numbers that must not drift:** the row pitch is the format's `slotPitch`; a cabinet's shelf count is `32 / rowsPerShelf`; the tapes in a cabinet are `shelfCount x 8 x rowsPerShelf`. All three are asserted against the plan, not counted by hand.

---

## 4. The room shell

| Element | Value |
| --- | --- |
| Interior | 8.40 wide (X -4.20..+4.20) x 11.00 deep (Z -5.50..+5.50) x 3.50 high |
| Floor | honey oak parquet, `#C98E4B`, staggered planks with dark seams |
| Walls | warm plaster `#D9B47E`; ceiling `#EFE4CC` |
| Right wall (+X) | three window bays at Z -2.80, 0.00, +2.80, each 1.80 wide, sill 0.95, head 2.70, plus a clerestory band 2.85..3.30 on this wall only |
| Glass | `castShadow = false` on the panes; only the mullions cast |
| Front wall (+Z) | shop door centred at X 0, glass upper pane, hanging CLOSED sign, doormat, 2-3 stacked boxes at (-3.4, +4.8) |
| Back wall (-Z) | workshop bench, pegboard, wall clock at (0, 2.65, -5.45) |
| Spawn | (0, eye, +4.20) facing -Z, looking down the centre aisle |

Outside the windows: a flat sunset backdrop at X +8.5..+14.0, two layers of tree and roof silhouettes. It is unlit geometry, not a texture on a plane, so the mullion shadows have something to fall across.

---

## 5. The five cabinets

His coordinates, unchanged. The table below adds what the specification leaves to the plan: shelf counts, and the slot geometry each format needs.

| # | Format | Footprint | Height | Kind | Rows per shelf | Shelves |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | standard | X -4.20..-3.65, Z -3.50..-0.30 | 2.50 | open cubby grid | 4 groups a shelf | 8 |
| 2 | double_wide | X -4.20..-3.65, Z +0.50..+3.60 | 2.50 | deep reinforced bay | 3 groups a shelf | 11 |
| 3 | transparent | X -2.15..-1.45, Z -3.50..-0.60 | 2.20 | acrylic display tray | 4 groups a shelf | 8 |
| 4 | slipcase | X -2.15..-1.45, Z +0.60..+3.30 | 1.35 | angled flip bin | 4 groups a shelf | 5 |
| 5 | micro | Z -5.50..-5.05, X -3.50..-1.10 | 2.40 | pigeonhole grid | 6 groups a shelf | 6 |

Each shelf height comes from the format's own `widthM` plus a clearance, so a double album's bays are 0.29 m apart and a microcassette's cubbies 0.10 m. The counts in the table are first-pass and are asserted against the carcass in a unit test; if a shelf count does not divide 32 the cabinet grows rather than dropping a group.

Lower cupboards (`Y 0..0.72`) on cabinets 1, 2 and 5, closed, with recessed pulls: they are solid, non-interactive, and their fronts are part of the carcass collider.

**Aisles.** Every gap in his layout is >= 1.50 m between cabinet faces and >= 1.20 m across the two islands. The player radius is 0.25 m, so the narrowest walkable channel is 0.70 m of free width. A test asserts that every cabinet's approach corridor (the slot volume extruded 0.30 m toward the aisle) is free of other geometry.

---

## 6. The acrylic trays (cabinet 3)

His `renderOrder` contract, made exact:

| Element | Material | Depth write | renderOrder | Shadows |
| --- | --- | --- | --- | --- |
| Reels, hubs (inside the transparent tapes) | toon, opaque | on | 0 | cast + receive |
| Transparent shell | toon, `opacity 0.38`, `depthWrite false`, `FrontSide`, emissive 0.10 | off | 1 | cast off |
| Printed strip and spine card | printed-art shader, opaque, alpha 0.625 | on | 2 | off |
| Acrylic tray panel | toon, `opacity 0.22`, `depthWrite false`, `DoubleSide` | off | 2 | off |
| Acrylic rim strip (real 2.5 mm geometry) | unlit `#F4ECE0`, `opacity 0.85` | off | 3 | off |

The front retaining lip covers the bottom 25% of a tape, as he specified, and stops below the printed strip so the number stays readable. The trays are static: they are one merged geometry per shelf, so 24 trays cost one draw call, not 24.

**The risk the plan accepts:** a translucent shell inside a translucent tray is two blended layers with no depth write between them. Where a tray lip crosses a tape, the blend order is fixed by `renderOrder`, so the tape always draws under the lip and the lip always reads in front. That is correct for a lip, and it will look wrong the day a tape sits *behind* a lip it should be in front of. The mitigation is geometric, not material: the lip never crosses the tape's face, only its lower edge.

---

## 7. Lighting

His rig, with the three numbers the approved look depends on:

- **Key:** one `DirectionalLight` at (+12.0, +6.0, +1.5), colour `#FFBC75`, the only shadow caster, `PCFSoftShadowMap`, 2048 map, frustum fitted to the room.
- **Bounce:** `HemisphereLight`, sky `#FFF2DC`, ground `#A86E42`, intensity 0.65.
- **Practicals, all `castShadow = false`:** two pendant lamps over the centre aisle at Y 2.75, the bench's architect lamp, one terracotta shelf lamp on table 2.
- **Atmosphere:** `FogExp2` `#F2D5B1` at 0.010, and sparse dust motes as one `Points` cloud, animated on the existing single loop.

The ink pass and the ACES 0.80 tone curve stay exactly as they are. The exposure is not re-tuned to compensate for a darker room; if the room reads dark, the rig moves, not the curve.

---

## 8. Props and collision

Three plants, three framed posters, the table clutter (mug, pencil cup, screwdrivers, swabs, splicing tape), two step stools, the rolling cart with two carry crates. Every prop is a `PropRecord` with a simple collider, and the walker resolves against them the same way it does today.

Tape spawn: the 512 (or 768, or 1280) tapes are distributed across Table 1, Table 2 and the cart crates in stacks of 5 to 10, plus one tape flat on the floor near the plant. The stacking rules, keep-out rectangles and stack limits all come from `constants.ts`; the keep-outs are re-measured for the new furniture rather than copied.

---

## 9. Perf

| Item | Now | Step 2, five cabinets |
| --- | --- | --- |
| Tapes | 512 | 1,280 |
| Tape triangles | 512 x 30 = 15k | 190k (measured in Step 1) |
| Tape draw calls | 6 | 19 |
| Acrylic | 0 | 1 merged mesh |
| Room geometry | ~200k tris | ~260k tris (five cabinets, more props) |
| Total, doubled by the ink pass | ~430k | ~900k |

That is the whole 900k gate, with nothing left. The plan therefore proposes **three cabinets active by default (768 tapes, ~600k)** and the five-cabinet board as the configuration the hardware run measures. The user's own modular rule makes this a setting, not a compromise.

---

## 10. Tests

| Suite | What it proves |
| --- | --- |
| T-CABINET (new, unit) | Each cabinet's declared box holds its rows: shelf count x rows per shelf x 8 = 256; every slot's world position inside its carcass; no two cabinets overlap; every aisle >= 1.50 m |
| T-BOARD-LIVE (new, unit) | The live board is the plan: 256 tapes a cabinet, 1:1, and `checkOneToOne` returns empty for the booted configuration |
| T-ROOM (rewrite of `room.spec.ts`) | Walls, windows and door at his coordinates; glass does not cast; the clerestory exists only on +X |
| SP-4 (rewrite) | Every row's approach corridor is clear, against the built room |
| SP-5 (rewrite) | The six approved cameras are replaced by six new ones, declared, and the framing test runs against them |
| T-ACRYLIC (new, unit) | The five materials carry the renderOrder, opacity and depthWrite in the table above, asserted as constants |
| T-PERF (extend) | Draw calls and triangles at three and at five cabinets, against the gate |
| Visual | 8 baselines re-shot once, reviewed by eye before they become the baseline |

---

## 11. What this plan settled, and on whose authority

Marked so the EGM round can attack them as decisions rather than find them as gaps.

1. **Shelf counts** (8, 11, 8, 5, 6) are mine, derived from each cabinet's height and the format's own width. His spec gives heights, not shelf counts.
2. **Three cabinets by default** is mine. It follows from the perf table above, and it is reversible in a settings value.
3. **The acrylic lip stops below the printed strip** is mine; his 25% would cover the strip on a microcassette.
4. **The tapes spawn on the two tables and the cart**, not on the cabinets, so the player has somewhere to walk on the first frame.
5. **Old saves are rejected, not migrated** is his, confirmed at 14:33.

---

## 12. Open questions for the user

1. **Which cabinets are active on a first boot?** Two (512 tapes, today's size), three (768, my proposal for the perf gate), or all five (1,280, the full shop, ~900k triangles)?
2. **Can the player change the active set in a settings menu**, or is it a developer flag for the hardware run only?
3. **Do the milestones multiply by format?** Today a row, a combo (both rows of a group), a cabinet block and the job complete. With one row per group per format, "combo" has no second row to complete. Does a combo become "the group is complete in one cabinet", or does it disappear?
4. **Row tags:** one placard per group per cabinet, as his reference shows (`♥ 05` above a column), or a tag on every row (160 of them)?
5. **The six diagnostic cameras and the eight visual baselines** are pinned to the old room. Confirm the re-baseline, and confirm the new camera set is his to name (I will propose six).
6. **Does the shop door open?** His spec puts it behind the player at spawn. If it is scenery only, I will not build an opening animation.
7. **Tape-size slider:** the range is 75-150% today, and the microcassette at 75% is 8.5 mm thick, under the physics collider floor. Keep the range with the CCD guard, or clamp the slider to 100-150% once five formats share a board?
8. **Do the acrylic trays hold the transparent tapes upright or angled back?** His reference shows both. Upright is one slot volume per tape; angled needs a wedge and changes the slot geometry.

---

## 13. EGM round: status

The branch's `AGENTS.md` requires a real Goldfish review: fresh, no-context reviewers, one persona each, and it says in terms that a same-context review is not a Goldfish review. I have no tool to spawn agents, so I cannot run the round myself and I will not dress up a self-review as one.

What is ready instead, in `specs/001-tidy-tapes-3d/egm-step2/`:

- `plan.md` (this document)
- `dispatch.md`: how to run the round, one reviewer per packet, no shared context
- `packet-zoom-out.md`, `packet-comprehension.md`, `packet-design-critic.md`, `packet-implementation-readiness.md`, `packet-codebase-details.md`: one persona each, each packet carrying its persona file path, the document, and the review standard

The five personas are the pipeline's stages 5, 6, 7, 9 and the codebase auditor. On the findings coming back I revise the plan, then re-run the two that carry the most weight (design critique and implementation readiness) on the revision, per the review-loop rule that a revision gets re-reviewed.
