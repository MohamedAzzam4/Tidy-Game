import { ACHIEVEMENTS } from './achievements';

/**
 * P02c — the eleven badges, asked of a shop instead of the room.
 *
 * The room's rows are eight slots on two walls, so its badges could lean on
 * those facts: "all eight tapes", "a row on each wall", "the highest and lowest
 * row of a wall". A shop row is as long as its cabinet makes it and a cabinet
 * is anywhere in the room, so each of those has to be asked a different way.
 * The plan's adaptations, which are its defaults:
 *
 *  - **By Hand** wants the row finished at its own length, however long it is.
 *  - **One Trip** wants five matching tapes from one uninterrupted five-slot
 *    carry load seated in one row — or the row's whole length when it is
 *    shorter than five.
 *  - **One Stack** wants four matching tapes from one original stack seated
 *    together in one row (or the whole row, when it is shorter than four).
 *  - **Two Walls** becomes **Two Cabinets**: two distinct cabinet ids.
 *  - **Top and Bottom** wants the highest and the lowest row of *one* cabinet.
 *  - **Clear Floor** wants the last delivery issued, at least one tape actually
 *    taken off a floor-rooted stack, and nothing floor-rooted left.
 *  - **Clean Finish** is denied by any actual misfile, as before.
 *
 * The ids are the save's, unchanged — that is why this file imports the room's
 * catalogue rather than restating it, and why `shop-achievements.spec` pins the
 * two lists to the same order. Persisting these facts is P03a's schema work;
 * nothing here touches a save.
 */
export interface CarryLoadRow {
  rowKey: string;
  /** Matching tapes that came out of one uninterrupted carry load. */
  matching: number;
  /** How many slots the row has. */
  rowSlots: number;
}

export interface StackRow {
  rowKey: string;
  /** Matching tapes seated together in this row from one original stack. */
  fromOneStack: number;
  rowSlots: number;
}

export interface ShopFacts {
  everMisfiled: boolean;
  misfileRecovered: number;
  /** Rows finished entirely from tapes carried in hand, at their full length. */
  handFiledRows: readonly string[];
  carryLoads: readonly CarryLoadRow[];
  stackRows: readonly StackRow[];
  longCarryFiled: number;
  /** Distinct cabinets a correct tape was filed into. */
  cabinetsTouched: readonly string[];
  /** Per cabinet: has its highest row, its lowest row, or both, been filed into. */
  cabinetExtremes: ReadonlyMap<string, { top: boolean; bottom: boolean }>;
  floor: { lastDeliveryIssued: boolean; removed: number; rootedRemaining: number };
  trayDamaged: number;
  jobComplete: boolean;
}

export interface ShopAchievement {
  id: string;
  name: string;
  earned(facts: ShopFacts): boolean;
}

const nameOf = (id: string): string => ACHIEVEMENTS.find((entry) => entry.id === id)?.name ?? id;

export const EMPTY_SHOP_FACTS: ShopFacts = {
  everMisfiled: false,
  misfileRecovered: 0,
  handFiledRows: [],
  carryLoads: [],
  stackRows: [],
  longCarryFiled: 0,
  cabinetsTouched: [],
  cabinetExtremes: new Map(),
  floor: { lastDeliveryIssued: false, removed: 0, rootedRemaining: 0 },
  trayDamaged: 0,
  jobComplete: false,
};

export const SHOP_ACHIEVEMENTS: readonly ShopAchievement[] = [
  {
    id: 'second-thoughts',
    name: nameOf('second-thoughts'),
    earned: (facts) => facts.misfileRecovered >= 1,
  },
  {
    id: 'by-hand',
    name: nameOf('by-hand'),
    earned: (facts) => facts.handFiledRows.length > 0,
  },
  {
    id: 'one-trip',
    name: nameOf('one-trip'),
    earned: (facts) =>
      facts.carryLoads.some((row) => {
        const needed = Math.min(5, row.rowSlots);
        return needed > 0 && row.matching >= needed;
      }),
  },
  {
    id: 'one-stack',
    name: nameOf('one-stack'),
    earned: (facts) =>
      facts.stackRows.some((row) => {
        const needed = Math.min(4, row.rowSlots);
        return needed > 0 && row.fromOneStack >= needed;
      }),
  },
  {
    id: 'clear-floor',
    name: nameOf('clear-floor'),
    earned: (facts) =>
      facts.floor.lastDeliveryIssued && facts.floor.removed >= 1 && facts.floor.rootedRemaining === 0,
  },
  {
    id: 'two-walls',
    name: 'Two Cabinets',
    earned: (facts) => new Set(facts.cabinetsTouched).size >= 2,
  },
  {
    id: 'top-and-bottom',
    name: nameOf('top-and-bottom'),
    earned: (facts) => {
      for (const flags of facts.cabinetExtremes.values()) if (flags.top && flags.bottom) return true;
      return false;
    },
  },
  {
    id: 'long-way',
    name: nameOf('long-way'),
    earned: (facts) => facts.longCarryFiled >= 1,
  },
  {
    id: 'three-to-fix',
    name: nameOf('three-to-fix'),
    earned: (facts) => facts.trayDamaged >= 3,
  },
  {
    id: 'full-house',
    name: nameOf('full-house'),
    earned: (facts) => facts.jobComplete,
  },
  {
    id: 'clean-finish',
    name: nameOf('clean-finish'),
    earned: (facts) => facts.jobComplete && !facts.everMisfiled,
  },
];

/** Every shop badge the facts satisfy, in catalogue order. */
export const earnedShopAchievements = (facts: ShopFacts): string[] =>
  SHOP_ACHIEVEMENTS.filter((entry) => entry.earned(facts)).map((entry) => entry.id);
