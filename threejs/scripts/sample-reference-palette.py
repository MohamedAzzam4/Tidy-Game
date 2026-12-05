#!/usr/bin/env python3
"""Sample the eight gameplay shells from the approved Godot render.

Why this exists: T-PALETTE used to compare the render against the authored
hexes via a ShaderMaterial card that emits `uColor`, which measures the colour
that was typed, not the colour that was lit. The comparison target has to be
the same shell in the approved render, sampled the same way.

Method (recorded so the gate is reproducible):

* Frame: `docs/references/godot-look/02_pile.png` (1440x900). It is the only
  approved frame where tape shells are large enough to sample flat colour
  instead of antialiased slivers; `04_shelf.png` shows each tape at ~4 px.
* Per shell, the script scans 26x10 px windows on a 4 px grid and keeps the
  window where at least 80% of pixels sit within 10 degrees of the shell's
  hue, with saturation above the per-shell floor. Among those it takes the
  window with the highest mean saturation x value, i.e. the flattest, most
  saturated patch of that shell in the frame.
* Hue is circular (distance is min(|a-b|, 360-|a-b|)). Value/saturation are
  HSV over 8-bit sRGB, computed per pixel.
* The bottom 14% of the frame is excluded: that is the HUD tray, whose colour
  swatches are unlit UI panels, not lit tape surfaces.
* The recorded rect is the window in full-frame pixel coordinates. The
  reported colour is the mean of that window.

Run: python3 scripts/sample-reference-palette.py [--json]
"""

from __future__ import annotations

import argparse
import colorsys
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FRAME = ROOT / "docs/references/godot-look/02_pile.png"

# Gameplay shells, `game_data.gd:13` order: cherry, tangerine, honey, meadow,
# teal, sky, plum, bubblegum, mapped through `GAME_COLORS` to the muted hexes.
SHELLS = [
    ("cherry", "#b25449", 5, 0.55, 0.55),
    ("tangerine", "#c08a3e", 25, 0.55, 0.55),
    ("honey", "#e0a93f", 50, 0.55, 0.55),
    ("meadow", "#8fa173", 85, 0.55, 0.55),
    ("teal", "#4f8a86", 180, 0.55, 0.55),
    ("sky", "#5b7fa6", 213, 0.55, 0.55),
    ("plum", "#7d4f68", 285, 0.40, 0.55),
    ("bubblegum", "#9c7b8a", 333, 0.25, 0.70),
]

WINDOW_W, WINDOW_H = 26, 10
HUE_TOLERANCE = 10.0
MIN_FLAT_FRACTION = 0.80


def hsv_planes(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Hue in degrees (circular), saturation and value for an RGB uint8 array."""
    a = rgb.astype(float)
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    mx, mn = a.max(axis=2), a.min(axis=2)
    delta = np.maximum(mx - mn, 1e-6)
    value = mx / 255.0
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0.0)
    hue = np.zeros(mx.shape)
    mr = mx == r
    hue[mr] = ((g - b)[mr] / delta[mr]) % 6
    mg = mx == g
    hue[mg] = ((b - r)[mg] / delta[mg]) + 2
    mb = mx == b
    hue[mb] = ((r - g)[mb] / delta[mb]) + 4
    return hue * 60.0, sat, value


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", action="store_true", help="emit JSON only")
    args = parser.parse_args()

    image = Image.open(FRAME).convert("RGB")
    rgb = np.asarray(image)
    height, width, _ = rgb.shape
    hue, sat, value = hsv_planes(rgb)
    hud_top = int(height * 0.86)

    rows = []
    for name, hexed, target_hue, min_sat, min_val in SHELLS:
        delta = np.abs(hue - target_hue)
        near = (np.minimum(delta, 360.0 - delta) < HUE_TOLERANCE) & (sat > min_sat) & (value > min_val)
        near[hud_top:, :] = False
        best = None
        for y in range(0, height - WINDOW_H, 4):
            for x in range(0, width - WINDOW_W, 4):
                window = near[y : y + WINDOW_H, x : x + WINDOW_W]
                if window.mean() < MIN_FLAT_FRACTION:
                    continue
                score = float((sat[y : y + WINDOW_H, x : x + WINDOW_W] * value[y : y + WINDOW_H, x : x + WINDOW_W]).mean())
                if best is None or score > best[0]:
                    best = (score, x, y)
        if best is None:
            rows.append({"shell": name, "authored": hexed, "rect": None, "rgb": None})
            continue
        _, x, y = best
        mean = rgb[y : y + WINDOW_H, x : x + WINDOW_W].reshape(-1, 3).mean(axis=0)
        r, g, b = (int(round(v)) for v in mean)
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        rows.append(
            {
                "shell": name,
                "authored": hexed,
                "rect": {"x": x, "y": y, "w": WINDOW_W, "h": WINDOW_H},
                "rgb": [r, g, b],
                "hue": round(h * 360, 1),
                "sat": round(s, 3),
                "val": round(v, 3),
            }
        )

    payload = {
        "frame": str(FRAME.relative_to(ROOT)),
        "frameSize": [width, height],
        "method": {
            "window": [WINDOW_W, WINDOW_H],
            "gridStep": 4,
            "hueToleranceDegrees": HUE_TOLERANCE,
            "minFlatFraction": MIN_FLAT_FRACTION,
            "hueCircular": True,
            "hudExcludedBelowY": hud_top,
            "colour": "mean of window, 8-bit sRGB",
        },
        "samples": rows,
    }
    if args.json:
        print(json.dumps(payload, indent=2))
        return
    print(f"frame {payload['frame']} {width}x{height}")
    for row in rows:
        if row["rect"] is None:
            print(f"{row['shell']:11s} no flat patch found")
            continue
        rect = row["rect"]
        print(
            f"{row['shell']:11s} authored {row['authored']} "
            f"rendered {tuple(row['rgb'])} h={row['hue']:5.1f} s={row['sat']:.2f} v={row['val']:.2f} "
            f"rect=({rect['x']},{rect['y']},{rect['w']},{rect['h']})"
        )


if __name__ == "__main__":
    main()
