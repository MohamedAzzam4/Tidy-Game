#!/usr/bin/env bash
# Copy the approved tag_cX_sY.png textures from origin/3d-first-pass into
# public/tags/. Provenance: godot/fp/tex/ on that branch, the textures the
# approved Godot build rendered with. This branch never redraws them.
set -euo pipefail
cd "$(dirname "$0")/.."
git fetch origin 3d-first-pass:refs/remotes/origin/3d-first-pass >/dev/null 2>&1 || true
mkdir -p public/tags
for c in 0 1 2 3 4 5 6 7; do
  for s in 0 1 2 3; do
    git show "origin/3d-first-pass:godot/fp/tex/tag_c${c}_s${s}.png" > "public/tags/tag_c${c}_s${s}.png"
  done
done
echo "copied 32 approved tags into public/tags"
