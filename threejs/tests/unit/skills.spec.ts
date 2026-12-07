import { describe, expect, it } from 'vitest';
import {
  CATALOGUE_TOTAL,
  MAX_SPOOLS,
  SKILLS,
  SPOOLS_PER_ROW,
  isSkillId,
  lampLit,
  purchaseSkill,
  skillEntry,
  skillStates,
  payRow,
  spoolsEarned,
  spoolsBalance,
  spoolsSpent,
  storageContainers,
  type SkillLedgerRecord,
} from '../../src/game/skills';
import { ROWS } from '../../src/three/layout';

/**
 * T4.3a — the spool ledger and the skills catalogue.
 *
 * Two things are being pinned here. The first is arithmetic: one spool per
 * finished row, a balance that cannot go negative, and a price table whose
 * total the ceiling can afford with room to spare. The second is the rule the
 * user set and the plan records: **capacity is never sold.** No entry may add a
 * tray slot, and the tray's size must not appear as a price anywhere.
 */

/** `spools` worth of income: the first that many rows paid, which is a reachable state. */
const paid = (spools: number): number[] => Array.from({ length: spools }, (_, row) => row);

const record = (patch: Partial<SkillLedgerRecord> & { spools?: number } = {}): SkillLedgerRecord => {
  const { spools = 0, ...rest } = patch;
  return { paidRows: paid(spools), unlocked: {}, ...rest };
};

const allOwned = (): SkillLedgerRecord => ({
  paidRows: paid(CATALOGUE_TOTAL),
  unlocked: Object.fromEntries(SKILLS.map((entry) => [entry.id, true])),
});

describe('the catalogue is a list of things in the room', () => {
  it('holds the three entries the shop was decided with, cheapest first, the useful one first', () => {
    // §5.4: the first entry he can afford has to be the one that does something,
    // and the last purchase has to land in the back half of the board.
    expect(SKILLS.map((entry) => entry.id)).toEqual(['far-tray', 'cart', 'lamp']);
    expect(SKILLS.map((entry) => entry.cost)).toEqual([6, 16, 30]);
  });

  it('exhausts the catalogue in the back half of the board, not at row 28', () => {
    let spent = 0;
    for (const entry of SKILLS) {
      spent += entry.cost;
      // The row he can afford each entry at, given one spool a row.
      expect(spent).toBeLessThanOrEqual(ROWS.length);
    }
    expect(CATALOGUE_TOTAL).toBe(52);
  });

  it('prices the whole catalogue at CATALOGUE_TOTAL', () => {
    expect(SKILLS.reduce((total, entry) => total + entry.cost, 0)).toBe(CATALOGUE_TOTAL);
  });

  it('sells storage and light, and never a tray slot', () => {
    for (const entry of SKILLS) {
      expect(['storage', 'light']).toContain(entry.effect.kind);
    }
    // D2: the tray holds 8 for everyone and the number is not for sale.
    const storage = storageContainers(allOwned());
    expect(storage.map((item) => item.id)).toEqual(['far-tray', 'cart']);
  });

  it('states no capacity anywhere: not a tray slot, not a shelf count', () => {
    // §5.6: the containers are places to put tapes down, and what they hold is
    // whatever he carries there. An entry that grew a size would fail here.
    for (const entry of SKILLS) {
      expect(Object.keys(entry.effect), entry.id).toEqual(['kind']);
    }
    expect(storageContainers(allOwned()).map((item) => item.id)).toEqual(['far-tray', 'cart']);
  });

  it('gives the lamp no mechanic, and says so in its line', () => {
    const lamp = skillEntry('lamp');
    expect(lamp?.effect).toEqual({ kind: 'light' });
    expect(lamp?.line).not.toMatch(/read|see|reveal|mark/i);
  });

  it('names only ids it knows', () => {
    expect(isSkillId('cart')).toBe(true);
    expect(isSkillId('sort')).toBe(false);
    expect(isSkillId(7)).toBe(false);
    expect(skillEntry('repair')).toBeNull();
  });

  it('describes every entry in one sentence for the order book', () => {
    for (const entry of SKILLS) {
      expect(entry.name.length).toBeGreaterThan(0);
      expect(entry.line.endsWith('.')).toBe(true);
      expect(entry.line.split('. ').length).toBe(1);
    }
  });
});

describe('the spool ledger', () => {
  it('pays one spool a row, and a row pays once however often it is tidied', () => {
    expect(SPOOLS_PER_ROW).toBe(1);
    expect(MAX_SPOOLS).toBe(ROWS.length);
    const first = payRow(record(), 7);
    expect(spoolsEarned(first)).toBe(1);
    // The same row again — broken and rebuilt, or filed through the debug door:
    // the record comes back untouched, which is what makes every caller safe.
    expect(payRow(first, 7)).toBe(first);
    expect(spoolsEarned(payRow(first, 8))).toBe(2);
  });

  it('stops at the board: every row paid is every spool there is', () => {
    const all = ROWS.reduce((acc, _, row) => payRow(acc, row), record());
    expect(spoolsEarned(all)).toBe(MAX_SPOOLS);
    // A row the board does not have is not income either.
    expect(payRow(all, ROWS.length)).toBe(all);
    expect(payRow(all, -1)).toBe(all);
  });

  it('can pay for the whole catalogue out of the board', () => {
    expect(CATALOGUE_TOTAL).toBeLessThan(MAX_SPOOLS);
  });

  it('derives what was spent from the flags, not from a stored number', () => {
    expect(spoolsSpent(record())).toBe(0);
    expect(spoolsSpent(record({ unlocked: { cart: true } }))).toBe(16);
    expect(spoolsSpent(allOwned())).toBe(CATALOGUE_TOTAL);
  });

  it('never reports a negative balance, whatever a re-price does', () => {
    // A price rise after the fact, or a hand-edited file: the balance clamps.
    expect(spoolsBalance(record({ spools: 2, unlocked: { cart: true } }))).toBe(0);
    expect(spoolsBalance(record({ spools: 20, unlocked: { cart: true } }))).toBe(4);
  });

  it('ignores an unlock id the catalogue does not have', () => {
    expect(spoolsSpent(record({ unlocked: { nonsense: true } }))).toBe(0);
    expect(spoolsBalance(record({ spools: 5, unlocked: { nonsense: true } }))).toBe(5);
  });
});

describe('buying', () => {
  it('refuses a price he cannot pay, and says how much is missing', () => {
    const result = purchaseSkill(record({ spools: 5 }), 'cart');
    expect(result.outcome).toBe('short');
    expect(result.missing).toBe(11);
    expect(result.record.unlocked).toEqual({});
  });

  it('buys at exactly the price', () => {
    const result = purchaseSkill(record({ spools: 30 }), 'lamp');
    expect(result.outcome).toBe('bought');
    expect(result.record.unlocked).toEqual({ lamp: true });
    expect(spoolsBalance(result.record)).toBe(0);
  });

  it('buys once: a second attempt is owned, not a second charge', () => {
    const first = purchaseSkill(record({ spools: 40 }), 'cart');
    const second = purchaseSkill(first.record, 'cart');
    expect(second.outcome).toBe('owned');
    expect(second.record).toBe(first.record);
    expect(spoolsBalance(second.record)).toBe(24);
  });

  it('does not mutate the record it was handed', () => {
    const before = record({ spools: 40 });
    purchaseSkill(before, 'cart');
    expect(before.unlocked).toEqual({});
  });

  it('rejects an id the catalogue does not have', () => {
    expect(purchaseSkill(record({ spools: 99 }), 'sort').outcome).toBe('unknown');
  });

  it('buys the whole catalogue for CATALOGUE_TOTAL and leaves the rest', () => {
    let state = record({ spools: 60 });
    for (const entry of SKILLS) {
      const result = purchaseSkill(state, entry.id);
      expect(result.outcome).toBe('bought');
      state = result.record;
    }
    expect(spoolsBalance(state)).toBe(60 - CATALOGUE_TOTAL);
    expect(storageContainers(state)).toHaveLength(2);
    expect(lampLit(state)).toBe(true);
  });
});

describe('the order book reads the catalogue', () => {
  it('lists every entry in catalogue order with its buyable flag', () => {
    const states = skillStates(record({ spools: 8 }));
    expect(states.map((state) => state.entry.id)).toEqual(['far-tray', 'cart', 'lamp']);
    expect(states.map((state) => state.buyable)).toEqual([true, false, false]);
  });

  it('keeps an owned entry listed and unbuyable', () => {
    const states = skillStates(record({ spools: 60, unlocked: { lamp: true } }));
    const lamp = states.find((state) => state.entry.id === 'lamp')!;
    expect(lamp.unlocked).toBe(true);
    expect(lamp.buyable).toBe(false);
    expect(lamp.affordable).toBe(true);
  });
});
