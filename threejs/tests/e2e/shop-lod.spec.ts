import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/** The layout the page is built from: the preview's stock is derived from it. */
const LAYOUT = JSON.parse(fs.readFileSync(path.join('src', 'three', 'shop-layout.json'), 'utf8')) as {
  cabinets: { id?: string; format: string }[];
};
/** The three formats the default preview stocks; every cabinet of them is active. */
const DEFAULT_FORMATS = ['standard', 'double_wide', 'transparent'];
const DEFAULT_STOCK = LAYOUT.cabinets.filter((cabinet) => DEFAULT_FORMATS.includes(cabinet.format)).length;
const ALL_STOCK = LAYOUT.cabinets.length;

test('the transparent cabinet submits only the current LOD', async ({ page }, info) => {
  test.skip(info.project.name !== '1280x800', 'one geometry check');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?shop=1&capture=1&rig=1&formats=transparent&camera=06_overview');
  const read = () => page.evaluate(() => {
    const shop = (window as unknown as { __SHOP__: import('../../src/shop-view').ShopHandle }).__SHOP__;
    return { ...shop.lod(), triangles: shop.triangles(), slots: shop.board().slots };
  });
  await expect.poll(async () => { const r = await read(); return r.far - r.slots; }, { timeout: 20000 }).toBe(0);
  const distant = await read();
  expect(distant.near).toBe(0);
  expect(distant.proxyTrianglesPerTape).toBe(62);
  expect(distant.detailedTrianglesPerTape).toBeGreaterThan(500);
  await page.keyboard.press('4');
  await expect.poll(async () => (await read()).near, { timeout: 20000 }).toBeGreaterThan(0);
  const close = await read();
  expect(close.near + close.far).toBe(close.slots);
  expect(close.triangles).toBeGreaterThan(distant.triangles);
  expect(errors).toEqual([]);
  console.log('SHOP LOD', { distant, close });
});

// P01b: the counts are the layout's own - the default preview stocks every
// cabinet of the three default formats, `formats=all` stocks the lot.
for (const [configuration, cabinetCount] of [['', DEFAULT_STOCK], ['&formats=all', ALL_STOCK]] as const) {
  test(`the ${cabinetCount}-cabinet build boots and submits the far proxies`, async ({ page }, info) => {
    test.skip(info.project.name !== '1280x800', 'one geometry check');
    await page.setViewportSize({ width: 480, height: 270 });
    await page.goto(`/?shop=1&capture=1&rig=1&camera=06_overview${configuration}`);
    await page.waitForFunction(() => (window as unknown as { __SHOP__?: { ready(): boolean } }).__SHOP__?.ready());
    const result = await page.evaluate(() => {
      const shop = (window as unknown as { __SHOP__: import('../../src/shop-view').ShopHandle }).__SHOP__;
      return { board: shop.board(), lod: shop.lod(), active: shop.cabinets().filter((c) => c.active) };
    });
    expect(result.active).toHaveLength(cabinetCount);
    expect(result.board.tapes).toBe(result.active.reduce((n, c) => n + c.slots, 0));
    expect(result.board.problems).toEqual([]);
    expect(result.lod).toMatchObject({ near: 0, far: result.active.filter(c => c.format === 'transparent').reduce((n,c) => n+c.slots,0) });
  });
}
