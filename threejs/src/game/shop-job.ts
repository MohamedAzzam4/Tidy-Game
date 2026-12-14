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

// --- The delivery state ------------------------------------------------------
//
// P02b items 2 and 3: when the next batch comes out, and when the next cabinet
// opens. The state below is data - a count per cabinet and one open prefix - so
// it can be saved, reloaded and re-checked without replaying anything. The model
// owns the tapes; this decides only what the player is owed next.
//
// The predicate is deliberately strict, because the failure it prevents is
// silent: if a cabinet opened while a tape from the last one was still in his
// hand, the row would never complete and the run would stall with no message.

export interface DeliveryView {
  /** Issued tapes of this cabinet that are seated, matching or not. */
  seated(cabinetId: string): number;
  /** Issued tapes of this cabinet that are not seated anywhere yet. */
  outstanding(cabinetId: string): number;
  /** Every row of this cabinet is full of the right group. */
  rowsMatch(cabinetId: string): boolean;
  /** No arrival animation, insertion or physics settle is still running. */
  settled(): boolean;
}

export interface DeliveryState {
  /** How many cabinets are open. One at the start, never past the last. */
  openCount: number;
  /** Issued count per cabinet, by campaign index. */
  issued: number[];
  /**
   * A delivery the player is owed but has not received yet. It survives a
   * reload and is applied at most once: the token names the cabinet and the
   * issued count it was planned against, so a stale one can be recognised.
   */
  pending: { kind: 'refill' | 'advance'; cabinetIndex: number; expectedIssued: number } | null;
}

export type DeliveryProposal =
  | { kind: 'none' }
  | { kind: 'refill' | 'advance'; cabinetIndex: number; keys: readonly string[]; issued: number[]; openCount: number };

export const initialDeliveryState = (job: ShopJob): DeliveryState => ({
  openCount: Math.min(1, job.cabinets.length),
  issued: job.cabinets.map(() => 0),
  pending: null,
});

/** The cabinet the player is working on: the last one opened. */
export const currentCabinet = (state: DeliveryState): number => Math.max(0, state.openCount - 1);

/**
 * What the player is owed right now, if anything.
 *
 * A refill comes first and is allowed whenever the current cabinet still has
 * queued stock - a full but misfiled cabinet keeps its queue. The next cabinet
 * opens only when the current one has issued everything, every row in it
 * matches, every issued tape is seated and nothing is still settling.
 */
const proposal = (
  kind: 'refill' | 'advance',
  cabinetIndex: number,
  keys: readonly string[],
  state: DeliveryState,
): DeliveryProposal => {
  const issued = [...state.issued];
  issued[cabinetIndex] = state.issued[cabinetIndex] + keys.length;
  return { kind, cabinetIndex, keys, issued, openCount: state.openCount };
};

export function planDelivery(
  job: ShopJob,
  state: DeliveryState,
  view: DeliveryView,
  limit = DELIVERY_BATCH,
): DeliveryProposal {
  const cabinetIndex = currentCabinet(state);
  const cabinet = job.cabinets[cabinetIndex];
  if (!cabinet) return { kind: 'none' };

  // A pending delivery is re-checked against the world, not trusted: a token
  // planned against a different issued count is stale and is dropped.
  if (state.pending) {
    const token = state.pending;
    const stillOwed = token.cabinetIndex === cabinetIndex
      && state.issued[token.cabinetIndex] === token.expectedIssued;
    if (!stillOwed) return { kind: 'none' };
  }

  // Never issue into a hand that is still full of the last batch.
  if (view.outstanding(cabinet.id) > 0 || !view.settled()) return { kind: 'none' };

  if (state.issued[cabinetIndex] < cabinet.issueOrder.length) {
    const keys = nextDelivery(cabinet, state.issued[cabinetIndex], limit);
    return keys.length > 0 ? proposal('refill', cabinetIndex, keys, state) : { kind: 'none' };
  }

  const nextIndex = cabinetIndex + 1;
  const next = job.cabinets[nextIndex];
  if (!next) return { kind: 'none' };
  if (!view.rowsMatch(cabinet.id)) return { kind: 'none' };

  const keys = nextDelivery(next, 0, limit);
  const issued = [...state.issued];
  issued[nextIndex] = keys.length;
  return { kind: 'advance', cabinetIndex: nextIndex, keys, issued, openCount: Math.min(state.openCount + 1, job.cabinets.length) };
}

/** Commit a proposal. The caller then places the keys; the state is already right. */
export function commitDelivery(job: ShopJob, state: DeliveryState, proposalToApply: DeliveryProposal): DeliveryState {
  if (proposalToApply.kind === 'none') return state;
  return {
    openCount: Math.min(proposalToApply.openCount, job.cabinets.length),
    issued: [...proposalToApply.issued],
    pending: null,
  };
}

// --- The rules, over what is seated ----------------------------------------
//
// P02c: one calculator for the shop. A seat is a home key plus the group of the
// tape sitting in it; everything else - a row being complete, a combo needing
// every planned row of its label, a cabinet, the job - is a function of that
// map. The model will own the map (P03c); nothing here mutates anything.
//
// The three rules that are easy to get wrong, and are therefore written once:
//  - a seat is *correct* only when the seated tape's group matches the row's;
//    a misfile is filed, not correct, and never earns anything.
//  - a combo needs every row of the group in the job, including the ones behind
//    blinds, and an empty requirement earns nothing.
//  - a row is complete when every one of its slots is correct - its capacity,
//    which the cabinet's dimensions set, not a fixed eight.

export interface JobSeats {
  /** home key -> the group of the tape seated there. A missing key is empty. */
  get(homeKey: string): number | undefined;
}

export interface JobProgress {
  /** Tapes seated in the right row. The only number a display may show. */
  correct: number;
  /** Every slot the job has. */
  total: number;
  /** Tapes seated somewhere, right or wrong. */
  filed: number;
  misfiles: number;
}

export interface CabinetProgress extends JobProgress {
  cabinetId: string;
  /** Rows of this cabinet that are complete. */
  rowsComplete: number;
  rows: number;
}

export const rowComplete = (row: JobRow, seats: JobSeats): boolean =>
  row.slotCount > 0 && row.homeKeys.every((key) => seats.get(key) === row.group);

export const cabinetRowsComplete = (cabinet: JobCabinet, seats: JobSeats): number =>
  cabinet.rows.filter((row) => rowComplete(row, seats)).length;

/**
 * A combo needs every planned row of the group. A group with no rows in this
 * job is not a requirement at all, so it can never be "complete" by default.
 */
export const comboComplete = (job: ShopJob, group: number, seats: JobSeats): boolean => {
  const rowKeys = job.rowsByGroup.get(group);
  if (!rowKeys || rowKeys.length === 0) return false;
  return rowKeys.every((rowKey) => {
    const row = job.rows.find((candidate) => candidate.rowKey === rowKey);
    return row !== undefined && rowComplete(row, seats);
  });
};

export const cabinetComplete = (cabinet: JobCabinet, seats: JobSeats): boolean =>
  cabinet.rows.length > 0 && cabinet.rows.every((row) => rowComplete(row, seats));

export const jobComplete = (job: ShopJob, seats: JobSeats): boolean =>
  job.cabinets.length > 0 && job.cabinets.every((cabinet) => cabinetComplete(cabinet, seats));

export function jobProgress(job: ShopJob, seats: JobSeats): JobProgress {
  let correct = 0;
  let filed = 0;
  let total = 0;
  for (const row of job.rows) {
    for (const key of row.homeKeys) {
      total += 1;
      const group = seats.get(key);
      if (group === undefined) continue;
      filed += 1;
      if (group === row.group) correct += 1;
    }
  }
  return { correct, total, filed, misfiles: filed - correct };
}

export function cabinetProgress(job: ShopJob, cabinetId: string, seats: JobSeats): CabinetProgress | null {
  const cabinet = job.cabinets.find((candidate) => candidate.id === cabinetId);
  if (!cabinet) return null;
  let correct = 0;
  let filed = 0;
  let total = 0;
  for (const row of cabinet.rows) {
    for (const key of row.homeKeys) {
      total += 1;
      const group = seats.get(key);
      if (group === undefined) continue;
      filed += 1;
      if (group === row.group) correct += 1;
    }
  }
  return {
    cabinetId,
    correct,
    total,
    filed,
    misfiles: filed - correct,
    rowsComplete: cabinetRowsComplete(cabinet, seats),
    rows: cabinet.rows.length,
  };
}

// --- The milestone ladder, in evaluation order ------------------------------
//
// Row, then combo, then cabinet, then job. Each fires once for the life of the
// save, and a row's spool is spent by its first completion: a row that is
// emptied and filled again is a second row completed only in the sense that the
// player did the work twice, and the plan says one lifetime spool per row key.
// Nothing here awards anything by itself - it says what happened, in order, so
// the caller can play the sound and add the credit exactly once.

export interface MilestoneState {
  rows: Set<string>;
  combos: Set<number>;
  cabinets: Set<string>;
  job: boolean;
}

export const emptyMilestones = (): MilestoneState => ({
  rows: new Set<string>(),
  combos: new Set<number>(),
  cabinets: new Set<string>(),
  job: false,
});

export type Milestone =
  | { kind: 'row'; rowKey: string; group: number }
  | { kind: 'combo'; group: number }
  | { kind: 'cabinet'; cabinetId: string }
  | { kind: 'job' };

export function evaluateMilestones(
  job: ShopJob,
  seats: JobSeats,
  state: MilestoneState = emptyMilestones(),
): { events: Milestone[]; state: MilestoneState } {
  const events: Milestone[] = [];

  for (const row of job.rows) {
    if (state.rows.has(row.rowKey)) continue;
    if (!rowComplete(row, seats)) continue;
    state.rows.add(row.rowKey);
    events.push({ kind: 'row', rowKey: row.rowKey, group: row.group });
  }

  const groups = [...job.rowsByGroup.keys()].sort((a, b) => a - b);
  for (const group of groups) {
    if (state.combos.has(group)) continue;
    if (!comboComplete(job, group, seats)) continue;
    state.combos.add(group);
    events.push({ kind: 'combo', group });
  }

  for (const cabinet of job.cabinets) {
    if (state.cabinets.has(cabinet.id)) continue;
    if (!cabinetComplete(cabinet, seats)) continue;
    state.cabinets.add(cabinet.id);
    events.push({ kind: 'cabinet', cabinetId: cabinet.id });
  }

  if (!state.job && jobComplete(job, seats)) {
    state.job = true;
    events.push({ kind: 'job' });
  }

  return { events, state };
}

// --- One Trip's five-slot opportunity --------------------------------------
//
// The shop's rows are not eight slots long, so the fixed-shape achievement has
// to be given a shape the job actually has: the earliest cabinet in campaign
// order with a row of at least five slots and two safe intake cells to lay the
// load out on, ties broken by lowest local bay. Home slots 0-4 of that row are
// reserved in ascending order and prefixed to that cabinet's shuffled queue
// once, keeping the relative order of every other key - so the five tapes the
// badge needs arrive together, and every other delivery stays ordinary.
//
// A job with no such row yields nothing at all: the badge is unavailable and
// nothing about progression changes.

export interface FiveSlotReservation {
  cabinetId: string;
  rowKey: string;
  /** The five home keys, in ascending slot order. */
  keys: string[];
}

export const chooseFiveSlot = (job: ShopJob, safeIntakeCells = 2): FiveSlotReservation | null => {
  if (safeIntakeCells < 2) return null;
  for (const cabinet of job.cabinets) {
    const eligible = cabinet.rows
      .filter((row) => row.slotCount >= 5 && row.homeKeys.length >= 5)
      .sort((a, b) => a.bayIndex - b.bayIndex);
    const row = eligible[0];
    if (!row) continue;
    return { cabinetId: cabinet.id, rowKey: row.rowKey, keys: row.homeKeys.slice(0, 5).map(String) };
  }
  return null;
};

/** The job with the reservation prefixed to its cabinet's queue, once. */
export function withFiveSlotQueue(job: ShopJob, reservation: FiveSlotReservation | null): ShopJob {
  if (!reservation) return job;
  const reserved = new Set(reservation.keys);
  const cabinets = job.cabinets.map((cabinet) => {
    if (cabinet.id !== reservation.cabinetId) return cabinet;
    const rest = cabinet.issueOrder.filter((key) => !reserved.has(key));
    const present = reservation.keys.filter((key) => cabinet.issueOrder.includes(key));
    return { ...cabinet, issueOrder: [...present, ...rest] };
  });
  return { ...job, cabinets };
}

// --- The spools the shop pays, and what they buy ---------------------------
//
// One lifetime spool per *distinct* completed row key: the plan's rule, and the
// reason a row emptied and refilled cannot be farmed. The ceiling is the
// catalogue's own row count, not a fixed number, so a job with more cabinets
// has more to earn and a smaller one has less.
//
// Totals are read from the keys, never from a running counter: `rows` is the
// size of the paid set and `spent` is the sum of what has been bought, so a
// purchase can only ever be paid for once and a reload that replays a purchase
// cannot spend the same balance twice.

export interface ShopLedger {
  /** Distinct row keys that have paid, ever. */
  rows: number;
  /** The job's own row count: the most this shop can ever pay. */
  ceiling: number;
  /** Spools already spent on things owned. */
  spent: number;
  /** What is left to spend. Never negative. */
  available: number;
}

export function shopLedger(
  paidRowKeys: Iterable<string>,
  ownedPrices: Iterable<number>,
  ceiling: number,
): ShopLedger {
  const rows = new Set(paidRowKeys).size;
  let spent = 0;
  for (const price of ownedPrices) if (Number.isFinite(price) && price > 0) spent += price;
  return { rows, ceiling: Math.max(0, Math.floor(ceiling)), spent, available: Math.max(0, rows - spent) };
}

/**
 * Whether a purchase is allowed: not owned already, priced above zero, and
 * inside what is left. Buying something owned again is refused rather than
 * charged twice.
 */
export function canBuy(
  ledger: ShopLedger,
  item: { id: string; price: number },
  owned: ReadonlySet<string>,
): boolean {
  if (owned.has(item.id)) return false;
  if (!Number.isFinite(item.price) || item.price <= 0) return false;
  return item.price <= ledger.available;
}

// --- Which zone a delivery lands on ----------------------------------------
//
// P02b item 4, the ordering half. The plan's preference, exactly: table-1, then
// table-2, then any other eligible table in ordinal id order, then the floor
// zones in ordinal id order. A zone the layout does not have is skipped, not an
// error - a shop with one table still works.
//
// "Ordinal" is the number the id ends in, so `table-10` comes after `table-2`
// rather than before it, which a plain string sort would get wrong.

export interface IntakeZone {
  id: string;
  kind: 'table' | 'floor';
  /** The zone's size in metres: x across, z deep. */
  size: readonly [number, number];
}

const ordinalOf = (id: string): number => {
  const match = /(\d+)$/.exec(id);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
};

const byOrdinal = (a: IntakeZone, b: IntakeZone): number => {
  const difference = ordinalOf(a.id) - ordinalOf(b.id);
  return difference !== 0 ? difference : a.id.localeCompare(b.id);
};

/** Every eligible zone, most preferred first. */
export function orderIntakeZones(zones: readonly IntakeZone[]): IntakeZone[] {
  const tables = zones.filter((zone) => zone.kind === 'table');
  const floors = zones.filter((zone) => zone.kind === 'floor');
  const pinned = ['table-1', 'table-2']
    .map((id) => tables.find((zone) => zone.id === id))
    .filter((zone): zone is IntakeZone => zone !== undefined);
  const pinnedIds = new Set(pinned.map((zone) => zone.id));
  const rest = tables.filter((zone) => !pinnedIds.has(zone.id)).sort(byOrdinal);
  return [...pinned, ...rest, ...floors.sort(byOrdinal)];
}

/**
 * The first zone that will take the whole batch, with the packing it would use.
 * A batch no zone can hold whole goes to the most preferred zone anyway and its
 * overflow is returned - the shop does not silently drop tapes.
 */
export function pickIntakeZone(
  zones: readonly IntakeZone[],
  format: IntakeFormat,
  keys: readonly string[],
): { zone: IntakeZone; placements: IntakePlacement[]; overflow: readonly string[] } | null {
  const ordered = orderIntakeZones(zones);
  if (ordered.length === 0 || keys.length === 0) return null;
  let fallback: { zone: IntakeZone; placements: IntakePlacement[]; overflow: readonly string[] } | null = null;
  for (const zone of ordered) {
    const packed = packIntake(zone.size, format, keys);
    if (packed.overflow.length === 0) return { zone, ...packed };
    if (fallback === null) fallback = { zone, ...packed };
  }
  return fallback;
}
