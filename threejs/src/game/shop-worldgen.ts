import type { Board, BoardRow, BoardTape } from './worldgen';
import type { JobRow, ShopJob } from './shop-job';

/**
 * P02b — the shop's board, built from the job instead of from the layout.
 *
 * `worldgen.ts` builds the 512-tape room: rows of eight, tapes scattered over
 * the room's declared surfaces, stacks with support links. The shop needs the
 * same *shape* of board so the model can run on it, but its rows are as long as
 * their cabinets make them and its tapes are named by home key. This is the
 * extraction: one row per planned row at that row's own capacity, one tape per
 * home key carrying the row's group and the job's defect, and a key <-> id map
 * so the caller can talk in either language.
 *
 * Ids are assigned in job order and are stable for a seed, because the job is:
 * a reload that rebuilds both lands on the same ids.
 *
 * Tapes start loose on the declared intake surface, not in rows. Which surface
 * is the delivery's business (see `pickIntakeZone`), so the board takes it as a
 * parameter and every tape gets it.
 */
export interface ShopBoard {
  board: Board;
  /** home key -> tape id. */
  idOfKey: Map<string, number>;
  /** tape id -> home key. */
  keyOfId: string[];
}

export interface ShopBoardOptions {
  /** The surface every tape starts on. Defaults to `table-1`. */
  surface?: string;
  seed?: number;
}

export function shopBoard(job: ShopJob, options: ShopBoardOptions = {}): ShopBoard {
  const surface = options.surface ?? 'table-1';
  const rows: BoardRow[] = [];
  const tapes: BoardTape[] = [];
  const idOfKey = new Map<string, number>();
  const keyOfId: string[] = [];

  for (const row of job.rows) {
    const index = rows.length;
    rows.push({
      index,
      group: row.group,
      colorId: row.colorId,
      symbolId: row.symbolId,
      wall: 'right',
      bayId: `${row.cabinetId}-b${row.bayIndex}`,
      slots: new Array<number | null>(row.slotCount).fill(null),
    });
    for (const key of row.homeKeys) {
      const id = tapes.length;
      const defect = defectOf(job, row, key);
      tapes.push({
        id,
        group: row.group,
        colorId: row.colorId,
        symbolId: row.symbolId,
        defect,
        repaired: defect === null,
        state: 'loose',
        row: null,
        slot: null,
        surfaceId: surface,
        supportId: null,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
      });
      idOfKey.set(key, id);
      keyOfId.push(key);
    }
  }

  return {
    board: {
      seed: options.seed ?? job.seed,
      totalTapes: tapes.length,
      looseCount: tapes.length,
      defectCount: tapes.filter((tape) => tape.defect !== null).length,
      tapes,
      rows,
      stacks: [],
    },
    idOfKey,
    keyOfId,
  };
}

const defectOf = (job: ShopJob, row: JobRow, key: string) => {
  const cabinet = job.cabinets.find((candidate) => candidate.id === row.cabinetId);
  return cabinet?.defects.get(key) ?? null;
};

/** The model options a shop's board needs, from the job that built it. */
export function shopModelOptions(job: ShopJob) {
  const rowIndexOf = new Map<string, number>();
  job.rows.forEach((row, index) => rowIndexOf.set(row.rowKey, index));
  return {
    capacity: (index: number) => job.rows[index]?.slotCount ?? 0,
    rowsOfGroup: new Map(
      [...job.rowsByGroup.entries()].map(([group, keys]) => [
        group,
        keys.map((key) => rowIndexOf.get(key)).filter((index): index is number => index !== undefined),
      ]),
    ),
    cabinets: job.cabinets.map((cabinet, index) => ({
      index,
      wall: 'right' as const,
      rows: cabinet.rows.map((row) => rowIndexOf.get(row.rowKey)).filter((value): value is number => value !== undefined),
    })),
    jobRows: job.rows.map((_, index) => index),
    total: job.rows.reduce((sum, row) => sum + row.slotCount, 0),
  };
}
