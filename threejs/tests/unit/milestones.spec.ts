import { describe, expect, it } from 'vitest';
import {
  milestoneCeiling,
  milestoneTotals,
  milestonesCrossed,
  type RowComplete,
} from '../../src/game/milestones';
import { GROUPS_PER_FORMAT } from '../../src/three/formats';

/**
 * Step 2 phase 2: the ladder on one row per group per format. The combo is the
 * user's own definition: the same group closed in every active cabinet.
 */
const three = ['standard', 'transparent', 'double_wide'] as const;
const five = [...three, 'micro', 'slipcase'] as const;

const complete = (rows: [string, number][]): RowComplete => {
  const set = new Set(rows.map(([format, group]) => `${format}:${group}`));
  return (format, group) => set.has(`${format}:${group}`);
};

describe('the milestone ladder', () => {
  it('counts a row when one group closes in one cabinet', () => {
    const totals = milestoneTotals(three, complete([['standard', 0]]));
    expect(totals.rows).toBe(1);
    expect(totals.combos).toBe(0);
    expect(totals.cabinets).toBe(0);
    expect(totals.job).toBe(false);
  });

  it('counts a combo only when the same group is closed in every active cabinet', () => {
    const partial = milestoneTotals(three, complete([['standard', 5], ['transparent', 5]]));
    expect(partial.combos).toBe(0);
    const full = milestoneTotals(
      three,
      complete([['standard', 5], ['transparent', 5], ['double_wide', 5]]),
    );
    expect(full.combos).toBe(1);
    expect(full.rows).toBe(3);
  });

  it('counts a cabinet when all 32 rows of it close', () => {
    const rows: [string, number][] = Array.from({ length: GROUPS_PER_FORMAT }, (_, group) => ['standard', group]);
    const totals = milestoneTotals(three, complete(rows));
    expect(totals.cabinets).toBe(1);
    expect(totals.rows).toBe(GROUPS_PER_FORMAT);
    expect(totals.job).toBe(false);
  });

  it('reaches its ceiling on a finished board, at both sets', () => {
    for (const active of [three, five]) {
      const everything: [string, number][] = active.flatMap((format) =>
        Array.from({ length: GROUPS_PER_FORMAT }, (_, group) => [format, group] as [string, number]),
      );
      const totals = milestoneTotals(active, complete(everything));
      expect(totals).toEqual(milestoneCeiling([...active]));
    }
  });

  it('reports the ceiling the plan prints: 96 rows, 32 combos, 3 cabinets, one job at three', () => {
    expect(milestoneCeiling([...three])).toEqual({ rows: 96, combos: 32, cabinets: 3, job: true });
    expect(milestoneCeiling([...five])).toEqual({ rows: 160, combos: 32, cabinets: 5, job: true });
  });

  it('crosses the higher kinds first when one seating completes several', () => {
    const before = { rows: 95, combos: 31, cabinets: 2, job: false };
    const after = { rows: 96, combos: 32, cabinets: 3, job: true };
    expect(milestonesCrossed(before, after)).toEqual(['cabinet', 'combo', 'row', 'job']);
  });
});
