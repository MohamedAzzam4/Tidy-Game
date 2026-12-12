/**
 * The slots-first board: the 1:1 tape-to-slot invariant, built rather than
 * asserted.
 *
 * The user's rule since 2026-11-30 is that a board holds exactly as many tapes
 * as it has slots, with every slot filled at the end. The old generator did it
 * the other way round: it made 16 tapes per group and then found rows to hold
 * them, so the invariant held only because two constants happened to agree.
 * With five formats that agreement stops being obvious, so this module inverts
 * the order: **lay out the slots first, then create one tape per slot.** A tape
 * that starts loose still owns its home slot; nothing can be created that has
 * nowhere to go, and nothing can be created twice.
 *
 * Pure: no Three.js, no DOM, no timers. The live 512-tape board keeps its own
 * generator until Step 2 swaps it onto this one; Step 1 proves the invariant
 * here, over every active-format set, and the factory page enumerates the same
 * (format, group) grid.
 */

import { SYMBOL_COUNT } from './layout';
import {
  DEFAULT_ACTIVE_FORMATS,
  FORMAT_IDS,
  GROUPS_PER_FORMAT,
  ROWS_PER_GROUP_PER_FORMAT,
  SLOTS_PER_FORMAT,
  type FormatId,
} from './formats';
import { SLOTS_PER_ROW } from './layout';
import { Rng } from '../game/rng';

export interface PlannedRow {
  index: number;
  format: FormatId;
  group: number;
  colorId: number;
  symbolId: number;
  /** First slot index of this row in `BoardPlan.slots`. */
  slotStart: number;
}

export interface PlannedSlot {
  index: number;
  row: number;
  slot: number;
  format: FormatId;
  group: number;
}

export interface BoardPlan {
  active: readonly FormatId[];
  rows: PlannedRow[];
  slots: PlannedSlot[];
  /** Slots per format, so a test can assert the cabinet size directly. */
  perFormat: Record<string, number>;
}

/**
 * Lay out every slot for a set of active formats. Rows come in format order,
 * then group order, then slot order, so the plan is deterministic and a test
 * can name a slot by (format, group, slot) instead of by index.
 */
export function planSlots(active: readonly FormatId[] = DEFAULT_ACTIVE_FORMATS): BoardPlan {
  const seen = new Set<FormatId>();
  for (const id of active) {
    if (!FORMAT_IDS.includes(id)) throw new Error(`unknown format ${id}`);
    if (seen.has(id)) throw new Error(`format ${id} is active twice`);
    seen.add(id);
  }
  const rows: PlannedRow[] = [];
  const slots: PlannedSlot[] = [];
  const perFormat: Record<string, number> = {};
  for (const format of active) {
    perFormat[format] = 0;
    for (let group = 0; group < GROUPS_PER_FORMAT; group += 1) {
      for (let repeat = 0; repeat < ROWS_PER_GROUP_PER_FORMAT; repeat += 1) {
        const row: PlannedRow = {
          index: rows.length,
          format,
          group,
          colorId: Math.floor(group / SYMBOL_COUNT),
          symbolId: group % SYMBOL_COUNT,
          slotStart: slots.length,
        };
        rows.push(row);
        for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
          slots.push({ index: slots.length, row: row.index, slot, format, group });
        }
        perFormat[format] += SLOTS_PER_ROW;
      }
    }
  }
  return { active: [...active], rows, slots, perFormat };
}

export interface PlannedTape {
  id: number;
  format: FormatId;
  group: number;
  colorId: number;
  symbolId: number;
  /** The tape's home: the row and slot it belongs in. */
  row: number;
  slot: number;
}

/**
 * One tape per slot, in slot order. `id` is the slot index, which is what makes
 * the id <-> home map a bijection with no second table to keep in step.
 */
export function tapesFromSlots(plan: BoardPlan): PlannedTape[] {
  return plan.slots.map((slot) => ({
    id: slot.index,
    format: slot.format,
    group: slot.group,
    colorId: Math.floor(slot.group / SYMBOL_COUNT),
    symbolId: slot.group % SYMBOL_COUNT,
    row: slot.row,
    slot: slot.slot,
  }));
}

/**
 * Which tapes start loose, seeded. Loose tapes keep their home slot in the
 * plan; the model fills it when the player files them. Returns ids in a stable
 * order so a seed replays exactly.
 */
export function chooseLoose(plan: BoardPlan, seed: number, rate: number): number[] {
  const count = Math.min(plan.slots.length, Math.max(0, Math.round(plan.slots.length * rate)));
  const rng = new Rng(seed).fork('loose');
  const ids = plan.slots.map((slot) => slot.index);
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.next() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, count).sort((a, b) => a - b);
}

/**
 * The invariant, as a check a test can run and a page can report: every slot
 * holds exactly one tape's home, and every tape has exactly one home.
 */
export function checkOneToOne(plan: BoardPlan, tapes: readonly PlannedTape[]): string[] {
  const problems: string[] = [];
  if (tapes.length !== plan.slots.length) {
    problems.push(`${tapes.length} tapes for ${plan.slots.length} slots`);
  }
  const homes = new Set<string>();
  const ids = new Set<number>();
  for (const tape of tapes) {
    const home = `${tape.row}:${tape.slot}`;
    if (homes.has(home)) problems.push(`two tapes share home ${home}`);
    homes.add(home);
    if (ids.has(tape.id)) problems.push(`tape id ${tape.id} appears twice`);
    ids.add(tape.id);
    const slot = plan.slots[tape.id];
    if (!slot || slot.row !== tape.row || slot.slot !== tape.slot) {
      problems.push(`tape ${tape.id} is not at its slot's home`);
    }
    if (slot && slot.group !== tape.group) problems.push(`tape ${tape.id} has the wrong group`);
    if (slot && slot.format !== tape.format) problems.push(`tape ${tape.id} has the wrong format`);
  }
  for (const slot of plan.slots) {
    if (!homes.has(`${slot.row}:${slot.slot}`)) problems.push(`slot ${slot.index} has no tape`);
  }
  return problems;
}

export const PER_FORMAT_SLOTS = SLOTS_PER_FORMAT;
