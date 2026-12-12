import { describe, expect, it } from 'vitest';
import { checkOneToOne, chooseLoose, planSlots, tapesFromSlots } from '../../src/three/board';
import { FORMAT_IDS, SLOTS_PER_FORMAT, type FormatId } from '../../src/three/formats';
import { SYMBOL_COUNT } from '../../src/three/layout';

/**
 * T-1TO1 (Step 1): the board holds exactly one tape per slot, for every set of
 * active cabinets, built rather than asserted.
 *
 * The user's rule since 2026-11-30 is that tapes equal slots exactly, with
 * every slot filled at the end. The five-format board makes that a question
 * rather than a coincidence, so the slots are laid out first and one tape is
 * created per slot: this suite walks all 31 non-empty cabinet sets.
 */
const SUBSETS: FormatId[][] = [];
for (let mask = 1; mask < 1 << FORMAT_IDS.length; mask += 1) {
  const set: FormatId[] = [];
  for (let i = 0; i < FORMAT_IDS.length; i += 1) if (mask & (1 << i)) set.push(FORMAT_IDS[i]);
  SUBSETS.push(set);
}

describe('T-1TO1: the slots-first board', () => {
  it('covers every non-empty cabinet set', () => {
    expect(SUBSETS).toHaveLength(31);
  });

  it('one tape per slot, for all 31 cabinet sets', () => {
    for (const active of SUBSETS) {
      const plan = planSlots(active);
      const tapes = tapesFromSlots(plan);
      expect(plan.slots).toHaveLength(active.length * SLOTS_PER_FORMAT);
      expect(tapes).toHaveLength(plan.slots.length);
      expect(checkOneToOne(plan, tapes)).toEqual([]);
    }
  });

  it('gives every cabinet all 32 groups, one row of eight each', () => {
    const plan = planSlots(FORMAT_IDS);
    for (const format of FORMAT_IDS) {
      const rows = plan.rows.filter((row) => row.format === format);
      expect(rows).toHaveLength(32);
      expect(new Set(rows.map((row) => row.group)).size).toBe(32);
      expect(plan.perFormat[format]).toBe(SLOTS_PER_FORMAT);
    }
    // Group id -> colour and symbol, the approved mapping.
    for (const row of plan.rows) {
      expect(row.colorId).toBe(Math.floor(row.group / SYMBOL_COUNT));
      expect(row.symbolId).toBe(row.group % SYMBOL_COUNT);
    }
  });

  it('names a slot by (format, group, slot), not by index', () => {
    const plan = planSlots(['standard', 'micro']);
    const find = (format: FormatId, group: number, slot: number) =>
      plan.slots.find((entry) => entry.format === format && entry.group === group && entry.slot === slot);
    for (const [format, group, slot] of [
      ['standard', 0, 0],
      ['standard', 31, 7],
      ['micro', 17, 3],
    ] as const) {
      const entry = find(format, group, slot);
      expect(entry).toBeTruthy();
      expect(entry?.row).toBe(plan.rows[entry!.row].index);
    }
  });

  it('refuses a duplicated or unknown cabinet', () => {
    expect(() => planSlots(['standard', 'standard'])).toThrow(/twice/);
    expect(() => planSlots(['betamax' as FormatId])).toThrow(/unknown format/);
  });

  it('picks the loose tapes from a seed, reproducibly', () => {
    const plan = planSlots(['standard']);
    const a = chooseLoose(plan, 42, 0.28);
    const b = chooseLoose(plan, 42, 0.28);
    const c = chooseLoose(plan, 43, 0.28);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a).toHaveLength(Math.round(plan.slots.length * 0.28));
    expect(new Set(a).size).toBe(a.length);
    const allIds = new Set(tapesFromSlots(plan).map((tape) => tape.id));
    for (const id of a) expect(allIds.has(id)).toBe(true);
    // Loose tapes keep their home slot in the plan; they are not a second pool.
    expect(checkOneToOne(plan, tapesFromSlots(plan))).toEqual([]);
  });

  it('reports a broken board instead of hiding it', () => {
    const plan = planSlots(['standard']);
    const tapes = tapesFromSlots(plan);
    const doubled = [...tapes, { ...tapes[0] }];
    expect(checkOneToOne(plan, doubled).join(' ')).toMatch(/tapes for/);
    const shifted = tapes.map((tape, index) => (index === 0 ? { ...tape, slot: (tape.slot + 1) % 8 } : tape));
    expect(checkOneToOne(plan, shifted).join(' ')).toMatch(/share home|no tape|not at its slot/);
  });

  it('keeps a tape\'s id when the active set changes', () => {
    const three = planSlots(['standard', 'transparent', 'double_wide']);
    const five = planSlots(['standard', 'transparent', 'double_wide', 'micro', 'slipcase']);
    const idOf = (plan: typeof three, format: string, row: number, slot: number): number | undefined =>
      tapesFromSlots(plan).find((tape) => tape.format === format && tape.row === row && tape.slot === slot)?.id;
    // The same tape in the same cabinet has the same id whichever set is active,
    // which is what stops a set change renumbering a save.
    expect(idOf(three, 'standard', 3, 4)).toBe(idOf(five, 'standard', 3, 4));
    expect(idOf(three, 'double_wide', 31, 7)).toBe(idOf(five, 'double_wide', 31, 7));
    // And the ids stay a bijection with the slot plan.
    expect(checkOneToOne(five, tapesFromSlots(five))).toEqual([]);
  });
});
