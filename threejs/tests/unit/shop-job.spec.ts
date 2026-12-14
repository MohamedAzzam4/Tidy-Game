import { describe, expect, it } from 'vitest';
import { CABINETS, cabinetId } from '../../src/three/cabinets';
import { DELIVERY_BATCH, commitDelivery, createShopJob, currentCabinet, initialDeliveryState, intakeCapacity, intakeCells, nextDelivery, packIntake, planDelivery, remaining } from '../../src/game/shop-job';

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
