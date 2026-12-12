import { test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/** Exposure tuning on 01_entry alone, before the six-frame capture. */
const OUT = path.join('test-results', 'shop-tune');
const SETTINGS = [
  { name: 'a', exposure: 0.45, sun: 1.2 },
  { name: 'b', exposure: 0.35, sun: 1.0 },
  { name: 'c', exposure: 0.3, sun: 0.8 },
];

test('tune the capture exposure on the entry camera', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== '1920x1080', 'one size only');
  fs.mkdirSync(OUT, { recursive: true });
  await page.setViewportSize({ width: 1920, height: 1080 });
  for (const setting of SETTINGS) {
    await page.goto(`/?shop=1&capture=1&exposure=${setting.exposure}&sun=${setting.sun}`);
    await page.waitForFunction(
      () => Boolean((window as unknown as { __SHOP__?: { ready(): boolean } }).__SHOP__?.ready()),
      undefined,
      { timeout: 120_000 },
    );
    await page.evaluate(() => (window as unknown as { __SHOP__: { setCamera(name: string): boolean } }).__SHOP__.setCamera('01_entry'));
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(OUT, `tune-${setting.name}-e${setting.exposure}-s${setting.sun}.png`) });
  }
});
