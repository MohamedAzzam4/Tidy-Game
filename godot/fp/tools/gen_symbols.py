#!/usr/bin/env python3
"""Tidy Tapes 3D: symbol + cassette face + shelf row tag textures.

- symbol_<name>.png: ink symbol with a thin cream outline (decals, markers).
- cassette_face_<name>.png: the authored cassette face (cream label + spool
  windows) with the symbol printed in crisp dark ink #2C1B15 on the label, so
  every tape reads as a real cassette and every symbol pops on every shell.
- tag_c<C>_s<S>.png: cabinet-style shelf row tags (cream plate, colour chip,
  ink symbol) marking which group files into each hosted row.

Shapes follow src/game/symbols.ts from the shipped 2D game.
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter

SIZE = 256
INK = (44, 27, 21, 255)         # #2C1B15, crisp dark ink (user specified)
CREAM = (246, 236, 216, 255)    # label paper cream
OUT = os.path.join(os.path.dirname(__file__), "..", "tex")

# The 8 gameplay shell colours (indexes into Style.SHELL): brick, mustard,
# ochre, sage, teal, denim, plum, mauve.
GAME_SHELLS = ["#b25449", "#e0a93f", "#c08a3e", "#8fa173",
               "#4f8a86", "#5b7fa6", "#7d4f68", "#9c7b8a"]
SYMBOLS = ["star", "heart", "moon", "bolt"]


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def draw_symbol_mask(name, size=SIZE, scale=1.0):
    img = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(img)
    cx = cy = size / 2
    u = size / 256.0 * scale  # unit: 1px at 256
    if name == "star":
        outer, inner = size * 0.44 * scale, size * 0.44 * 0.44 * scale
        pts = []
        for i in range(10):
            ang = (math.pi / 5) * i - math.pi / 2
            r = outer if i % 2 == 0 else inner
            pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
        d.polygon(pts, fill=255)
    elif name == "heart":
        s = size * 0.29 * scale
        cy = size * 0.42
        d.ellipse([cx - s * 1.02, cy - s * 0.72, cx - s * 0.02, cy + s * 0.30], fill=255)
        d.ellipse([cx + s * 0.02, cy - s * 0.72, cx + s * 1.02, cy + s * 0.30], fill=255)
        d.polygon([(cx - s * 0.93, cy + s * 0.02), (cx + s * 0.93, cy + s * 0.02),
                   (cx, cy + s * 1.55)], fill=255)
    elif name == "moon":
        r = size * 0.40 * scale
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
        d.ellipse([cx - r * 0.72, cy - r * 1.05, cx + r * 1.05, cy + r * 0.72], fill=0)
    elif name == "bolt":
        w, h = size * 0.16 * scale, size * 0.42 * scale
        d.polygon([(cx + w * 0.5, cy - h), (cx - w * 0.5, cy + h * 0.12),
                   (cx - w * 0.08, cy + h * 0.12), (cx - w * 0.34, cy + h),
                   (cx + w * 0.5, cy - h * 0.12), (cx + w * 0.06, cy - h * 0.12)], fill=255)
    return img


def save(img, name):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name)
    img.save(path)
    print("wrote", path)


def symbol_decals():
    for name in SYMBOLS:
        mask = draw_symbol_mask(name)
        halo = mask.filter(ImageFilter.MaxFilter(13))
        core = mask.filter(ImageFilter.MinFilter(7))
        img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        img.paste(Image.new("RGBA", (SIZE, SIZE), CREAM), (0, 0), halo)
        img.paste(Image.new("RGBA", (SIZE, SIZE), INK), (0, 0), core)
        save(img, "symbol_%s.png" % name)


def face_variants():
    base_path = os.path.join(OUT, "cassette_face.png")
    base = Image.open(base_path).convert("RGBA")
    w, h = base.size  # 512 x 326
    for name in SYMBOLS:
        img = base.copy()
        # symbol printed on the cream label strip (label spans ~y 25..120)
        m = draw_symbol_mask(name, size=128, scale=0.80)
        sym = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        sym.paste(Image.new("RGBA", (128, 128), INK), (0, 0), m)
        img.alpha_composite(sym, (int(w * 0.5 - 64), 18))
        save(img, "cassette_face_%s.png" % name)


def row_tags():
    w, h = 288, 120
    for c, shell in enumerate(GAME_SHELLS):
        for s, name in enumerate(SYMBOLS):
            img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            d = ImageDraw.Draw(img)
            d.rounded_rectangle([2, 2, w - 3, h - 3], radius=18, fill=CREAM,
                                outline=INK, width=6)
            d.rounded_rectangle([18, 21, 93, 99], radius=12, fill=hex_rgb(shell),
                                outline=INK, width=5)
            m = draw_symbol_mask(name, size=96, scale=0.72)
            sym = Image.new("RGBA", (96, 96), (0, 0, 0, 0))
            sym.paste(Image.new("RGBA", (96, 96), INK), (0, 0), m)
            img.alpha_composite(sym, (156, 12))
            save(img, "tag_c%d_s%d.png" % (c, s))


if __name__ == "__main__":
    symbol_decals()
    face_variants()
    row_tags()
