#!/usr/bin/env bash
# Fetch the two read-only reference branches once per clone.
# Nothing is written to them; every read is `git show origin/<branch>:<path>`.
set -euo pipefail
cd "$(dirname "$0")/../.."
git fetch origin tidy-tapes:refs/remotes/origin/tidy-tapes
git fetch origin 3d-first-pass:refs/remotes/origin/3d-first-pass
git rev-parse --short origin/tidy-tapes
git rev-parse --short origin/3d-first-pass
