import { ROWS } from '../three/layout';
import { TRAY_SLOTS } from '../three/tray';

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
 * and the number is never bought. `CAPACITY_UNLOCKS` in `save.ts` stays empty,
 * and the two storage entries here are room furniture, not tray slots — a cart
 * beside the shelves and a second tray on the far wall, both of which hold
 * tapes the player carried there himself.
 */

/**
 * One spool per finished row, which is the whole income. `ROWS.length` is the
 * ceiling: 64 rows is 64 spools ever, whatever order he works in.
 */
export const SPOOLS_PER_ROW = 1;
export const MAX_SPOOLS = ROWS.length * SPOOLS_PER_ROW;

/** Total price of the whole catalogue, for the ledger's own sanity test. */
export const CATALOGUE_TOTAL = 28;

export type SkillId = 'lamp' | 'far-tray' | 'cart';

/**
 * What a skill adds to the room. `storage` is a container of `tapes` slots that
 * follows the tray's rules; `light` is a lamp with no mechanic at all, and the
 * plan says so where it lists the entry, so nobody later reads a missing effect
 * as a bug.
 */
export type SkillEffect =
  | { kind: 'storage'; tapes: number }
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
 * Catalogue order is price order, cheapest first: the order book is read from
 * the top and the first thing he can afford should be the first thing he reads.
 * Prices are a first pass (plan §5.4) and are tunable — the ledger derives what
 * was spent from this table rather than storing it, so re-pricing a skill
 * re-prices every copy already sold instead of leaving two players' saves
 * disagreeing about what they own.
 */
export const SKILLS: readonly SkillEntry[] = [
  {
    id: 'lamp',
    name: 'Bench lamp',
    line: 'A warm lamp on a stand over the bench.',
    cost: 7,
    effect: { kind: 'light' },
  },
  {
    id: 'far-tray',
    name: 'Second tray',
    line: 'A tray on the far wall, so unloading there does not mean walking back to the bench.',
    cost: 9,
    // Same rules as the carry tray, so it is the same size as one: if D2 ever
    // moves the tray, this moves with it rather than drifting out of step.
    effect: { kind: 'storage', tapes: TRAY_SLOTS },
  },
  {
    id: 'cart',
    name: 'Rolling cart',
    line: "A cart beside the shelves that holds a row's worth of tapes.",
    cost: 12,
    // Two and a half rows' worth: enough to stage the row he is working on
    // without turning the room into a warehouse.
    effect: { kind: 'storage', tapes: 20 },
  },
];

const SKILL_BY_ID = new Map<string, SkillEntry>(SKILLS.map((entry) => [entry.id, entry]));

export const isSkillId = (value: unknown): value is SkillId =>
  typeof value === 'string' && SKILL_BY_ID.has(value);

export const skillEntry = (id: string): SkillEntry | null => SKILL_BY_ID.get(id) ?? null;

/**
 * The slice of the save the ledger reads. `spools` is the lifetime total earned
 * and only ever goes up; `unlocked` is the set of ids that are on (D8: the
 * loader trusts it, and nothing here ever clears a flag).
 */
export interface SkillLedgerRecord {
  spools: number;
  unlocked: Record<string, boolean>;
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
  Math.max(0, record.spools - spoolsSpent(record));

/**
 * The spool total after paying for `rows` finished rows. The ceiling is the
 * board, not a timer: 64 rows is everything the catalogue can ever need.
 */
export const spoolsAfterRows = (record: SkillLedgerRecord, rows = 1): number =>
  Math.min(MAX_SPOOLS, record.spools + rows * SPOOLS_PER_ROW);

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
export const storageContainers = (record: SkillLedgerRecord): Array<{ id: SkillId; tapes: number }> =>
  SKILLS.flatMap((entry) =>
    isUnlocked(record, entry.id) && entry.effect.kind === 'storage'
      ? [{ id: entry.id, tapes: entry.effect.tapes }]
      : [],
  );

/** Whether a bought lamp is lit. It has no mechanic; this is only what it looks like. */
export const lampLit = (record: SkillLedgerRecord): boolean => isUnlocked(record, 'lamp');
