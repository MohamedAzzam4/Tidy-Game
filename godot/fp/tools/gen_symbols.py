#!/usr/bin/env python3
"""Draw the four Tidy Tapes printed symbols (star, heart, moon, bolt) as
transparent PNGs for the 3D cassette labels and shelf row chips.

Faithful to src/game/symbols.ts in the shipped 2D game (same shapes), drawn
in the warm ligne-claire ink so they read on the cream label paper.
Writes fp/tex/symbol_<name>.png at 256x256.
"""
import math
import os

from PIL import Image, ImageDraw

SIZE = 256
INK = (58, 36, 26, 255)  # #3a241a, the warm ink used across the scene
OUT = os.path.join(os.path.dirname(__file__), "..", "tex")


def canvas():
    img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def save(img, name):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "symbol_%s.png" % name)
    img.save(path)
    print("wrote", path)


def star():
    img, d = canvas()
    cx = cy = SIZE / 2
    outer = SIZE * 0.46
    inner = outer * 0.44
    pts = []
    for i in range(10):
        ang = (math.pi / 5) * i - math.pi / 2
        r = outer if i % 2 == 0 else inner
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    d.polygon(pts, fill=INK)
    save(img, "star")


def heart():
    img, d = canvas()
    # two lobes + a tapered bottom, matching the 2D game's bezier heart
    s = SIZE * 0.30
    cx, cy = SIZE / 2, SIZE * 0.42
    d.ellipse([cx - s * 1.02, cy - s * 0.72, cx - s * 0.02, cy + s * 0.30], fill=INK)
    d.ellipse([cx + s * 0.02, cy - s * 0.72, cx + s * 1.02, cy + s * 0.30], fill=INK)
    d.polygon([(cx - s * 0.93, cy + s * 0.02), (cx + s * 0.93, cy + s * 0.02),
               (cx, cy + s * 1.55)], fill=INK)
    save(img, "heart")


def moon():
    img, d = canvas()
    cx = cy = SIZE / 2
    r = SIZE * 0.42
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=INK)
    # bite out the crescent with a shifted transparent circle
    mask = Image.new("L", (SIZE, SIZE), 0)
    md = ImageDraw.Draw(mask)
    md.ellipse([cx - r * 0.72, cy - r * 1.05, cx + r * 1.05, cy + r * 0.72], fill=255)
    transparent = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    img.paste(transparent, (0, 0), mask)
    save(img, "moon")


def bolt():
    img, d = canvas()
    cx, cy = SIZE / 2, SIZE / 2
    w = SIZE * 0.17
    h = SIZE * 0.44
    pts = [(cx + w * 0.5, cy - h), (cx - w * 0.5, cy + h * 0.12),
           (cx - w * 0.08, cy + h * 0.12), (cx - w * 0.34, cy + h),
           (cx + w * 0.5, cy - h * 0.12), (cx + w * 0.06, cy - h * 0.12)]
    d.polygon(pts, fill=INK)
    save(img, "bolt")


if __name__ == "__main__":
    star()
    heart()
    moon()
    bolt()
