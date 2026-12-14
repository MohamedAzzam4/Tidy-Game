import { test, expect } from '@playwright/test';
import { SHOP_MINI_SAVE_KEY as SHOP_MINI_KEY, shopMiniInitScript } from './fixtures/shop-mini';

/**
 * P03c — the shop-mini fixture on the real route.
 *
 * What this proves: the fixture is a legal shop (it is built by the same
 * `deriveCabinet` and `createShopJob` the game uses), the page takes it only
 * through the gated path, the room stocks it rather than the catalogue, and its
 * record lives under its own key so a fixture run cannot touch a real profile.
 */
const ready = () => {
  const shop = (window as unknown as { __SHOP_PLAY__?: { ready(): boolean } }).__SHOP_PLAY__;
  return shop !== undefined && shop.ready();
};

test('the fixture boots as a legal two-cabinet shop, on its own storage key', async ({ page }, info) => {
  test.skip(info.project.name !== '1280x800', 'one fixture check');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript({ content: shopMiniInitScript() });

  await page.goto('/?playShop=1&capture=1&fixture=shop-mini');
  await page.waitForFunction(ready, null, { timeout: 60000 });

  const shape = await page.evaluate(() => {
    const shop = (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__;
    const game = shop.game!;
    return {
      cabinets: game.delivery().issued.length,
      progress: game.progress(),
      milestones: game.milestones(),
      ledger: game.notebook!.ledger(),
      openCount: game.notebook!.openCount(),
      pending: game.pending().length,
      delivery: game.delivery(),
      pages: game.notebook!.pages().map((entry) => entry.note),
    };
  });

  // Two cabinets in the job, four rows, twenty tapes: the fixture's own shape,
  // not the 200-row job.
  expect(shape.cabinets).toBe(2);
  expect(shape.progress.total).toBe(20);
  expect(shape.ledger.ceiling).toBe(4);
  expect(shape.openCount).toBe(1);
  // One cabinet is open, so only its ten tapes are on the table.
  expect(shape.pending).toBe(10);
  expect(shape.delivery.openCount).toBe(1);
  expect(shape.pages[2]).toContain('4');

  // The fixture writes under its own key and leaves the real one alone.
  await page.evaluate(() => {
    const shop = (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__;
    shop.game!.notebook!.open();
    shop.game!.notebook!.close();
  });
  await page.waitForTimeout(700);
  const keys = await page.evaluate(
    (fixtureKey) => ({
      fixture: window.localStorage.getItem(fixtureKey) !== null,
      real: window.localStorage.getItem('tidy-tapes-3d-shop-v3') !== null,
    }),
    SHOP_MINI_KEY,
  );
  expect(keys.fixture).toBe(true);
  expect(keys.real).toBe(false);
  expect(errors).toEqual([]);
  console.log('SHOP MINI', shape);
});

test('the fixture is refused without the gate', async ({ page }, info) => {
  test.skip(info.project.name !== '1280x800', 'one fixture check');
  // The parameter alone is not enough: no init script, no fixture.
  await page.goto('/?playShop=1&capture=1&fixture=shop-mini');
  await page.waitForFunction(ready, null, { timeout: 60000 });
  const total = await page.evaluate(
    () => (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__.game!.progress().total,
  );
  expect(total).toBeGreaterThan(20);
});

test('the room comes back after a reload, seats and all', async ({ page }, info) => {
  test.skip(info.project.name !== '1280x800', 'one reload check');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript({ content: shopMiniInitScript() });
  await page.goto('/?playShop=1&capture=1&fixture=shop-mini');
  await page.waitForFunction(ready, null, { timeout: 60000 });
  await page.evaluate((key) => window.localStorage.removeItem(key), SHOP_MINI_KEY);

  await page.goto('/?playShop=1&capture=1&fixture=shop-mini');
  await page.waitForFunction(ready, null, { timeout: 60000 });

  // File three tapes into their own rows, by the model's own group answer.
  const filed = await page.evaluate(() => {
    const shop = (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__;
    const game = shop.game!;
    let placed = 0;
    for (const key of [...game.pending()].slice(0, 3)) {
      const group = game.groupOf!(key);
      if (group === null) continue;
      const row = group === 0 ? 'standard-2/0' : 'standard-2/1';
      // Which slots are taken comes from the seats, not from `where`: a slot key
      // is not a tape key, so asking `where` about it answers about nothing.
      const taken = new Set(game.seats!().map((seat) => seat.destinationKey));
      let target: string | null = null;
      for (let slot = 0; slot < 5; slot += 1) {
        if (!taken.has(`${row}/${slot}`)) { target = `${row}/${slot}`; break; }
      }
      if (target === null || !game.pick(key)) continue;
      if (game.place(key, target)) placed += 1;
      else game.release!();
    }
    return { placed, progress: game.progress(), seats: game.seats!().length };
  });
  expect(filed.placed).toBe(3);
  expect(filed.progress.filed).toBe(3);
  expect(filed.progress.correct).toBe(3);
  expect(filed.seats).toBe(3);

  // The writer's own file, then a reload.
  await page.waitForTimeout(900);
  await page.goto('/?playShop=1&capture=1&fixture=shop-mini');
  await page.waitForFunction(ready, null, { timeout: 60000 });
  const after = await page.evaluate(() => {
    const game = (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__.game!;
    return { progress: game.progress(), seats: game.seats!().length, pending: game.pending().length };
  });
  expect(after.progress.filed).toBe(3);
  expect(after.progress.correct).toBe(3);
  expect(after.seats).toBe(3);
  // Ten issued, three seated, seven still on the table.
  expect(after.pending).toBe(7);
  expect(errors).toEqual([]);
  console.log('SHOP MINI RELOAD', { filed, after });
});
