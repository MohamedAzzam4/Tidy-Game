// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installNotebook } from '../../src/three/notebook-view';
import { notebookPages, type NotebookInput } from '../../src/game/notebook';
import { SKILLS } from '../../src/game/skills';
import { ACHIEVEMENTS } from '../../src/game/achievements';

/**
 * T5.2 — the notebook's overlay, in jsdom.
 *
 * The view decides nothing: the pages arrive already built, and what is proven
 * here is that they arrive on screen — every entry, its price, its effect, and a
 * buy button that asks the shell rather than doing anything itself.
 */

const input = (patch: Partial<NotebookInput> = {}): NotebookInput => ({
  record: {
    paidRows: Array.from({ length: 8 }, (_, row) => row),
    unlocked: {},
    achievements: [],
    notebook: { lastOpenedAt: 0 },
  },
  run: { filed: 0, correct: 0, rows: 0, groups: 0, blocks: 0, jobComplete: false, playSeconds: 0, rowsWithTab: 0 },
  totals: { tapes: 512, rows: 64, groups: 32, blocks: 16 },
  ...patch,
});

const mounted: HTMLElement[] = [];
afterEach(() => {
  for (const node of mounted) node.remove();
  mounted.length = 0;
});

const setup = (patch: Partial<NotebookInput> = {}) => {
  const container = document.createElement('div');
  document.body.append(container);
  mounted.push(container);
  const onBuy = vi.fn();
  const onClose = vi.fn();
  const view = installNotebook(container, { onBuy, onClose });
  const pages = notebookPages(input(patch));
  return { container, view, pages, onBuy, onClose };
};

describe('the notebook overlay', () => {
  it('starts closed and hidden', () => {
    const { view } = setup();
    expect(view.isOpen()).toBe(false);
    expect(view.page()).toBeNull();
  });

  it('opens on the page it was given, and shows the three tabs', () => {
    const { view, pages } = setup();
    view.open(pages, 'run');
    expect(view.isOpen()).toBe(true);
    expect(view.page()).toBe('run');
    const tabs = Array.from(document.querySelectorAll('[data-page]')).map((node) => node.getAttribute('data-page'));
    expect(tabs).toEqual(['unlocks', 'collected', 'run']);
  });

  it('shows every entry on the Unlocks page with its price and its effect', () => {
    const { view, pages } = setup();
    view.open(pages, 'unlocks');
    const rows = Array.from(document.querySelectorAll('[data-row]'));
    expect(rows).toHaveLength(SKILLS.length);
    for (const entry of SKILLS) {
      const row = document.querySelector(`[data-row="${entry.id}"]`)!;
      expect(row.textContent).toContain(entry.name);
      expect(row.textContent).toContain(entry.line);
    }
    // 8 spools: the second tray at 6 is buyable, the other two say how far short.
    expect(document.querySelector('[data-buy="far-tray"]')).toBeTruthy();
    expect(document.querySelector('[data-buy="cart"]')).toBeNull();
    expect(document.querySelector('[data-row="cart"]')!.textContent).toContain('8 more');
  });

  it('asks the shell to buy, and does not spend anything itself', () => {
    const { view, pages, onBuy } = setup();
    view.open(pages, 'unlocks');
    (document.querySelector('[data-buy="far-tray"]') as HTMLButtonElement).click();
    expect(onBuy).toHaveBeenCalledWith('far-tray');
  });

  it('re-renders after a purchase without reopening', () => {
    const { view, pages } = setup();
    view.open(pages, 'unlocks');
    view.show(notebookPages(input({
      record: {
        paidRows: Array.from({ length: 8 }, (_, row) => row),
        unlocked: { lamp: true },
        achievements: [],
        notebook: { lastOpenedAt: 0 },
      },
    })));
    const row = document.querySelector('[data-row="lamp"]')!;
    expect(row.getAttribute('data-state')).toBe('owned');
    expect(document.querySelector('[data-buy="lamp"]')).toBeNull();
    // An owned entry keeps its price and its effect on the page.
    expect(row.textContent).toContain('Owned');
    expect(row.textContent).toContain(SKILLS.find((entry) => entry.id === 'lamp')!.line);
  });

  it('lists the whole collection on the Collected page', () => {
    const { view, pages } = setup();
    view.open(pages, 'collected');
    expect(Array.from(document.querySelectorAll('[data-row]'))).toHaveLength(ACHIEVEMENTS.length);
    expect(document.querySelector('[data-state="unearned"]')).toBeTruthy();
  });

  it('closes on the close button and reports it', () => {
    const { view, pages, onClose } = setup();
    view.open(pages);
    (document.querySelector('.tidy-notebook-close') as HTMLButtonElement).click();
    expect(onClose).toHaveBeenCalled();
  });

  it('does not re-render while closed', () => {
    const { view, pages } = setup();
    view.show(pages);
    expect(view.isOpen()).toBe(false);
    expect(document.querySelectorAll('[data-row]')).toHaveLength(0);
  });

  it('knows whether an event happened inside it', () => {
    const { view, pages } = setup();
    view.open(pages);
    expect(view.contains(document.querySelector('.tidy-notebook-close'))).toBe(true);
    expect(view.contains(document.body)).toBe(false);
    expect(view.contains(null)).toBe(false);
  });
});
