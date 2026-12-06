import { test, expect } from '@playwright/test';

/**
 * T-SPINE / T-INPUT (T2.4) on the rendered page.
 *
 * The unit suite proves the matrix row by row. This proves the wiring: a real
 * Esc cancels a live drag and puts the tape back on its exact matrix, a real
 * TAB during a drag drops nothing (it is a lock request), and picking a shelved
 * tape is a spine-pull that reports the row and slot it came out of.
 */

type Vec3 = [number, number, number];
type Drag = {
  phase: 'idle' | 'dragging' | 'settling' | 'returning';
  tape: number | null;
  grabbed: 'shelf' | 'loose' | null;
  pose: number[] | null;
  position: Vec3 | null;
  sounds: string[];
};
type Probe = {
  ready: boolean;
  setCamera: (name: string) => void;
  hoverAt: (x: number, y: number) => number | null;
  beginDrag: (x: number, y: number) => boolean;
  updateDrag: (x: number, y: number) => void;
  cancelDrag: () => void;
  drag: () => Drag;
  tapeMatrix: (index: number) => number[];
  project: (x: number, y: number, z: number) => [number, number] | null;
  rows: () => Array<{ index: number; wall: string; x: number; y: number; z0: number }>;
  slotPoint: (row: number, slot: number) => Vec3 | null;
  input: () => { mode: string; pointerLocked: boolean; lockRefused: boolean; panelsOpen: number; held: number | null };
  unfiled: () => Array<{ row: number; slot: number }>;
};

const open = async (page: import('@playwright/test').Page) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?probe=1');
  await page.waitForFunction(() => (window as unknown as { __probe?: { ready: boolean } }).__probe?.ready === true);
};

/** A live drag on a shelved tape, found by projecting a slot, not by guessing. */
const grabShelved = async (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('04_shelf');
    for (const row of probe.rows()) {
      const point = probe.slotPoint(row.index, 4);
      if (!point) continue;
      const ndc = probe.project(...point);
      if (!ndc) continue;
      if (Math.abs(ndc[0]) > 0.8 || Math.abs(ndc[1]) > 0.8) continue;
      const id = probe.hoverAt(ndc[0], ndc[1]);
      if (id !== row.index * 8 + 4) continue;
      const base = probe.tapeMatrix(id);
      if (!probe.beginDrag(ndc[0], ndc[1])) continue;
      return { id, row: row.index, slot: 4, ndc, base, drag: probe.drag() };
    }
    return null;
  });

test('T-INPUT: Esc cancels a live drag and restores the exact matrix', async ({ page }) => {
  await open(page);
  const grabbed = await grabShelved(page);
  expect(grabbed, 'a shelved tape picks and a drag starts').not.toBeNull();
  expect(grabbed!.drag.phase).toBe('dragging');

  // Move it well away from where it came from, so a restore is visible.
  await page.evaluate((ndc) => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.updateDrag(ndc[0] + 0.1, ndc[1] - 0.08);
  }, grabbed!.ndc);
  const moved = await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.drag().position);
  expect(moved).not.toEqual(grabbed!.drag.position);

  await page.keyboard.press('Escape');

  const after = await page.evaluate(
    (id) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      return { drag: probe.drag(), matrix: probe.tapeMatrix(id), input: probe.input() };
    },
    grabbed!.id,
  );
  expect(after.drag.phase).toBe('idle');
  expect(after.matrix).toEqual(grabbed!.base);
  expect(after.input.held).toBeNull();
});

test('T-INPUT: TAB during a drag drops nothing', async ({ page }) => {
  await open(page);
  const grabbed = await grabShelved(page);
  expect(grabbed).not.toBeNull();

  await page.evaluate((ndc) => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.updateDrag(ndc[0] - 0.06, ndc[1] + 0.04);
  }, grabbed!.ndc);
  const before = await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.drag());

  await page.keyboard.press('Tab');

  const after = await page.evaluate(
    (id) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      return { drag: probe.drag(), matrix: probe.tapeMatrix(id), input: probe.input() };
    },
    grabbed!.id,
  );

  // Still in the air, on the same matrix, with no drop and no sound.
  expect(after.drag.phase).toBe('dragging');
  expect(after.drag.position).toEqual(before.position);
  expect(after.drag.sounds).toEqual(before.sounds);
  // TAB did not leave a keyboard focus change or a released drag behind it.
  expect(after.input.mode).toBe('drag');

  // And the drag is still cancellable afterwards.
  await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.cancelDrag());
  const restored = await page.evaluate((id) => (window as unknown as { __probe: Probe }).__probe.tapeMatrix(id), grabbed!.id);
  expect(restored).toEqual(grabbed!.base);
});

test('T-SPINE: picking a shelved tape unfiles it, and says which row it came from', async ({ page }) => {
  await open(page);
  const grabbed = await grabShelved(page);
  expect(grabbed).not.toBeNull();

  const report = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    return { drag: probe.drag(), unfiled: probe.unfiled() };
  });

  expect(report.drag.grabbed).toBe('shelf');
  expect(report.unfiled).toContainEqual({ row: grabbed!.row, slot: grabbed!.slot });
});
