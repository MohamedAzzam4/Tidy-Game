import { test, expect } from '@playwright/test';

/**
 * T-DRAG / T-SNAP (T2.3) on the rendered page.
 *
 * The unit suite proves the rules. This proves the page applies them to the
 * real pool through the real camera:
 *  - the point grabbed stays under the cursor for the whole drag;
 *  - a drop with no valid target puts the tape back on the exact matrix it came
 *    from, bit for bit, and that holds even when the glide is interrupted;
 *  - a drop inside a row channel seats exactly one slot, with the tuck;
 *  - a resize mid-drag keeps the drag accurate.
 *
 * Every wait here polls the drag's own reported state. Nothing sleeps: in a
 * headless run frames are sparse, so a sleep measures the harness, not the
 * animation (LESSONS_LEARNED).
 */

type Vec3 = [number, number, number];
type Drag = {
  phase: 'idle' | 'dragging' | 'settling' | 'returning';
  tape: number | null;
  progress: number;
  yOffset: number;
  position: Vec3 | null;
  grabPoint: Vec3 | null;
  distance: number | null;
  drop: { kind: 'slot' | 'desk' | 'return'; row?: number; slot?: number; point: Vec3 } | null;
  sounds: string[];
  pose: number[] | null;
  interruptions: number;
};
type Probe = {
  ready: boolean;
  setCamera: (name: string) => void;
  hoverAt: (x: number, y: number) => number | null;
  beginDrag: (x: number, y: number) => boolean;
  updateDrag: (x: number, y: number) => void;
  endDrag: () => Drag['drop'];
  cancelDrag: () => void;
  drag: () => Drag;
  tapeMatrix: (index: number) => number[];
  rayAt: (x: number, y: number) => { origin: Vec3; direction: Vec3 };
  project: (x: number, y: number, z: number) => [number, number] | null;
  rows: () => Array<{ index: number; wall: string; x: number; y: number; z0: number }>;
  slotPoint: (row: number, slot: number) => Vec3 | null;
  toNdc: (clientX: number, clientY: number) => [number, number];
  vacateSlot: (row: number, slot: number) => number;
};

const open = async (page: import('@playwright/test').Page) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?probe=1');
  await page.waitForFunction(() => (window as unknown as { __probe?: { ready: boolean } }).__probe?.ready === true);
};

/** The point the page's own ray reaches at a camera distance. */
const rayAt = (ray: { origin: Vec3; direction: Vec3 }, distance: number): Vec3 => [
  ray.origin[0] + ray.direction[0] * distance,
  ray.origin[1] + ray.direction[1] * distance,
  ray.origin[2] + ray.direction[2] * distance,
];

test('T-DRAG: the grabbed point stays under the cursor, and a click on nothing keeps the tape in the hand', async ({ page }) => {
  await open(page);

  const picked = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('02_pile');
    let pick: { id: number; x: number; y: number } | null = null;
    // Whatever the pile camera is looking at is a loose tape: the id range this
    // used to test for ("past the 512 seated ones") belongs to a board that
    // starts stocked, and the walkable route starts with every tape on the floor,
    // so the ids are not in that order any more.
    for (let x = -0.95; x <= 0.95 && pick === null; x += 0.005) {
      for (let y = -0.95; y <= 0.95 && pick === null; y += 0.005) {
        const id = probe.hoverAt(x, y);
        if (id !== null) pick = { id, x, y };
      }
    }
    if (pick === null) return null;
    const base = probe.tapeMatrix(pick.id);
    if (!probe.beginDrag(pick.x, pick.y)) return null;
    return { pick, base, grab: probe.drag() };
  });
  expect(picked, 'a desk tape is on screen and a drag started on it').not.toBeNull();

  const samples = await page.evaluate(
    ({ pick, distance }) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      const out: Array<{
        x: number;
        y: number;
        offset: [number, number, number];
        grabPoint: [number, number, number] | null;
        distance: number | null;
        ray: { origin: [number, number, number]; direction: [number, number, number] };
      }> = [];
      const points: Array<[number, number]> = [
        [pick.x + 0.1, pick.y - 0.05],
        [pick.x - 0.12, pick.y + 0.05],
        [pick.x, pick.y],
      ];
      for (const [x, y] of points) {
        probe.updateDrag(x, y);
        const drag = probe.drag();
        out.push({
          x,
          y,
          offset: [
            drag.position![0] - drag.grabPoint![0],
            drag.position![1] - drag.grabPoint![1],
            drag.position![2] - drag.grabPoint![2],
          ],
          grabPoint: drag.grabPoint,
          distance: drag.distance ?? distance,
          ray: probe.rayAt(x, y),
        });
      }
      return out;
    },
    { pick: picked!.pick, distance: picked!.grab.distance! },
  );

  // Grab-point fidelity, checked against the page's own camera rather than
  // against the number the drag reports back to itself.
  // The distance is the tape's own camera distance at the grab, read from the
  // base matrix the page reported - not from anything the drag computed.
  const baseOrigin: Vec3 = [picked!.base[12], picked!.base[13], picked!.base[14]];
  const grabRay = await page.evaluate((p) => (window as unknown as { __probe: Probe }).__probe.rayAt(p.x, p.y), picked!.pick);
  const expectedDistance = Math.hypot(
    grabRay.origin[0] - baseOrigin[0],
    grabRay.origin[1] - baseOrigin[1],
    grabRay.origin[2] - baseOrigin[2],
  );
  expect(Math.abs(picked!.grab.distance! - expectedDistance)).toBeLessThan(1e-6);

  const first = samples[0];
  for (const sample of samples) {
    // The point under the cursor, computed from the page's camera and that
    // independent distance.
    const hit = rayAt(sample.ray, expectedDistance);
    for (let axis = 0; axis < 3; axis += 1) {
      expect(Math.abs(sample.grabPoint![axis] - hit[axis])).toBeLessThan(1e-6);
      // The offset from the tape's origin to the grabbed point never changed.
      expect(Math.abs(sample.offset[axis] - first.offset[axis])).toBeLessThan(1e-9);
    }
  }

  const dropped = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    // Somewhere the drag plane is over neither a row channel nor the desk.
    const desk = { minX: -3.05, maxX: -0.35, minZ: -2.1, maxZ: -0.9 };
    const candidates: Array<[number, number]> = [
      [0.9, 0.35],
      [0.85, -0.25],
      [-0.92, 0.45],
      [0.75, 0.65],
    ];
    let away: [number, number] | null = null;
    for (const [x, y] of candidates) {
      probe.updateDrag(x, y);
      const position = probe.drag().position!;
      const overDesk =
        position[0] > desk.minX && position[0] < desk.maxX && position[2] > desk.minZ && position[2] < desk.maxZ;
      if (!overDesk) {
        away = [x, y];
        break;
      }
    }
    if (away === null) return null;
    const drop = probe.endDrag();
    const during = probe.drag();
    // Where the tape is while it is still held, after the click that landed on
    // nothing. Nothing may have moved it back.
    const held = probe.tapeMatrix(during.tape ?? 0);
    const heldPosition = during.position;
    probe.cancelDrag();
    const after = probe.tapeMatrix(during.tape ?? 0);
    return { drop, during, held, heldPosition, after, interruptions: probe.drag().interruptions };
  });

  expect(dropped, 'a pointer position off the desk and the rows').not.toBeNull();
  expect(dropped!.drop!.kind).toBe('return');
  // The player's rule (2026-12-05): a click on empty air does not drop the tape.
  // The drag is still live and the tape is still in the hand, where the last
  // drag frame put it - not back in its slot.
  expect(dropped!.during.phase).toBe('dragging');
  expect(dropped!.during.sounds).toContain('invalid');
  // Not a seating: the tuck must not play.
  expect(dropped!.during.sounds).not.toContain('tuck');
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(dropped!.held[12 + axis] - dropped!.heldPosition![axis])).toBeLessThan(1e-6);
  }
  expect(dropped!.held).not.toEqual(picked!.base);
  // A cancel is what puts it back, bit for bit, and it is not a settle interrupt.
  expect(dropped!.after).toEqual(picked!.base);
  expect(dropped!.interruptions).toBe(0);
});

test('T-SNAP: a drop inside a row channel seats exactly one slot, with the tuck', async ({ page }) => {
  await open(page);

  const chosen = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('04_shelf');
    for (const row of probe.rows()) {
      const from = probe.slotPoint(row.index, 3);
      const to = probe.slotPoint(row.index, 5);
      if (!from || !to) continue;
      const a = probe.project(...from);
      if (!a) continue;
      const b = probe.project(...to);
      if (!b) continue;
      if (Math.abs(a[0]) > 0.8 || Math.abs(a[1]) > 0.8 || Math.abs(b[0]) > 0.8 || Math.abs(b[1]) > 0.8) continue;
      if (probe.hoverAt(a[0], a[1]) !== row.index * 8 + 3) continue;
      return { row: row.index, from, to, a, b };
    }
    return null;
  });
  expect(chosen, 'a row whose slot 3 is on screen and picks').not.toBeNull();

  const result = await page.evaluate(
    ({ row, a, b }) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      const vacated = probe.vacateSlot(row, 5);
      const neighbours = [row * 8 + 2, row * 8 + 4, row * 8 + 6].map((id) => probe.tapeMatrix(id));
      const started = probe.beginDrag(a[0], a[1]);
      probe.updateDrag(b[0], b[1]);
      const drop = probe.endDrag();
      return { started, vacated, neighbours, drop, sounds: probe.drag().sounds };
    },
    { row: chosen!.row, a: chosen!.a, b: chosen!.b },
  );

  expect(result.started).toBe(true);
  expect(result.drop!.kind).toBe('slot');
  expect(result.drop!.row).toBe(chosen!.row);
  expect(result.drop!.slot).toBe(5);

  // Poll the drag's own state: a settle is over when it says it is.
  await page.waitForFunction(
    () => (window as unknown as { __probe: Probe }).__probe.drag().phase === 'idle',
    undefined,
    { polling: 50, timeout: 20_000 },
  );

  const seated = await page.evaluate(
    (row) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      const drag = probe.drag();
      const tape = row * 8 + 3;
      return { pose: drag.pose, matrix: probe.tapeMatrix(tape), sounds: drag.sounds, yOffset: drag.yOffset };
    },
    chosen!.row,
  );

  // Seated on the slot centre, and only the one slot: the pose is the slot, not
  // a nearby one, and the neighbours never moved.
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(seated.pose![12 + axis] - chosen!.to[axis])).toBeLessThan(1e-6);
    expect(Math.abs(seated.matrix[12 + axis] - chosen!.to[axis])).toBeLessThan(1e-6);
  }
  expect(seated.sounds).toContain('tuck');
  expect(seated.sounds).not.toContain('invalid');
  expect(seated.yOffset).toBeCloseTo(0, 9);

  const neighboursAfter = await page.evaluate(
    (row) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      return [row * 8 + 2, row * 8 + 4, row * 8 + 6].map((id) => probe.tapeMatrix(id));
    },
    chosen!.row,
  );
  expect(neighboursAfter).toEqual(result.neighbours);
});

test('T-DRAG: a resize mid-drag keeps the drag accurate', async ({ page }) => {
  await open(page);

  const start = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('02_pile');
    let pick: { id: number; x: number; y: number } | null = null;
    for (let x = -0.95; x <= 0.95 && pick === null; x += 0.005) {
      for (let y = -0.95; y <= 0.95 && pick === null; y += 0.005) {
        const id = probe.hoverAt(x, y);
        if (id !== null) pick = { id, x, y };
      }
    }
    if (pick === null) return null;
    const base = probe.tapeMatrix(pick.id);
    if (!probe.beginDrag(pick.x, pick.y)) return null;
    const drag = probe.drag();
    return {
      pick,
      base,
      offset: [
        drag.position![0] - drag.grabPoint![0],
        drag.position![1] - drag.grabPoint![1],
        drag.position![2] - drag.grabPoint![2],
      ],
      distance: drag.distance!,
      // The pixel the pointer was on, so the same pixel can be aimed at again.
      pixel: [((pick.x + 1) / 2) * window.innerWidth, ((1 - pick.y) / 2) * window.innerHeight] as [number, number],
    };
  });
  expect(start).not.toBeNull();

  await page.setViewportSize({ width: 1024, height: 700 });

  const after = await page.evaluate(
    ({ pixel, offset, distance }) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      // The same screen pixel, mapped through the new canvas rect.
      const ndc = probe.toNdc(pixel[0], pixel[1]);
      probe.updateDrag(ndc[0], ndc[1]);
      const drag = probe.drag();
      const ray = probe.rayAt(ndc[0], ndc[1]);
      const hit = [
        ray.origin[0] + ray.direction[0] * distance,
        ray.origin[1] + ray.direction[1] * distance,
        ray.origin[2] + ray.direction[2] * distance,
      ];
      const now = [
        drag.position![0] - drag.grabPoint![0],
        drag.position![1] - drag.grabPoint![1],
        drag.position![2] - drag.grabPoint![2],
      ];
      return { ndc, grabPoint: drag.grabPoint!, hit, offset: now, expected: offset, phase: drag.phase };
    },
    start!,
  );

  expect(after.phase).toBe('dragging');
  for (let axis = 0; axis < 3; axis += 1) {
    // The point under the cursor is still on the drag plane, still the same
    // point on the tape, after the viewport changed under the drag.
    expect(Math.abs(after.grabPoint[axis] - after.hit[axis])).toBeLessThan(1e-6);
    expect(Math.abs(after.offset[axis] - after.expected[axis])).toBeLessThan(1e-9);
  }

  const restored = await page.evaluate(
    (id) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      probe.cancelDrag();
      return probe.tapeMatrix(id);
    },
    start!.pick.id,
  );
  expect(restored).toEqual(start!.base);
});
