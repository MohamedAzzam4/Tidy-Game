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

Choose **New game** in the top-left panel to replay the opening. The 512 tapes
fall in staggered waves below the ceiling and scatter through collisions. Each
restart starts with empty shelves and a new random layout. The opening
collisions are muted while the tapes land.

| Control | Action |
| --- | --- |
| **WASD** | Move. |
| **Right-click** or **Tab** | Capture the mouse and look around. If the browser declines pointer lock, hold the right mouse button and drag. |
| **Esc** | Free the mouse and return any held tape. |
| **Hold C** | Crouch and move more slowly. |
| **Space** | Jump. Move toward a table as you jump to land on its top. Walk off to return to the floor. |
| **Left-click** | Pick up the outlined tape. Click again to place it in a highlighted slot or drop it. |
| **E** | Send the outlined tape to the next free space in the five-slot left-hand stack. |
| **1–5** | Move the tape in that carry slot into position for filing, dropping, or throwing. |
| **Q** | Throw the active tape along the crosshair. It tumbles and can hit furniture, the floor, or other tapes. |

Tapes are held 0.75 m in front of the camera and turn flat when taken from
a shelf. Match the number, symbol, and color on the cassette sticker to a shelf
label. A free slot pulses green for a match and amber for a mismatch. The two
shelf banks have four usable levels each and 512 slots between them.

**M** mutes the room, and the mixer has a **Muted** checkbox that does the same thing: mute is its
own flag and never moves a slider, so the five levels you set come back exactly as you left them.

The top-left panel has a **Mouse sensitivity** slider from 25% to 250%, with 100%
as the default. It applies immediately to both pointer lock and right-drag look
and saves in the browser. **Tape size** defaults to 150% and can be changed
from 75% to 150%. **Apply size** restarts the room and updates shelf spacing and
collision shapes. The **Sound mixer** has master, pickup, surface impact,
tape-to-tape impact, and shelf placement levels. Its settings last for the
current browser tab.

Rapier handles physics for loose tapes. Recorded plastic foley responds to the
strength of distinct impacts, including lighter contacts after the first hit.
The ceiling blocks overhead sunlight, while the ceiling fan's lamp lights the
room. The middle table was removed to open the floor, and the back wall has a
decorative door. See the [audio credits](../docs/CREDITS.md#audio) and
[performance notes](../docs/perf/README.md).

Use `/?camera=preset` for the fixed-camera diagnostic controls or `/?probe=1`
for the separate look-development probe.

## Skills and spools

Finishing a row pays **one spool**. Spools are lifetime: they live in the saved
record, so **New game** keeps them. Three things can be bought with them, all
permanent, none on a timer:

| Skill | Spools | What it puts in the room |
| --- | --- | --- |
| Second tray | 6 | a tray table in front of the back shelves: somewhere to put tapes down near the far rows. |
| Rolling cart | 16 | a cart beside the right-hand shelves, to stage a row's worth of tapes by the right wall. |
| Bench lamp | 30 | a warm lamp on a stand behind the bench. Light, no rule. |

The order is the price order, so the first thing you can afford is the one that
does something: the three purchases land around rows 6, 22 and 52 of the 64.
Neither container saves a trip — the hand holds five tapes and a row is eight,
and a row is one trip either way once the tray holds eight — so they are places
to put tapes down, not faster carrying.

Prices are tunable: what has been spent is derived from the catalogue, so
changing a price re-prices what is already owned. No entry states a capacity.

**The tray's capacity is not for sale.** It is what it is for everyone, and no
entry above adds a slot.

**Buying happens at the notebook**, which lies on the right-hand side table:
walk up to it, put the crosshair on it and press **E**. It opens on the page that
has something new in it and closes on **Esc** or when you walk away. Its three
pages are *Unlocks* (the order book: every entry, its price and what it does,
with a **Buy** button on anything you can afford), *Collected* (the achievements,
with a mark on anything earned since you last looked) and *This run* (filed,
correct, misfiled, rows, groups, cabinets, time). There is no HUD panel and no
hotbar: the notebook is the only place an unlock is read or bought.

For a probe, `__TIDY_DEBUG__.buySkill('cart' | 'far-tray' | 'lamp')`,
`unlockAllSkills()` and `openNotebook('unlocks' | 'collected' | 'run')` all go
through the same rules the overlay uses. The cart and the second tray are ordinary support surfaces once
bought: a tape dropped on one rests on it and is in the save like any other
loose tape.

Where the three stand is a first pass and easy to move: the cart at (2.2,
-0.55), the second tray at (-2.75, -2.65), the lamp behind the bench at (3.3,
2.4), all declared in `src/three/layout.ts` and `src/three/room.ts`.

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
