#!/usr/bin/env python3
"""Compose the 8x4 label atlas from the approved tag_cX_sY.png textures.

Column = colorId (0-7), row = symbolId (0-3), which is the same mapping
`labelCellOffset` in src/three/materials.ts uses. The approved tags live on
origin/3d-first-pass under godot/fp/tex/ and are copied to public/tags/ by
scripts/fetch-tags.sh; nothing here redraws them.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TAGS = ROOT / "public" / "tags"
OUT = ROOT / "public" / "label-atlas.png"
COLS, ROWS = 8, 4


def main() -> None:
    first = Image.open(TAGS / "tag_c0_s0.png")
    cw, ch = first.size
    atlas = Image.new("RGBA", (cw * COLS, ch * ROWS), (0, 0, 0, 0))
    for row in range(ROWS):
        for col in range(COLS):
            cell = TAGS / f"tag_c{col}_s{row}.png"
            if not cell.exists():
                raise SystemExit(f"missing approved tag: {cell}")
            atlas.paste(Image.open(cell).convert("RGBA"), (col * cw, row * ch))
    atlas.save(OUT)
    print(f"wrote {OUT.relative_to(ROOT)} {atlas.size[0]}x{atlas.size[1]} from {COLS * ROWS} approved tags ({cw}x{ch} cells)")


if __name__ == "__main__":
    main()
