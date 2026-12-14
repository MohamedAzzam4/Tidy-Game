import { TAPES_TOTAL, tapeNeedsRepair, type DefectType } from './constants';
import { ROWS, SLOTS_PER_ROW, type Wall } from '../three/layout';
import type { Board, BoardTape, TapeState } from './worldgen';

/**
 * T2.1 — the sorting model. Pure: no Three.js, no DOM, no timers.
 *
 * The rules that live here and nowhere else (spec FR-3, the user's answer of
 * 2026-12-06 06:15, and the Godot build's milestone edge):
 *
 *  - **A damaged tape files like any other.** Filing asks only that the slot is
 *    free and the tape is loose. A damaged tape seats, groups and counts; the
 *    one thing it does not do is earn its row's completion, so a row holding one
 *    stays incomplete until it is repaired (T3.1a, `spec.md:141`).
 *  - **A misfile is silent.** A tape whose group does not match the row seats
 *    normally, looks like any other tape, and is simply not counted.
 *  - **Progress counts correct filings only**, as `correct / 512`: seated in a
 *    row whose group matches, whether or not the tape is sound. Every consumer
 *    reads it from `progress()`; a view that re-derives it is a bug, not a view.
 *  - **Milestones are permanent.** Row, Combo, Cabinet and Job Complete each
 *    record once, ever. Removing a row's last tape un-completes the row and
 *    does not take the milestone back; refilling it does not grant a second.
 *    That is the spec's "never re-granted, including after remove + refile",
 *    and it is a deliberate change from the 2D build, which re-earned row
 *    milestones on a refill.
 */

export type MilestoneKind = 'row' | 'combo' | 'cabinet' | 'job';

export interface CabinetBlock {
  index: number;
  wall: Wall;
  /** Up to four row indices on one shelf level, in window order. */
  rows: number[];
}

/**
 * A cabinet block is up to four consecutive rows on ONE shelf level of one wall.
 *
 * Decision, the user's, 2026-12-06 ("Cut at level boundaries"): the first
 * version chunked each wall's rows in shelf order by four, which on the right
 * wall (seven windows per level) let a block cross into the next level and
 * put its members at opposite ends of the wall, so the block-complete ripple
 * pointed at nothing. Now rows are grouped by wall and level first, ordered by
 * window, and each level is cut into runs of four: a level with seven rows
 * gives a block of four and a block of three. The block size of four is a
 * ceiling, not a promise: the last run of a level can be shorter. That changes
 * the block count from the plan's 16; the count is derived and asserted in the
 * tests, not written down here.
 */
export const CABINET_BLOCKS: readonly CabinetBlock[] = (() => {
  const parseBay = (bayId: string): [number, number] => {
    const match = /-l(\d+)-w(\d+)$/.exec(bayId);
    if (!match) throw new Error(`bay id has no level/window: ${bayId}`);
    return [Number(match[1]), Number(match[2])];
  };
  const blocks: CabinetBlock[] = [];
  for (const wall of ['right', 'back'] as const) {
    const byLevel = new Map<number, { row: number; window: number }[]>();
    for (const row of ROWS.filter((entry) => entry.wall === wall)) {
      const [level, window] = parseBay(row.bayId);
      const list = byLevel.get(level) ?? [];
      list.push({ row: row.index, window });
      byLevel.set(level, list);
    }
    for (const level of [...byLevel.keys()].sort((a, b) => a - b)) {
      const rows = byLevel
        .get(level)!
        .sort((a, b) => a.window - b.window)
        .map((entry) => entry.row);
      for (let i = 0; i < rows.length; i += 4) {
        blocks.push({ index: blocks.length, wall, rows: rows.slice(i, i + 4) });
      }
    }
  }
  return blocks;
})();

/** Block index per row index, for the Cabinet check. */
const BLOCK_OF_ROW: readonly number[] = (() => {
  const map = new Array<number>(ROWS.length).fill(-1);
  for (const block of CABINET_BLOCKS) for (const row of block.rows) map[row] = block.index;
  return map;
})();

export interface TapeView {
  id: number;
  group: number;
  colorId: number;
  symbolId: number;
  defect: DefectType | null;
  repaired: boolean;
  state: TapeState;
  row: number | null;
  slot: number | null;
  /** Seated in a row whose label matches. False for loose tapes and misfiles. */
  correct: boolean;
}

export interface RowView {
  index: number;
  group: number;
  wall: Wall;
  bayId: string;
  filled: number;
  /** Filled with a tape whose group matches the row. */
  correct: number;
  misfiled: number;
  /** Full and every seated tape correct. A row can be complete and not tidy. */
  complete: boolean;
  /**
   * T8.1: complete *and* every tape in it sound. A row holding an unrepaired
   * tape still completes, so a defect costs him the walk to the bench and not
   * the row; it simply is not tidy until he repairs it.
   */
  tidy: boolean;
  /** Tapes in the row that still need the bench. */
  unsound: number;
}

export interface Progress {
  /** Correct filings. The only number a progress display may show. */
  correct: number;
  total: number;
  filed: number;
  misfiles: number;
}

export interface Milestones {
  rows: number;
  combos: number;
  cabinets: number;
  jobComplete: boolean;
}

/**
 * The milestone record as the save stores it: ids, not counts (R8). Counts are
 * derived from the lists, so a count can never disagree with the ids it
 * summarises.
 */
export interface MilestoneIds {
  rowIds: number[];
  groupIds: number[];
  blockIds: number[];
  jobComplete: boolean;
}

export type FileRefusal =
  | 'unknown-tape'
  | 'bad-row'
  | 'bad-slot'
  | 'occupied'
  | 'not-loose'
  /** The row will not take this tape's format at all (P02c: standard vs transparent). */
  | 'wrong-format';

export interface FileOutcome {
  ok: boolean;
  reason?: FileRefusal;
  /** True when it seated but the row's label does not match the tape. */
  misfile: boolean;
  /** Milestones this action recorded, in firing order. Never repeats one. */
  milestones: MilestoneKind[];
}

export interface UnfileOutcome {
  ok: boolean;
  reason?: 'unknown-tape' | 'not-shelved';
  /** Always empty: a milestone is never taken back. Here for symmetry. */
  milestones: MilestoneKind[];
}

export interface Model {
  tape(id: number): TapeView | null;
  rowState(index: number): RowView;
  progress(): Progress;
  milestones(): Milestones;
  /** The record as ids, for the save. Sorted, so the file is stable. */
  milestoneIds(): MilestoneIds;
  /**
   * Re-seat the milestone record a save carries (R8). A restore is not a grant:
   * it can only stop a milestone firing twice, which is what
   * `spec.md:330-332` asks for. Nothing here is ever removed.
   */
  restoreMilestones(record: MilestoneIds): void;
  isComplete(): boolean;
  file(tapeId: number, rowIndex: number, slot: number): FileOutcome;
  unfile(tapeId: number): UnfileOutcome;
  /**
   * Seat a tape back into the slot it came from, bypassing the filing rule.
   * A restore is not a filing: it does not test the defect rule, records no
   * milestone and cannot change a correct/misfiled verdict, because the tape is
   * going back exactly where it was. False only when the slot is held by
   * another tape or the tape or row is unknown.
   */
  restore(tapeId: number, rowIndex: number, slot: number): boolean;
  /** T3's repair loop calls this when a defect is fixed. */
  markRepaired(tapeId: number): boolean;
  /** Read-only view of the board the model is mutating. */
  board(): Board;
}

/**
 * The soundness question, asked once. `tapeNeedsRepair` in `constants` is the
 * definition; this is its negation, kept because the row-completion predicate
 * reads as a sentence this way and because `T3.1a`'s plan moves the name here
 * rather than deleting it (`plan-m3.md` §3.11).
 */
const tapeIsSound = (tape: BoardTape): boolean => !tapeNeedsRepair(tape);

const view = (tape: BoardTape, rows: Board['rows']): TapeView => {
  const row = tape.row === null ? null : rows[tape.row];
  const correct = row !== undefined && row !== null && tape.state === 'shelved' && row.group === tape.group;
  return {
    id: tape.id,
    group: tape.group,
    colorId: tape.colorId,
    symbolId: tape.symbolId,
    defect: tape.defect,
    repaired: tape.repaired,
    state: tape.state,
    row: tape.row,
    slot: tape.slot,
    correct,
  };
};


/**
 * P02c - what a model is allowed to differ in.
 *
 * The 512-tape room is one shape of board: every row eight slots, cabinets cut
 * from the module constants, a combo over the rows the board happens to hold.
 * The shop is another: rows of 24 or 50 slots, cabinets named by the job, and a
 * combo that has to wait for rows the player cannot even see yet. Rather than a
 * second set of rules, the same model takes the shape from its caller.
 *
 * Every field defaults to what the room already does, so `createModel(board)`
 * behaves exactly as before - the existing suite is the proof of that.
 */
export interface ModelOptions {
  /** Slot count of a row. Defaults to the row's own slots array length. */
  capacity?: (rowIndex: number) => number;
  /**
   * The rows a combo of this group requires. Defaults to every row of the group
   * the board holds. A group with an empty list never completes a combo.
   */
  rowsOfGroup?: ReadonlyMap<number, readonly number[]>;
  /** Cabinets, for the Cabinet milestone. Defaults to the room's blocks. */
  cabinets?: readonly CabinetBlock[];
  /** The rows the job milestone requires. Defaults to every row on the board. */
  jobRows?: readonly number[];
  /** Capacity a progress display counts against. Defaults to `TAPES_TOTAL`. */
  total?: number;
  /**
   * Whether this row will take this tape at all. A shop's rows hold one format,
   * so a transparent tape does not go into a standard row - it is refused, not
   * misfiled. The room has one format, so the default accepts everything and
   * only the group decides a misfile.
   */
  accepts?: (rowIndex: number, tape: BoardTape) => boolean;
}

export function createModel(board: Board, options: ModelOptions = {}): Model {
  const byId = new Map<number, BoardTape>(board.tapes.map((tape) => [tape.id, tape]));
  const capacityOf = (index: number): number => options.capacity?.(index) ?? board.rows[index]?.slots.length ?? SLOTS_PER_ROW;
  const cabinets = options.cabinets ?? CABINET_BLOCKS;
  const cabinetOfRow = (() => {
    if (!options.cabinets) return BLOCK_OF_ROW;
    const map = new Array<number>(board.rows.length).fill(-1);
    for (const block of cabinets) for (const row of block.rows) if (row < map.length) map[row] = block.index;
    return map;
  })();
  const jobRows = options.jobRows ?? board.rows.map((row) => row.index);
  const total = options.total ?? TAPES_TOTAL;
  const rowMilestones = new Set<number>();
  const comboMilestones = new Set<number>();
  const cabinetMilestones = new Set<number>();
  let jobComplete = false;

  const rowState = (index: number): RowView => {
    const row = board.rows[index];
    if (!row) throw new Error(`no row ${index}`);
    let filled = 0;
    let correct = 0;
    let unsound = 0;
    for (const id of row.slots) {
      if (id === null) continue;
      filled += 1;
      const tape = byId.get(id);
      if (tape && tape.group === row.group) correct += 1;
      if (tape && !tapeIsSound(tape)) unsound += 1;
    }
    return {
      index,
      group: row.group,
      wall: row.wall,
      bayId: row.bayId,
      filled,
      correct,
      misfiled: filled - correct,
      complete: filled === capacityOf(index) && correct === capacityOf(index),
      tidy: filled === capacityOf(index) && correct === capacityOf(index) && unsound === 0,
      unsound,
    };
  };

  const rowComplete = (index: number): boolean => rowState(index).complete;

  const comboComplete = (group: number): boolean => {
    const required = options.rowsOfGroup?.get(group);
    if (required !== undefined) {
      return required.length > 0 && required.every((index) => board.rows[index] !== undefined && rowComplete(index));
    }
    const rows = board.rows.filter((row) => row.group === group);
    return rows.length > 0 && rows.every((row) => rowState(row.index).complete);
  };

  const cabinetComplete = (blockIndex: number): boolean => {
    const block = cabinets[blockIndex];
    return block !== undefined && block.rows.every((row) => rowComplete(row));
  };

  /** Records any milestone the board now satisfies and that is not on record. */
  const recordMilestones = (touchedRow: number): MilestoneKind[] => {
    const fired: MilestoneKind[] = [];
    const row = board.rows[touchedRow];
    if (!row) return fired;
    if (rowComplete(row.index) && !rowMilestones.has(row.index)) {
      rowMilestones.add(row.index);
      fired.push('row');
    }
    if (comboComplete(row.group) && !comboMilestones.has(row.group)) {
      comboMilestones.add(row.group);
      fired.push('combo');
    }
    const block = cabinetOfRow[row.index] ?? -1;
    if (block >= 0 && cabinetComplete(block) && !cabinetMilestones.has(block)) {
      cabinetMilestones.add(block);
      fired.push('cabinet');
    }
    if (!jobComplete && isComplete()) {
      jobComplete = true;
      fired.push('job');
    }
    return fired;
  };

  const progress = (): Progress => {
    let correct = 0;
    let filed = 0;
    let misfiles = 0;
    for (const row of board.rows) {
      for (const id of row.slots) {
        if (id === null) continue;
        filed += 1;
        const tape = byId.get(id);
        if (tape && tape.group === row.group) correct += 1;
        else misfiles += 1;
      }
    }
    return { correct, total, filed, misfiles };
  };

  /**
   * The job ends when every row completes, not when the counts add up: a row
   * holding a damaged tape never completes (rowState above), so a full board
   * with one damaged tape seated is not a finished job. `rowComplete` already
   * implies 512 filed and no misfiles.
   */
  const isComplete = (): boolean =>
    jobRows.length > 0 && jobRows.every((index) => board.rows[index] !== undefined && rowComplete(index));

  const file = (tapeId: number, rowIndex: number, slot: number): FileOutcome => {
    const tape = byId.get(tapeId);
    const row = board.rows[rowIndex];
    if (!tape) return { ok: false, reason: 'unknown-tape', misfile: false, milestones: [] };
    if (!row) return { ok: false, reason: 'bad-row', misfile: false, milestones: [] };
    if (!Number.isInteger(slot) || slot < 0 || slot >= capacityOf(rowIndex)) {
      return { ok: false, reason: 'bad-slot', misfile: false, milestones: [] };
    }
    if (row.slots[slot] !== null) return { ok: false, reason: 'occupied', misfile: false, milestones: [] };
    if (options.accepts && !options.accepts(rowIndex, tape)) {
      return { ok: false, reason: 'wrong-format', misfile: false, milestones: [] };
    }
    if (tape.state !== 'loose') return { ok: false, reason: 'not-loose', misfile: false, milestones: [] };
    row.slots[slot] = tape.id;
    tape.state = 'shelved';
    tape.row = rowIndex;
    tape.slot = slot;
    // A seated tape has no support chain any more: it rests in a slot.
    tape.supportId = null;

    const misfile = tape.group !== row.group;
    return { ok: true, misfile, milestones: recordMilestones(rowIndex) };
  };

  const restore = (tapeId: number, rowIndex: number, slot: number): boolean => {
    const tape = byId.get(tapeId);
    const row = board.rows[rowIndex];
    if (!tape || !row) return false;
    if (!Number.isInteger(slot) || slot < 0 || slot >= capacityOf(rowIndex)) return false;
    const occupant = row.slots[slot];
    if (occupant !== null && occupant !== tapeId) return false;
    row.slots[slot] = tapeId;
    tape.state = 'shelved';
    tape.row = rowIndex;
    tape.slot = slot;
    tape.supportId = null;
    return true;
  };

  const unfile = (tapeId: number): UnfileOutcome => {
    const tape = byId.get(tapeId);
    if (!tape) return { ok: false, reason: 'unknown-tape', milestones: [] };
    if (tape.state !== 'shelved' || tape.row === null || tape.slot === null) {
      return { ok: false, reason: 'not-shelved', milestones: [] };
    }
    const row = board.rows[tape.row];
    if (row) row.slots[tape.slot] = null;
    tape.state = 'loose';
    tape.row = null;
    tape.slot = null;
    return { ok: true, milestones: [] };
  };

  const markRepaired = (tapeId: number): boolean => {
    const tape = byId.get(tapeId);
    if (!tape || tape.defect === null || tape.repaired) return false;
    tape.repaired = true;
    return true;
  };

  const milestoneIds = (): MilestoneIds => ({
    rowIds: [...rowMilestones].sort((a, b) => a - b),
    groupIds: [...comboMilestones].sort((a, b) => a - b),
    blockIds: [...cabinetMilestones].sort((a, b) => a - b),
    jobComplete,
  });

  const restoreMilestones = (record: MilestoneIds): void => {
    for (const id of record.rowIds) rowMilestones.add(id);
    for (const id of record.groupIds) comboMilestones.add(id);
    for (const id of record.blockIds) cabinetMilestones.add(id);
    if (record.jobComplete) jobComplete = true;
  };

  return {
    tape: (id) => {
      const tape = byId.get(id);
      return tape ? view(tape, board.rows) : null;
    },
    rowState,
    progress,
    milestones: () => ({
      rows: rowMilestones.size,
      combos: comboMilestones.size,
      cabinets: cabinetMilestones.size,
      jobComplete,
    }),
    milestoneIds,
    restoreMilestones,
    isComplete,
    file,
    unfile,
    restore,
    markRepaired,
    board: () => board,
  };
}
