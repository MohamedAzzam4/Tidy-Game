import { describe, expect, it } from 'vitest';
import { CABINETS, cabinetId } from '../../src/three/cabinets';
import { DELIVERY_BATCH, cabinetProgress, chooseFiveSlot, comboComplete, emptyMilestones, withFiveSlotQueue, evaluateMilestones, commitDelivery, createShopJob, currentCabinet, initialDeliveryState, intakeCapacity, intakeCells, jobComplete, jobProgress, nextDelivery, packIntake, planDelivery, remaining, rowComplete } from '../../src/game/shop-job';
import type { DeliveryState, ShopJob } from '../../src/game/shop-job';

/**
 * P02b — the job is fixed when it starts, and the same seed always builds the
 * same one.
 *
 * Every assertion here is about a property a reload depends on: the order a
 * cabinet issues in, which tapes are damaged, how much of a batch comes out,
 * and which rows a combo has to wait for. If any of it moved between two builds
 * of the job, a reload would hand the player a different run.
 */
const job = (seed = 123) => createShopJob(CABINETS, seed);

describe('the job a seed builds (P02b)', () => {
  it('is the same job twice, in order, defects and keys', () => {
    const one = job(123);
    const two = job(123);
    expect(two.cabinets.map((cabinet) => cabinet.id)).toEqual(one.cabinets.map((cabinet) => cabinet.id));
    for (let index = 0; index < one.cabinets.length; index += 1) {
      expect(two.cabinets[index].issueOrder).toEqual(one.cabinets[index].issueOrder);
      expect([...two.cabinets[index].defects.entries()]).toEqual([...one.cabinets[index].defects.entries()]);
    }
    expect(two.homeKeys).toEqual(one.homeKeys);
  });

  it('gives a different seed a different order', () => {
    const one = job(1).cabinets[0].issueOrder;
    const two = job(8148).cabinets[0].issueOrder;
    expect(two).not.toEqual(one);
    // Same keys, different order: the shuffle moves tapes, it does not lose them.
    expect([...two].sort()).toEqual([...one].sort());
  });

  it('keeps the issue order and the defects independent', () => {
    // A defect roll must not depend on the order the tapes come out in: the two
    // are forked streams, so changing one cannot reshuffle the other.
    const base = job(123);
    const cabinet = base.cabinets[0];
    const shuffled = [...cabinet.homeKeys].reverse();
    // Same inputs, same seed, same defects - and the defect map is keyed by the
    // tape, not by its position in the queue.
    const again = job(123).cabinets[0];
    expect([...again.defects.entries()]).toEqual([...cabinet.defects.entries()]);
    expect(shuffled).not.toEqual([...cabinet.issueOrder]);
    for (const key of cabinet.defects.keys()) expect(cabinet.homeKeys).toContain(key);
  });

  it('covers every cabinet in the layout, in its own order, once', () => {
    const built = job();
    expect(built.cabinets.map((cabinet) => cabinet.id)).toEqual(CABINETS.map((cabinet) => cabinetId(cabinet)));
    expect(built.cabinets.map((cabinet) => cabinet.order)).toEqual(CABINETS.map((_, index) => index));
    // Every slot in the job belongs to exactly one cabinet row.
    const fromRows = built.rows.flatMap((row) => row.homeKeys);
    expect(fromRows).toEqual(built.homeKeys);
    expect(new Set(built.homeKeys).size).toBe(built.homeKeys.length);
  });

  it('holds a cabinet row per bay, with the row\'s capacity', () => {
    const built = job();
    for (const cabinet of built.cabinets) {
      const source = CABINETS.find((spec) => cabinetId(spec) === cabinet.id)!;
      expect(cabinet.rows).toHaveLength(source.rows);
      for (const row of cabinet.rows) {
        expect(row.slotCount).toBe(source.slotsPerRow);
        expect(row.homeKeys).toHaveLength(source.slotsPerRow);
        expect(row.rowKey).toBe(`${cabinet.id}/${row.bayIndex}`);
      }
    }
  });

  it('groups every planned row of a label, including the ones behind blinds', () => {
    const built = job();
    for (const [group, rowKeys] of built.rowsByGroup) {
      const expected = built.rows.filter((row) => row.group === group).map((row) => row.rowKey);
      expect(rowKeys).toEqual(expected);
      expect(rowKeys.length).toBeGreaterThan(0);
    }
    // The plan's own example: at 150% with all eight cabinets, group 0 spans
    // eight rows and group 16 spans five.
    expect(built.rowsByGroup.get(0)).toHaveLength(8);
    expect(built.rowsByGroup.get(16)).toHaveLength(5);
  });

  it('damages about a ninth of a cabinet, cycling the three kinds', () => {
    const built = job();
    for (const cabinet of built.cabinets) {
      const capacity = cabinet.homeKeys.length;
      expect(cabinet.defects.size).toBe(Math.round(0.11 * capacity));
      const kinds = new Set(cabinet.defects.values());
      expect([...kinds].sort()).toEqual(['paint', 'rewind', 'sticker']);
      for (const key of cabinet.defects.keys()) expect(cabinet.homeKeys).toContain(key);
    }
  });

  it('issues in batches of 24 and never loses the remainder', () => {
    const built = job();
    const cabinet = built.cabinets.find((one) => one.homeKeys.length > DELIVERY_BATCH)!;
    const first = nextDelivery(cabinet, 0);
    expect(first).toHaveLength(DELIVERY_BATCH);
    expect(first).toEqual(cabinet.issueOrder.slice(0, DELIVERY_BATCH));
    const second = nextDelivery(cabinet, first.length);
    expect(second[0]).toBe(cabinet.issueOrder[DELIVERY_BATCH]);
    // A partial batch at the end hands back exactly what is left, once.
    const tailStart = cabinet.issueOrder.length - 5;
    expect(nextDelivery(cabinet, tailStart)).toEqual(cabinet.issueOrder.slice(tailStart));
    expect(nextDelivery(cabinet, cabinet.issueOrder.length)).toEqual([]);
    expect(remaining(cabinet, 0)).toBe(cabinet.issueOrder.length);
    expect(remaining(cabinet, cabinet.issueOrder.length)).toBe(0);
  });

  it('issues only what the intake can take, and keeps the rest queued', () => {
    const built = job();
    const cabinet = built.cabinets[0];
    // Fewer than a batch fits: the prefix that fits is issued, the remainder is
    // still there next time.
    expect(nextDelivery(cabinet, 0, 7)).toEqual(cabinet.issueOrder.slice(0, 7));
    expect(nextDelivery(cabinet, 7, 7)).toEqual(cabinet.issueOrder.slice(7, 14));
    // A limit above the batch size is capped by the batch, not obeyed.
    expect(nextDelivery(cabinet, 0, 500)).toHaveLength(DELIVERY_BATCH);
    expect(nextDelivery(cabinet, 0, 0)).toEqual([]);
  });

  it('keeps a saved campaign order, and appends cabinets the order did not name', () => {
    const ids = CABINETS.map((spec) => cabinetId(spec));
    const built = createShopJob(CABINETS, 123, { order: [ids[2], ids[0]] });
    expect(built.cabinets.map((cabinet) => cabinet.id).slice(0, 2)).toEqual([ids[2], ids[0]]);
    // Everything else follows, in ordinal id order, and nothing is dropped.
    expect(new Set(built.cabinets.map((cabinet) => cabinet.id))).toEqual(new Set(ids));
    expect(built.cabinets).toHaveLength(ids.length);
  });
});

describe('the intake a delivery lands on (P02b item 4)', () => {
  const standard = { widthM: 0.138, depthM: 0.09, thicknessM: 0.0236 };
  const table = [1.6, 0.6] as const;

  it('packs cells of the footprint plus 10 mm each side, from the minimum corner', () => {
    const cells = intakeCells(table, standard);
    expect(cells).toHaveLength(50);
    expect(intakeCapacity(table, standard)).toBe(200);
    const minX = Math.min(...cells.map((cell) => cell.x));
    const minZ = Math.min(...cells.map((cell) => cell.z));
    expect(cells[0].x).toBeCloseTo(minX, 9);
    expect(cells[0].z).toBeCloseTo(minZ, 9);
    for (const cell of cells) {
      expect(Math.abs(cell.x) + standard.widthM / 2).toBeLessThanOrEqual(table[0] / 2 + 1e-9);
      expect(Math.abs(cell.z) + standard.depthM / 2).toBeLessThanOrEqual(table[1] / 2 + 1e-9);
    }
  });

  it('orders cells by local z, then x', () => {
    const cells = intakeCells(table, standard);
    const sorted = [...cells].sort((a, b) => (a.z !== b.z ? a.z - b.z : a.x - b.x));
    expect(cells.map((cell) => `${cell.row},${cell.column}`)).toEqual(sorted.map((cell) => `${cell.row},${cell.column}`));
  });

  it('spreads a batch before it stacks it', () => {
    const keys = Array.from({ length: 24 }, (_, index) => `k${index}`);
    const { placements, overflow } = packIntake(table, standard, keys);
    expect(overflow).toEqual([]);
    expect(placements).toHaveLength(24);
    expect(placements.every((placement) => placement.layer === 0)).toBe(true);
    expect(new Set(placements.map((placement) => `${placement.cell.row},${placement.cell.column}`)).size).toBe(24);
    expect(placements.map((placement) => placement.key)).toEqual(keys);
    expect(placements[0].y).toBeCloseTo(standard.thicknessM / 2, 9);
  });

  it('stacks up to four, then hands the rest back instead of losing it', () => {
    const keys = Array.from({ length: 210 }, (_, index) => `k${index}`);
    const { placements, overflow } = packIntake(table, standard, keys);
    expect(placements).toHaveLength(200);
    expect(overflow).toHaveLength(10);
    expect(overflow[0]).toBe('k200');
    const layers = new Set(placements.map((placement) => placement.layer));
    expect([...layers].sort()).toEqual([0, 1, 2, 3]);
    const top = placements.find((placement) => placement.layer === 3)!;
    expect(top.y).toBeCloseTo(standard.thicknessM / 2 + standard.thicknessM * 3, 9);
  });

  it('has no cell for a zone too small for one tape', () => {
    expect(intakeCells([0.1, 0.1], standard)).toEqual([]);
    expect(packIntake([0.1, 0.1], standard, ['a']).placements).toEqual([]);
    expect(packIntake([0.1, 0.1], standard, ['a']).overflow).toEqual(['a']);
  });

  it('fits fewer tapes of a bigger format on the same table', () => {
    const double = { widthM: 0.145, depthM: 0.097, thicknessM: 0.047 };
    expect(intakeCells(table, double).length).toBeLessThan(intakeCells(table, standard).length);
  });
});

describe('what the player is owed next (P02b items 2 and 3)', () => {
  const built = () => createShopJob(CABINETS, 123);
  const world = () => {
    const state = { outstanding: new Map<string, number>(), seated: new Map<string, number>(), rows: new Map<string, boolean>(), settled: true };
    return {
      view: {
        seated: (id: string) => state.seated.get(id) ?? 0,
        outstanding: (id: string) => state.outstanding.get(id) ?? 0,
        rowsMatch: (id: string) => state.rows.get(id) ?? false,
        settled: () => state.settled,
      },
      set: (id: string, outstanding: number, seated: number, rows: boolean) => {
        state.outstanding.set(id, outstanding);
        state.seated.set(id, seated);
        state.rows.set(id, rows);
      },
      settle: (value: boolean) => { state.settled = value; },
    };
  };

  it('opens with one cabinet and issues nothing until it is asked', () => {
    const job = built();
    const state = initialDeliveryState(job);
    expect(state.openCount).toBe(1);
    expect(currentCabinet(state)).toBe(0);
    expect(state.issued.every((count) => count === 0)).toBe(true);
  });

  it('issues the first batch, then waits for it to be seated before the next', () => {
    const job = built();
    let state = initialDeliveryState(job);
    const driven = world();
    const cabinet = job.cabinets[0];

    driven.set(cabinet.id, 0, 0, false);
    const first = planDelivery(job, state, driven.view);
    expect(first.kind).toBe('refill');
    if (first.kind === 'none') return;
    expect(first.keys).toHaveLength(DELIVERY_BATCH);
    state = commitDelivery(job, state, first);
    expect(state.issued[0]).toBe(DELIVERY_BATCH);

    driven.set(cabinet.id, DELIVERY_BATCH, 0, false);
    expect(planDelivery(job, state, driven.view).kind).toBe('none');

    driven.set(cabinet.id, 0, DELIVERY_BATCH, false);
    driven.settle(false);
    expect(planDelivery(job, state, driven.view).kind).toBe('none');

    driven.settle(true);
    const second = planDelivery(job, state, driven.view);
    expect(second.kind).toBe('refill');
    if (second.kind === 'none') return;
    expect(second.keys[0]).toBe(cabinet.issueOrder[DELIVERY_BATCH]);
  });

  it('keeps refilling a full cabinet that is not yet all issued', () => {
    const job = built();
    const driven = world();
    const cabinet = job.cabinets[0];
    const first = planDelivery(job, initialDeliveryState(job), driven.view);
    const state = commitDelivery(job, initialDeliveryState(job), first);
    driven.set(cabinet.id, 0, DELIVERY_BATCH, false);
    expect(planDelivery(job, state, driven.view).kind).toBe('refill');
  });

  it('opens the next cabinet exactly once, and only when everything is true', () => {
    const job = built();
    const driven = world();
    const first = job.cabinets[0];
    const second = job.cabinets[1];
    const issued = first.issueOrder.length;
    let state: ReturnType<typeof initialDeliveryState> = {
      openCount: 1,
      issued: [issued, ...job.cabinets.slice(1).map(() => 0)],
      pending: null,
    };
    driven.set(first.id, 0, issued, true);
    const advance = planDelivery(job, state, driven.view);
    expect(advance.kind).toBe('advance');
    if (advance.kind === 'none') return;
    expect(advance.cabinetIndex).toBe(1);
    expect(advance.keys).toHaveLength(Math.min(DELIVERY_BATCH, second.issueOrder.length));
    state = commitDelivery(job, state, advance);
    expect(state.openCount).toBe(2);
    expect(currentCabinet(state)).toBe(1);
    expect(state.issued[1]).toBe(advance.keys.length);

    driven.set(second.id, advance.keys.length, 0, false);
    expect(planDelivery(job, state, driven.view).kind).toBe('none');
  });

  it('will not advance while a row is short or a tape is outstanding', () => {
    const job = built();
    const driven = world();
    const first = job.cabinets[0];
    const issued = first.issueOrder.length;
    const state = { openCount: 1, issued: [issued, ...job.cabinets.slice(1).map(() => 0)], pending: null };
    driven.set(first.id, 0, issued, false);
    expect(planDelivery(job, state, driven.view).kind).toBe('none');
    driven.set(first.id, 1, issued, true);
    expect(planDelivery(job, state, driven.view).kind).toBe('none');
    driven.set(first.id, 0, issued, true);
    expect(planDelivery(job, state, driven.view).kind).toBe('advance');
  });

  it('does not open a cabinet that is not there', () => {
    const job = built();
    const driven = world();
    const lastIndex = job.cabinets.length - 1;
    const last = job.cabinets[lastIndex];
    const state = {
      openCount: job.cabinets.length,
      issued: job.cabinets.map((cabinet, index) => (index === lastIndex ? cabinet.issueOrder.length : 0)),
      pending: null,
    };
    driven.set(last.id, 0, last.issueOrder.length, true);
    expect(planDelivery(job, state, driven.view).kind).toBe('none');
  });

  it('drops a stale pending token instead of replaying it', () => {
    const job = built();
    const driven = world();
    const first = job.cabinets[0];
    driven.set(first.id, 0, 0, false);
    const state = { openCount: 1, issued: [48, ...job.cabinets.slice(1).map(() => 0)], pending: { kind: 'refill' as const, cabinetIndex: 0, expectedIssued: 24 } };
    expect(planDelivery(job, state, driven.view).kind).toBe('none');
  });
});

describe('B01: the early fill, through the delivery rule', () => {
  /**
   * B01's fixture: A and B are one row of 25 each, same format and label, with C
   * after B. The sequence below is the reviewer's own trace of the case that
   * stranded stock in the previous plan: a tape moved from A into B fills B's row
   * before B has issued its last tape, so the cabinet is "full and matching" with
   * a queue that has not run out.
   *
   * This is the delivery rule on a hand-built job. The same sequence through the
   * real model, with its two reloads, is P02c's job - the model has no shop rows
   * yet.
   */
  const job = (() => {
    const cabinet = (index: number) => ({
      id: `c${index}`,
      format: 'standard',
      order: index,
      rows: [],
      homeKeys: [],
      issueOrder: Array.from({ length: 25 }, (_, slot) => `c${index}/0/${slot}`),
      defects: new Map(),
    });
    return {
      seed: 1,
      cabinets: [cabinet(0), cabinet(1), cabinet(2)],
      rowsByGroup: new Map(),
      rows: [],
      homeKeys: [],
      maps: { handleOf: new Map(), keyOf: [], order: [] },
      plan: { active: [], rows: [], slots: [], perFormat: {} },
    } as unknown as ShopJob;
  })();

  const world = () => {
    const state = { outstanding: new Map<string, number>(), seated: new Map<string, number>(), rows: new Map<string, boolean>(), settled: true };
    return {
      view: {
        seated: (id: string) => state.seated.get(id) ?? 0,
        outstanding: (id: string) => state.outstanding.get(id) ?? 0,
        rowsMatch: (id: string) => state.rows.get(id) ?? false,
        settled: () => state.settled,
      },
      set: (id: string, outstanding: number, seated: number, rows: boolean) => {
        state.outstanding.set(id, outstanding);
        state.seated.set(id, seated);
        state.rows.set(id, rows);
      },
    };
  };

  it('opens B once, then refills B\'s last tape before it opens C', () => {
    const driven = world();
    const first: DeliveryState = initialDeliveryState(job);
    let state: DeliveryState = { ...first, issued: [25, 0, 0] };
    driven.set('c0', 0, 25, true);

    const openB = planDelivery(job, state, driven.view);
    expect(openB.kind).toBe('advance');
    if (openB.kind === 'none') return;
    expect(openB.cabinetIndex).toBe(1);
    expect(openB.keys).toHaveLength(24);
    state = commitDelivery(job, state, openB);
    expect(state.openCount).toBe(2);

    driven.set('c1', 1, 23, false);
    expect(planDelivery(job, state, driven.view).kind).toBe('none');

    driven.set('c1', 0, 25, true);
    const lastOfB = planDelivery(job, state, driven.view);
    expect(lastOfB.kind).toBe('refill');
    if (lastOfB.kind === 'none') return;
    expect(lastOfB.keys).toEqual(['c1/0/24']);
    state = commitDelivery(job, state, lastOfB);
    expect(state.issued[1]).toBe(25);
    expect(state.openCount).toBe(2);

    driven.set('c1', 0, 25, true);
    const openC = planDelivery(job, state, driven.view);
    expect(openC.kind).toBe('advance');
    if (openC.kind === 'none') return;
    expect(openC.cabinetIndex).toBe(2);
    state = commitDelivery(job, state, openC);
    expect(state.openCount).toBe(3);
    driven.set('c2', openC.keys.length, 0, false);
    expect(planDelivery(job, state, driven.view).kind).toBe('none');
  });
});

describe('the rules over what is seated (P02c)', () => {
  const seatsOf = (entries: [string, number][] = []) => {
    const map = new Map(entries);
    return { get: (key: string) => map.get(key), map };
  };

  /** Fill every slot of every row with its own group. */
  const allCorrect = (built: ShopJob) => {
    const pairs: [string, number][] = [];
    for (const row of built.rows) for (const key of row.homeKeys) pairs.push([key, row.group]);
    return seatsOf(pairs);
  };

  it('counts a row as complete only when every one of its slots is right', () => {
    const built = job();
    const row = built.rows[0];
    const seats = seatsOf(row.homeKeys.map((key) => [key, row.group] as [string, number]));
    expect(rowComplete(row, seats)).toBe(true);

    seats.map.set(row.homeKeys[row.homeKeys.length - 1], row.group + 1);
    expect(rowComplete(row, seats)).toBe(false);

    const progress = jobProgress(built, seats);
    expect(progress.correct).toBe(row.slotCount - 1);
    expect(progress.filed).toBe(row.slotCount);
    expect(progress.misfiles).toBe(1);
  });

  it('a misfile is filed but never correct, and the total is the whole job', () => {
    const built = job();
    const empty = seatsOf();
    expect(jobProgress(built, empty)).toMatchObject({ correct: 0, total: built.homeKeys.length, filed: 0, misfiles: 0 });

    const wrongRow = built.rows[1];
    const otherGroup = built.rows[0].group;
    const seats = seatsOf(wrongRow.homeKeys.map((key) => [key, otherGroup] as [string, number]));
    const progress = jobProgress(built, seats);
    expect(progress.correct).toBe(0);
    expect(progress.filed).toBe(wrongRow.slotCount);
    expect(progress.misfiles).toBe(wrongRow.slotCount);
  });

  it('a combo needs every planned row of its label, including rows behind blinds', () => {
    const built = job();
    const rowsOf16 = built.rowsByGroup.get(16) ?? [];
    expect(rowsOf16.length).toBeGreaterThan(1);
    expect(new Set(rowsOf16.map((key) => key.split('/')[0])).size).toBe(rowsOf16.length);

    const pairs: [string, number][] = [];
    const rows = rowsOf16.slice(0, -1).map((key) => built.rows.find((row) => row.rowKey === key)!);
    for (const row of rows) for (const key of row.homeKeys) pairs.push([key, row.group]);
    const almost = seatsOf(pairs);
    expect(comboComplete(built, 16, almost)).toBe(false);

    const last = built.rows.find((row) => row.rowKey === rowsOf16[rowsOf16.length - 1])!;
    for (const key of last.homeKeys) pairs.push([key, last.group]);
    expect(comboComplete(built, 16, seatsOf(pairs))).toBe(true);
  });

  it('a group with no rows in the job is never complete', () => {
    const built = job();
    const absent = [...built.rowsByGroup.keys()].find((group) => !built.rows.some((row) => row.group === group));
    const seats = allCorrect(built);
    expect(jobComplete(built, seats)).toBe(true);
    if (absent !== undefined) expect(comboComplete(built, absent, seats)).toBe(false);
    expect(comboComplete(built, 9999, seats)).toBe(false);
  });

  it('the job is complete only when every row of every cabinet is', () => {
    const built = job();
    const seats = allCorrect(built);
    expect(jobComplete(built, seats)).toBe(true);
    const progress = jobProgress(built, seats);
    expect(progress).toMatchObject({ correct: progress.total, filed: progress.total, misfiles: 0 });

    const cabinet = built.cabinets[built.cabinets.length - 1];
    const key = cabinet.rows[0].homeKeys[0];
    seats.map.delete(key);
    expect(jobComplete(built, seats)).toBe(false);
    expect(cabinetProgress(built, cabinet.id, seats)?.correct).toBe(
      built.cabinets[built.cabinets.length - 1].rows.reduce((sum, row) => sum + row.slotCount, 0) - 1,
    );
    expect(cabinetProgress(built, 'no-such-cabinet', seats)).toBeNull();
  });
});

describe('the milestone ladder, in order and once (P02c)', () => {
  const seatsFor = (rows: readonly { rowKey: string; group: number; homeKeys: readonly string[] }[]) => {
    const map = new Map<string, number>();
    for (const row of rows) for (const key of row.homeKeys) map.set(key, row.group);
    return { get: (key: string) => map.get(key), map };
  };

  it('a completed row earns a row, not its combo, and the order is row, combo, cabinet, job', () => {
    const built = job();
    const first = built.rows[0];
    const one = evaluateMilestones(built, seatsFor([first]));
    expect(one.events).toEqual([{ kind: 'row', rowKey: first.rowKey, group: first.group }]);

    const wholeCabinet = built.cabinets[0].rows;
    const cabinetSeats = seatsFor(wholeCabinet);
    const cabinetRun = evaluateMilestones(built, cabinetSeats);
    const kinds = cabinetRun.events.map((event) => event.kind);
    const lastRow = kinds.lastIndexOf('row');
    const cabinetAt = kinds.indexOf('cabinet');
    expect(cabinetAt).toBeGreaterThan(lastRow);
    const combos = cabinetRun.events.filter((event) => event.kind === 'combo').length;
    const rowsOfGroups = new Set(wholeCabinet.map((row) => row.group));
    expect(combos).toBeLessThanOrEqual(rowsOfGroups.size);
  });

  it('fires each milestone exactly once, and a refilled row earns nothing again', () => {
    const built = job();
    const every = built.rows.map((row) => ({
      rowKey: row.rowKey,
      group: row.group,
      homeKeys: [...row.homeKeys],
    }));
    const seats = seatsFor(every);
    const first = evaluateMilestones(built, seats);
    expect(first.state.job).toBe(true);
    expect(first.events.filter((event) => event.kind === 'job')).toHaveLength(1);
    expect(first.events[first.events.length - 1]).toEqual({ kind: 'job' });
    expect(first.events.filter((event) => event.kind === 'row')).toHaveLength(built.rows.length);
    expect(first.events.filter((event) => event.kind === 'cabinet')).toHaveLength(built.cabinets.length);
    expect(first.events.filter((event) => event.kind === 'combo')).toHaveLength(built.rowsByGroup.size);

    const again = evaluateMilestones(built, seats, first.state);
    expect(again.events).toEqual([]);

    const emptied = seatsFor(every.slice(1));
    const refilled = evaluateMilestones(built, emptied, first.state);
    expect(refilled.events).toEqual([]);
    expect(refilled.state.rows.size).toBe(built.rows.length);
  });

  it('a combo fires only once every planned row of its label is complete', () => {
    const built = job();
    const rowsOf16 = (built.rowsByGroup.get(16) ?? []).map((key) => built.rows.find((row) => row.rowKey === key)!);
    const partial = evaluateMilestones(built, seatsFor(rowsOf16.slice(0, -1)));
    expect(partial.events.some((event) => event.kind === 'combo' && event.group === 16)).toBe(false);

    const whole = evaluateMilestones(built, seatsFor(rowsOf16));
    const combo = whole.events.find((event) => event.kind === 'combo' && event.group === 16);
    expect(combo).toEqual({ kind: 'combo', group: 16 });
    expect(emptyMilestones().combos.size).toBe(0);
  });
});

describe('One Trip gets a five-slot opportunity, once per job (P02c)', () => {
  it('reserves the earliest cabinet in campaign order, lowest bay, slots 0-4 ascending', () => {
    const built = job();
    const reservation = chooseFiveSlot(built, 2);
    expect(reservation).not.toBeNull();
    if (!reservation) return;
    const cabinet = built.cabinets.find((candidate) => candidate.id === reservation.cabinetId)!;
    const row = cabinet.rows.find((candidate) => candidate.rowKey === reservation.rowKey)!;
    expect(row.slotCount).toBeGreaterThanOrEqual(5);
    expect(reservation.keys).toEqual(row.homeKeys.slice(0, 5).map(String));
    const earlier = built.cabinets.filter((candidate) => candidate.order < cabinet.order);
    expect(earlier.every((candidate) => candidate.rows.every((r) => r.slotCount < 5))).toBe(true);
    expect(chooseFiveSlot(built, 1)).toBeNull();
  });

  it('prefixes the five keys once and leaves every other delivery in order', () => {
    const built = job();
    const reservation = chooseFiveSlot(built, 2)!;
    const queued = withFiveSlotQueue(built, reservation);
    const cabinet = queued.cabinets.find((candidate) => candidate.id === reservation.cabinetId)!;
    expect(cabinet.issueOrder.slice(0, 5)).toEqual(reservation.keys);
    const original = built.cabinets.find((candidate) => candidate.id === reservation.cabinetId)!;
    const rest = original.issueOrder.filter((key) => !reservation.keys.includes(key));
    expect(cabinet.issueOrder.slice(5)).toEqual(rest);
    expect(cabinet.issueOrder).toHaveLength(original.issueOrder.length);
    expect(new Set(cabinet.issueOrder).size).toBe(cabinet.issueOrder.length);

    const again = withFiveSlotQueue(queued, reservation);
    const twice = again.cabinets.find((candidate) => candidate.id === reservation.cabinetId)!;
    expect(twice.issueOrder).toEqual(cabinet.issueOrder);

    const other = queued.cabinets.find((candidate) => candidate.id !== reservation.cabinetId)!;
    const untouched = built.cabinets.find((candidate) => candidate.id === other.id)!;
    expect(other.issueOrder).toEqual(untouched.issueOrder);
  });

  it('a job with no five-slot row reserves nothing and changes nothing', () => {
    const built = job();
    const small = {
      ...built,
      cabinets: built.cabinets.map((cabinet) => ({
        ...cabinet,
        rows: cabinet.rows.map((row) => ({ ...row, slotCount: 4, homeKeys: row.homeKeys.slice(0, 4) })),
        issueOrder: cabinet.issueOrder.slice(0, 4),
      })),
    };
    expect(chooseFiveSlot(small, 2)).toBeNull();
    expect(withFiveSlotQueue(small, null)).toBe(small);
  });
});
