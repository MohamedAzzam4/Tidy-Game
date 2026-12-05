import { test } from '@playwright/test';

/**
 * DIAGNOSTIC: what the 0.9 m reading rig actually sees. It reports a 16 px
 * vertical run on a tape 92 mm tall and 15.75 mm thick, and an unexplained
 * number in a measurement rig becomes a false finding later.
 */
test('what the reading camera sees', async ({ page }) => {
  await page.goto('/?probe=1');
  await page.waitForFunction(() => (window as unknown as { __probe?: { ready: boolean } }).__probe?.ready === true);
  const out = await page.evaluate(() =>
    (window as unknown as { __probe: { readingSurface: () => unknown } }).__probe.readingSurface(),
  );
  console.log(JSON.stringify(out, null, 2));
});
