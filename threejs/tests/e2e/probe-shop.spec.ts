import { test } from '@playwright/test';

test('read the shop board numbers', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== '1920x1080', 'one size only');
  await page.goto('/?shop=1&capture=1&exposure=0.3&sun=0.8&formats=standard');
  await page.waitForFunction(
    () => Boolean((window as unknown as { __SHOP__?: { ready(): boolean } }).__SHOP__?.ready()),
    undefined,
    { timeout: 120_000 },
  );
  const board = await page.evaluate(() =>
    (window as unknown as { __SHOP__: { board(): unknown } }).__SHOP__.board(),
  );
  console.log('BOARD ' + JSON.stringify(board));
});
