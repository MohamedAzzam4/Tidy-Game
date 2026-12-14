# Inputs for the incoming AI

Recorded 2026-12-13 in the Three.js worktree. Root of all paths is the repository that contains `threejs/package.json`. Branch `threejs-experiment`, HEAD `5da1257856966f33c6311016ebb00e2d1d464f33`. The 14 files below contained local content changes. Six mode-only entries under `.specify/scripts/bash` and five in `threejs/scripts` were also present. Leave those unrelated changes alone.

## Check the initial source

The portable ZIP includes `inputs/pre-existing-work.patch` for a second machine with only the exact base commit. This patch copies the owner's pre-existing text changes. A local worktree matching the table already has them. In a separate clean checkout at the exact base missing those changes, inspect `git apply --stat` and `git apply --check` against the patch before applying it once to that disposable checkout. A failed check means reconcile the source version first. Avoid applying changes over anyone's working copy. Review newer work for equivalent behavior and preserve it. This manifest describes the starting point. Record later hashes separately.

| Repository path | SHA-256 after CRLF → LF |
|---|---|
| `threejs/editor.html` | `602418799b0fd006c30d8e55ade1fc502a5da7bcf34dcd4c3dce71ca665b39bc` |
| `threejs/src/editor.ts` | `0a6a727d89d7e7ac7ecaed158cb5039ff6b9278c7744750a1936b2532fd190d2` |
| `threejs/src/shop-view.ts` | `ae3ffc58f7141f048ff826714403f01be16bd5e0279db8d76d64d83d981ee8ae` |
| `threejs/src/three/board.ts` | `ce04156263678c4191927581decf0fb54829f7e0f9c40411d92efe5863c2ef13` |
| `threejs/src/three/cabinets.ts` | `01ef888beef0c228b6fae317d4a6ce84bfa49b82429c970ed13d64fa560bee75` |
| `threejs/src/three/formats.ts` | `a1b33a80887f2fe01e73bf146b94382027505be6413579c5b1151e20f01fddfd` |
| `threejs/src/three/shop-layout-rules.ts` | `5327729f06c3476110ef4895f87948531e00f472062e589808e21bf826d5d01c` |
| `threejs/src/three/shop-layout.json` | `8fc2c4e8b1ea89b01ef3a0136c5ed6c105ef0367a14016657036179292b6a283` |
| `threejs/src/three/shop-room.ts` | `dbf162e334bd7d8e2b896a25a938312c8b370f83acb41e91d33bde20f7cd8004` |
| `threejs/tests/e2e/shop-editor.spec.ts` | `6d5c3ef95bdce9664b93bec5accb3330a93ef5ae6add28c1a821db070bcca6d8` |
| `threejs/tests/e2e/shop-lod.spec.ts` | `ac9eb0c6c5086b89b14ef203c44cf9707009df9c63a0c6a6f74db7c2e2e90377` |
| `threejs/tests/e2e/shop.spec.ts` | `b5e3841ebe84f6fd2183367cdd79c3b927e1ec8096bd576f6a478a9af38063fd` |
| `threejs/tests/unit/cabinets.spec.ts` | `79f3e48a7d4340ccfbdd06cf332ede3e111bb6fc3073f8befc131c98dc020a3d` |
| `threejs/tests/unit/shop-layout.spec.ts` | `36df0a1c57f4bc36d216d56d08d2bb4427a254b6f4e65c8a4eacefdac67fe206` |

Run from repo root to compare with Python 3 installed. The command reads the table and files. If the handoff is in a different location, adjust the document path.

```powershell
@'
from pathlib import Path
import hashlib, re
doc = Path("specs/001-tidy-tapes-3d/implementation-handoff/BASELINE.md")
entries = re.findall(r"^\| `(threejs/[^`]+)` \| `([0-9a-f]{64})` \|$", doc.read_text(encoding="utf-8"), re.M)
assert len(entries) == 14, "Incomplete manifest"
differences = []
for name, wanted in entries:
    path = Path(name)
    if not path.is_file():
        differences.append(("missing", name))
        continue
    actual = hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()
    if wanted != actual:
        differences.append((actual, name))
print("Compared", len(entries), "files. Differences", differences)
raise SystemExit(bool(differences))
'@ | python -
```

## Reproducible starting facts

- `threejs/package.json` identifies `tidy-tapes-3d`. It pins three 0.186.1 and Rapier compat 0.12.0. The root package has a different game. Vite and Playwright use port 3100. Entry selection is in `threejs/src/main.ts`. Look for `bootShop` and `bootGame`. The exported scaffold function is separate.
- A read-only evaluation of `CABINETS` and `planCabinetSlots` gave these totals at 150 / 125 / 100 percent. Six active preview cabinets → 2,120 / 2,600 / 3,264. All eight → 3,240 / 3,944 / 4,960. Eight group IDs occur in all six preview cabinets at 150%. A group can be absent from a small cabinet by design.
- The initial `inspectLayout` returned zero blocking issues at those sizes. At 150% it returned 13 clearance warnings, including a 1.00 m aisle. Physically exercise the approach paths. A valid JSON schema cannot establish player access.
- Historical look, save, unit-test and geometry observations in P00 belong to the earlier review of this working tree. Retest against the current tree. The audio comparison is an offline listening study. Its three mixes are examples only. Use `docs/CREDITS.md` for the recorded originals and `docs/references/` for art.
- `game/repair.ts` and `tests/unit/model.spec.ts` document optional repair. `game/shell.ts` snapshots the initial action history at this baseline. `game/save.ts` clears the rejected copy on the next launch. `three/interaction.ts` previews an X-plane with eight slots. `three/shop-lod.ts` uses one 3.5 m threshold. `three/cassettes.ts` releases a mark by hiding it but increments its allocation cursor on every assignment. `game/save-v2.ts` keys by format and stores tray-like slots for cart. All abbreviated source paths here are relative to `threejs/src/`. Confirm each anchor before changing it.

## What to preserve

Keep the 512-tape game and old profile usable during rollout. Distinguish the 1,280 factory design, a fully stocked preview, the first playable delivery and the full physical inventory. Each serves a distinct test. Existing decisions about colours, symbols, unlit print, glare, tray capacity, controller fallback and photo evidence still apply. The actual console, rendered pixels and saved bytes are the evidence for implementation.
