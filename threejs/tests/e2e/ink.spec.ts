import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * T-INK, T-PALETTE and the legibility numbers, measured from a rendered
 * frame at the approved cameras. Ink strength is 1.0 for the colour sample so
 * the drawn line reaches the ink value; production runs 0.74.
 */
test('T-INK / T-PALETTE / legibility on the probe frame', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/?probe=1');
  await page.waitForFunction(() => (window as unknown as { __probe?: { ready: boolean } }).__probe?.ready === true);

  const stats = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: any }).__probe;
    probe.setCamera('01_room');
    probe.setInkStrength(1);
    return probe.inkStats();
  });

  const legibility = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: any }).__probe;
    return {
      pile: probe.legibility('02_pile'),
      shelf: probe.legibility('04_shelf'),
      room: probe.legibility('01_room'),
      macro: probe.legibility('05_macro'),
    };
  });

  const dir = path.resolve('tests/visual/shots/t1.2');
  fs.mkdirSync(dir, { recursive: true });
  for (const camera of ['01_room', '02_pile', '04_shelf', '05_macro']) {
    await page.evaluate((name: string) => (window as unknown as { __probe: any }).__probe.setCamera(name), camera);
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(dir, `${camera}.png`) });
  }
  fs.writeFileSync(path.join(dir, 'measurements.json'), JSON.stringify({ stats, legibility, errors }, null, 2));
  console.log(JSON.stringify({ stats, legibility, errors }, null, 2));

  expect(stats.nearestInkDistance, 'a rendered pixel reaches the approved ink #2C1B15').toBeLessThanOrEqual(2);
  expect(stats.inkExactPixels, 'the line is drawn, not a stray pixel').toBeGreaterThan(100);
  expect(stats.distinctColors, 'frame carries palette separation').toBeGreaterThan(40);
  // The symbol lives on the cream row tag (`tape_manager.gd` `_add_row_tag`),
  // not on the spine, so a per-tape symbol size is not a meaningful budget.
  // What is gated here: a tape must read as a tape at interaction range
  // (0.9 m). The diagnostic-camera numbers are recorded, not gated: they are
  // shot framing, not reading distance. Tag-symbol legibility is measured
  // once the real room and tags land (T1.6/T1.8).
  for (const key of ['pile', 'shelf', 'room', 'macro'] as const) {
    expect(legibility[key].tapeAt900mmPx, `tape reads at 900 mm (${key})`).toBeGreaterThanOrEqual(55);
  }
  expect(legibility.macro.tapeLongPx, 'tape reads at the macro camera').toBeGreaterThan(30);
  expect(errors).toEqual([]);
});
