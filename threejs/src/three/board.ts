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
import { cabinetId, type Cabinet } from './cabinets';

export interface PlannedRow {
  index: number;
  format: FormatId;
  group: number;
  colorId: number;
  symbolId: number;
  /** First slot index of this row in `BoardPlan.slots`. */
  slotStart: number;
  cabinet?: { index: number; row: number };
  /**
   * P02a — stable identity for a cabinet row, independent of render order,
   * array position or slot pitch. `rowKey` is `cabinetId/bayIndex`, and it is
   * what a save records; `index` is only a handle for this load.
   */
  cabinetId?: string;
  bayIndex?: number;
  slotCount?: number;
  rowKey?: string;
}

export interface PlannedSlot {
  index: number;
  row: number;
  slot: number;
  format: FormatId;
  group: number;
  /**
   * P02a — the slot's permanent identity: `cabinetId/bayIndex/slotIndex`. Every
   * physical slot owns one home key for the life of a compatible job.
   */
  homeKey?: string;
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

/** Build the shop board from the actual bays, including repeated formats. */
export function planCabinetSlots(cabinets: readonly Cabinet[]): BoardPlan {
  const rows: PlannedRow[] = [], slots: PlannedSlot[] = [];
  const perFormat: Record<string, number> = {};
  cabinets.forEach((cabinet, index) => {
    const { format, slotsPerRow } = cabinet;
    const cabinetKey = cabinetId(cabinet);
    for (let bay = 0; bay < cabinet.rows; bay += 1) {
      const group = bay % GROUPS_PER_FORMAT;
      const row = rows.length;
      const rowKey = `${cabinetKey}/${bay}`;
      rows.push({ index: row, format, group, colorId: Math.floor(group / SYMBOL_COUNT), symbolId: group % SYMBOL_COUNT,
        slotStart: slots.length, cabinet: { index, row: bay }, cabinetId: cabinetKey, bayIndex: bay,
        slotCount: slotsPerRow, rowKey });
      for (let slot = 0; slot < slotsPerRow; slot += 1) {
        slots.push({ index: slots.length, row, slot, format, group, homeKey: `${rowKey}/${slot}` });
      }
    }
    perFormat[format] = (perFormat[format] ?? 0) + cabinet.rows * slotsPerRow;
  });
  return { active: [...new Set(cabinets.map(c => c.format))], rows, slots, perFormat };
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
 * One tape per slot, in slot order.
 *
 * Step 2, phase 2: `id` is `formatIndex * SLOTS_PER_FORMAT + slot`, not the slot
 * index, so changing the active set cannot renumber a tape that survives the
 * change. It is still a bijection onto the slot plan and still a number, which
 * keeps `chooseLoose`, `TrayState`, `SlotDrop` and `supportGraphSchema` typed as
 * they are.
 */
export function tapeIdOf(format: FormatId, row: number, slot: number): number {
  return FORMAT_IDS.indexOf(format) * SLOTS_PER_FORMAT + row * SLOTS_PER_ROW + slot;
}

export function tapesFromSlots(plan: BoardPlan): PlannedTape[] {
  return plan.slots.map((slot) => ({
    id: plannedTapeId(plan, slot),
    format: slot.format,
    group: slot.group,
    colorId: Math.floor(slot.group / SYMBOL_COUNT),
    symbolId: slot.group % SYMBOL_COUNT,
    row: slot.row,
    slot: slot.slot,
  }));
}

const plannedTapeId = (plan: BoardPlan, slot: PlannedSlot): number =>
  plan.rows[slot.row].cabinet ? slot.index : tapeIdOf(slot.format, slot.row, slot.slot);

/**
 * Which tapes start loose, seeded. Loose tapes keep their home slot in the
 * plan; the model fills it when the player files them. Returns ids in a stable
 * order so a seed replays exactly.
 */
export function chooseLoose(plan: BoardPlan, seed: number, rate: number): number[] {
  const count = Math.min(plan.slots.length, Math.max(0, Math.round(plan.slots.length * rate)));
  const rng = new Rng(seed).fork('loose');
  const ids = plan.slots.map((slot) => plannedTapeId(plan, slot));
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
  // The lookup is by (format, slot), because an id is no longer a slot index.
  const slotsByFormat = new Map<FormatId, Map<string, PlannedSlot>>();
  for (const slot of plan.slots) {
    let bySlot = slotsByFormat.get(slot.format);
    if (!bySlot) {
      bySlot = new Map<string, PlannedSlot>();
      slotsByFormat.set(slot.format, bySlot);
    }
    bySlot.set(`${slot.row}:${slot.slot}`, slot);
  }
  const homes = new Set<string>();
  const ids = new Set<number>();
  for (const tape of tapes) {
    const home = `${tape.row}:${tape.slot}`;
    if (homes.has(home)) problems.push(`two tapes share home ${home}`);
    homes.add(home);
    if (ids.has(tape.id)) problems.push(`tape id ${tape.id} appears twice`);
    ids.add(tape.id);
    const slot = slotsByFormat.get(tape.format)?.get(`${tape.row}:${tape.slot}`);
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

/**
 * P02a — the two maps between a slot's permanent key and its handle for this
 * load.
 *
 * The handle is dense and local: it indexes arrays, pools, physics bodies and
 * render buffers. The key is what a save may contain, and it must survive a
 * cabinet being resized, a format being inserted or the render order changing.
 * The order is fixed - cabinet IDs in ordinal string order, then bay, then slot -
 * so two loads of the same plan produce the same handles.
 */
export interface SlotKeyMaps {
  /** home key -> dense handle, and back. */
  handleOf: ReadonlyMap<string, number>;
  keyOf: readonly string[];
  /** The plan's slots, ordered the way the handles are. */
  order: readonly PlannedSlot[];
}

export function buildSlotKeyMaps(plan: BoardPlan): SlotKeyMaps {
  const ordered = [...plan.slots].sort((a, b) => {
    const one = plan.rows[a.row];
    const two = plan.rows[b.row];
    const byCabinet = (one.cabinetId ?? '').localeCompare(two.cabinetId ?? '', 'en');
    if (byCabinet !== 0) return byCabinet;
    const byBay = (one.bayIndex ?? 0) - (two.bayIndex ?? 0);
    if (byBay !== 0) return byBay;
    return a.slot - b.slot;
  });
  const handleOf = new Map<string, number>();
  const keyOf: string[] = [];
  ordered.forEach((slot, handle) => {
    const key = slot.homeKey ?? `${slot.format}/${slot.row}/${slot.slot}`;
    keyOf.push(key);
    handleOf.set(key, handle);
  });
  return { handleOf, keyOf, order: ordered };
}
