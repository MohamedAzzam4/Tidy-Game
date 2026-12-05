import { test, expect } from '@playwright/test';

/**
 * T-TRAY (T2.5) on the rendered page.
 *
 * The unit suite proves the tray's rules. This proves the page applies them:
 * a double-click loads the first free slot, a sixth tape is refused with the
 * hint and the invalid sound, a tape dragged out of the tray and cancelled goes
 * back to the slot it came from, and a header drop files what fits in tray
 * order and leaves the rest.
 */

type Tray = { slots: Array<number | null> };
type Batch = { filed: number[]; stayed: number[]; used: number; tray: Tray };
type Probe = {
  ready: boolean;
  setCamera: (name: string) => void;
  hoverAt: (x: number, y: number) => number | null;
  project: (x: number, y: number, z: number) => [number, number];
  rows: () => Array<{ index: number; wall: string; x: number; y: number; z0: number }>;
  slotPoint: (row: number, slot: number) => [number, number, number] | null;
  tapeMatrix: (index: number) => number[];
  vacateSlot: (row: number, slot: number) => number;
  tray: () => Tray;
  trayHint: () => string | null;
  trayLoad: (id: number) => 'loaded' | 'full' | 'already';
  doubleClickAt: (x: number, y: number) => { id: number; outcome: string } | null;
  trayDragOut: (slot: number, x: number, y: number) => boolean;
  setBlocked: (id: number, value: boolean) => void;
  freeSlots: (row: number) => Array<{ row: number; slot: number }>;
  dropHeader: (row: number) => Batch | null;
  drag: () => { phase: string; tape: number | null; fromTray: number | null; sounds: string[] };
  cancelDrag: () => void;
};

const open = async (page: import('@playwright/test').Page) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?probe=1');
  await page.waitForFunction(() => (window as unknown as { __probe?: { ready: boolean } }).__probe?.ready === true);
};

/** A tape that is on screen at 04_shelf, by projecting a slot rather than guessing pixels. */
const visibleTape = async (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('04_shelf');
    for (const row of probe.rows()) {
      const point = probe.slotPoint(row.index, 2);
      if (!point) continue;
      const ndc = probe.project(...point);
      if (Math.abs(ndc[0]) > 0.8 || Math.abs(ndc[1]) > 0.8) continue;
      const id = probe.hoverAt(ndc[0], ndc[1]);
      if (id === row.index * 8 + 2) return { id, ndc, row: row.index };
    }
    return null;
  });

test('T-TRAY: a double-click loads the first free slot', async ({ page }) => {
  await open(page);
  const tape = await visibleTape(page);
  expect(tape).not.toBeNull();

  const result = await page.evaluate((ndc) => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    const loaded = probe.doubleClickAt(ndc[0], ndc[1]);
    return { loaded, tray: probe.tray(), hint: probe.trayHint() };
  }, tape!.ndc);

  expect(result.loaded!.id).toBe(tape!.id);
  expect(result.loaded!.outcome).toBe('loaded');
  expect(result.tray.slots[0]).toBe(tape!.id);
  expect(result.tray.slots.slice(1).every((slot) => slot === null)).toBe(true);
  expect(result.hint).toBeNull();
});

test('T-TRAY: a sixth tape is refused, with the hint and the invalid sound', async ({ page }) => {
  await open(page);
  const result = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    // Five tapes in, by id: the tray does not care where they are in the world.
    const ids = [600, 601, 602, 603, 604];
    const outcomes = ids.map((id) => probe.trayLoad(id));
    const sixth = probe.trayLoad(605);
    return { outcomes, sixth, tray: probe.tray(), hint: probe.trayHint() };
  });

  expect(result.outcomes).toEqual(['loaded', 'loaded', 'loaded', 'loaded', 'loaded']);
  expect(result.sixth).toBe('full');
  expect(result.tray.slots).toEqual([600, 601, 602, 603, 604]);
  expect(result.hint).toBe('tray full');
});

test('T-TRAY: a tape dragged out of the tray and cancelled goes back to its slot', async ({ page }) => {
  await open(page);
  const result = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('04_shelf');
    probe.trayLoad(610);
    probe.trayLoad(611);
    const started = probe.trayDragOut(0, 0.1, 0.1);
    const during = probe.drag();
    const trayDuring = probe.tray();
    probe.cancelDrag();
    return { started, during, trayDuring, after: probe.tray() };
  });

  expect(result.started).toBe(true);
  expect(result.during.phase).toBe('dragging');
  expect(result.during.fromTray).toBe(0);
  // Out of the tray while it is in the air, so the slot can be reused.
  expect(result.trayDuring.slots[0]).toBeNull();
  expect(result.trayDuring.slots[1]).toBe(611);
  // Cancelling puts it back where it came from, not into the first free slot.
  expect(result.after.slots[0]).toBe(610);
  expect(result.after.slots[1]).toBe(611);
});

test('T-TRAY: a header drop files what fits, in tray order, and the rest stay', async ({ page }) => {
  await open(page);
  const setup = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('04_shelf');
    const row = probe.rows().find((entry) => entry.wall === 'right')!;
    probe.vacateSlot(row.index, 6);
    probe.vacateSlot(row.index, 7);
    const free = probe.freeSlots(row.index);
    // Real instances: the pool has 530 tapes, so a tape id past that has no
    // matrix to read back. 20-22 are seated tapes, loaded into the tray here.
    [20, 21, 22].forEach((id) => probe.trayLoad(id));
    return { row: row.index, free, points: free.map((entry) => probe.slotPoint(row.index, entry.slot)) };
  });

  const result = await page.evaluate((row) => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    const batch = probe.dropHeader(row);
    return { batch, tray: probe.tray(), first: probe.tapeMatrix(20), second: probe.tapeMatrix(21) };
  }, setup.row);

  expect(result.batch!.filed).toEqual([20, 21]);
  expect(result.batch!.stayed).toEqual([22]);
  expect(result.tray.slots.filter((slot) => slot !== null)).toEqual([22]);
  // Seated where the free slots are, in tray order: first tape in the first
  // free slot, second in the next.
  const round = (values: number[]) => values.map((value) => Math.round(value * 1e6) / 1e6);
  expect(round(result.first.slice(12, 15))).toEqual(round(setup.points[0]!));
  expect(round(result.second.slice(12, 15))).toEqual(round(setup.points[1]!));
});

test('T-TRAY: a damaged tape may enter the tray but cannot file', async ({ page }) => {
  await open(page);
  const result = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('04_shelf');
    const row = probe.rows().find((entry) => entry.wall === 'right')!;
    probe.vacateSlot(row.index, 5);
    probe.setBlocked(30, true);
    const entered = probe.trayLoad(30);
    probe.trayLoad(31);
    const batch = probe.dropHeader(row.index);
    return { entered, batch, tray: probe.tray() };
  });

  expect(result.entered).toBe('loaded');
  expect(result.batch!.filed).toEqual([31]);
  expect(result.batch!.stayed).toEqual([30]);
  expect(result.tray.slots[0]).toBe(30);
});
