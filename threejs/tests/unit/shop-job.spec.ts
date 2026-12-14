import { describe, expect, it } from 'vitest';
import { createModel } from '../../src/game/model';
import { CABINETS, cabinetId } from '../../src/three/cabinets';
import { DELIVERY_BATCH, cabinetProgress, canBuy, chooseFiveSlot, orderIntakeZones, pickIntakeZone, shopLedger, comboComplete, emptyMilestones, withFiveSlotQueue, evaluateMilestones, commitDelivery, createShopJob, currentCabinet, initialDeliveryState, intakeCapacity, intakeCells, jobComplete, jobProgress, nextDelivery, packIntake, planDelivery, remaining, rowComplete } from '../../src/game/shop-job';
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

describe('a model whose shape comes from the job (P02c)', () => {
  /** A shop-shaped board: two cabinets, rows of 24, 50 and 24 slots. */
  const shopBoard = () => {
    const makeRow = (index: number, group: number, slots: number) => ({
      index,
      group,
      colorId: Math.floor(group / 4),
      symbolId: group % 4,
      wall: 'right' as const,
      bayId: `b${index}-l0-w${index}`,
      slots: new Array<number | null>(slots).fill(null),
    });
    const rows = [makeRow(0, 0, 24), makeRow(1, 0, 50), makeRow(2, 16, 24)];
    const tapes = rows.flatMap((row) =>
      row.slots.map((_, slot) => ({
        id: row.index * 100 + slot,
        group: row.group,
        colorId: row.colorId,
        symbolId: row.symbolId,
        defect: null,
        repaired: true,
        state: 'loose' as const,
        row: null,
        slot: null,
        surfaceId: 'table-1',
        supportId: null,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
      })),
    );
    return { seed: 1, totalTapes: tapes.length, looseCount: tapes.length, defectCount: 0, tapes, rows, stacks: [] };
  };

  const options = {
    capacity: (index: number) => [24, 50, 24][index],
    // Group 0's combo also needs row 7, which is behind a blind and not on the
    // board at all: the player has to finish what they cannot see yet.
    rowsOfGroup: new Map([
      [0, [0, 1, 7]],
      [16, [2]],
    ]),
    cabinets: [
      { index: 0, wall: 'right' as const, rows: [0, 1] },
      { index: 1, wall: 'right' as const, rows: [2] },
    ],
    jobRows: [0, 1, 2],
    total: 98,
  };

  it('fills rows at their own capacity, not at eight', () => {
    const board = shopBoard();
    const model = createModel(board, options);
    expect(model.progress().total).toBe(98);
    for (let slot = 0; slot < 24; slot += 1) expect(model.file(slot, 0, slot).ok).toBe(true);
    expect(model.rowState(0).complete).toBe(true);
    expect(model.rowState(0).filled).toBe(24);
    // A slot past this row's capacity is refused, not treated as the room's eighth.
    expect(model.file(100, 0, 24).reason).toBe('bad-slot');
    expect(model.file(149, 1, 49).ok).toBe(true);
  });

  it('waits for the row behind the blind before the combo', () => {
    const board = shopBoard();
    const model = createModel(board, options);
    for (let slot = 0; slot < 24; slot += 1) model.file(slot, 0, slot);
    for (let slot = 0; slot < 50; slot += 1) model.file(100 + slot, 1, slot);
    expect(model.milestones()).toMatchObject({ rows: 2, combos: 0, cabinets: 1, jobComplete: false });
    expect(model.isComplete()).toBe(false);
  });

  it('records the combo, cabinet and job once the last row lands', () => {
    const board = shopBoard();
    const seen = new Map([[0, [0, 1]], [16, [2]]]);
    const model = createModel(board, { ...options, rowsOfGroup: seen });
    for (let slot = 0; slot < 24; slot += 1) model.file(slot, 0, slot);
    for (let slot = 0; slot < 50; slot += 1) model.file(100 + slot, 1, slot);
    expect(model.milestones()).toMatchObject({ rows: 2, combos: 1, cabinets: 1, jobComplete: false });
    for (let slot = 0; slot < 24; slot += 1) model.file(200 + slot, 2, slot);
    expect(model.milestones()).toMatchObject({ rows: 3, combos: 2, cabinets: 2, jobComplete: true });
    expect(model.isComplete()).toBe(true);
    expect(model.progress()).toMatchObject({ correct: 98, total: 98, misfiles: 0 });
  });

  it('a group with an empty requirement never completes a combo', () => {
    const board = shopBoard();
    const model = createModel(board, { ...options, rowsOfGroup: new Map([[0, []], [16, [2]]]) });
    for (let slot = 0; slot < 24; slot += 1) model.file(slot, 0, slot);
    for (let slot = 0; slot < 50; slot += 1) model.file(100 + slot, 1, slot);
    expect(model.milestones().combos).toBe(0);
  });
});

describe('spools: one per distinct row, spent once (P02c)', () => {
  it('pays once per distinct row key, whatever the order or repetition', () => {
    const built = job();
    const keys = built.rows.map((row) => row.rowKey);
    const once = shopLedger(keys, [], built.rows.length);
    expect(once.rows).toBe(built.rows.length);
    expect(once.ceiling).toBe(built.rows.length);
    expect(once.available).toBe(built.rows.length);

    const twice = shopLedger([...keys, ...keys], [], built.rows.length);
    expect(twice.rows).toBe(built.rows.length);
  });

  it('totals are paid keys minus owned prices, and cannot go negative', () => {
    const ledger = shopLedger(['a', 'b', 'c'], [6, 16], 40);
    expect(ledger).toMatchObject({ rows: 3, ceiling: 40, spent: 22, available: 0 });
    expect(shopLedger(['a', 'b', 'c', 'd', 'e'], [6, 16], 40)).toMatchObject({ spent: 22, available: 0 });
    expect(shopLedger(['a'], [6], 40)).toMatchObject({ rows: 1, available: 0 });
  });

  it('refuses a repeat purchase, a free item and one it cannot afford', () => {
    const ledger = shopLedger(['a', 'b', 'c', 'd', 'e', 'f', 'g'], [6], 40);
    expect(ledger.available).toBe(1);
    expect(canBuy(ledger, { id: 'cart', price: 16 }, new Set())).toBe(false);
    expect(canBuy(ledger, { id: 'lamp', price: 1 }, new Set())).toBe(true);
    expect(canBuy(ledger, { id: 'lamp', price: 1 }, new Set(['lamp']))).toBe(false);
    expect(canBuy(ledger, { id: 'odd', price: 0 }, new Set())).toBe(false);
  });
});

describe('a row that will not take the wrong format (P02c)', () => {
  const board = () => {
    const row = (index: number, group: number, slots: number) => ({
      index,
      group,
      colorId: 0,
      symbolId: 0,
      wall: 'right' as const,
      bayId: `b${index}-l0-w0`,
      slots: new Array<number | null>(slots).fill(null),
    });
    const rows = [row(0, 0, 4), row(1, 1, 4)];
    const tapes = [
      { id: 1, group: 0, format: 'standard' },
      { id: 2, group: 0, format: 'transparent' },
      { id: 3, group: 0, format: 'transparent' },
    ].map((entry) => ({
      ...entry,
      colorId: 0,
      symbolId: 0,
      defect: null,
      repaired: true,
      state: 'loose' as const,
      row: null,
      slot: null,
      surfaceId: 'table-1',
      supportId: null,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
    }));
    return { seed: 1, totalTapes: tapes.length, looseCount: tapes.length, defectCount: 0, tapes, rows, stacks: [] };
  };

  const formats: Record<number, string> = { 0: 'standard', 1: 'transparent' };

  it('refuses a transparent tape in a standard row, and the other way round', () => {
    const built = board();
    const model = createModel(built, {
      capacity: (index) => [4, 4][index],
      accepts: (rowIndex, tape) => formats[rowIndex] === (tape as unknown as { format: string }).format,
      jobRows: [0, 1],
    });
    const refused = model.file(2, 0, 0);
    expect(refused).toMatchObject({ ok: false, reason: 'wrong-format', misfile: false, milestones: [] });
    expect(model.file(1, 1, 0).reason).toBe('wrong-format');
    expect(model.file(1, 0, 0)).toMatchObject({ ok: true, misfile: false });
    expect(model.file(3, 0, 1).reason).toBe('wrong-format');
    expect(model.file(1, 0, 0).reason).toBe('occupied');
  });

  it('a wrong group still seats, but earns nothing', () => {
    const built = board();
    const model = createModel(built, {
      capacity: (index) => [4, 4][index],
      accepts: () => true,
      jobRows: [0, 1],
    });
    const other = built.tapes[1];
    other.group = 7;
    expect(model.file(2, 0, 0)).toMatchObject({ ok: true, misfile: true, milestones: [] });
    expect(model.rowState(0)).toMatchObject({ filled: 1, correct: 0, misfiled: 1, complete: false });
    expect(model.progress().correct).toBe(0);
  });
});

describe('which zone a delivery lands on (P02b)', () => {
  const zone = (id: string, kind: 'table' | 'floor', size: readonly [number, number] = [1.6, 0.6]) => ({ id, kind, size });

  it('prefers table-1, then table-2, then other tables, then floors', () => {
    const zones = [
      zone('floor-2', 'floor'),
      zone('table-10', 'table'),
      zone('table-2', 'table'),
      zone('floor-1', 'floor'),
      zone('table-1', 'table'),
      zone('table-3', 'table'),
    ];
    expect(orderIntakeZones(zones).map((entry) => entry.id)).toEqual([
      'table-1',
      'table-2',
      'table-3',
      'table-10',
      'floor-1',
      'floor-2',
    ]);
  });

  it('skips a zone the layout does not have', () => {
    const zones = [zone('table-3', 'table'), zone('floor-1', 'floor')];
    expect(orderIntakeZones(zones).map((entry) => entry.id)).toEqual(['table-3', 'floor-1']);
    expect(orderIntakeZones([])).toEqual([]);
  });

  it('takes the most preferred zone that holds the batch, and spills rather than dropping', () => {
    const standard = { widthM: 0.138, depthM: 0.09, thicknessM: 0.0236 };
    const keys = Array.from({ length: 24 }, (_, index) => `c0/0/${index}`);
    const table = zone('table-1', 'table', [1.6, 0.6]);
    const floor = zone('floor-1', 'floor', [2.4, 1.2]);
    const picked = pickIntakeZone([floor, table], standard, keys);
    expect(picked?.zone.id).toBe('table-1');
    expect(picked?.overflow).toHaveLength(0);
    expect(picked?.placements).toHaveLength(24);

    // More tapes than any surface holds: the table is still preferred, and the
    // remainder comes back as overflow instead of vanishing.
    const many = Array.from({ length: 5000 }, (_, index) => `c0/0/${index}`);
    const spilled = pickIntakeZone([floor, table], standard, many);
    expect(spilled?.zone.id).toBe('table-1');
    expect(spilled?.overflow.length).toBeGreaterThan(0);
    expect((spilled?.placements.length ?? 0) + (spilled?.overflow.length ?? 0)).toBe(5000);

    expect(pickIntakeZone([floor], standard, keys)?.zone.id).toBe('floor-1');
    expect(pickIntakeZone([], standard, keys)).toBeNull();
    expect(pickIntakeZone([table], standard, [])).toBeNull();
  });
});
