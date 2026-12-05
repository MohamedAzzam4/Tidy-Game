#!/usr/bin/env python3
"""Compose the six approved camera frames into one contact sheet.

G1 is judged on the six approved frames, so they belong in one image the
reviewer can read at a glance rather than six attachments to open in turn.
Each cell is labelled with its camera name.

Usage: python3 scripts/contact-sheet.py <shots-dir>
       (default: tests/visual/shots/t1.2/1280x800)
"""

from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw

CAMERAS = ['01_room', '02_pile', '03_bench', '04_shelf', '05_macro', '06_backright']
COLUMNS = 2
CELL_WIDTH = 640
PAD = 8
LABEL_HEIGHT = 18


def main() -> None:
    directory = Path(sys.argv[1] if len(sys.argv) > 1 else 'tests/visual/shots/t1.2/1280x800')
    frames = []
    for camera in CAMERAS:
        path = directory / f'{camera}.png'
        if not path.exists():
            print(f'missing {path}', file=sys.stderr)
            return
        image = Image.open(path).convert('RGB')
        scale = CELL_WIDTH / image.width
        frames.append((camera, image.resize((CELL_WIDTH, round(image.height * scale)), Image.LANCZOS)))

    cell_height = max(image.height for _, image in frames) + LABEL_HEIGHT
    rows = (len(frames) + COLUMNS - 1) // COLUMNS
    sheet = Image.new(
        'RGB',
        (COLUMNS * (CELL_WIDTH + PAD) + PAD, rows * (cell_height + PAD) + PAD),
        (24, 20, 18),
    )
    draw = ImageDraw.Draw(sheet)
    for index, (camera, image) in enumerate(frames):
        column, row = index % COLUMNS, index // COLUMNS
        x = PAD + column * (CELL_WIDTH + PAD)
        y = PAD + row * (cell_height + PAD)
        sheet.paste(image, (x, y + LABEL_HEIGHT))
        draw.text((x + 2, y + 3), camera, fill=(240, 230, 210))

    out = directory / '00_contact_sheet.png'
    sheet.save(out)
    print(f'{out} {sheet.width}x{sheet.height}')


if __name__ == '__main__':
    main()
