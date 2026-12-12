/**
 * Step 2, phase 2: the milestone ladder on a board of one row per group per
 * format.
 *
 * The user's definition, given on 2026-12-12: a **combo** is the same group
 * closed across every active cabinet, not "both rows of a group", because with
 * one row per group per format a group has exactly one row in each cabinet.
 *
 *   row      one group's eight tapes are seated in one cabinet      96 at three
 *   combo    that group is closed in every active cabinet            32 at three
 *   cabinet  all 32 rows of one cabinet are complete                  3 at three
 *   job      every active cabinet is complete                          1
 */

import { GROUPS_PER_FORMAT, type FormatId } from '../three/formats';

export type MilestoneKind = 'row' | 'combo' | 'cabinet' | 'job';

export interface MilestoneState {
  kind: MilestoneKind;
  /** Which row, group or cabinet completed, or null for the job. */
  format: FormatId | null;
  group: number | null;
}

export interface MilestoneTotals {
  rows: number;
  combos: number;
  cabinets: number;
  job: boolean;
}

/** `isComplete(format, group)` answers "is that row's eight tapes seated". */
export type RowComplete = (format: FormatId, group: number) => boolean;

/**
 * The totals the ladder should reach, for a set of active cabinets. A test
 * asserts the page reaches exactly these, so a change to the board cannot move
 * the goalposts quietly.
 */
export function milestoneTotals(active: readonly FormatId[], isComplete: RowComplete): MilestoneTotals {
  let rows = 0;
  let combos = 0;
  let cabinets = 0;

  for (const format of active) {
    let complete = 0;
    for (let group = 0; group < GROUPS_PER_FORMAT; group += 1) {
      if (isComplete(format, group)) complete += 1;
    }
    rows += complete;
    if (complete === GROUPS_PER_FORMAT) cabinets += 1;
  }

  for (let group = 0; group < GROUPS_PER_FORMAT; group += 1) {
    if (active.every((format) => isComplete(format, group))) combos += 1;
  }

  return {
    rows,
    combos,
    cabinets,
    job: active.length > 0 && cabinets === active.length,
  };
}

/**
 * What just completed, given the totals before and after a single seating. One
 * seating can complete several kinds at once (the last tape of the last row of
 * the last cabinet completes all four), and the HUD shows the highest.
 */
export function milestonesCrossed(before: MilestoneTotals, after: MilestoneTotals): MilestoneKind[] {
  const crossed: MilestoneKind[] = [];
  if (after.cabinets > before.cabinets) crossed.push('cabinet');
  if (after.combos > before.combos) crossed.push('combo');
  if (after.rows > before.rows) crossed.push('row');
  if (after.job && !before.job) crossed.push('job');
  return crossed;
}

/** The ladder's ceiling for a set: what a finished board reports. */
export function milestoneCeiling(active: readonly FormatId[]): { rows: number; combos: number; cabinets: number; job: boolean } {
  return {
    rows: GROUPS_PER_FORMAT * active.length,
    combos: GROUPS_PER_FORMAT,
    cabinets: active.length,
    job: active.length > 0,
  };
}
