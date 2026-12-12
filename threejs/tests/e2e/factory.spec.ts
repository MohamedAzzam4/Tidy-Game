import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * T-FORMAT-FACTORY (Step 1): the five formats, measured on the real game page.
 *
 * The numbers come from `window.__FACTORY__`, which renders the real pools
 * through the real ink pass and reads pixels back out of the render target:
 *
 *  - the silhouette of each format from the spine, at one common px/m, so a
 *    smaller tape reads as a smaller shape instead of being normalised up to
 *    the same box;
 *  - the face statistics of each format lying flat, which is how the cluster
 *    that shares a footprint is told apart;
 *  - the atlas cells, for ink that is exactly #2C1B15 on cream.
 *
 * Screenshots land in `test-results/factory/` for the reviewer and for the user.
 */

const OUT = path.join('test-results', 'factory');

interface FactoryProbe {
  ready(): boolean;
  setView(view: 'sheet' | 'sheetb' | 'flat' | 'macro'): void;
  view(): string;
  drawCalls(): number;
  triangles(): number;
  formats(): { id: string; widthM: number; depthM: number; thicknessM: number; slotPitch: number }[];
  iou(): { a: string; b: string; iou: number }[];
  faceStats(): { format: string; nonShell: number; distinct: number; dark: number; pixels: number }[];
  atlasStats(): { format: string; cells: number; ink: number; cream: number; cellsWithInk: number }[];
}

const probe = async (page: import('@playwright/test').Page): Promise<FactoryProbe> =>
  page.evaluate(() => (window as unknown as { __FACTORY__: FactoryProbe }).__FACTORY__ as never);

test('T-FORMAT-FACTORY: five formats, measured from rendered pixels', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));

  fs.mkdirSync(OUT, { recursive: true });
  await page.goto('/?factory=1');
  await page.waitForFunction(
    () => Boolean((window as unknown as { __FACTORY__?: { ready(): boolean } }).__FACTORY__?.ready()),
    undefined,
    { timeout: 180_000 },
  );

  const handle = await probe(page);
  const formats = await page.evaluate(() => (window as unknown as { __FACTORY__: FactoryProbe }).__FACTORY__.formats());
  expect(formats.map((format) => format.id)).toEqual(['standard', 'double_wide', 'micro', 'transparent', 'slipcase']);

  // Every format is a multiplier on the base unit, and the thickness drives the
  // slot pitch: the pitch is always wider than the tape it holds.
  for (const format of formats) {
    expect(format.slotPitch).toBeGreaterThan(format.thicknessM);
    expect(format.widthM).toBeGreaterThan(0);
  }
  const byId = new Map(formats.map((format) => [format.id, format]));
  expect(byId.get('double_wide')!.thicknessM).toBeCloseTo(byId.get('standard')!.thicknessM * 2, 6);
  expect(byId.get('micro')!.widthM).toBeCloseTo(byId.get('standard')!.widthM * 0.55, 6);

  // The pools: five shells, five decals, five flashes, one hull, three defects.
  const drawCalls = await page.evaluate(() => (window as unknown as { __FACTORY__: FactoryProbe }).__FACTORY__.drawCalls());
  expect(drawCalls).toBe(19);
  const triangles = await page.evaluate(() => (window as unknown as { __FACTORY__: FactoryProbe }).__FACTORY__.triangles());
  // 160 tapes at a 320-triangle ceiling each is 51,200; the shipped set is far
  // under that, and the number is asserted so a future detail cannot creep in.
  expect(triangles).toBeLessThan(51_200);
  testInfo.annotations.push({ type: 'triangles', description: String(triangles) });

  // The atlas: 64 cells a format, every one carrying ink, on cream.
  const atlases = await page.evaluate(() => (window as unknown as { __FACTORY__: FactoryProbe }).__FACTORY__.atlasStats());
  for (const atlas of atlases) {
    expect(atlas.cells).toBe(64);
    expect(atlas.cellsWithInk).toBe(64);
    expect(atlas.ink).toBeGreaterThan(500);
    expect(atlas.cream).toBeGreaterThan(500);
  }

  // The silhouettes, at one common scale, seen from the spine.
  const pairs = await page.evaluate(() => (window as unknown as { __FACTORY__: FactoryProbe }).__FACTORY__.iou());
  const iouOf = (a: string, b: string): number => {
    const found = pairs.find((pair) => (pair.a === a && pair.b === b) || (pair.a === b && pair.b === a));
    if (!found) throw new Error(`no silhouette pair ${a}/${b}`);
    return found.iou;
  };
  for (const other of ['standard', 'double_wide', 'slipcase', 'transparent']) {
    expect(iouOf('micro', other), `micro vs ${other}`).toBeLessThanOrEqual(0.85);
  }
  for (const other of ['standard', 'micro', 'slipcase', 'transparent']) {
    expect(iouOf('double_wide', other), `double_wide vs ${other}`).toBeLessThanOrEqual(0.85);
  }
  // Documented, not accidental: the transparent cassette IS the standard tape's
  // footprint, so its silhouette is identical and it has to be told apart by
  // its face. This assertion is the record of that decision.
  expect(iouOf('standard', 'transparent')).toBeGreaterThan(0.95);
  testInfo.annotations.push({
    type: 'silhouette IoU',
    description: pairs.map((pair) => `${pair.a}/${pair.b}=${pair.iou.toFixed(3)}`).join(' '),
  });

  // The cluster that shares a footprint is told apart by what is on the face.
  const faces = await page.evaluate(() => (window as unknown as { __FACTORY__: FactoryProbe }).__FACTORY__.faceStats());
  for (const face of faces) {
    expect(face.pixels, `${face.format} sampled nothing`).toBeGreaterThan(200);
    expect(face.nonShell, `${face.format} is a flat shell`).toBeGreaterThan(0.3);
    expect(face.distinct, `${face.format} has no detail`).toBeGreaterThan(6);
  }
  const transparentFace = faces.find((face) => face.format === 'transparent');
  const standardFace = faces.find((face) => face.format === 'standard');
  expect(transparentFace).toBeTruthy();
  expect(standardFace).toBeTruthy();
  // The transparent tape is the one whose face is mostly NOT its shell colour,
  // because you see the reels and the table through it. That is the measurable
  // half of "the cluster is told apart by the face"; the reels themselves are
  // shown in the flat-view capture.
  expect(transparentFace!.nonShell).toBeGreaterThan(0.6);

  // The frames the user reviews.
  for (const view of ['sheet', 'sheetb', 'flat', 'macro'] as const) {
    await page.evaluate((name) => (window as unknown as { __FACTORY__: FactoryProbe }).__FACTORY__.setView(name), view);
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, `${testInfo.project.name}-${view}.png`) });
  }
  await page.evaluate(() => (window as unknown as { __FACTORY__: FactoryProbe }).__FACTORY__.setView('sheet'));

  expect(errors, `console errors: ${errors.join(' | ')}`).toEqual([]);
  void handle;
});
