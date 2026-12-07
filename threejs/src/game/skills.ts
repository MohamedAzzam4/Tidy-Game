import { ROWS } from '../three/layout';

/**
 * T4.3a — the skills catalogue and the spool ledger, as data and as rules.
 * Pure: no DOM, no Three.js, no storage, no timers. The shell decides when a
 * row pays and when a purchase is applied; the room builds what was bought.
 *
 * The shape of this module is answerable to one line in the plan's §5: a skill
 * has to change what he *can do*, and it has to cost something he earned. A
 * counter that only reports progress is the HUD panel in a costume, which is
 * the thing he refused twice. So every entry below is a thing in the room that
 * did not exist before, and the currency is spools.
 *
 * **What this does not sell is capacity.** D2: the tray holds 8 for everyone
 * and the number is never bought, and no entry here states a size at all — not
 * as a tray slot and not as a shelf count (§5.6). The two storage entries are
 * room furniture, not capacities: a cart beside the shelves and a second tray
 * on the far wall, places to put tapes down, and what they hold is whatever he
 * carries there.
 */

/**
 * One spool per finished row, which is the whole income. `ROWS.length` is the
 * ceiling: 64 rows is 64 spools ever, whatever order he works in.
 */
export const SPOOLS_PER_ROW = 1;
export const MAX_SPOOLS = ROWS.length * SPOOLS_PER_ROW;

/** Total price of the whole catalogue, for the ledger's own sanity test. */
export const CATALOGUE_TOTAL = 52;

export type SkillId = 'lamp' | 'far-tray' | 'cart';

/**
 * What a skill adds to the room. `storage` is a surface tapes can be put down
 * on; `light` is a lamp with no mechanic at all, and the plan says so where it
 * lists the entry, so nobody later reads a missing effect as a bug. Neither
 * states a size: a capacity is the one thing this shop does not sell (§5.6).
 */
export type SkillEffect =
  | { kind: 'storage' }
  | { kind: 'light' };

export interface SkillEntry {
  /** Stable id. It is the key in `record.unlocked`, so renaming it loses the buy. */
  id: SkillId;
  name: string;
  /** One plain sentence for the order book. */
  line: string;
  /** Price in spools. */
  cost: number;
  effect: SkillEffect;
}

/**
 * Catalogue order is price order, cheapest first, and the cheapest thing is the
 * one with a use: the order book is read from the top, so the first entry is
 * the first thing he can afford and the first thing that does something (§5.4).
 * The prices land the three purchases around rows 6, 22 and 52 of 64, which
 * leaves the back half of the board with something still coming; the old 7/9/12
 * exhausted the shop at row 28.
 *
 * Every price is even, because income arrives in twos — a group is two rows —
 * and an odd price makes the "N more" line jump by two against an odd target.
 *
 * Prices are tunable: the ledger derives what was spent from this table rather
 * than storing it, so re-pricing a skill re-prices every copy already sold
 * instead of leaving two players' saves disagreeing about what they own.
 */
export const SKILLS: readonly SkillEntry[] = [
  {
    id: 'far-tray',
    name: 'Second tray',
    line: 'A tray on the far wall, a place to put tapes down near the far rows.',
    cost: 6,
    effect: { kind: 'storage' },
  },
  {
    id: 'cart',
    name: 'Rolling cart',
    line: "A cart beside the shelves, to stage a row's worth of tapes by the right wall.",
    cost: 16,
    effect: { kind: 'storage' },
  },
  {
    id: 'lamp',
    name: 'Bench lamp',
    line: 'A warm lamp on a stand over the bench.',
    cost: 30,
    effect: { kind: 'light' },
  },
];

const SKILL_BY_ID = new Map<string, SkillEntry>(SKILLS.map((entry) => [entry.id, entry]));

export const isSkillId = (value: unknown): value is SkillId =>
  typeof value === 'string' && SKILL_BY_ID.has(value);

export const skillEntry = (id: string): SkillEntry | null => SKILL_BY_ID.get(id) ?? null;

/**
 * The slice of the save the ledger reads.
 *
 * `paidRows` is the income: the rows that have paid, each id once, ever. It is
 * a set rather than a counter because a counter is written by whoever happens
 * to notice a milestone, and there is more than one such place (the milestone
 * loop in `shell.ts`, the debug door's `fileTape`, a restored save). With a
 * set, paying is idempotent, so every writer can pay and none of them can pay
 * twice — and `New game` cannot re-pay a row either, because the run's
 * milestones are cleared and this set is in the record half (T9.1).
 *
 * `unlocked` is the set of ids that are on (D8: the loader trusts it, and
 * nothing here ever clears a flag).
 */
export interface SkillLedgerRecord {
  paidRows: number[];
  unlocked: Record<string, boolean>;
}

/**
 * What he has earned, lifetime. Derived from the paid set, so there is no
 * second number to disagree with it. The clamp is belt and braces: the loader
 * already rejects a paid set with a duplicate or an out-of-range row.
 */
export const spoolsEarned = (record: SkillLedgerRecord): number =>
  Math.min(MAX_SPOOLS, record.paidRows.length * SPOOLS_PER_ROW);

/**
 * Mark one row as paid. Idempotent: a row already in the set leaves the record
 * untouched, which is what makes every caller safe to call on every milestone.
 */
export function payRow<T extends SkillLedgerRecord>(record: T, row: number): T {
  if (!Number.isInteger(row) || row < 0 || row >= ROWS.length) return record;
  if (record.paidRows.includes(row)) return record;
  return { ...record, paidRows: [...record.paidRows, row] };
}

export const isUnlocked = (record: SkillLedgerRecord, id: SkillId): boolean => record.unlocked[id] === true;

/** What the owned skills cost at today's prices. */
export const spoolsSpent = (record: SkillLedgerRecord): number =>
  SKILLS.reduce((total, entry) => (isUnlocked(record, entry.id) ? total + entry.cost : total), 0);

/**
 * What he can spend now. Clamped at zero rather than allowed to go negative: a
 * re-price that raises a cost above what he had earned must not leave a balance
 * a later purchase can never climb out of, and it must not make the save
 * invalid. Losing a few spools to a price rise is the smaller harm.
 */
export const spoolsBalance = (record: SkillLedgerRecord): number =>
  Math.max(0, spoolsEarned(record) - spoolsSpent(record));

/**
 * What the owned skills actually took out of the balance, for the order book's
 * one-line ledger. Clamped to what he has earned: after a price rise the
 * derived spend can exceed the income, and "0 to spend, 10 earned, 15 spent" is
 * a sentence that reads as a bug in the arithmetic rather than a re-price.
 */
export const spoolsCharged = (record: SkillLedgerRecord): number =>
  Math.min(spoolsSpent(record), spoolsEarned(record));

export type PurchaseOutcome = 'bought' | 'owned' | 'unknown' | 'short';

export interface PurchaseResult<T> {
  record: T;
  outcome: PurchaseOutcome;
  /** Spools short of the price, when `outcome` is 'short'. */
  missing: number;
}

/**
 * Buy one skill. A purchase only sets the flag: the spools are not subtracted,
 * because what was spent is derived from the flags. That is what keeps the two
 * from disagreeing after a re-price.
 */
export function purchaseSkill<T extends SkillLedgerRecord>(record: T, id: string): PurchaseResult<T> {
  const entry = skillEntry(id);
  if (!entry) return { record, outcome: 'unknown', missing: 0 };
  if (isUnlocked(record, entry.id)) return { record, outcome: 'owned', missing: 0 };
  const balance = spoolsBalance(record);
  if (balance < entry.cost) {
    return { record, outcome: 'short', missing: entry.cost - balance };
  }
  return {
    record: { ...record, unlocked: { ...record.unlocked, [entry.id]: true } },
    outcome: 'bought',
    missing: 0,
  };
}

export interface SkillState {
  entry: SkillEntry;
  unlocked: boolean;
  affordable: boolean;
  /** False once it is owned; the order book greys the row out rather than hiding it. */
  buyable: boolean;
}

/** The whole catalogue as the panel and the order book read it, in catalogue order. */
export const skillStates = (record: SkillLedgerRecord): SkillState[] => {
  const balance = spoolsBalance(record);
  return SKILLS.map((entry) => {
    const unlocked = isUnlocked(record, entry.id);
    const affordable = balance >= entry.cost;
    return { entry, unlocked, affordable, buyable: !unlocked && affordable };
  });
};

/** Every storage container the player owns, in catalogue order, for the room to build. */
export const storageContainers = (record: SkillLedgerRecord): Array<{ id: SkillId }> =>
  SKILLS.flatMap((entry) =>
    isUnlocked(record, entry.id) && entry.effect.kind === 'storage' ? [{ id: entry.id }] : [],
  );

/** Whether a bought lamp is lit. It has no mechanic; this is only what it looks like. */
export const lampLit = (record: SkillLedgerRecord): boolean => isUnlocked(record, 'lamp');
