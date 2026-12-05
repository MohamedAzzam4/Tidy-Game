#!/usr/bin/env python3
"""Compose the 8x4 label atlas from the approved tag_cX_sY.png textures.

Column = colorId (0-7), row = symbolId (0-3), which is the same mapping
`labelCellOffset` in src/three/materials.ts uses. The approved tags live on
origin/3d-first-pass under godot/fp/tex/ and are copied to public/tags/ by
scripts/fetch-tags.sh.

Option A (user, 2026-12-05: "مع الاختيار الاول"): the chip becomes the concept's
shape, about 1:2, instead of the approved 288x120 strip. What that means here:

* The 32 approved cells are the art source and the symbol shapes are kept
  exactly as drawn. This script lifts the symbol's ink pixels out of each
  approved cell and scales them uniformly into the new cell; it does not redraw
  the iconography.
* The colour chip is the same chip the approved art draws, re-laid out for a
  tall cell: chip on top, symbol below.
* The cell is 160x310, i.e. 1:1.94, matching the 0.030 x 0.058 m tag plane in
  src/three/room.ts. The plane's aspect and the cell's aspect have to agree or
  every glyph is stretched.

The approved strip cells remain in public/tags/ untouched, so this is
recoverable and reviewable: `git show HEAD:threejs/public/label-atlas.png`.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
TAGS = ROOT / "public" / "tags"
OUT = ROOT / "public" / "label-atlas.png"
COLS, ROWS = 8, 4
CELL_W, CELL_H = 160, 310
SS = 4  # supersample factor for smooth rounded corners

CREAM = (246, 236, 216)
INK = (44, 27, 21)
INK_TOLERANCE = 30
CREAM_TOLERANCE = 14


def near(pixel, target, tolerance):
    return all(abs(pixel[i] - target[i]) <= tolerance for i in range(3))


def split_cell(cell):
    """Return (chip colour, symbol image) from one approved tag cell."""
    w, h = cell.size
    px = cell.load()
    # Interior only: the approved cell has an ink border all the way round, and
    # the border is not the symbol.
    margin_x, margin_y = int(w * 0.06), int(h * 0.08)

    chip_pixels = []
    ink_pixels = []
    for y in range(margin_y, h - margin_y):
        for x in range(margin_x, w - margin_x):
            r, g, b, _a = px[x, y]
            pixel = (r, g, b)
            if near(pixel, INK, INK_TOLERANCE):
                ink_pixels.append((x, y))
            elif not near(pixel, CREAM, CREAM_TOLERANCE):
                chip_pixels.append((x, y, pixel))

    if not chip_pixels:
        raise SystemExit("no colour chip found in the approved cell")
    chip_xs = [p[0] for p in chip_pixels]
    chip_ys = [p[1] for p in chip_pixels]
    chip_left, chip_right = min(chip_xs), max(chip_xs)
    # Chip colour: the median-ish sample, away from its ink outline.
    inner = [p for p in chip_pixels if chip_left + 6 < p[0] < chip_right - 6]
    sample = inner[len(inner) // 2] if inner else chip_pixels[len(chip_pixels) // 2]
    chip_colour = sample[2]

    # The symbol is the ink to the right of the chip, away from its outline.
    symbol_pixels = [(x, y) for (x, y) in ink_pixels if x > chip_right + 8]
    if not symbol_pixels:
        raise SystemExit("no symbol found to the right of the chip")
    xs = [p[0] for p in symbol_pixels]
    ys = [p[1] for p in symbol_pixels]
    box = (min(xs), min(ys), max(xs) + 1, max(ys) + 1)

    mask = Image.new("L", (box[2] - box[0], box[3] - box[1]), 0)
    mask_px = mask.load()
    for (x, y) in symbol_pixels:
        mask_px[x - box[0], y - box[1]] = 255
    return chip_colour, mask


def draw_cell(chip_colour, symbol_mask):
    size = (CELL_W * SS, CELL_H * SS)
    cell = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(cell)

    border = 4 * SS
    radius = 22 * SS
    draw.rounded_rectangle(
        [border // 2, border // 2, size[0] - border // 2 - 1, size[1] - border // 2 - 1],
        radius=radius,
        fill=CREAM + (255,),
        outline=INK + (255,),
        width=border,
    )

    # Colour chip: a rounded square at the top, the same chip the approved art
    # draws, sized to the new cell.
    chip_w = int(CELL_W * 0.56) * SS
    chip_h = chip_w
    chip_x = (size[0] - chip_w) // 2
    chip_y = int(CELL_H * 0.11) * SS
    chip_border = 4 * SS
    draw.rounded_rectangle(
        [chip_x, chip_y, chip_x + chip_w, chip_y + chip_h],
        radius=10 * SS,
        fill=tuple(chip_colour) + (255,),
        outline=INK + (255,),
        width=chip_border,
    )

    # Symbol: uniform scale, centred in the space under the chip.
    area_top = chip_y + chip_h + int(CELL_H * 0.06) * SS
    area_bottom = size[1] - int(CELL_H * 0.09) * SS
    area_w = int(CELL_W * 0.66) * SS
    area_h = area_bottom - area_top
    scale = min(area_w / symbol_mask.width, area_h / symbol_mask.height)
    target = (
        max(1, int(symbol_mask.width * scale)),
        max(1, int(symbol_mask.height * scale)),
    )
    symbol = symbol_mask.resize(target, Image.LANCZOS)
    symbol_layer = Image.new("RGBA", symbol.size, INK + (0,))
    symbol_layer.putalpha(symbol)
    pos = ((size[0] - symbol.width) // 2, area_top + (area_h - symbol.height) // 2)
    cell.alpha_composite(symbol_layer, pos)

    return cell.resize((CELL_W, CELL_H), Image.LANCZOS)


def main() -> None:
    atlas = Image.new("RGBA", (CELL_W * COLS, CELL_H * ROWS), (0, 0, 0, 0))
    for row in range(ROWS):
        for col in range(COLS):
            path = TAGS / f"tag_c{col}_s{row}.png"
            if not path.exists():
                raise SystemExit(f"missing approved tag: {path}")
            chip_colour, symbol_mask = split_cell(Image.open(path).convert("RGBA"))
            atlas.paste(draw_cell(chip_colour, symbol_mask), (col * CELL_W, row * CELL_H))
    atlas.save(OUT)
    print(
        f"wrote {OUT.relative_to(ROOT)} {atlas.size[0]}x{atlas.size[1]} "
        f"from {COLS * ROWS} approved tags ({CELL_W}x{CELL_H} cells, option A ratio)"
    )


if __name__ == "__main__":
    main()
