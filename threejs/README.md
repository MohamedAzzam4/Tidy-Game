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
