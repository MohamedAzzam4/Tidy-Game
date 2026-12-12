import { test } from '@playwright/test';

test('timing: how long the shop page takes to boot', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== '1280x800', 'one size only');
  const t0 = Date.now();
  page.on('pageerror', (error) => console.log(`PAGEERROR ${Date.now() - t0}ms ${String(error).slice(0, 300)}`));
  page.on('console', (message) => {
    if (message.type() === 'error') console.log(`CONSOLE ${Date.now() - t0}ms ${message.text().slice(0, 300)}`);
  });
  await page.goto('/?shop=1&capture=1&bare=1');
  console.log(`GOTO ${Date.now() - t0}ms`);
  try {
    await page.waitForFunction(() => Boolean((window as unknown as { __booted?: boolean }).__booted), undefined, { timeout: 50_000 });
    console.log(`BOOTED ${Date.now() - t0}ms`);
  } catch (error) {
    console.log(`BOOT-TIMEOUT ${Date.now() - t0}ms ${String(error).slice(0, 200)}`);
  }
  const has = await page.evaluate(() => Boolean((window as unknown as { __SHOP__?: unknown }).__SHOP__));
  console.log(`HANDLE ${Date.now() - t0}ms ${has}`);
});
