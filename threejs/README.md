# tidy-tapes-3d

First-person Three.js rebuild of Tidy Tapes. One package, browser only, no
backend. The rules come from the finished 2D game; the look comes from the
approved Godot first-person build.

## Run

```bash
npm ci
npm run dev        # http://localhost:3100, strictPort
npm test           # vitest unit/logic
npm run test:e2e   # playwright, system Chrome, headless WebGL via SwiftShader
```

Port 3100 is deliberate: the repo root app owns 3000 with `strictPort`.

## Play

- Use **WASD** to walk. **Right-click** or press **Tab** to capture the mouse
  and look around. Hold the right button and drag if the browser declines
  pointer lock. **Esc** returns to the free cursor and cancels a held tape.
- Aim the center dot at a tape. The dot lights up when the tape is pickable.
  **Left-click once** to pick it up. Tapes move to 0.75 m in front of the
  camera, limited by the room walls. An upright tape rotates flat as it
  leaves its shelf.
- Aim near an open shelf slot while holding a tape. The outline pulses green
  for a matching group and amber for a mismatch. **Left-click** to seat the
  tape in the highlighted slot. A matching placement has a louder click.
- Click with no highlighted slot to release the tape from where it is held.
  It starts falling straight down and can slide, tip, or shift other tapes
  on contact. Recorded sounds play on pickup, seating, and impacts.

Use `/?camera=preset` for the game with a fixed camera and free-cursor
diagnostic controls. Use `/?probe=1` for the separate look-development probe.

The game uses Rapier for loose tapes and plays cassette and plastic foley
after the first click. See the [audio credits](../docs/CREDITS.md#audio) and
[performance notes](../docs/perf/README.md).

## Where the truth lives

- Rules: `../docs/references/README-tidy-tapes-2d.md`, `../docs/references/config-2d.ts`
- Look constants: `../docs/references/look-godot-fp.md` (file:line)
- Look target: `../docs/references/look-target-1st-*.png` (set 2, first person)
- Style reference: `../docs/references/style-ref-3rd-*.png` (set 1, third person)
- Approved engine renders: `../docs/references/godot-look/*.png`
- Plan, tasks, tests: `../specs/001-tidy-tapes-3d/`
- Inspection of the Godot build: `../docs/references/godot-inspection.md`

## Reference branches

`bash scripts/fetch-refs.sh` fetches `origin/tidy-tapes` and
`origin/3d-first-pass`. They are read-only: `git show` and `git ls-tree` only.
