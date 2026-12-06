import { ROWS, SLOTS_PER_ROW } from '../three/layout';
import type { MilestoneKind } from '../three/hud';
import type { SavedAchievement, SavedActs } from './save';

/**
 * T4.4 — the achievement catalogue, as data and as rules. Pure: no DOM, no
 * Three.js, no storage, no timers. What this module does not own is *when* it is
 * asked: the shell decides that (R9), and the notebook that shows the result is
 * step 5.
 *
 * The rule for an entry, from the plan's §7: **he could tell someone about it.**
 * "I finished eight rows" is a counter with a sound; "I spotted a misfile and
 * pulled it back out" is a thing that happened. That is why four of the eleven
 * read the act log rather than the board: the board is what is true now, and an
 * act is something that was true once and cannot be taken back.
 */

/**
 * R9's five metres, as the distance between where he picked a tape up and where
 * he put it down. It is a named constant with its unit in the name because a
 * bare 5 next to a squared distance is how a carry test ends up measuring the
 * wrong thing.
 */
export const LONG_CARRY_M = 5;

/**
 * The whole input contract (plan §7). Every field is read by at least one entry,
 * and `achievements.spec.ts` proves it: a field nothing reads is a field that
 * should not be in the save.
 *
 * `acts.everMisfiled` is cumulative on purpose. It is what makes Clean Finish a
 * thing he did rather than a free rider on Full House: one misfile anywhere in
 * the run, even one he fixed, denies it. `progress.correct` and
 * `progress.misfiles` are deliberately *not* here — they are current numbers
 * that can fall, and no achievement is about a number that can fall.
 */
export interface AchievementInput {
  progress: { filed: number };
  milestones: { jobComplete: boolean };
  loose: { onFloor: number };
  tray: { damaged: number; capacity: number };
  acts: SavedActs;
}

/** A field of `AchievementInput` as a dotted path, e.g. `acts.wallExtremes.right.top`. */
export type InputPath = string;

export interface AchievementEntry {
  /** Stable id. It is what the save stores, so renaming it loses the entry. */
  id: string;
  name: string;
  /** One plain sentence about the act, for the collection and the banner. */
  line: string;
  /** Every input field the predicate reads (R7). Checked against a Proxy. */
  reads: readonly InputPath[];
  /**
   * The milestone kinds this entry can arrive with. The banner uses it to keep
   * its kind class when a filing both completes a row and earns the entry (R10).
   */
  kinds?: readonly MilestoneKind[];
  earned(input: AchievementInput): boolean;
}

/**
 * Where a row sits on the room's two walls, and whether it is that wall's
 * highest or lowest row. Derived from `ROWS` rather than declared, so a layout
 * change cannot leave the acts reading a row that moved.
 */
export interface RowPlacement {
  wall: 'right' | 'back';
  extreme: 'top' | 'bottom' | null;
}

const ROW_PLACEMENT: readonly RowPlacement[] = (() => {
  const byWall = new Map<string, number[]>();
  for (const row of ROWS) {
    const list = byWall.get(row.wall) ?? [];
    list.push(row.index);
    byWall.set(row.wall, list);
  }
  const highest = new Map<string, number>();
  const lowest = new Map<string, number>();
  for (const [wall, indexes] of byWall) {
    let top = indexes[0];
    let bottom = indexes[0];
    for (const index of indexes) {
      if (ROWS[index].y > ROWS[top].y) top = index;
      if (ROWS[index].y < ROWS[bottom].y) bottom = index;
    }
    highest.set(wall, top);
    lowest.set(wall, bottom);
  }
  return ROWS.map((row) => ({
    wall: row.wall,
    extreme: highest.get(row.wall) === row.index ? 'top' : lowest.get(row.wall) === row.index ? 'bottom' : null,
  }));
})();

export const placementOfRow = (row: number): RowPlacement | null => ROW_PLACEMENT[row] ?? null;

/** The four wall flags, read eagerly so the `reads` list can be checked (R7). */
const wallFlags = (acts: SavedActs) => {
  const { right, back } = acts.wallExtremes;
  const rightTop = right.top;
  const rightBottom = right.bottom;
  const backTop = back.top;
  const backBottom = back.bottom;
  return {
    rightTop,
    rightBottom,
    backTop,
    backBottom,
    rightHit: rightTop || rightBottom,
    backHit: backTop || backBottom,
  };
};

/**
 * The eleven. Order is catalogue order: the collection lists them this way, and
 * `achievements.spec.ts` pins it, because an order that drifts would move every
 * entry on the page he reads.
 */
export const ACHIEVEMENTS: readonly AchievementEntry[] = [
  {
    id: 'second-thoughts',
    name: 'Second Thoughts',
    line: 'noticed a tape in the wrong row and pulled it back out',
    reads: ['acts.misfileRecovered'],
    earned: (input) => input.acts.misfileRecovered >= 1,
  },
  {
    id: 'by-hand',
    name: 'By Hand',
    line: 'finished a row with all eight tapes carried in his hand',
    reads: ['acts.handFiledRows'],
    kinds: ['row'],
    earned: (input) => input.acts.handFiledRows.length > 0,
  },
  {
    id: 'one-trip',
    name: 'One Trip',
    line: 'filled a whole row from a single tray load',
    reads: ['acts.batchRows', 'tray.capacity'],
    kinds: ['row'],
    earned: (input) => {
      const rows = input.acts.batchRows;
      const capacity = input.tray.capacity;
      return rows.length > 0 && capacity >= SLOTS_PER_ROW;
    },
  },
  {
    id: 'one-stack',
    name: 'One Stack',
    line: 'filled a row from eight tapes that started in one stack',
    reads: ['acts.stackRows'],
    kinds: ['row'],
    earned: (input) => input.acts.stackRows.length > 0,
  },
  {
    id: 'clear-floor',
    name: 'Clear Floor',
    line: 'got every tape off the floor',
    reads: ['loose.onFloor', 'progress.filed'],
    earned: (input) => {
      const onFloor = input.loose.onFloor;
      const filed = input.progress.filed;
      return onFloor === 0 && filed >= 1;
    },
  },
  {
    id: 'two-walls',
    name: 'Two Walls',
    line: 'filed into a row on each of the room\'s two walls in one run',
    reads: [
      'acts.wallExtremes.right.top',
      'acts.wallExtremes.right.bottom',
      'acts.wallExtremes.back.top',
      'acts.wallExtremes.back.bottom',
    ],
    earned: (input) => {
      const flags = wallFlags(input.acts);
      return flags.rightHit && flags.backHit;
    },
  },
  {
    id: 'top-and-bottom',
    name: 'Top and Bottom',
    line: 'filed into a wall\'s highest row and its lowest row',
    reads: [
      'acts.wallExtremes.right.top',
      'acts.wallExtremes.right.bottom',
      'acts.wallExtremes.back.top',
      'acts.wallExtremes.back.bottom',
    ],
    earned: (input) => {
      const flags = wallFlags(input.acts);
      return (flags.rightTop && flags.rightBottom) || (flags.backTop && flags.backBottom);
    },
  },
  {
    id: 'long-way',
    name: 'The Long Way',
    line: 'carried a tape more than five metres by hand and filed it',
    reads: ['acts.longCarryFiled'],
    earned: (input) => input.acts.longCarryFiled >= 1,
  },
  {
    id: 'three-to-fix',
    name: 'Three to Fix',
    line: 'had three damaged tapes in the tray at once, on their way to the bench',
    reads: ['tray.damaged'],
    earned: (input) => input.tray.damaged >= 3,
  },
  {
    id: 'full-house',
    name: 'Full House',
    line: 'finished the whole board',
    reads: ['milestones.jobComplete'],
    kinds: ['job'],
    earned: (input) => input.milestones.jobComplete,
  },
  {
    id: 'clean-finish',
    name: 'Clean Finish',
    line: 'finished the whole board without ever filing a tape into a wrong row',
    reads: ['milestones.jobComplete', 'acts.everMisfiled'],
    kinds: ['job'],
    earned: (input) => {
      const job = input.milestones.jobComplete;
      const everMisfiled = input.acts.everMisfiled;
      return job && !everMisfiled;
    },
  },
];

export const ACHIEVEMENT_IDS: readonly string[] = ACHIEVEMENTS.map((entry) => entry.id);

export const isAchievementId = (id: string): boolean => ACHIEVEMENT_IDS.includes(id);

export const entryById = (id: string): AchievementEntry | null =>
  ACHIEVEMENTS.find((entry) => entry.id === id) ?? null;

/**
 * Which entries he has just earned and did not have. Set membership, so
 * re-earning is impossible by construction; catalogue order, so the collection
 * and the banner agree.
 */
export const evaluateAchievements = (
  input: AchievementInput,
  earned: ReadonlySet<string>,
): AchievementEntry[] => ACHIEVEMENTS.filter((entry) => !earned.has(entry.id) && entry.earned(input));

/** The moment an entry was earned, as the collection records it. */
export interface EarnedAt {
  /** Wall-clock ms, `Date.now()`. */
  at: number;
  /** Correct filings on the board at that moment. */
  correct: number;
  /** Seconds in the run at that moment. */
  playSeconds: number;
}

/** Append the entries he just earned to the record, in catalogue order. */
export const collectAchievements = (
  record: readonly SavedAchievement[],
  entries: readonly AchievementEntry[],
  when: EarnedAt,
): SavedAchievement[] => [
  ...record,
  ...entries.map((entry) => ({
    id: entry.id,
    at: when.at,
    correct: when.correct,
    playSeconds: when.playSeconds,
  })),
];

// --- The act log (R7's reducer) ----------------------------------------------
//
// The board is what is true now; the acts are what happened. A row he filled by
// hand and then broke is still a row he filled by hand, so the log only ever
// grows. Everything here is a pure function of the events the shell feeds it.

/** What the act log needs to know about the board it is watching. */
export interface BoardFacts {
  /**
   * The tape a stack started on, or null when this tape started alone. Captured
   * at boot: a filed tape's `supportId` is cleared (`model.ts:306`), so the
   * chains cannot be read afterwards, and the generator reproduces them from
   * the seed on every load.
   */
  stackRoot(tapeId: number): number | null;
}

export interface FileEvent {
  tapeId: number;
  row: number;
  slot: number;
  /** The row's label matched the tape. False is a misfile. */
  correct: boolean;
  /** The row holds all eight tapes after this filing. */
  rowComplete: boolean;
  /**
   * The tapes seated in the row, read from the model at the moment it completes.
   * It has to come with the event rather than from the board: a row is not a
   * fixed set of tapes. Its label fixes the *group*, and any eight of that
   * group's sixteen can fill it, so which eight he used is only knowable then.
   */
  rowTapes?: readonly number[];
  /** Whether he carried it in his hand or brought it in the tray. */
  from: 'hand' | 'tray';
  /** Which tray load it came from, when it came from the tray. */
  trayLoad: number | null;
  /** Metres between where he picked it up and where he put it down. */
  carryM: number;
}

export interface UnfileEvent {
  tapeId: number;
  /** It was seated in a row whose label did not match when he pulled it out. */
  wasMisfiled: boolean;
}

export interface ActLog {
  /** The log as the save stores it. A copy: the caller may keep it. */
  acts(): SavedActs;
  file(event: FileEvent): SavedActs;
  unfile(event: UnfileEvent): SavedActs;
}

const copyActs = (acts: SavedActs): SavedActs => ({
  everMisfiled: acts.everMisfiled,
  misfileRecovered: acts.misfileRecovered,
  handFiledRows: [...acts.handFiledRows],
  batchRows: [...acts.batchRows],
  stackRows: [...acts.stackRows],
  longCarryFiled: acts.longCarryFiled,
  wallExtremes: {
    right: { ...acts.wallExtremes.right },
    back: { ...acts.wallExtremes.back },
  },
});

const pushOnce = (list: number[], row: number): void => {
  if (!list.includes(row)) list.push(row);
};

/**
 * The act log. `initial` is the save's `run.acts`, so an act recorded before a
 * reload still counts; `facts` is the board as generated, so the stack and row
 * questions can be answered after tapes have moved.
 */
export const createActLog = (initial: SavedActs, facts: BoardFacts): ActLog => {
  const acts = copyActs(initial);
  /** Row → the tapes of it he filed with the tape in his hand. */
  const handByRow = new Map<number, Set<number>>();
  /** Row → the tray load each of its tapes came from. */
  const loadByRow = new Map<number, Map<number, number>>();

  const handSet = (row: number): Set<number> => {
    const existing = handByRow.get(row);
    if (existing) return existing;
    const created = new Set<number>();
    handByRow.set(row, created);
    return created;
  };

  const loadMap = (row: number): Map<number, number> => {
    const existing = loadByRow.get(row);
    if (existing) return existing;
    const created = new Map<number, number>();
    loadByRow.set(row, created);
    return created;
  };

  /** The row's eight tapes, when the event carried them. */
  const rowTapes = (seated: readonly number[] | undefined): readonly number[] =>
    seated && seated.length >= SLOTS_PER_ROW ? seated : [];

  const completeByHand = (row: number, seated: readonly number[] | undefined): boolean => {
    const tapes = rowTapes(seated);
    const filed = handByRow.get(row);
    if (!filed || tapes.length < SLOTS_PER_ROW) return false;
    return tapes.every((id) => filed.has(id));
  };

  const completeFromOneLoad = (row: number, seated: readonly number[] | undefined): boolean => {
    const tapes = rowTapes(seated);
    const loads = loadByRow.get(row);
    if (!loads || tapes.length < SLOTS_PER_ROW) return false;
    let load: number | null = null;
    for (const id of tapes) {
      const value = loads.get(id);
      if (value === undefined) return false;
      if (load === null) load = value;
      else if (load !== value) return false;
    }
    return load !== null;
  };

  const completeFromOneStack = (seated: readonly number[] | undefined): boolean => {
    const tapes = rowTapes(seated);
    if (tapes.length < SLOTS_PER_ROW) return false;
    let root: number | null = null;
    for (const id of tapes) {
      const value = facts.stackRoot(id);
      if (value === null) return false;
      if (root === null) root = value;
      else if (root !== value) return false;
    }
    return root !== null;
  };

  return {
    acts: () => copyActs(acts),
    file: (event) => {
      if (!event.correct) acts.everMisfiled = true;
      if (event.carryM > LONG_CARRY_M) acts.longCarryFiled += 1;
      const placement = placementOfRow(event.row);
      if (placement && placement.extreme !== null) {
        const wall = acts.wallExtremes[placement.wall];
        if (placement.extreme === 'top') wall.top = true;
        else wall.bottom = true;
      }
      if (event.from === 'hand') {
        handSet(event.row).add(event.tapeId);
      } else if (event.trayLoad !== null) {
        loadMap(event.row).set(event.tapeId, event.trayLoad);
      }
      if (event.rowComplete) {
        if (completeByHand(event.row, event.rowTapes)) pushOnce(acts.handFiledRows, event.row);
        if (completeFromOneLoad(event.row, event.rowTapes)) pushOnce(acts.batchRows, event.row);
        if (completeFromOneStack(event.rowTapes)) pushOnce(acts.stackRows, event.row);
      }
      return copyActs(acts);
    },
    unfile: (event) => {
      if (event.wasMisfiled) acts.misfileRecovered += 1;
      return copyActs(acts);
    },
  };
};
