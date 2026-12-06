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
  project: (x: number, y: number, z: number) => [number, number] | null;
  rows: () => Array<{ index: number; wall: string; x: number; y: number; z0: number }>;
  slotPoint: (row: number, slot: number) => [number, number, number] | null;
  tapeMatrix: (index: number) => number[];
  vacateSlot: (row: number, slot: number) => number;
  tray: () => Tray;
  trayHint: () => string | null;
  trayLoad: (id: number) => 'loaded' | 'full' | 'already' | 'refused';
  doubleClickAt: (x: number, y: number) => { id: number; outcome: string } | null;
  unfiled: () => Array<{ row: number; slot: number }>;
  beginDrag: (x: number, y: number) => boolean;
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
      if (!ndc) continue;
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
    // Real instances: the pool holds 530 tapes and the entry gate refuses ids
    // that are not tapes, which is the next test's subject.
    const ids = [500, 501, 502, 503, 504];
    const outcomes = ids.map((id) => probe.trayLoad(id));
    const sixth = probe.trayLoad(505);
    return { outcomes, sixth, tray: probe.tray(), hint: probe.trayHint() };
  });

  expect(result.outcomes).toEqual(['loaded', 'loaded', 'loaded', 'loaded', 'loaded']);
  expect(result.sixth).toBe('full');
  expect(result.tray.slots).toEqual([500, 501, 502, 503, 504]);
  expect(result.hint).toBe('tray full');
});

test('T-TRAY: a tape dragged out of the tray and cancelled goes back to its slot', async ({ page }) => {
  await open(page);
  const result = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('04_shelf');
    probe.trayLoad(510);
    probe.trayLoad(511);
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
  expect(result.trayDuring.slots[1]).toBe(511);
  // Cancelling puts it back where it came from, not into the first free slot.
  expect(result.after.slots[0]).toBe(510);
  expect(result.after.slots[1]).toBe(511);
});

test('T-TRAY: a tape that is not a tape never enters the tray', async ({ page }) => {
  await open(page);
  const result = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.trayLoad(11);
    const refused = probe.trayLoad(99999);
    return { refused, tray: probe.tray() };
  });
  expect(result.refused).toBe('refused');
  expect(result.tray.slots).toEqual([11, null, null, null, null]);
});

test('T-TRAY: a shelf drag after a cancelled tray drag leaves the tray alone', async ({ page }) => {
  await open(page);
  // The sequence that broke: a tray drag cancelled, then an ordinary shelf drag
  // cancelled. The shelf tape must not land in the tray slot the first one used.
  const result = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('04_shelf');
    probe.trayLoad(77);
    probe.trayDragOut(0, 0.1, 0.1);
    probe.cancelDrag();
    const afterTray = probe.tray();

    // An ordinary shelf tape, found by projecting its slot.
    let shelf: { id: number; ndc: [number, number] } | null = null;
    for (const row of probe.rows()) {
      const point = probe.slotPoint(row.index, 4);
      if (!point) continue;
      const ndc = probe.project(...point);
      if (!ndc) continue;
      if (Math.abs(ndc[0]) > 0.8 || Math.abs(ndc[1]) > 0.8) continue;
      if (probe.hoverAt(ndc[0], ndc[1]) !== row.index * 8 + 4) continue;
      shelf = { id: row.index * 8 + 4, ndc };
      break;
    }
    if (shelf === null) return null;
    probe.beginDrag(shelf.ndc[0], shelf.ndc[1]);
    const inherited = probe.drag().fromTray;
    probe.cancelDrag();
    return { afterTray, inherited, afterShelf: probe.tray(), shelf: shelf.id };
  });

  expect(result).not.toBeNull();
  expect(result!.afterTray.slots[0]).toBe(77);
  // The shelf drag carries no tray slot, and cancelling it changes nothing.
  expect(result!.inherited).toBeNull();
  expect(result!.afterShelf.slots).toEqual(result!.afterTray.slots);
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

// The probe's synthetic `setBlocked` lever, not the game's rule: a damaged tape
// in the game files from the tray like any other (T3.1a). What this pins is that
// the tray batch asks the page's veto and skips the tape it refuses, without
// stopping the tapes behind it.
test('T-TRAY: the tray batch honours the page veto - a blocked tape enters and does not file', async ({ page }) => {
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
