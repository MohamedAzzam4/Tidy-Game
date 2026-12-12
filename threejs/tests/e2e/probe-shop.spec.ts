import { test } from '@playwright/test';

test('read the shop board numbers', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== '1920x1080', 'one size only');
  await page.goto('/?shop=1&capture=1&rig=1&formats=standard');
  await page.waitForFunction(
    () => Boolean((window as unknown as { __SHOP__?: { ready(): boolean } }).__SHOP__?.ready()),
    undefined,
    { timeout: 120_000 },
  );
  const board = await page.evaluate(() =>
    (window as unknown as { __SHOP__: { board(): unknown } }).__SHOP__.board(),
  );
  console.log('BOARD ' + JSON.stringify(board));
  const stats = await page.evaluate(() =>
    (window as unknown as { __SHOP__: { stats(): unknown } }).__SHOP__.stats(),
  );
  console.log('STATS ' + JSON.stringify(stats));
  const perf = await page.evaluate(async () => {
    const handle = (window as unknown as {
      __SHOP__: { drawCalls(): number; triangles(): number };
    }).__SHOP__;
    const samples: number[] = [];
    let last = performance.now();
    for (let i = 0; i < 8; i += 1) {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      const now = performance.now();
      samples.push(now - last);
      last = now;
    }
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    return { drawCalls: handle.drawCalls(), triangles: handle.triangles(), meanFrameMs: Math.round(mean * 10) / 10 };
  });
  console.log('PERF ' + JSON.stringify(perf));
});
