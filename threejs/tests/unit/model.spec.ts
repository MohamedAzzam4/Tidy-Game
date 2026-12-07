import { describe, expect, it } from 'vitest';
import { CABINET_BLOCKS, createModel } from '../../src/game/model';
import { generateBoard, type Board } from '../../src/game/worldgen';
import { TAPES_TOTAL } from '../../src/game/constants';
import { ROWS, SLOTS_PER_ROW } from '../../src/three/layout';

/**
 * T-MODEL (T2.1): the sorting rules, proven at the model.
 *
 * These are the assertions a HUD must never need to repeat. If a view ever
 * counts "7 of 12" on its own, the arithmetic it invents is the bug these tests
 * exist to prevent.
 */

const board = (seed = 42): Board => generateBoard(seed);

const groupTapes = (b: Board, group: number) => b.tapes.filter((tape) => tape.group === group);

/** Free a group's tapes and repair them, so a row can be filled from scratch. */
const resetGroup = (model: ReturnType<typeof createModel>, b: Board, group: number): void => {
  for (const tape of groupTapes(b, group)) {
    if (tape.state === 'shelved') model.unfile(tape.id);
    if (tape.defect !== null && !tape.repaired) model.markRepaired(tape.id);
  }
};

/** Seat a group's tapes into one of its rows, filling every empty slot. */
const seatRow = (
  model: ReturnType<typeof createModel>,
  b: Board,
  rowIndex: number,
): ReturnType<ReturnType<typeof createModel>['file']>[] => {
  const row = b.rows[rowIndex];
  const tapes = groupTapes(b, row.group);
  const outcomes = [];
  let cursor = 0;
  for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
    if (row.slots[slot] !== null) continue;
    while (cursor < tapes.length && tapes[cursor].state !== 'loose') cursor += 1;
    const tape = tapes[cursor];
    expect(tape, `group ${row.group} has a tape free for row ${rowIndex} slot ${slot}`).toBeDefined();
    cursor += 1;
    outcomes.push(model.file(tape.id, rowIndex, slot));
  }
  return outcomes;
};

/** Fill the whole board correctly, one group at a time. */
const fillBoard = (model: ReturnType<typeof createModel>, b: Board, skipLast = false): void => {
  const rows = [...b.rows];
  const last = skipLast ? rows[rows.length - 1].index : -1;
  const groups = new Set(rows.map((row) => row.group));
  for (const group of groups) {
    resetGroup(model, b, group);
    for (const row of rows.filter((entry) => entry.group === group)) {
      if (row.index === last) continue;
      seatRow(model, b, row.index);
    }
  }
};

describe('cabinet blocks come from the layout, not from a second list', () => {
  it('is 16 blocks cut at level boundaries: 8 on each wall', () => {
    // User decision 2026-12-06: cut at level boundaries. The layout that landed
    // later that day has four rows on every shelf level of both walls, so each
    // level is one block of four: 8 blocks on the right wall, 8 on the back.
    expect(CABINET_BLOCKS).toHaveLength(16);
    expect(CABINET_BLOCKS.filter((block) => block.wall === 'right')).toHaveLength(8);
    expect(CABINET_BLOCKS.filter((block) => block.wall === 'back')).toHaveLength(8);
    for (const block of CABINET_BLOCKS) {
      expect(block.rows.length).toBeGreaterThanOrEqual(1);
      expect(block.rows.length).toBeLessThanOrEqual(4);
    }
    expect(CABINET_BLOCKS.map((block) => block.rows.length).reduce((a, b) => a + b, 0)).toBe(64);
  });

  it('puts every row in exactly one block, and no row in two', () => {
    const seen = new Map<number, number>();
    for (const block of CABINET_BLOCKS) {
      for (const row of block.rows) seen.set(row, (seen.get(row) ?? 0) + 1);
    }
    expect(seen.size).toBe(ROWS.length);
    expect([...seen.values()].filter((count) => count !== 1)).toEqual([]);
  });

  it('every block is one contiguous run on one shelf level of one wall', () => {
    const parse = (bayId: string): [number, number] => {
      const m = /-l(\d+)-w(\d+)$/.exec(bayId)!;
      return [Number(m[1]), Number(m[2])];
    };
    for (const block of CABINET_BLOCKS) {
      const cells = block.rows.map((row) => parse(ROWS[row].bayId));
      expect(new Set(cells.map((c) => c[0])).size, `block ${block.index} levels`).toBe(1);
      expect(new Set(block.rows.map((row) => ROWS[row].wall)).size).toBe(1);
      const windows = cells.map((c) => c[1]);
      // Contiguous among the level's playable rows: no other row of that
      // level and wall sits between this block's first and last window.
      const between = ROWS.filter((row) => {
        const [lv, w] = parse(row.bayId);
        return row.wall === block.wall && lv === cells[0][0] && w > Math.min(...windows) && w < Math.max(...windows) && !block.rows.includes(row.index);
      });
      expect(between, `block ${block.index} gap`).toEqual([]);
    }
  });

  it('a back-wall block is exactly one shelf level', () => {
    const level = (bayId: string): number => Number(/-l(\d+)-w\d+$/.exec(bayId)![1]);
    for (const block of CABINET_BLOCKS.filter((entry) => entry.wall === 'back')) {
      const levels = new Set(block.rows.map((row) => level(ROWS[row].bayId)));
      expect(levels.size, `block ${block.index}`).toBe(1);
    }
  });
});

describe('filing and unfiling invariants', () => {
  it('seats a loose tape and frees the slot again on unfile', () => {
    const b = board();
    const model = createModel(b);
    const row = b.rows.find((entry) => entry.slots.includes(null))!;
    const slot = row.slots.indexOf(null);
    const tape = b.tapes.find((entry) => entry.state === 'loose' && entry.defect === null)!;

    const outcome = model.file(tape.id, row.index, slot);
    expect(outcome.ok).toBe(true);
    expect(model.tape(tape.id)).toMatchObject({ state: 'shelved', row: row.index, slot });
    expect(b.rows[row.index].slots[slot]).toBe(tape.id);

    const back = model.unfile(tape.id);
    expect(back.ok).toBe(true);
    expect(model.tape(tape.id)).toMatchObject({ state: 'loose', row: null, slot: null });
    expect(b.rows[row.index].slots[slot]).toBeNull();
  });

  it('refuses an occupied slot, a bad slot, a bad row and a tape that is already shelved', () => {
    const b = board();
    const model = createModel(b);
    const row = b.rows[0];
    const loose = b.tapes.filter((entry) => entry.state === 'loose' && entry.defect === null);
    expect(model.file(loose[0].id, row.index, 0).ok).toBe(true);
    expect(model.file(loose[1].id, row.index, 0)).toMatchObject({ ok: false, reason: 'occupied' });
    expect(model.file(loose[1].id, row.index, SLOTS_PER_ROW)).toMatchObject({ ok: false, reason: 'bad-slot' });
    expect(model.file(loose[1].id, 9999, 0)).toMatchObject({ ok: false, reason: 'bad-row' });
    const stillEmpty = row.slots.indexOf(null);
    expect(stillEmpty).toBeGreaterThanOrEqual(0);
    expect(model.file(loose[0].id, row.index, stillEmpty)).toMatchObject({ ok: false, reason: 'not-loose' });
    expect(model.file(123456, row.index, stillEmpty)).toMatchObject({ ok: false, reason: 'unknown-tape' });
  });

  it('a damaged tape files like any other: it seats, and counts', () => {
    const b = board();
    const model = createModel(b);
    const damaged = b.tapes.find((entry) => entry.defect !== null && entry.state === 'loose')!;
    expect(damaged, 'the seed leaves at least one damaged loose tape').toBeDefined();
    const row = b.rows.find((entry) => entry.group === damaged.group && entry.slots.includes(null))!;
    const slot = row.slots.indexOf(null);
    const before = model.progress();

    // T3.1a (the user, 06:15): a damaged tape is like any other tape in
    // everything. What it does not do is earn its group's completion, which is
    // the next test's business.
    expect(model.file(damaged.id, row.index, slot)).toMatchObject({ ok: true, misfile: false });
    expect(model.tape(damaged.id)).toMatchObject({ state: 'shelved', row: row.index, slot, correct: true });
    expect(b.rows[row.index].slots[slot]).toBe(damaged.id);
    const after = model.progress();
    expect(after.filed).toBe(before.filed + 1);
    expect(after.correct).toBe(before.correct + 1);
    expect(after.misfiles).toBe(before.misfiles);
  });

  it('a damaged tape misfiles silently, like any other', () => {
    const b = board();
    const model = createModel(b);
    let row = b.rows.find((entry) => entry.slots.includes(null))!;
    let damaged = b.tapes.find(
      (entry) => entry.defect !== null && entry.state === 'loose' && entry.group !== row.group,
    );
    if (!damaged) {
      // The seed's damaged tapes may all belong to the group of the first row
      // with a free slot: take any free row of another group instead.
      for (const candidate of b.rows.filter((entry) => entry.slots.includes(null))) {
        const found = b.tapes.find(
          (entry) => entry.defect !== null && entry.state === 'loose' && entry.group !== candidate.group,
        );
        if (found) {
          row = candidate;
          damaged = found;
          break;
        }
      }
    }
    expect(damaged, 'a damaged loose tape of another group').toBeDefined();
    const slot = row.slots.indexOf(null);
    const before = model.progress();

    expect(model.file(damaged!.id, row.index, slot)).toMatchObject({ ok: true, misfile: true });
    expect(model.tape(damaged!.id)).toMatchObject({ state: 'shelved', correct: false });
    expect(model.progress()).toEqual({ ...before, filed: before.filed + 1, misfiles: before.misfiles + 1 });
  });

  it('a repaired tape completes its row like a sound one', () => {
    const b = board();
    const model = createModel(b);
    const damaged = b.tapes.find((entry) => entry.defect !== null)!;
    const group = damaged.group;
    // Every damaged tape of the group is repaired, so the row this test fills
    // is short of nothing but the repair under test.
    for (const tape of groupTapes(b, group)) {
      if (tape.state === 'shelved') model.unfile(tape.id);
      if (tape.defect !== null) model.markRepaired(tape.id);
    }
    const row = b.rows.find((entry) => entry.group === group && entry.slots.every((id) => id === null))!;
    expect(row, 'a row of the group is free').toBeDefined();
    const before = model.milestones();

    expect(model.markRepaired(damaged.id)).toBe(false); // already repaired, not a second one
    expect(model.file(damaged.id, row.index, 0)).toMatchObject({ ok: true, misfile: false });
    const rest = groupTapes(b, group).filter((tape) => tape.id !== damaged.id && tape.state === 'loose');
    for (let slot = 1; slot < SLOTS_PER_ROW; slot += 1) {
      expect(model.file(rest[slot - 1].id, row.index, slot).ok).toBe(true);
    }

    expect(model.rowState(row.index)).toMatchObject({ filled: SLOTS_PER_ROW, correct: SLOTS_PER_ROW, complete: true });
    expect(model.milestones().rows).toBe(before.rows + 1);
  });

  it('a repaired tape files like a sound one', () => {
    const b = board();
    const model = createModel(b);
    const defective = b.tapes.find((entry) => entry.defect !== null && entry.state === 'loose')!;
    expect(model.markRepaired(defective.id)).toBe(true);
    expect(model.markRepaired(defective.id)).toBe(false); // idempotent, not a second repair
    const row = b.rows.find((entry) => entry.group === defective.group && entry.slots.includes(null))!;
    const slot = row.slots.indexOf(null);
    expect(model.file(defective.id, row.index, slot)).toMatchObject({ ok: true, misfile: false });
    expect(model.tape(defective.id)!.correct).toBe(true);
  });

  it('a misfile is accepted silently and looks like any other seated tape', () => {
    const b = board();
    const model = createModel(b);
    const row = b.rows.find((entry) => entry.slots.includes(null))!;
    const slot = row.slots.indexOf(null);
    const foreign = b.tapes.find(
      (entry) => entry.state === 'loose' && entry.group !== row.group && entry.defect === null,
    )!;
    const before = model.progress();
    const outcome = model.file(foreign.id, row.index, slot);
    expect(outcome).toMatchObject({ ok: true, misfile: true });
    expect(model.tape(foreign.id)).toMatchObject({ state: 'shelved', correct: false });
    expect(model.progress()).toEqual({ ...before, filed: before.filed + 1, misfiles: before.misfiles + 1 });
  });
});

describe('progress counts correct filings only, and only the model counts', () => {
  it('is correct / 512, and equals the sum of the row counts a HUD may display', () => {
    const b = board();
    const model = createModel(b);
    const progress = model.progress();
    expect(progress.total).toBe(TAPES_TOTAL);
    const byRow = b.rows.reduce((sum, row) => sum + model.rowState(row.index).correct, 0);
    const misfiledByRow = b.rows.reduce((sum, row) => sum + model.rowState(row.index).misfiled, 0);
    expect(byRow).toBe(progress.correct);
    expect(misfiledByRow).toBe(progress.misfiles);
    expect(progress.correct + progress.misfiles).toBe(progress.filed);
  });

  it('a misfile never increments progress, and a correctly placed damaged tape does', () => {
    const b = board();
    const model = createModel(b);
    const row = b.rows.find((entry) => entry.slots.includes(null))!;
    const foreign = b.tapes.find(
      (entry) => entry.state === 'loose' && entry.group !== row.group && entry.defect === null,
    )!;
    const start = model.progress().correct;
    model.file(foreign.id, row.index, row.slots.indexOf(null));
    expect(model.progress().correct).toBe(start);

    // T3.1a: a damaged tape is correctly placed the moment it seats, so the
    // count rises. It is the row's completion, not the count, that waits for
    // the repair (the next test).
    const damaged = b.tapes.find((entry) => entry.defect !== null && entry.state === 'loose')!;
    const ownRow = b.rows.find((entry) => entry.group === damaged.group && entry.slots.includes(null))!;
    const slot = ownRow.slots.indexOf(null);
    expect(model.file(damaged.id, ownRow.index, slot)).toMatchObject({ ok: true, misfile: false });
    expect(model.progress().correct).toBe(start + 1);
  });

  it('a row holding a damaged tape completes and is marked not tidy (T8.1)', () => {
    const b = board();
    const model = createModel(b);
    const damaged = b.tapes.find((entry) => entry.defect !== null)!;
    const group = damaged.group;
    // The group's tapes are all loose, and `damaged` is the one tape of the
    // group left unrepaired: this is about what a damaged tape does, not about
    // repairing it.
    for (const tape of groupTapes(b, group)) {
      if (tape.state === 'shelved') model.unfile(tape.id);
      if (tape.id !== damaged.id && tape.defect !== null) model.markRepaired(tape.id);
    }
    const row = b.rows.find((entry) => entry.group === group && entry.slots.every((id) => id === null))!;
    expect(row, 'a row of the group is free').toBeDefined();
    const before = model.milestones();

    expect(model.file(damaged.id, row.index, 0)).toMatchObject({ ok: true, misfile: false });
    const rest = groupTapes(b, group).filter((tape) => tape.id !== damaged.id && tape.state === 'loose');
    for (let slot = 1; slot < SLOTS_PER_ROW; slot += 1) {
      expect(model.file(rest[slot - 1].id, row.index, slot).ok).toBe(true);
    }

    // The tally is 8/8 and every tape is in the right place. A damaged tape no
    // longer holds the row back (T8.1, the rule he approved on 6 Dec): the row
    // completes, the milestone fires, and the row says it is not tidy instead.
    expect(model.rowState(row.index)).toMatchObject({
      filled: SLOTS_PER_ROW,
      correct: SLOTS_PER_ROW,
      misfiled: 0,
      complete: true,
      tidy: false,
      unsound: 1,
    });
    expect(model.milestones().rows).toBe(before.rows + 1);
  });

  it('a full board with a damaged tape seated completes and is not tidy, and the repair makes it tidy', () => {
    const b = board();
    const model = createModel(b);
    const damaged = b.tapes.find((entry) => entry.defect !== null)!;
    const group = damaged.group;
    // Fill every row correctly, but leave the damaged tape's group unrepaired.
    for (const entry of new Set(b.rows.map((row) => row.group))) {
      if (entry === group) {
        for (const tape of groupTapes(b, entry)) {
          if (tape.state === 'shelved') model.unfile(tape.id);
          if (tape.id !== damaged.id && tape.defect !== null) model.markRepaired(tape.id);
        }
      } else {
        resetGroup(model, b, entry);
      }
      for (const row of b.rows.filter((candidate) => candidate.group === entry)) seatRow(model, b, row.index);
    }

    const seated = model.tape(damaged.id)!;
    expect(seated.state, 'the damaged tape is seated').toBe('shelved');
    expect(model.progress()).toMatchObject({ filed: TAPES_TOTAL, correct: TAPES_TOTAL, misfiles: 0 });
    // Every number says finished, and now the model agrees: the row completes
    // with a damaged tape in it (T8.1) and is marked not tidy instead, so the
    // board completes and the job milestone fires. The defect costs him the walk
    // to the bench, not the row.
    expect(model.rowState(seated.row!).complete).toBe(true);
    expect(model.rowState(seated.row!).tidy).toBe(false);
    expect(model.isComplete()).toBe(true);
    expect(model.milestones().jobComplete).toBe(true);

    // The repair completes the row, and with it the board. It does not announce
    // anything: a tape cannot be repaired without leaving its row (picking it up
    // unfiles it), so the recording happens on the re-file, and `markRepaired`
    // deliberately records nothing - recording here and again on the re-file
    // would be a double record on the one event the milestone is named after.
    expect(model.markRepaired(damaged.id)).toBe(true);
    expect(model.rowState(seated.row!).tidy).toBe(true);
    expect(model.rowState(seated.row!).unsound).toBe(0);
    expect(model.isComplete()).toBe(true);
  });

  it('a full board with two misfiles is not complete', () => {
    const b = board();
    const model = createModel(b);
    // Fill everything except two rows of different groups, so eight tapes of
    // each group stay loose. Then swap one tape across: both rows end up with
    // a tape whose label does not match, every slot is occupied, and the board
    // was never complete.
    const rowA = b.rows[b.rows.length - 1];
    const rowB = b.rows.filter((row) => row.group !== rowA.group).slice(-1)[0];
    const empty = [rowA, rowB];
    const keep = new Set(empty.map((row) => row.index));
    const groups = new Set(b.rows.map((row) => row.group));
    for (const group of groups) {
      resetGroup(model, b, group);
      for (const row of b.rows.filter((entry) => entry.group === group)) {
        if (keep.has(row.index)) continue;
        seatRow(model, b, row.index);
      }
    }
    expect(rowA.group).not.toBe(rowB.group);
    const ownA = b.tapes.filter((tape) => tape.group === rowA.group && tape.state === 'loose');
    const ownB = b.tapes.filter((tape) => tape.group === rowB.group && tape.state === 'loose');
    expect(ownA).toHaveLength(SLOTS_PER_ROW);
    expect(ownB).toHaveLength(SLOTS_PER_ROW);
    // Seven of each into its own row, then the swap.
    for (let slot = 0; slot < SLOTS_PER_ROW - 1; slot += 1) {
      expect(model.file(ownA[slot].id, rowA.index, slot).ok).toBe(true);
      expect(model.file(ownB[slot].id, rowB.index, slot).ok).toBe(true);
    }
    expect(model.file(ownB[SLOTS_PER_ROW - 1].id, rowA.index, SLOTS_PER_ROW - 1)).toMatchObject({ ok: true, misfile: true });
    expect(model.file(ownA[SLOTS_PER_ROW - 1].id, rowB.index, SLOTS_PER_ROW - 1)).toMatchObject({ ok: true, misfile: true });

    const progress = model.progress();
    expect(progress.filed).toBe(TAPES_TOTAL);
    expect(progress.correct).toBe(TAPES_TOTAL - 2);
    expect(progress.misfiles).toBe(2);
    expect(model.isComplete()).toBe(false);
    expect(model.milestones().jobComplete).toBe(false);
  });
});

describe('milestones record once, and are never re-granted', () => {
  it('a row fires once, survives a return, and does not fire again on refill', () => {
    const b = board();
    const model = createModel(b);
    const group = b.rows[0].group;
    resetGroup(model, b, group);
    const outcomes = seatRow(model, b, 0);
    expect(model.rowState(0).complete).toBe(true);
    expect(model.milestones().rows).toBe(1);
    expect(outcomes.flatMap((entry) => entry.milestones)).toContain('row');

    // Return the row's last tape: the row is no longer complete, the milestone stays.
    const lastTape = b.rows[0].slots[SLOTS_PER_ROW - 1] as number;
    expect(model.unfile(lastTape).ok).toBe(true);
    expect(model.rowState(0).complete).toBe(false);
    expect(model.milestones().rows).toBe(1);

    // Refill it: one milestone, not two, and not zero.
    const refill = model.file(lastTape, 0, SLOTS_PER_ROW - 1);
    expect(refill.ok).toBe(true);
    expect(model.rowState(0).complete).toBe(true);
    expect(refill.milestones).not.toContain('row');
    expect(model.milestones().rows).toBe(1);
  });

  it('a combo fires once for both of a group\u2019s rows, and a cabinet once per block', () => {
    const b = board();
    const model = createModel(b);
    const group = b.rows[0].group;
    resetGroup(model, b, group);
    const groupRows = b.rows.filter((row) => row.group === group);
    for (const row of groupRows) seatRow(model, b, row.index);
    expect(groupRows.every((row) => model.rowState(row.index).complete)).toBe(true);
    expect(model.milestones().combos).toBe(1);
    expect(model.milestones().rows).toBe(2);

    // Break the combo and rebuild it: still one.
    const lastTape = b.rows[groupRows[1].index].slots[SLOTS_PER_ROW - 1] as number;
    model.unfile(lastTape);
    model.file(lastTape, groupRows[1].index, SLOTS_PER_ROW - 1);
    expect(model.milestones().combos).toBe(1);
  });

  it('a cabinet fires once when all four rows of its block are full and correct', () => {
    const b = board();
    const model = createModel(b);
    const block = CABINET_BLOCKS[0];
    for (const rowIndex of block.rows) {
      const group = b.rows[rowIndex].group;
      resetGroup(model, b, group);
      seatRow(model, b, rowIndex);
    }
    expect(block.rows.every((row) => model.rowState(row).complete)).toBe(true);
    expect(model.milestones().cabinets).toBe(1);
  });

  it('a full correct board completes the job exactly once, and a return does not undo it', () => {
    const b = board();
    const model = createModel(b);
    fillBoard(model, b);
    expect(model.isComplete()).toBe(true);
    expect(model.progress().correct).toBe(TAPES_TOTAL);
    expect(model.milestones().jobComplete).toBe(true);
    expect(model.milestones().rows).toBe(b.rows.length);

    const anyTape = b.rows[0].slots[0] as number;
    model.unfile(anyTape);
    expect(model.isComplete()).toBe(false);
    expect(model.milestones().jobComplete).toBe(true); // permanent
    model.file(anyTape, 0, 0);
    expect(model.milestones().jobComplete).toBe(true);
  });

  it('never records the same milestone twice across a whole board fill', () => {
    const b = board();
    const model = createModel(b);
    fillBoard(model, b);
    const milestones = model.milestones();
    expect(milestones.rows).toBe(b.rows.length);
    expect(milestones.combos).toBe(new Set(b.rows.map((row) => row.group)).size);
    expect(milestones.cabinets).toBe(CABINET_BLOCKS.length);
    expect(milestones.jobComplete).toBe(true);
  });
});

describe('restore seats a tape back where it came from, without the filing rule', () => {
  it('puts a damaged tape back into its own slot, which file() no longer refuses', () => {
    const b = board();
    const model = createModel(b);
    // A defective tape that is already seated: the seed-1 board has 41 of them.
    const defective = b.tapes.find((tape) => tape.defect !== null && tape.state === 'shelved');
    expect(defective, 'a seated defective tape').toBeDefined();
    const row = defective!.row as number;
    const slot = defective!.slot as number;

    expect(model.unfile(defective!.id).ok).toBe(true);
    expect(model.board().rows[row].slots[slot]).toBeNull();
    // T3.1a: the filing rule no longer refuses a damaged tape - that refusal is
    // what left the model and the matrix disagreeing on a cancel
    // (verifier, 2026-12-05) - so its own slot is open to it like any other.
    expect(model.file(defective!.id, row, slot)).toMatchObject({ ok: true, misfile: false });
    expect(model.board().rows[row].slots[slot]).toBe(defective!.id);

    // And `restore` still puts it back without going through filing at all.
    expect(model.unfile(defective!.id).ok).toBe(true);
    expect(model.restore(defective!.id, row, slot)).toBe(true);
    expect(model.board().rows[row].slots[slot]).toBe(defective!.id);
    expect(model.tape(defective!.id)).toMatchObject({ state: 'shelved', row, slot });
  });

  it('refuses to restore into a slot another tape already holds', () => {
    const b = board();
    const model = createModel(b);
    const seated = b.tapes.find((tape) => tape.state === 'shelved')!;
    const other = b.tapes.find((tape) => tape.id !== seated.id && tape.state === 'shelved')!;
    expect(model.restore(seated.id, other.row as number, other.slot as number)).toBe(false);
    expect(model.board().rows[other.row as number].slots[other.slot as number]).toBe(other.id);
  });

  it('records no milestone and moves progress by nothing', () => {
    const b = board();
    const model = createModel(b);
    const seated = b.tapes.find((tape) => tape.state === 'shelved')!;
    // Read the position before the unfile: `unfile` clears the tape's row and
    // slot, so the board tape no longer knows where it came from.
    const row = seated.row as number;
    const slot = seated.slot as number;
    const before = model.progress();
    model.unfile(seated.id);
    const milestones = model.milestones();
    expect(model.restore(seated.id, row, slot)).toBe(true);
    expect(model.progress()).toEqual(before);
    expect(model.milestones()).toEqual(milestones);
  });
});

describe('the milestone record survives a reload, and cannot be re-granted (R8)', () => {
  it('reports nothing recorded at the start, and the record as ids', () => {
    const b = board();
    const model = createModel(b);
    expect(model.milestoneIds()).toEqual({ rowIds: [], groupIds: [], blockIds: [], jobComplete: false });
  });

  it('re-seats a record so a refilled row does not fire a second time', () => {
    const b = board();
    const model = createModel(b);
    const group = b.rows[0].group;
    resetGroup(model, b, group);
    seatRow(model, b, 0);

    const record = model.milestoneIds();
    expect(record.rowIds).toContain(0);

    // Pull one tape out: the milestone stays on record and the row is no longer
    // complete, which is the state a reload finds.
    const row = b.rows[0];
    const slot = row.slots.findIndex((id) => id !== null);
    const tapeId = row.slots[slot];
    expect(tapeId).not.toBeNull();
    model.unfile(tapeId as number);

    // A reload builds a new model over the same board. Without the record the
    // refill fires the row again, which `spec.md:330-332` forbids.
    const naive = createModel(b);
    expect(naive.file(tapeId as number, 0, slot).milestones).toContain('row');
    naive.unfile(tapeId as number);

    const restored = createModel(b);
    restored.restoreMilestones(record);
    expect(restored.file(tapeId as number, 0, slot).milestones).not.toContain('row');
    expect(restored.milestoneIds().rowIds).toContain(0);
  });

  it('restores a completed job without re-firing it', () => {
    const b = board();
    const model = createModel(b);
    model.restoreMilestones({ rowIds: [], groupIds: [], blockIds: [], jobComplete: true });
    expect(model.milestones().jobComplete).toBe(true);
    expect(model.milestoneIds().jobComplete).toBe(true);
    expect(model.isComplete()).toBe(false);
  });

  it('never removes a recorded milestone, whatever it is asked to restore', () => {
    const b = board();
    const model = createModel(b);
    const group = b.rows[0].group;
    resetGroup(model, b, group);
    seatRow(model, b, 0);
    model.restoreMilestones({ rowIds: [], groupIds: [], blockIds: [], jobComplete: false });
    expect(model.milestoneIds().rowIds).toContain(0);
  });
});
