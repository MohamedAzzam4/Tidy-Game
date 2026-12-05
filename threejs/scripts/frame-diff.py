#!/usr/bin/env python3
"""Compare the four measured preset frames against the committed baseline.

The baseline is the approved pre-T1.6 look, captured at commit ca44a65. It is
expected to change when T1.6 replaces the room shell and props, so a diff is a
question ("what changed?"), not a verdict. Regenerate the baseline deliberately,
never to make a diff go away.

Usage:
  # regenerate the baseline from a shots folder (writes tests/visual/baseline/<viewport>/)
  python3 scripts/frame-diff.py tests/visual/shots/t1.2/1280x800 --write

  # diff a shots folder against the baseline; exits 1 if any frame differs
  python3 scripts/frame-diff.py tests/visual/shots/t1.2/1280x800

Each frame reports its differing pixel count (channel delta above the tolerance)
and its maximum channel delta, so "no change" and "dead pipeline" cannot be
confused: a pipeline that stopped rendering would show every pixel differing.
"""

from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageChops

CAMERAS = ["01_room", "02_pile", "04_shelf", "05_macro"]
ROOT = Path(__file__).resolve().parent.parent
BASELINE = ROOT / "tests" / "visual" / "baseline"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("shots", help="shots folder, e.g. tests/visual/shots/t1.2/1280x800")
    parser.add_argument("--baseline", default=None, help="baseline folder (default: by viewport)")
    parser.add_argument("--write", action="store_true", help="replace the baseline with these frames")
    parser.add_argument("--tolerance", type=int, default=6, help="per-channel delta counted as a difference")
    args = parser.parse_args()

    shots = Path(args.shots)
    if not shots.is_dir():
        print(f"no such shots folder: {shots}", file=sys.stderr)
        return 2
    viewport = shots.name
    baseline = Path(args.baseline) if args.baseline else BASELINE / viewport

    missing = [camera for camera in CAMERAS if not (shots / f"{camera}.png").exists()]
    if missing:
        print(f"missing frames in {shots}: {', '.join(missing)}", file=sys.stderr)
        return 2

    if args.write:
        baseline.mkdir(parents=True, exist_ok=True)
        for camera in CAMERAS:
            shutil.copyfile(shots / f"{camera}.png", baseline / f"{camera}.png")
        print(f"baseline written: {baseline} ({len(CAMERAS)} frames)")
        return 0

    if not baseline.is_dir():
        print(f"no baseline at {baseline}; run with --write once to create it", file=sys.stderr)
        return 2

    failures = 0
    print(f"{viewport} vs {baseline}")
    for camera in CAMERAS:
        current = Image.open(shots / f"{camera}.png").convert("RGB")
        reference = Image.open(baseline / f"{camera}.png").convert("RGB")
        if current.size != reference.size:
            print(f"  {camera}: size {current.size} != baseline {reference.size}")
            failures += 1
            continue
        difference = ImageChops.difference(current, reference)
        # Raw bytes rather than per-pixel tuples: same answer, and it does not
        # depend on a Pillow API that is being retired.
        raw = difference.tobytes()
        total = len(raw) // 3
        differing = 0
        peak = 0
        for index in range(0, len(raw), 3):
            high = max(raw[index], raw[index + 1], raw[index + 2])
            if high > peak:
                peak = high
            if high > args.tolerance:
                differing += 1
        verdict = "identical" if differing == 0 else f"differs ({differing} px > {args.tolerance})"
        print(f"  {camera}: {verdict}, differing {differing}/{total}, max channel delta {peak}")
        if differing:
            failures += 1

    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
