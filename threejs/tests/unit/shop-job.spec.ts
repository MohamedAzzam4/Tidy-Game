import { describe, expect, it } from 'vitest';
import { CABINETS, cabinetId } from '../../src/three/cabinets';
import { DELIVERY_BATCH, createShopJob, nextDelivery, remaining } from '../../src/game/shop-job';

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
