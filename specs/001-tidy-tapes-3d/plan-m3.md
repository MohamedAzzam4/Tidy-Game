# Milestone 3 — Repair: implementation plan

State: **draft for review, 2026-12-06**. Nothing in this milestone is built yet.
This plan covers tasks **T3.1 to T3.6** of `tasks.md`, which is Milestone 3 of
`plan.md` §12. It answers to `spec.md` US3 (lines 257-291) and **FR-5**, and to
the approved Godot build's `repair_bench.gd`.

## 1. What the milestone is, in one paragraph

A tape can be damaged in one of three ways. A damaged tape cannot be filed and
does not count. The player presses **R** while pointing at it, the camera glides
to the bench, and they repair it with one of three tools: wind the ribbon back
with the pencil, peel and replace the sticker with the tweezers, or rub the
marker over the scuff. The repaired tape flies back to the return spot and is
afterwards identical to a clean one in every rule. This milestone is the whole
loop: the rule that a defect blocks filing (already in the model), the bench,
the three tools, the flight back, and the marks that show a tape is damaged.

## 2. What already exists

- **The rule.** `model.ts` already refuses a filing when the tape has an
  unrepaired defect (`file()` returns `blocked-defect`), `markRepaired(id)`
  exists, and `rowState().correct` already counts only sound or repaired tapes.
  T3.1 is therefore mostly the *visible* half plus a `canFile` helper on the
  model so the view stops re-deriving the rule.
- **The board.** `worldgen.ts` already assigns `defect` per tape (three types)
  and a `repaired` flag, seeded and reproducible.
- **The room.** The bench exists as a surface and as the `03_bench` camera
  preset (`layout.ts:196`, `:203`). T3.2 needs a *repair* transform that is not
  the preset: `repair_bench.gd:16-17` gives position `2.86, 1.55, 1.78` looking
  at `2.86, 0.87, 1.75`, with the mat centre at `2.75, 0.885, 1.75`.
- **Plumbing.** `interaction.ts` owns pointer gestures for drag and drop,
  `tray.ts` owns the carry tray, `hud.ts` owns the tray strip. The bench tools
  and the repair gestures hang off the same plumbing rather than a second
  input system.

## 3. Design decisions

### 3.1 The three machines are pure functions (`repairModel.ts`, new)

One file, no `three` import, three exported machines with the same shape:

```ts
interface Machine<S, I, E> { step(state: S, input: I, dtMs: number): { state: S; events: E[] } }
```

- `rewindMachine`: hub snap, winding angle accumulated from pointer circles,
  progress gated at **3.0 rad** (`repair_bench.gd:19`), scrub (backwards
  motion) rejected, pause on release, ratchet events at declared progress
  steps, completion when the angle is reached.
- `stickerMachine`: four phases - peel, wipe residue, drag a fresh sticker of
  the **same symbol**, press to accept. A wrong-symbol sticker is refused with
  no state change.
- `paintMachine`: coverage accumulated from marker passes over the patch,
  completion at a declared coverage threshold.

**Why pure:** the same reason `ripple.ts` is pure. A gesture that needs a mouse
to test is a gesture whose thresholds are never asserted; as a function of
(elapsed, input) every gate can be tested at exact values in a unit test, and
the page test only has to prove the wiring.

### 3.2 Mode, not a second loop

`shell.ts` gains a mode: `'play' | 'repair'`. In `'repair'` the picking layer is
paused, the camera glides to the repair transform over 0.7 s, the HUD shows the
three tool slots, and `Esc` restores the previous camera and mode. There is one
render loop, one input layer, one clock. The mode is exposed on `__shell` so a
page test can read it instead of inferring it from a camera position.

### 3.3 Defect visuals are a second instanced pool

Tapes are one instanced mesh with one material; a per-tape decal cannot be a
child of an instance. The three marks (curled ribbon, torn sticker, scuff) go
into **one extra instanced pool** drawn from an atlas of the three marks, with
one instance per damaged tape and hidden instances for sound tapes. One extra
draw call, no per-frame allocation, and the count stays inside the budget in
`plan.md` §11. A damaged tape's mark is released when the tape is repaired
(T3.6), so the pool never grows past the number of damaged tapes.

### 3.4 The rule lives in one place

`model.ts` gains `canFile(id)`; `shell.ts` and `interaction.ts` call it instead
of testing `defect === null || repaired` themselves. The bounce-back on a
blocked drop is a view behaviour keyed on the model's `blocked-defect` result,
not a second copy of the rule.

## 4. Task order and what each one ships

| Task | Ships | Acceptance |
| --- | --- | --- |
| T3.1 | `canFile` on the model, the three defect marks in their pool, bounce-back on a blocked filing | T-DEFECT: each type bounces and does not file; repaired files and counts; visuals only on damaged tapes; defect counts across 200 seeds |
| T3.2 | Repair mode: `R` on the hovered damaged tape, 0.7 s camera glide, mat, 3-slot tool tray, `Esc` restores | T-BENCH: entry and exit restore camera and mode; tool slots hold the right tools; picking is paused |
| T3.3 | `rewindMachine` + pencil gestures | T-REWIND: ovals, triangles and sharp corners progress; scrubbing and centre jitter do not; 3.0 rad required; ratchet at the declared steps |
| T3.4 | `stickerMachine` + peel/wipe/place/press | T-STICKER: each phase gated; wrong symbol refused; completion clears the defect |
| T3.5 | `paintMachine` + marker coverage | T-PAINT: coverage completes; a paint-damaged tape cannot file or count until repaired, asserted in the model and in the page test |
| T3.6 | Return flight to the return spot, `loose` on landing, mark released | T-REPAIRED: landing pose inside the outline; state `loose`; filing then succeeds; the tape is rule-identical to a clean one |

Each task ends with its own commit and its own test run. No task starts before
the one it depends on is pushed.

## 5. Tests

- **Unit:** `tests/unit/repairModel.test.ts` - the three machines at exact
  times and angles, the gates, the rejections. `tests/unit/defects.test.ts` -
  the rule across 200 seeds: every defect blocks, every repaired tape counts,
  and the three types appear in the proportions the generator declares.
- **Page:** `tests/e2e/defects.spec.ts`, `bench.spec.ts`, `rewind.spec.ts`,
  `sticker.spec.ts`, `paint.spec.ts`, `repaired.spec.ts` - each drives the real
  page through `__shell` and reads model state, never a flag the page set for
  itself.
- **Regression:** the full suite runs before every push. The M1 look frames are
  the reference for anything the bench camera or the marks could disturb.

## 6. Out of scope

Skills, powers, marquee and save/load are M4. The pile physics of FR-17 and the
loose-tape rules of FR-15/FR-16 are not this milestone; where a repaired tape's
return flight touches the pile, it uses whatever the pile does at that time and
does not change it.

## 7. The one decision that is not mine

The **cabinet celebration** (the ripple on a completed block) is M2 work that is
already shipped. The three options under discussion - a larger lift, a small
camera pull, or a warm flash on the block - change nothing in M3: none of them
touches the bench, the machines, the marks or the return flight. So the choice
does not block this milestone at any point, and it can land as its own change
whenever the user picks one. If a decision is wanted *inside* M3, the earliest
point it could matter is T3.6's return flight, because a celebration flash and a
return flight could share a timing helper; even there the two are independent.

## 8. Risks

- **R1 Gesture thresholds feel wrong.** Mitigated by keeping the machines pure
  and the thresholds named constants, so a number can be changed and re-tested
  without touching the renderer.
- **R2 The bench camera hides the mat or the tool tray.** Mitigated by taking a
  frame at the repair transform before the tools are wired (end of T3.2), so a
  framing problem is caught before three machines are built on top of it.
- **R3 One extra draw call for the marks.** Mitigated by the budget check in the
  T1.8 counts instrument, which now reads the scene rather than the last pass.
- **R4 A repaired tape drifting from a clean one in the rules.** Mitigated by
  T-REPAIRED asserting the model view, not the visuals.
