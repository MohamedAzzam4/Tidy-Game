#!/usr/bin/env bash
# Copy the approved window backdrop from origin/3d-first-pass into
# public/room/. Provenance: godot/fp/tex/window_sunset.jpg on that branch, the
# file the approved Godot build rendered its window with. Same rule as
# fetch-tags.sh: this branch copies approved art, it does not redraw it.
set -euo pipefail
cd "$(dirname "$0")/.."
git fetch origin 3d-first-pass:refs/remotes/origin/3d-first-pass >/dev/null 2>&1 || true
mkdir -p public/room
git show "origin/3d-first-pass:godot/fp/tex/window_sunset.jpg" > public/room/window_sunset.jpg
echo "copied window_sunset.jpg into public/room"
