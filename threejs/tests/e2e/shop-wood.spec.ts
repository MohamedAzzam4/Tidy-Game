import { test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Two frames of 01_entry that differ only in the cabinet wood, for the user to
 * choose between: the current brick-toned wood, and a honey tone.
 */
const OUT = path.join('test-results', 'shop-wood');

test('the entry camera in two woods', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== '1280x800', 'one size only');
  fs.mkdirSync(OUT, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const wood of ['current', 'honey']) {
    const query = wood === 'honey' ? '&wood=honey' : '';
    await page.goto(`/?shop=1&capture=1&rig=1&formats=standard&camera=01_entry${query}`);
    await page.waitForFunction(
      () => Boolean((window as unknown as { __SHOP__?: { ready(): boolean } }).__SHOP__?.ready()),
      undefined,
      { timeout: 120_000 },
    );
    await page.evaluate(() => (window as unknown as { __SHOP__: { setCamera(n: string): boolean } }).__SHOP__.setCamera('01_entry'));
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(OUT, `01_entry-wood-${wood}.png`) });
  }
});
