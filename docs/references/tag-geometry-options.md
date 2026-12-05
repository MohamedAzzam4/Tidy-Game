# Row tag geometry — options (opened at T1.5, decision needed)

Measured, not estimated. Reference: `look-target-1st-03-cabinet-red-tape-241of800.png`.

| Quantity | In the concept frame | In our build |
| --- | --- | --- |
| symbol chip | 82 x 95 px | tag plane 0.150 x 0.0625 m |
| one tape | 48 x 150 px | 0.01575 wide x 0.092 tall |
| chip width, in tape widths | 1.7 | 9.5 |
| chip height, in tape heights | 0.63 | 0.68 |
| aspect | 0.86 : 1 | 2.4 : 1 |
| position | entirely before the row start, gap 0.9 tape widths | centred at `z0 - 0.005`, so it overhangs 0.080 m before the row and covers the first five slots |

At our 0.0175 m slot pitch the concept chip is about 0.030 m wide and 0.058 m
tall, sitting about 0.016 m before the first slot.

The approved tag atlas is 2304 x 480 with 288 x 120 cells, i.e. 2.4 : 1, so
the art and the concept disagree about shape. Squashing the approved symbols
into a 0.86 : 1 plane would distort every glyph, so this is a decision rather
than a fix.

## Options

**A. New art at the concept ratio.** Redraw the 32 symbol cells at roughly
1 : 2 (say 160 x 186). Matches the concept's chip, gives the symbol more room,
and `scripts/build-atlas.mjs --check` already regenerates and diffs the atlas.
Cost: one art pass over 32 cells, plus re-recording the atlas dimensions in
`AGENTS.md` asset provenance.

**B. Keep the approved art, shrink the tag.** Keep 2.4 : 1 and set the plane
to about 0.045 x 0.019 m, placed before the row. Cheap, no new art, and it
stops the overhang. Cost: at 0.9 m and 62 degrees the tag is about 14 px tall,
right at the 14 px symbol budget, so the sorting symbol becomes the smallest
thing on the shelf.

**C. Leave it as it is.** No work, and the tag reads as a shelf strip rather
than a chip. Cost: it keeps covering the first five slots, which is what the
reviewer flagged, and the row's first tapes are partly hidden behind it.

Recommendation: **A**, because the tag is the only place a player reads which
group a row belongs to, and the concept gives that mark a squarer, larger
area than a 2.4 : 1 strip allows.
