import { skillEntry, SKILLS } from './skills';
import { shopLedger, type ShopLedger } from './shop-job';
import { earnedShopAchievements, type ShopFacts } from './shop-achievements';
import type { NotebookInput, NotebookPage, RunSummary } from './notebook';
import type { ShopMilestoneRecord, ShopRecord } from './shop-save';

/**
 * P03c — the live run, as rules over the record.
 *
 * Pure: no DOM, no Three.js, no storage, no timers. What this owns is what the
 * shop *changes* about the save - which rows have paid, which cabinets are open,
 * what has been bought and which achievements have landed - and what the
 * notebook reads back. What it does not own is when any of that is written; the
 * writer in `main.ts` decides that, from the autosave rules in `shop-save.ts`.
 *
 * The three rules that keep this from drifting:
 *
 *  - **A row pays once, ever.** Income is the set of distinct completed row keys
 *    in `lifetime.paidRowKeys`, so every caller can pay on every placement and
 *    none of them can pay twice, and a reload that replays a placement cannot
 *    re-pay a row (plan §5, T9.1).
 *  - **Spent is derived, never subtracted.** A purchase only sets a flag; the
 *    cost of what is owned is summed at read time, so a re-price cannot leave a
 *    balance that disagrees with the flags (D8).
 *  - **An unlock never closes.** `openCount` only ever goes up, and an earlier
 *    cabinet stays playable after a later one opens (plan §2.2).
 */

/** One row of the job, as the session reads it. `complete` is the model's own answer. */
export interface SessionRow {
  rowKey: string;
  cabinetId: string;
  group: number;
  complete: boolean;
}

/** The board the session is paying for: the job's rows, and how many tapes it holds. */
export interface SessionBoard {
  rows: readonly SessionRow[];
  tapes: number;
}

/** What the *This run* page reads, before the notebook's own totals are added. */
export interface SessionRun {
  filed: number;
  correct: number;
  rowsWithTab: number;
  playSeconds: number;
}

/** What the shop has done about the save, so the caller knows whether to write. */
export interface SessionChange<T> {
  record: T;
  /** True when the record actually changed, which is what marks the save dirty. */
  changed: boolean;
}

const ownedPrices = (record: ShopRecord): number[] =>
  record.lifetime.ownedSkills.map((id) => skillEntry(id)?.cost ?? 0);

/** The shop's own spool ledger: distinct paid rows against what is owned. */
export const ledgerOf = (record: ShopRecord, board: SessionBoard): ShopLedger =>
  shopLedger(record.lifetime.paidRowKeys, ownedPrices(record), board.rows.length);

/**
 * The milestone record, from the paid set and the job.
 *
 * Ids rather than counts, for the reason the legacy record stores ids: a count
 * cannot say which rows are done, and the notebook has to show the ones still to
 * go. A combo needs every row of its group in the job, including the rows behind
 * blinds, so a group is finished only when the whole job's share of it is.
 */
export function milestonesOf(paidRowKeys: readonly string[], board: SessionBoard): ShopMilestoneRecord {
  const paid = new Set(paidRowKeys);
  const rows = board.rows.filter((row) => paid.has(row.rowKey)).map((row) => row.rowKey);
  const groups = new Map<number, { total: number; paid: number }>();
  const cabinets = new Map<string, { total: number; paid: number }>();
  for (const row of board.rows) {
    const group = groups.get(row.group) ?? { total: 0, paid: 0 };
    group.total += 1;
    if (paid.has(row.rowKey)) group.paid += 1;
    groups.set(row.group, group);
    const cabinet = cabinets.get(row.cabinetId) ?? { total: 0, paid: 0 };
    cabinet.total += 1;
    if (paid.has(row.rowKey)) cabinet.paid += 1;
    cabinets.set(row.cabinetId, cabinet);
  }
  const finished = (entry: { total: number; paid: number } | undefined): boolean =>
    entry !== undefined && entry.total > 0 && entry.paid === entry.total;
  return {
    rows,
    combos: [...groups.entries()].filter(([, entry]) => finished(entry)).map(([group]) => group),
    cabinets: [...cabinets.entries()].filter(([, entry]) => finished(entry)).map(([id]) => id),
    job: board.rows.length > 0 && rows.length === board.rows.length,
  };
}

/**
 * Pay every completed row that has not paid yet.
 *
 * A misfiled row is not complete, so it pays nothing: the model's `rowState` is
 * the only thing asked, which is what keeps a misfile from earning a spool and
 * then earning another when it is corrected (D7).
 */
export function payCompletedRows(
  record: ShopRecord,
  board: SessionBoard,
): SessionChange<ShopRecord> & { paid: string[] } {
  const already = new Set(record.lifetime.paidRowKeys);
  const paid = board.rows.filter((row) => row.complete && !already.has(row.rowKey)).map((row) => row.rowKey);
  if (paid.length === 0) return { record, paid, changed: false };
  const paidRowKeys = [...record.lifetime.paidRowKeys, ...paid];
  return {
    paid,
    changed: true,
    record: {
      ...record,
      lifetime: { ...record.lifetime, paidRowKeys },
      run: { ...record.run, milestones: milestonesOf(paidRowKeys, board) },
    },
  };
}

/**
 * Note how many cabinets are open. Never closes one, and never opens more than
 * the job has: the delivery rules decide when a cabinet opens, and this only
 * records it so a reload knows where he was.
 */
export function noteOpenCabinets(record: ShopRecord, openCount: number): SessionChange<ShopRecord> & { opened: number } {
  const ceiling = record.run.cabinetOrder.length;
  const next = Math.max(record.run.openCount, Math.min(openCount, ceiling));
  if (next === record.run.openCount) return { record, opened: 0, changed: false };
  return {
    record: { ...record, run: { ...record.run, openCount: next } },
    opened: next - record.run.openCount,
    changed: true,
  };
}

export type ShopBuyOutcome = 'bought' | 'owned' | 'unknown' | 'short';

/**
 * Buy one thing from the notebook. The balance is the ledger's own, so the same
 * arithmetic that shows "3 spools to spend" decides the purchase, and buying
 * something owned is refused rather than charged twice.
 */
export function buySkill(
  record: ShopRecord,
  board: SessionBoard,
  id: string,
): SessionChange<ShopRecord> & { outcome: ShopBuyOutcome; missing: number } {
  const entry = SKILLS.find((candidate) => candidate.id === id);
  if (!entry) return { record, outcome: 'unknown', missing: 0, changed: false };
  if (record.lifetime.ownedSkills.includes(entry.id)) {
    return { record, outcome: 'owned', missing: 0, changed: false };
  }
  const ledger = ledgerOf(record, board);
  if (ledger.available < entry.cost) {
    return { record, outcome: 'short', missing: entry.cost - ledger.available, changed: false };
  }
  return {
    outcome: 'bought',
    missing: 0,
    changed: true,
    record: {
      ...record,
      lifetime: {
        ...record.lifetime,
        ownedSkills: [...record.lifetime.ownedSkills, entry.id],
        // A purchase is a fact about the lifetime record, so it is a flag: the
        // ledger reads owned prices, and the flags are what says what has been
        // seen rather than what has been bought.
        flags: { ...record.lifetime.flags, [`bought:${entry.id}`]: true },
      },
    },
  };
}

/**
 * Award the achievements the run's acts have earned. Earned is permanent: the
 * record keeps every one it has ever had, and a reload that re-evaluates the
 * same facts cannot earn a second copy.
 */
export function awardAchievements(
  record: ShopRecord,
  facts: ShopFacts,
  nowMs: number,
): SessionChange<ShopRecord> & { earned: string[] } {
  const have = new Set(record.lifetime.achievements.map((entry) => entry.id));
  const earned = earnedShopAchievements(facts).filter((id) => !have.has(id));
  if (earned.length === 0) return { record, earned, changed: false };
  const achievements = [
    ...record.lifetime.achievements,
    ...earned.map((id) => ({ id, atMs: nowMs })),
  ];
  return {
    earned,
    changed: true,
    record: { ...record, lifetime: { ...record.lifetime, achievements } },
  };
}

/**
 * The notebook, from the same record the room reads.
 *
 * The ledger is passed in rather than recomputed inside the notebook, so the
 * page and the purchase cannot disagree: there is one calculator (`shopLedger`)
 * and both sides ask it.
 */
export function sessionNotebook(
  record: ShopRecord,
  board: SessionBoard,
  run: SessionRun,
  totals: { rows: number; groups: number; blocks: number },
): NotebookInput {
  const ledger = ledgerOf(record, board);
  const summary: RunSummary = {
    filed: run.filed,
    correct: run.correct,
    rows: record.run.milestones.rows.length,
    groups: record.run.milestones.combos.length,
    blocks: record.run.milestones.cabinets.length,
    jobComplete: record.run.milestones.job,
    playSeconds: run.playSeconds,
    rowsWithTab: run.rowsWithTab,
  };
  return {
    record: {
      // The notebook's own ledger shape, kept for the legacy reader, with the
      // shop's key ledger supplied alongside as the authority on the balance.
      paidRows: record.lifetime.paidRowKeys.map((_, index) => index),
      unlocked: Object.fromEntries(record.lifetime.ownedSkills.map((id) => [id, true])),
      achievements: record.lifetime.achievements.map((entry) => ({
        id: entry.id,
        at: entry.atMs,
        correct: run.correct,
        playSeconds: run.playSeconds,
      })),
      notebook: { lastOpenedAt: record.lifetime.notebookReadAtMs },
    },
    run: summary,
    totals: { tapes: board.tapes, rows: totals.rows, groups: totals.groups, blocks: totals.blocks },
    ledger: { earned: ledger.rows, spent: ledger.spent, available: ledger.available },
  };
}

/** The page ids the notebook offers, for a view that has to route a click. */
export type { NotebookPage };
