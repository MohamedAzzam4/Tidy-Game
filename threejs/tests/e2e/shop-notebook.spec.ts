import { test, expect } from '@playwright/test';

/**
 * P03c — the notebook, the ledger and the saved state, through the real route.
 *
 * The notebook has to read the model, not a second count: the pages carry the
 * job's own row count, the catalogue's own achievements, and a balance from the
 * shop's ledger. A purchase he cannot afford is refused, and the writer's file
 * resumes with the same numbers after a reload.
 */
const ready = () => {
  const shop = (window as unknown as { __SHOP_PLAY__?: { ready(): boolean } }).__SHOP_PLAY__;
  return shop !== undefined && shop.ready();
};

test('the notebook reads the model, refuses what he cannot afford, and resumes', async ({ page }, info) => {
  test.skip(info.project.name !== '1280x800', 'one notebook check');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/?playShop=1&capture=1');
  await page.waitForFunction(ready, null, { timeout: 60000 });

  const run = await page.evaluate(() => {
    const shop = (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__;
    const notebook = shop.game!.notebook!;
    shop.instrument!.standAt(0.8, 4.3);
    const far = notebook.atNotebook();
    const short = notebook.buy('lamp');
    shop.instrument!.standAt(1.5, 2.4);
    const near = notebook.atNotebook();
    const opened = notebook.open();
    const first = notebook.page();
    const pages = notebook.pages().map((entry) => ({ id: entry.id, note: entry.note, rows: entry.rows.length }));
    const isOpen = notebook.isOpen();
    notebook.close();
    return { far, near, short, opened, first, pages, isOpen, closed: notebook.isOpen(), ledger: notebook.ledger(), owned: notebook.owned() };
  });

  expect(run.far).toBe(false);
  expect(run.near).toBe(true);
  // Zero spools earned: the cheapest thing in the catalogue is refused, and
  // nothing is bought.
  expect(run.short).toBe('short');
  expect(run.owned).toEqual([]);
  expect(run.opened).toBe(true);
  expect(run.isOpen).toBe(true);
  expect(run.first).toBe('unlocks');
  expect(run.pages.map((entry) => entry.id)).toEqual(['unlocks', 'collected', 'run']);
  // The pages are the job's and the catalogue's own sizes, not fixed numbers.
  expect(run.pages[0].note).toContain('0 spools to spend');
  expect(run.pages[0].rows).toBe(3);
  expect(run.pages[2].note).toContain('rows to go');
  expect(run.ledger.rows).toBe(0);
  expect(run.ledger.available).toBe(0);
  expect(run.ledger.ceiling).toBeGreaterThan(0);
  expect(run.closed).toBe(false);

  // Opening the book is a change to the record, so the writer runs. Its file has
  // to be one the reader accepts, and the reload has to come back to it.
  await page.waitForTimeout(700);
  const saved = await page.evaluate(() => {
    const raw = window.localStorage.getItem('tidy-tapes-3d-shop-v3');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { revision: number; run: { openCount: number }; lifetime: { paidRowKeys: string[] } };
    return { revision: parsed.revision, openCount: parsed.run.openCount, paid: parsed.lifetime.paidRowKeys.length };
  });
  expect(saved).not.toBeNull();
  expect(saved!.revision).toBeGreaterThan(1);
  expect(saved!.openCount).toBe(1);

  await page.goto('/?playShop=1&capture=1');
  await page.waitForFunction(ready, null, { timeout: 60000 });
  const resumed = await page.evaluate(() => {
    const notebook = (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__.game!.notebook!;
    return { openCount: notebook.openCount(), ledger: notebook.ledger(), pages: notebook.pages().length };
  });
  expect(resumed.openCount).toBe(1);
  expect(resumed.ledger.rows).toBe(0);
  expect(resumed.pages).toBe(3);
  expect(errors).toEqual([]);
  console.log('SHOP NOTEBOOK', { run, saved, resumed });
});
