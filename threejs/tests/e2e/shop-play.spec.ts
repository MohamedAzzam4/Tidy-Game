import { test, expect } from '@playwright/test';

/**
 * P03b — the frame instrumentation, through the real play route.
 *
 * Four things the plan asks to be proved rather than asserted in a comment: one
 * canvas, a moved instance whose *reported* box moves with it, a resize that
 * leaves both of those true, and ten cycles of navigation with stable counters.
 * The box is read from the pool's own instance matrix, so it cannot agree with a
 * separately recomputed layout box while disagreeing with the screen.
 */
const ready = () => {
  const shop = (window as unknown as { __SHOP_PLAY__?: { ready(): boolean } }).__SHOP_PLAY__;
  return shop !== undefined && shop.ready();
};

test('one canvas, a moved instance, a resize, and ten cycles', async ({ page }, info) => {
  test.skip(info.project.name !== '1280x800', 'one geometry check');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?playShop=1&capture=1');
  await page.waitForFunction(ready, null, { timeout: 60000 });

  const first = await page.evaluate(() => {
    const shop = (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__;
    return {
      canvases: shop.instrument!.canvases(),
      placed: shop.tapeIndex!.placed(),
    };
  });
  expect(first.canvases).toBe(1);
  expect(first.placed).toBeGreaterThan(0);

  const before = await page.evaluate(() =>
    (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__.instrument!.boxOf('standard/0/0'),
  );
  expect(before).not.toBeNull();
  const moved = await page.evaluate(() => {
    const shop = (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__;
    const ok = shop.instrument!.move('standard/0/0', 1.5, 1.25, 2.0);
    return { ok, box: shop.instrument!.boxOf('standard/0/0') };
  });
  expect(moved.ok).toBe(true);
  expect(moved.box).not.toBeNull();
  const centreBefore = before!.min.map((value, index) => (value + before!.max[index]) / 2);
  const centreAfter = moved.box!.min.map((value, index) => (value + moved.box!.max[index]) / 2);
  // The centre lands where the move asked, which is stronger than "it changed":
  // the box is the pool's own matrix, so a stale or separately computed box
  // would land somewhere else.
  const target = [1.5, 1.25, 2.0];
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(centreAfter[axis] - target[axis])).toBeLessThan(0.02);
  }
  expect(Math.hypot(
    centreAfter[0] - centreBefore[0],
    centreAfter[1] - centreBefore[1],
    centreAfter[2] - centreBefore[2],
  )).toBeGreaterThan(1);

  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(400);
  const resized = await page.evaluate(() => {
    const shop = (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__;
    return { canvases: shop.instrument!.canvases(), placed: shop.tapeIndex!.placed() };
  });
  expect(resized.canvases).toBe(1);
  expect(resized.placed).toBe(first.placed);

  const counts: number[] = [];
  for (let cycle = 0; cycle < 10; cycle += 1) {
    await page.goto('/?playShop=1&capture=1');
    await page.waitForFunction(ready, null, { timeout: 60000 });
    const sample = await page.evaluate(() => {
      const shop = (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__;
      return { canvases: shop.instrument!.canvases(), calls: shop.stats().calls, placed: shop.tapeIndex!.placed() };
    });
    expect(sample.canvases).toBe(1);
    expect(sample.placed).toBe(first.placed);
    counts.push(sample.calls);
  }
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  expect(max - min).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
  console.log('SHOP PLAY CYCLES', { counts, min, max, placed: first.placed });
});

/**
 * P03c — the bench, through the real play route.
 *
 * Repair is a reward, not a gate (plan §1.4): the tape has to be in his hand, he
 * has to be at the bench, and the rules refuse everything else. This proves the
 * route honours those refusals and that mending changes the model rather than
 * the filing count — a mend is not a point.
 */
test('the bench refuses a mend from across the room and takes it at the bench', async ({ page }, info) => {
  test.skip(info.project.name !== '1280x800', 'one bench check');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/?playShop=1&capture=1');
  await page.waitForFunction(ready, null, { timeout: 60000 });

  const run = await page.evaluate(() => {
    const shop = (window as unknown as { __SHOP_PLAY__: import('../../src/shop-view').ShopHandle }).__SHOP_PLAY__;
    const game = shop.game!;
    const instrument = shop.instrument!;
    const pending = [...game.pending()];
    const before = game.progress();

    // Far from the bench: find a tape that still needs the bench. Sound tapes
    // answer `needs-nothing`; the first damaged one answers `not-at-bench`, which
    // is the refusal this test is about.
    instrument.standAt(0.8, 4.3);
    const farBench = game.atBench!();
    // A fresh profile seeds its own defects, so a batch of 24 may hold none.
    // Deliver until one turns up, which is what a player would do.
    let farKey: string | null = null;
    for (let round = 0; round < 8 && farKey === null; round += 1) {
      if (round > 0) game.deliver!();
      for (const candidate of [...game.pending()]) {
        if (!game.pick(candidate)) continue;
        const result = game.repair!(candidate);
        game.release!();
        if (result.reason === 'not-at-bench') {
          farKey = candidate;
          break;
        }
      }
    }
    const inHand = farKey !== null && game.pick(farKey);
    const away = farKey === null ? { ok: true } : game.repair!(farKey);
    game.release!();

    // At the bench, mend that tape.
    instrument.standAt(1.1, -4.2);
    const nearBench = game.atBench!();
    let mended: string | null = null;
    let tried = 0;
    if (farKey !== null) {
      tried += 1;
      if (game.pick(farKey)) {
        const result = game.repair!(farKey);
        if (result.ok) mended = farKey;
      }
    }
    // A second mend is refused: the tape is repaired, which is not the same as sound.
    let twice: { ok: boolean; reason?: string } | null = null;
    if (mended !== null) {
      game.pick(mended);
      twice = game.repair!(mended);
      game.release!();
    }
    return { pendingCount: pending.length, farKey, inHand, farBench, away, nearBench, mended, tried, twice, before, after: game.progress() };
  });

  expect(run.pendingCount).toBeGreaterThan(0);
  expect(run.farKey).not.toBeNull();
  expect(run.inHand).toBe(true);
  expect(run.farBench).toBe(false);
  expect(run.away.ok).toBe(false);
  expect(run.away.reason).toBe('not-at-bench');
  expect(run.nearBench).toBe(true);
  expect(run.mended).not.toBeNull();
  expect(run.twice).toEqual({ ok: false, reason: 'needs-nothing' });
  // A mend is not a point: the filing counts are untouched.
  expect(run.after).toEqual(run.before);
  expect(errors).toEqual([]);
  console.log('SHOP BENCH', run);
});
