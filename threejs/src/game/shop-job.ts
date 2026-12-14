import { Rng } from './rng';
import type { DefectType } from './constants';
import { buildSlotKeyMaps, planCabinetSlots, type BoardPlan, type PlannedRow, type SlotKeyMaps } from '../three/board';
import { cabinetId, type Cabinet } from '../three/cabinets';

/**
 * P02b — the job: what this run is made of, fixed when it starts.
 *
 * The game issues tapes a batch at a time, so the question "what comes next"
 * has to have one answer that survives a reload. That answer lives here, as
 * data derived from the seed and the plan, and nowhere else: the model moves
 * tapes, this file says what a cabinet holds and in what order it comes out.
 *
 * Three things are deliberately immutable for the life of a job:
 *
 *  - **The catalogue.** Every row of every cabinet, with its stable row key,
 *    its group, and its capacity. A combo needs "every planned row of this
 *    group", and a row that is unlocked later still counts, so the goal set
 *    cannot be built from what the player can see.
 *  - **The issue order**, per cabinet, shuffled from `fork('issue-' + id)`.
 *  - **The defects**, per cabinet, from `fork('defect-' + id)`, so a change to
 *    how tapes are ordered never reshuffles which tapes are damaged.
 *
 * Nothing here mutates: `createShopJob` is pure and the returned job is frozen
 * by convention (it is only read). The cursor that says how far a cabinet has
 * been issued is *not* stored here - it belongs to the model, which is the one
 * owner of mutable state (P02b item 1).
 */

/** Tapes issued at a time, per cabinet (the plan's pacing default). */
export const DELIVERY_BATCH = 24;
/** Share of a cabinet's tapes that arrive damaged. */
export const DEFECT_RATE = 0.11;
const DEFECT_ORDER: readonly DefectType[] = ['rewind', 'sticker', 'paint'];

export interface JobRow {
  /** `cabinetId/bayIndex`. */
  rowKey: string;
  cabinetId: string;
  bayIndex: number;
  format: string;
  group: number;
  colorId: number;
  symbolId: number;
  /** The row's capacity: how many slots it has, not how many it needs. */
  slotCount: number;
  /** This row's slot keys, in slot order. */
  homeKeys: readonly string[];
}

export interface JobCabinet {
  id: string;
  format: string;
  /** Position in the campaign order, 0 first. */
  order: number;
  rows: readonly JobRow[];
  /** Every slot key in this cabinet, in slot order. */
  homeKeys: readonly string[];
  /** The order tapes come out in: a sorted shuffle, stable for a seed. */
  issueOrder: readonly string[];
  /** Which tapes arrive damaged, and how. */
  defects: ReadonlyMap<string, DefectType>;
}

export interface ShopJob {
  seed: number;
  /** Cabinets in the order they open. */
  cabinets: readonly JobCabinet[];
  /** Row keys by group: a combo needs every row of its group that exists. */
  rowsByGroup: ReadonlyMap<number, readonly string[]>;
  /** Every row of the job, in campaign order. */
  rows: readonly JobRow[];
  /** Every slot the job has, in campaign order. */
  homeKeys: readonly string[];
  /** Key <-> handle maps for this load, in the fixed order. */
  maps: SlotKeyMaps;
  /** The plan the job was built from, for the board that renders it. */
  plan: BoardPlan;
}

export interface CreateJobOptions {
  /**
   * The campaign order. Absent means the layout's own order. A saved job keeps
   * the order it was created with (P02b item 3), which is why this is an input
   * rather than something the job re-derives later.
   */
  order?: readonly string[];
}

/**
 * The campaign order a fresh job uses: every cabinet in the layout once, in
 * the layout's order, skipping an id that is not there.
 */
export function campaignOrder(cabinets: readonly Cabinet[], order?: readonly string[]): Cabinet[] {
  if (!order) return [...cabinets];
  const byId = new Map(cabinets.map((cabinet) => [cabinetId(cabinet), cabinet]));
  const chosen: Cabinet[] = [];
  for (const id of order) {
    const cabinet = byId.get(id);
    if (cabinet && !chosen.includes(cabinet)) chosen.push(cabinet);
  }
  // Anything the order did not name is appended in ordinal id order, so a
  // cabinet added to the layout is still played rather than silently dropped.
  const rest = cabinets
    .filter((cabinet) => !chosen.includes(cabinet))
    .sort((a, b) => cabinetId(a).localeCompare(cabinetId(b), 'en'));
  return [...chosen, ...rest];
}

/** One cabinet's issue order: sorted first, then shuffled, so it is stable. */
function issueOrderFor(homeKeys: readonly string[], seed: number, id: string): string[] {
  const sorted = [...homeKeys].sort((a, b) => a.localeCompare(b, 'en'));
  return new Rng(seed).fork(`issue-${id}`).shuffle(sorted);
}

/**
 * The damaged tapes of one cabinet: `round(0.11 x capacity)`, without
 * replacement, cycling rewind, sticker and paint in a shuffled order.
 */
function defectsFor(homeKeys: readonly string[], seed: number, id: string): Map<string, DefectType> {
  const count = Math.round(DEFECT_RATE * homeKeys.length);
  const order = new Rng(seed).fork(`defect-${id}`).shuffle([...homeKeys]);
  const types = new Rng(seed).fork(`defect-kinds-${id}`).shuffle([...DEFECT_ORDER]);
  const defects = new Map<string, DefectType>();
  for (let index = 0; index < count && index < order.length; index += 1) {
    defects.set(order[index], types[index % types.length]);
  }
  return defects;
}

export function createShopJob(
  cabinets: readonly Cabinet[],
  seed: number,
  options: CreateJobOptions = {},
): ShopJob {
  const ordered = campaignOrder(cabinets, options.order);
  const plan = planCabinetSlots(ordered);
  const maps = buildSlotKeyMaps(plan);

  const rows: JobRow[] = [];
  const jobCabinets: JobCabinet[] = ordered.map((cabinet, order) => {
    const id = cabinetId(cabinet);
    const cabinetRows: JobRow[] = plan.rows
      .filter((row: PlannedRow) => row.cabinetId === id)
      .map((row) => {
        const homeKeys = plan.slots
          .filter((slot) => slot.row === row.index)
          .map((slot) => slot.homeKey as string);
        const jobRow: JobRow = {
          rowKey: row.rowKey as string,
          cabinetId: id,
          bayIndex: row.bayIndex as number,
          format: row.format,
          group: row.group,
          colorId: row.colorId,
          symbolId: row.symbolId,
          slotCount: row.slotCount as number,
          homeKeys,
        };
        rows.push(jobRow);
        return jobRow;
      });
    const homeKeys = cabinetRows.flatMap((row) => row.homeKeys);
    return {
      id,
      format: cabinet.format,
      order,
      rows: cabinetRows,
      homeKeys,
      issueOrder: issueOrderFor(homeKeys, seed, id),
      defects: defectsFor(homeKeys, seed, id),
    };
  });

  const rowsByGroup = new Map<number, string[]>();
  for (const row of rows) {
    const list = rowsByGroup.get(row.group) ?? [];
    list.push(row.rowKey);
    rowsByGroup.set(row.group, list);
  }

  return {
    seed,
    cabinets: jobCabinets,
    rowsByGroup,
    rows,
    homeKeys: rows.flatMap((row) => row.homeKeys),
    maps,
    plan,
  };
}

/**
 * What a cabinet should issue next, given how many of it have already been
 * issued. Pure: the model decides whether to ask, and commits the result.
 *
 * The remainder is never discarded: a cabinet whose intake can only take part
 * of a batch issues the prefix that fits and keeps the rest queued (P02b item
 * 4), which is why this takes a `limit` rather than always handing back 24.
 */
export function nextDelivery(
  cabinet: JobCabinet,
  issuedCount: number,
  limit = DELIVERY_BATCH,
): readonly string[] {
  if (!Number.isInteger(issuedCount) || issuedCount < 0) return [];
  const from = Math.min(issuedCount, cabinet.issueOrder.length);
  const room = Math.max(0, Math.min(limit, DELIVERY_BATCH));
  return cabinet.issueOrder.slice(from, from + room);
}

/** How many tapes a cabinet still has queued. */
export const remaining = (cabinet: JobCabinet, issuedCount: number): number =>
  Math.max(0, cabinet.issueOrder.length - issuedCount);

/**
 * P02b item 4 — the intake: where a delivery actually lands.
 *
 * A table's scatter zone is a rectangle in the support's own frame. A tape lies
 * flat, so its cell is its footprint plus 10 mm on each side; cells are packed
 * from the zone's minimum corner in rows of equal size, and the whole grid is
 * ordered by increasing local z then x, so the order is the same on every load.
 * Up to four tapes stack in a cell, and every cell is filled once before any
 * cell takes a second layer - a delivery reads as a spread, not as six towers.
 *
 * Pure geometry in the zone's frame: the caller adds the surface height and the
 * support's transform, which is what `zoneFrame`/`zoneWorldY` already do.
 */
export const INTAKE_MARGIN = 0.01;
export const STACK_LIMIT = 4;

export interface IntakeCell {
  row: number;
  column: number;
  /** Cell centre in the zone's own frame, from its minimum corner. */
  x: number;
  z: number;
}

export interface IntakePlacement {
  key: string;
  cell: IntakeCell;
  /** 0 for the bottom of a stack. */
  layer: number;
  /** Height of this tape's centre above the surface, in metres. */
  y: number;
}

export interface IntakeFormat {
  widthM: number;
  depthM: number;
  thicknessM: number;
}

/** The cells a zone holds for one format, ordered by local z then x. */
export function intakeCells(zoneSize: readonly [number, number], format: IntakeFormat, margin = INTAKE_MARGIN): IntakeCell[] {
  const cellW = format.widthM + margin * 2;
  const cellD = format.depthM + margin * 2;
  if (!(cellW > 0) || !(cellD > 0)) return [];
  const columns = Math.floor((zoneSize[0] + 1e-9) / cellW);
  const rows = Math.floor((zoneSize[1] + 1e-9) / cellD);
  if (columns < 1 || rows < 1) return [];
  const originX = -zoneSize[0] / 2 + (zoneSize[0] - columns * cellW) / 2 + cellW / 2;
  const originZ = -zoneSize[1] / 2 + (zoneSize[1] - rows * cellD) / 2 + cellD / 2;
  const cells: IntakeCell[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      cells.push({ row, column, x: originX + column * cellW, z: originZ + row * cellD });
    }
  }
  return cells;
}

/** How many tapes a zone holds for a format: every cell, every layer. */
export const intakeCapacity = (zoneSize: readonly [number, number], format: IntakeFormat, margin = INTAKE_MARGIN): number =>
  intakeCells(zoneSize, format, margin).length * STACK_LIMIT;

/**
 * Place as many of `keys` as the zone holds, in order, and hand back the rest
 * untouched so the caller can keep them queued rather than lose them.
 */
export function packIntake(
  zoneSize: readonly [number, number],
  format: IntakeFormat,
  keys: readonly string[],
  margin = INTAKE_MARGIN,
): { placements: IntakePlacement[]; overflow: readonly string[] } {
  const cells = intakeCells(zoneSize, format, margin);
  const placements: IntakePlacement[] = [];
  let index = 0;
  for (let layer = 0; layer < STACK_LIMIT && index < keys.length; layer += 1) {
    for (const cell of cells) {
      if (index >= keys.length) break;
      placements.push({
        key: keys[index],
        cell,
        layer,
        y: format.thicknessM / 2 + layer * format.thicknessM,
      });
      index += 1;
    }
  }
  return { placements, overflow: keys.slice(index) };
}
