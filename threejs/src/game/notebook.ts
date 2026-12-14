import { ACHIEVEMENTS } from './achievements';
import { SKILLS, skillStates, spoolsBalance, spoolsCharged, spoolsEarned, type SkillLedgerRecord } from './skills';
import type { SavedAchievement } from './save';

/**
 * T5.1 — the notebook's pages, as data and as rules. Pure: no DOM, no Three.js,
 * no storage, no timers. The prop, the reach and the overlay are T5.2; this
 * module decides only what a page says, so the pages can be tested without a
 * renderer and the view has nothing left to decide.
 *
 * The three pages are plan §6's: *Unlocks* (which is the order book now that
 * §5 has a catalogue), *Collected* (§7) and *This run* (D4: progress lives
 * here, not in the HUD). Page order is the order they are read in and is pinned
 * by the suite, because a page that moves is a page he has to hunt for.
 *
 * **The notebook is the only place a skill is bought and the only place an
 * unlock is read.** That is why the order book's rows carry their own
 * affordability rather than a count the view would have to work out: the rule
 * is `skills.ts`'s, and the page is a view of it.
 */

export type NotebookPageId = 'unlocks' | 'collected' | 'run';

export interface NotebookPageTitle {
  id: NotebookPageId;
  title: string;
}

export const NOTEBOOK_PAGES: readonly NotebookPageTitle[] = [
  { id: 'unlocks', title: 'Unlocks' },
  { id: 'collected', title: 'Collected' },
  { id: 'run', title: 'This run' },
];

/** What the run has done so far, as the *This run* page reads it. */
export interface RunSummary {
  /** Every seated tape, misfiles included (D7). */
  filed: number;
  /** Seated tapes whose group matches the row (D7). */
  correct: number;
  rows: number;
  groups: number;
  blocks: number;
  jobComplete: boolean;
  playSeconds: number;
  /**
   * Rows still holding a tape that needs the bench (T8.2). One number for what
   * is left, so he does not have to walk the room counting red tabs.
   */
  rowsWithTab: number;
}

export interface NotebookInput {
  /** The record half of the save: what survives "New game" (D6). */
  record: SkillLedgerRecord & {
    achievements: SavedAchievement[];
    notebook: { lastOpenedAt: number };
  };
  run: RunSummary;
  /**
   * The spool ledger, when the caller has its own. The shop counts distinct
   * completed row *keys*, which a fixed-size row index cannot express, so the
   * shop supplies the numbers its own calculator (`shopLedger`) produced and the
   * page prints those rather than a second, weaker count.
   */
  ledger?: { earned: number; spent: number; available: number };
  /** The board's size, so a page can say "of what". */
  totals: { tapes: number; rows: number; groups: number; blocks: number };
}

/**
 * `owned` and `short` are the two states a skill can be in that are about him;
 * `buyable` is the one the page offers. `earned` and `unearned` do the same job
 * for the collection.
 */
export type RowState = 'owned' | 'buyable' | 'short' | 'earned' | 'unearned';

export interface NotebookRow {
  id: string;
  name: string;
  line: string;
  state: RowState;
  /** Skills only: the price, and how far short he is when he cannot pay. */
  cost?: number;
  shortBy?: number;
  /** Collection only: when it was earned, and whether it is new since he last looked. */
  at?: number;
  isNew?: boolean;
}

export interface NotebookPage {
  id: NotebookPageId;
  title: string;
  /** A page's one line of context above its rows: the spool balance, the count. */
  note: string;
  rows: NotebookRow[];
}

/** A plain clock, for the page that says how long he has been at it. */
export const playTimeLabel = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  if (minutes === 0) return `${rest} second${rest === 1 ? '' : 's'}`;
  return `${minutes} minute${minutes === 1 ? '' : 's'} ${rest} second${rest === 1 ? '' : 's'}`;
};

const unlocksPage = (input: NotebookInput): NotebookPage => {
  const balance = input.ledger?.available ?? spoolsBalance(input.record);
  const states = skillStates(input.record);
  return {
    id: 'unlocks',
    title: 'Unlocks',
    note: `${balance} spool${balance === 1 ? '' : 's'} to spend, ${input.ledger?.earned ?? spoolsEarned(input.record)} earned, ${input.ledger?.spent ?? spoolsCharged(input.record)} spent`,
    rows: states.map((state) => ({
      id: state.entry.id,
      name: state.entry.name,
      line: state.entry.line,
      cost: state.entry.cost,
      state: state.unlocked ? 'owned' : state.affordable ? 'buyable' : 'short',
      ...(state.unlocked || state.affordable ? {} : { shortBy: state.entry.cost - balance }),
    })),
  };
};

/**
 * Every entry in catalogue order, earned or not. An unearned one keeps its name
 * and its line: the collection is the list of things he could tell someone about
 * (§7), and a page of blanks is not a goal. `isNew` is the entry earned since he
 * last opened the notebook, which is what the mark on the spine is for.
 */
const collectedPage = (input: NotebookInput): NotebookPage => {
  const earned = new Map(input.record.achievements.map((entry) => [entry.id, entry]));
  const lastOpened = input.record.notebook.lastOpenedAt;
  return {
    id: 'collected',
    title: 'Collected',
    note: `${earned.size} of ${ACHIEVEMENTS.length}`,
    rows: ACHIEVEMENTS.map((entry) => {
      const record = earned.get(entry.id);
      return {
        id: entry.id,
        name: entry.name,
        line: entry.line,
        state: record ? 'earned' : 'unearned',
        ...(record ? { at: record.at, isNew: record.at > lastOpened } : {}),
      };
    }),
  };
};

const runPage = (input: NotebookInput): NotebookPage => {
  const { run, totals } = input;
  const misfiles = Math.max(0, run.filed - run.correct);
  return {
    id: 'run',
    title: 'This run',
    note: run.jobComplete ? 'Every row is full.' : `${totals.rows - run.rows} rows to go`,
    rows: [
      { id: 'filed', name: 'Tapes filed', line: `${run.filed} of ${totals.tapes}`, state: 'earned' },
      { id: 'correct', name: 'In the right row', line: `${run.correct} of ${totals.tapes}`, state: 'earned' },
      { id: 'misfiles', name: 'Misfiled', line: misfiles === 0 ? 'none' : String(misfiles), state: 'earned' },
      { id: 'rows', name: 'Rows finished', line: `${run.rows} of ${totals.rows}`, state: 'earned' },
      { id: 'groups', name: 'Groups finished', line: `${run.groups} of ${totals.groups}`, state: 'earned' },
      { id: 'blocks', name: 'Cabinets finished', line: `${run.blocks} of ${totals.blocks}`, state: 'earned' },
      {
        id: 'tabs',
        name: 'Rows with a red tab',
        line: run.rowsWithTab === 0 ? 'none' : `${run.rowsWithTab} still to repair`,
        state: 'earned',
      },
      { id: 'time', name: 'Time at it', line: playTimeLabel(run.playSeconds), state: 'earned' },
    ],
  };
};

/** The three pages, in the order they are read. */
export const notebookPages = (input: NotebookInput): NotebookPage[] => [
  unlocksPage(input),
  collectedPage(input),
  runPage(input),
];

/** The page the notebook opens on: the first one that has something new, or Unlocks. */
export const openingPage = (pages: readonly NotebookPage[]): NotebookPageId => {
  const collected = pages.find((page) => page.id === 'collected');
  if (collected?.rows.some((row) => row.isNew === true)) return 'collected';
  return pages[0]?.id ?? 'unlocks';
};

/** Whether the spine shows a mark: anything earned since he last opened it. */
export const notebookHasNews = (record: NotebookInput['record']): boolean =>
  record.achievements.some((entry) => entry.at > record.notebook.lastOpenedAt);

/** The catalogue's own count, for a view that wants to check the page against it. */
export const collectionSize = (): number => ACHIEVEMENTS.length;

/** The order book's count. */
export const shopSize = (): number => SKILLS.length;
