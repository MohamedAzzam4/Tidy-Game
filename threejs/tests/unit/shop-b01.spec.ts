import { describe, expect, it } from 'vitest';
import { createModel } from '../../src/game/model';
import {
  commitDelivery,
  initialDeliveryState,
  nextDelivery,
  planDelivery,
  rowComplete,
  type DeliveryState,
  type JobCabinet,
  type JobRow,
  type ShopJob,
} from '../../src/game/shop-job';
import { arrive, emptyInventory, pickUp, seat, seatsOf, unseat, type Inventory } from '../../src/game/shop-inventory';

/**
 * B01 — the early fill, through the real model and the inventory, and across a
 * reload.
 *
 * A, B and C are one row of 25 tapes each, same format and label. The reviewer's
 * case: a tape is carried from A into B, so B's row is full and matching while
 * B's queue still holds its 25th tape - the state that stranded stock in the
 * previous plan. What has to happen, in order: B's last tape is still issued
 * (the refill), the borrowed tape goes back to A, the 25th tape takes the seat
 * it freed, and only then does C open - once. A reload in the middle must not
 * change the answer or pay a milestone twice.
 *
 * The rule alone is tested in `shop-job.spec`; this drives it through
 * `createModel`, the inventory and the delivery predicate.
 */
const ROW_SLOTS = 25;
const IDS = (cabinet: number) => cabinet * 100;

const rowOf = (cabinet: string): JobRow => ({
  rowKey: `${cabinet}/0`,
  cabinetId: cabinet,
  bayIndex: 0,
  format: 'standard',
  group: 0,
  colorId: 0,
  symbolId: 0,
  slotCount: ROW_SLOTS,
  homeKeys: Array.from({ length: ROW_SLOTS }, (_, slot) => `${cabinet}/0/${slot}`),
});

const cabinetOf = (id: string, order: number): JobCabinet => {
  const row = rowOf(id);
  return { id, format: 'standard', order, rows: [row], homeKeys: row.homeKeys, issueOrder: [...row.homeKeys], defects: new Map() };
};

const jobFor = (): ShopJob => {
  const cabinets = [cabinetOf('c0', 0), cabinetOf('c1', 1), cabinetOf('c2', 2)];
  return {
    seed: 7,
    cabinets,
    rows: cabinets.map((cabinet) => cabinet.rows[0]),
    rowsByGroup: new Map<number, readonly string[]>([[0, cabinets.map((cabinet) => cabinet.rows[0].rowKey)]]),
    homeKeys: cabinets.flatMap((cabinet) => [...cabinet.homeKeys]),
    maps: { handleOf: new Map(), keyOf: [], order: [] },
    plan: { active: [], rows: [], slots: [], perFormat: {} },
  } as unknown as ShopJob;
};

const boardFor = () => {
  const rows = [0, 1, 2].map((index) => ({
    index,
    group: 0,
    colorId: 0,
    symbolId: 0,
    wall: 'right' as const,
    bayId: `b${index}-l0-w0`,
    slots: new Array<number | null>(ROW_SLOTS).fill(null),
  }));
  const tapes = rows.flatMap((row) =>
    row.slots.map((_, slot) => ({
      id: IDS(row.index) + slot,
      group: 0,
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
    })),
  );
  return { seed: 7, totalTapes: tapes.length, looseCount: tapes.length, defectCount: 0, tapes, rows, stacks: [] };
};

type Board = ReturnType<typeof boardFor>;
type Model = ReturnType<typeof createModel>;

const modelFor = (job: ShopJob, board: Board): Model =>
  createModel(board, {
    capacity: () => ROW_SLOTS,
    // The model's combo requirement is row indices: all three rows share group 0.
    rowsOfGroup: new Map<number, readonly number[]>([[0, job.rows.map((_, index) => index)]]),
    cabinets: job.cabinets.map((_, index) => ({ index, wall: 'right' as const, rows: [index] })),
    jobRows: [0, 1, 2],
    total: 75,
  });

const viewFor = (job: ShopJob, inventory: Inventory) => {
  const groupOf = () => 0;
  return {
    seated: (cabinetId: string) => {
      let count = 0;
      for (const [key, place] of inventory.places) if (place.kind === 'seated' && key.startsWith(`${cabinetId}/`)) count += 1;
      return count;
    },
    outstanding: (cabinetId: string) => {
      let count = 0;
      for (const [key, place] of inventory.places) {
        if (!key.startsWith(`${cabinetId}/`)) continue;
        if (place.kind !== 'seated') count += 1;
      }
      return count;
    },
    rowsMatch: (cabinetId: string) => {
      const cabinet = job.cabinets.find((candidate) => candidate.id === cabinetId)!;
      const seats = seatsOf(inventory, groupOf);
      return cabinet.rows.every((row) => rowComplete(row, seats));
    },
    settled: () => true,
  };
};

/** One issued tape, picked up and seated, through the model exactly as a player would. */
const seatOne = (key: string, inventory: Inventory, model: Model, homeKey = key): boolean => {
  const cabinetIndex = Number(key.split('/')[0].slice(1));
  const slot = Number(key.split('/')[2]);
  if (!pickUp(inventory, key)) return false;
  if (!seat(inventory, key, homeKey)) return false;
  const home = homeKey.split('/');
  const homeRow = Number(home[0].slice(1));
  const homeSlot = Number(home[2]);
  return model.file(IDS(cabinetIndex) + slot, homeRow, homeSlot).ok;
};

const seatBatch = (keys: readonly string[], inventory: Inventory, model: Model) => {
  expect(arrive(inventory, new Map(keys.map((key, index) => [key, index])))).toBe(true);
  for (const key of keys) expect(seatOne(key, inventory, model)).toBe(true);
};

describe('B01 through the real model, across a reload (P02c)', () => {
  it('issues B\'s last tape, waits for the borrowed one to go back, then opens C once', () => {
    const job = jobFor();
    const board = boardFor();
    const inventory = emptyInventory();
    let model = modelFor(job, board);
    let state: DeliveryState = initialDeliveryState(job);

    const firstA = nextDelivery(job.cabinets[0], state.issued[0]);
    expect(firstA).toHaveLength(24);
    seatBatch(firstA, inventory, model);
    // The first batch was received before the player filed it.
    state = { ...state, issued: [24, 0, 0] };
    let proposal = planDelivery(job, state, viewFor(job, inventory));
    expect(proposal.kind).toBe('refill');
    if (proposal.kind === 'none') return;
    expect(proposal.keys).toEqual(['c0/0/24']);
    seatBatch(proposal.keys, inventory, model);
    state = commitDelivery(job, state, proposal);

    proposal = planDelivery(job, state, viewFor(job, inventory));
    expect(proposal.kind).toBe('advance');
    if (proposal.kind === 'none') return;
    expect(proposal.cabinetIndex).toBe(1);
    seatBatch(proposal.keys, inventory, model);
    state = commitDelivery(job, state, proposal);
    expect(state.openCount).toBe(2);
    expect(model.progress()).toMatchObject({ correct: 49, misfiles: 0 });

    // A reload: the same facts, a fresh model.
    model = modelFor(job, board);
    expect(model.progress()).toMatchObject({ correct: 49 });
    // A fresh model holds no record; the save hands it back on load.
    expect(model.milestones()).toMatchObject({ rows: 0, combos: 0, jobComplete: false });
    model.restoreMilestones({ rowIds: [0], groupIds: [], blockIds: [0], jobComplete: false });
    expect(model.milestones()).toMatchObject({ rows: 1, cabinets: 1 });

    // The reviewer's move: A's first tape goes into B's empty 25th slot, so B is
    // full and matching while B's queue still holds that tape.
    expect(unseat(inventory, 'c0/0/0')).toBe(true);
    expect(seat(inventory, 'c0/0/0', 'c1/0/24')).toBe(true);
    expect(model.unfile(IDS(0)).ok).toBe(true);
    expect(model.file(IDS(0), 1, 24)).toMatchObject({ ok: true, misfile: false });
    expect(viewFor(job, inventory).rowsMatch('c1')).toBe(true);
    expect(viewFor(job, inventory).outstanding('c1')).toBe(0);

    // So the shop hands over B's last tape rather than opening C.
    proposal = planDelivery(job, state, viewFor(job, inventory));
    expect(proposal.kind).toBe('refill');
    if (proposal.kind === 'none') return;
    expect(proposal.keys).toEqual(['c1/0/24']);
    expect(arrive(inventory, new Map([['c1/0/24', 0]]))).toBe(true);
    // The delivery is received, so the queue is now empty and the tape is owed a seat.
    state = commitDelivery(job, state, proposal);

    // It cannot be seated until the borrowed tape goes home, and until it is,
    // nothing advances.
    expect(viewFor(job, inventory).outstanding('c1')).toBe(1);
    expect(planDelivery(job, state, viewFor(job, inventory)).kind).toBe('none');

    expect(unseat(inventory, 'c0/0/0')).toBe(true);
    expect(seat(inventory, 'c0/0/0', 'c0/0/0')).toBe(true);
    expect(model.unfile(IDS(0)).ok).toBe(true);
    expect(model.file(IDS(0), 0, 0)).toMatchObject({ ok: true, misfile: false });
    expect(pickUp(inventory, 'c1/0/24')).toBe(true);
    expect(seat(inventory, 'c1/0/24', 'c1/0/24')).toBe(true);
    expect(model.file(IDS(1) + 24, 1, 24).ok).toBe(true);
    proposal = planDelivery(job, state, viewFor(job, inventory));
    expect(proposal.kind).toBe('advance');
    if (proposal.kind === 'none') return;
    expect(proposal.cabinetIndex).toBe(2);
    state = commitDelivery(job, state, proposal);
    expect(state.openCount).toBe(3);

    // Second reload: the two finished rows are still on record, once each.
    const reloaded = modelFor(job, board);
    reloaded.restoreMilestones({ rowIds: [0, 1], groupIds: [], blockIds: [0, 1], jobComplete: false });
    expect(reloaded.milestones()).toMatchObject({ rows: 2, cabinets: 2, jobComplete: false });
    expect(reloaded.progress()).toMatchObject({ correct: 50, misfiles: 0 });
    const next = planDelivery(job, state, viewFor(job, inventory));
    expect(next.kind).toBe('refill');
    if (next.kind === 'none') return;
    expect(next.cabinetIndex).toBe(2);
  });
});
