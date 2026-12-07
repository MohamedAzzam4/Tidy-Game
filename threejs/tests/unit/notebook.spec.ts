import { describe, expect, it } from 'vitest';
import {
  NOTEBOOK_PAGES,
  collectionSize,
  notebookHasNews,
  notebookPages,
  openingPage,
  playTimeLabel,
  shopSize,
  type NotebookInput,
} from '../../src/game/notebook';
import { ACHIEVEMENTS } from '../../src/game/achievements';
import { SKILLS } from '../../src/game/skills';

/**
 * T5.1 — the notebook's pages.
 *
 * The three claims worth pinning: the pages are in the order they are read; the
 * Unlocks page is a real order book, so every entry carries its price and what
 * it does even once it is owned (that page is what he asked for at 1:13 AM,
 * delivered as a page instead of a HUD panel); and *This run* is the only place
 * progress is counted (D4).
 */

/** A record with `spools` worth of income: the first that many rows paid. */
const withIncome = (spools: number, unlocked: Record<string, boolean> = {}) => ({
  paidRows: Array.from({ length: spools }, (_, row) => row),
  unlocked,
  achievements: [],
  notebook: { lastOpenedAt: 0 },
});

const input = (patch: Partial<NotebookInput> = {}): NotebookInput => ({
  record: {
    paidRows: [],
    unlocked: {},
    achievements: [],
    notebook: { lastOpenedAt: 0 },
  },
  run: { filed: 0, correct: 0, rows: 0, groups: 0, blocks: 0, jobComplete: false, playSeconds: 0, rowsWithTab: 0 },
  totals: { tapes: 512, rows: 64, groups: 32, blocks: 16 },
  ...patch,
});

const pageOf = (pages: ReturnType<typeof notebookPages>, id: string) => {
  const page = pages.find((candidate) => candidate.id === id);
  if (!page) throw new Error(`no page ${id}`);
  return page;
};

describe('the notebook has three pages, in the order they are read', () => {
  it('lists Unlocks, Collected and This run', () => {
    expect(NOTEBOOK_PAGES.map((page) => page.id)).toEqual(['unlocks', 'collected', 'run']);
    expect(notebookPages(input()).map((page) => page.id)).toEqual(['unlocks', 'collected', 'run']);
  });

  it('opens on the collection when something new is in it, and on Unlocks otherwise', () => {
    const pages = notebookPages(input());
    expect(openingPage(pages)).toBe('unlocks');
    const withNews = notebookPages(
      input({
        record: {
          ...input().record,
          achievements: [{ id: 'clear-floor', at: 500, correct: 1, playSeconds: 1 }],
          notebook: { lastOpenedAt: 400 },
        },
      }),
    );
    expect(openingPage(withNews)).toBe('collected');
  });
});

describe('Unlocks is the order book', () => {
  it('lists every entry in catalogue order with its price and what it does', () => {
    const page = pageOf(notebookPages(input({ record: withIncome(8) })), 'unlocks');
    expect(page.rows.map((row) => row.id)).toEqual(SKILLS.map((entry) => entry.id));
    for (const row of page.rows) {
      expect(row.cost, row.id).toBeGreaterThan(0);
      expect(row.line.length, row.id).toBeGreaterThan(0);
    }
  });

  it('says what he can afford and how far short the rest are', () => {
    const page = pageOf(notebookPages(input({ record: withIncome(8) })), 'unlocks');
    expect(page.rows.map((row) => row.state)).toEqual(['buyable', 'short', 'short']);
    expect(page.rows[1].shortBy).toBe(8);
    expect(page.rows[2].shortBy).toBe(22);
    expect(page.note).toContain('8 spools to spend');
  });

  it('keeps the price and the effect on an entry he already owns', () => {
    // The condition on step 5: the page he asked for lists what he owns, what it
    // cost and what it does, so an owned row cannot lose either.
    const page = pageOf(
      notebookPages(
        input({ record: withIncome(40, { cart: true, lamp: true }) }),
      ),
      'unlocks',
    );
    const cart = page.rows.find((row) => row.id === 'cart')!;
    expect(cart.state).toBe('owned');
    expect(cart.cost).toBe(16);
    expect(cart.line).toMatch(/cart/i);
    expect(cart.shortBy).toBeUndefined();
    expect(page.rows.find((row) => row.id === 'far-tray')!.state).toBe('short');
  });

  it('counts the whole catalogue', () => {
    expect(shopSize()).toBe(SKILLS.length);
    expect(shopSize()).toBe(3);
  });
});

describe('Collected', () => {
  it('lists every entry the catalogue has, earned or not, in catalogue order', () => {
    const page = pageOf(notebookPages(input()), 'collected');
    expect(page.rows).toHaveLength(collectionSize());
    expect(page.rows.map((row) => row.id)).toEqual(ACHIEVEMENTS.map((entry) => entry.id));
    expect(page.rows.every((row) => row.state === 'unearned')).toBe(true);
    expect(page.note).toBe(`0 of ${ACHIEVEMENTS.length}`);
  });

  it('marks an entry earned since he last opened the notebook, and not one he has seen', () => {
    const page = pageOf(
      notebookPages(
        input({
          record: {
            ...input().record,
            achievements: [
              { id: 'clear-floor', at: 500, correct: 3, playSeconds: 60 },
              { id: 'by-hand', at: 100, correct: 3, playSeconds: 60 },
            ],
            notebook: { lastOpenedAt: 300 },
          },
        }),
      ),
      'collected',
    );
    const fresh = page.rows.find((row) => row.id === 'clear-floor')!;
    const seen = page.rows.find((row) => row.id === 'by-hand')!;
    expect(fresh.state).toBe('earned');
    expect(fresh.isNew).toBe(true);
    expect(fresh.at).toBe(500);
    expect(seen.state).toBe('earned');
    expect(seen.isNew).toBe(false);
    expect(page.note).toBe(`2 of ${ACHIEVEMENTS.length}`);
  });

  it('does not call an entry new at the exact moment he opened it', () => {
    const page = pageOf(
      notebookPages(
        input({
          record: {
            ...input().record,
            achievements: [{ id: 'clear-floor', at: 300, correct: 1, playSeconds: 1 }],
            notebook: { lastOpenedAt: 300 },
          },
        }),
      ),
      'collected',
    );
    expect(page.rows.find((row) => row.id === 'clear-floor')!.isNew).toBe(false);
  });

  it('knows whether the spine should carry a mark', () => {
    expect(notebookHasNews(input().record)).toBe(false);
    expect(
      notebookHasNews({
        ...input().record,
        achievements: [{ id: 'clear-floor', at: 10, correct: 1, playSeconds: 1 }],
        notebook: { lastOpenedAt: 5 },
      }),
    ).toBe(true);
  });
});

describe('This run is where progress lives (D4)', () => {
  it('counts what is done against the board', () => {
    const page = pageOf(
      notebookPages(
        input({
          run: { filed: 40, correct: 37, rows: 5, groups: 2, blocks: 1, jobComplete: false, playSeconds: 305, rowsWithTab: 3 },
        }),
      ),
      'run',
    );
    const row = (id: string) => page.rows.find((candidate) => candidate.id === id)!;
    expect(row('filed').line).toBe('40 of 512');
    expect(row('correct').line).toBe('37 of 512');
    expect(row('misfiles').line).toBe('3');
    expect(row('rows').line).toBe('5 of 64');
    expect(row('groups').line).toBe('2 of 32');
    expect(row('blocks').line).toBe('1 of 16');
    expect(row('time').line).toBe('5 minutes 5 seconds');
    // T8.2: one number for what still needs the bench.
    expect(row('tabs').line).toBe('3 still to repair');
    expect(page.note).toBe('59 rows to go');
  });

  it('says none rather than zero misfiles, and knows when the job is done', () => {
    const clean = pageOf(notebookPages(input({ run: { ...input().run, filed: 8, correct: 8 } })), 'run');
    expect(clean.rows.find((row) => row.id === 'misfiles')!.line).toBe('none');
    expect(clean.rows.find((row) => row.id === 'tabs')!.line).toBe('none');
    const done = pageOf(notebookPages(input({ run: { ...input().run, jobComplete: true } })), 'run');
    expect(done.note).toBe('Every row is full.');
  });

  it('reads a play time in whole words', () => {
    expect(playTimeLabel(0)).toBe('0 seconds');
    expect(playTimeLabel(1)).toBe('1 second');
    expect(playTimeLabel(59)).toBe('59 seconds');
    expect(playTimeLabel(60)).toBe('1 minute 0 seconds');
    expect(playTimeLabel(3661)).toBe('61 minutes 1 second');
    expect(playTimeLabel(-5)).toBe('0 seconds');
  });
});
