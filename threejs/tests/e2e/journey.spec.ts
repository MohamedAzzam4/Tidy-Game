import { test, expect } from '@playwright/test';

/**
 * The journey the game is about, through the page: take a tape off a shelf and
 * file it, and count it. Both of today's core failures - a drag that lifted but
 * could not file, and a page that booted the room without the model - would have
 * been caught here and by nothing else.
 *
 * The camera matters. The approved build tests a drop at the point on the cursor
 * ray at the distance the tape was grabbed (`interaction.gd:208-218`,
 * `tape_manager.gd:166-179`), so a slot accepts a tape when the player stands at
 * roughly the distance they grabbed from. `04_shelf` is a shelf-distance camera,
 * which is a playing position; `01_room` stands 3.9 m back and is a framing, not
 * a place a player drops from.
 */

type Probe = {
  ready: boolean;
  setCamera(name: string): void;
  rows(): Array<{ index: number; wall: string; x: number; y: number; z0: number }>;
  slotPoint(row: number, slot: number): [number, number, number] | null;
  project(x: number, y: number, z: number): [number, number];
  hoverAt(x: number, y: number): number | null;
  beginDrag(x: number, y: number): boolean;
  updateDrag(x: number, y: number): void;
  endDrag(): { kind: string; row?: number; slot?: number; point: [number, number, number] } | null;
  drag(): { phase: string; tape: number | null; grabbed: string | null; distance: number | null; aim: [number, number, number] | null; sounds: string[] };
  tapeMatrix(index: number): number[];
  vacateSlot(row: number, slot: number): number;
  setBlocked(id: number, value: boolean): void;
  filed(): Array<{ id: number; row: number; slot: number }>;
  input(): { mode: string };
  cancelDrag(): void;
  unfiled(): Array<{ row: number; slot: number }>;
};

/**
 * Page-side helpers, installed before the page boots: `page.evaluate` serialises
 * only the callback, so a helper defined here has to live in the page.
 */
const installHelpers = () => {
  const probe = () => (window as unknown as { __probe: Probe }).__probe;
  (window as unknown as Record<string, unknown>).__findPick = () => {
    for (let ny = 0.95; ny > -0.95; ny -= 0.005) {
      for (let nx = -0.98; nx < 0.98; nx += 0.005) {
        const id = probe().hoverAt(nx, ny);
        if (id !== null) return { nx, ny, id };
      }
    }
    return null;
  };
  (window as unknown as Record<string, unknown>).__slotOf = (origin: [number, number, number]) => {
    for (const row of probe().rows()) {
      for (let slot = 0; slot < 8; slot += 1) {
        const world = probe().slotPoint(row.index, slot)!;
        const d = Math.hypot(world[0] - origin[0], world[1] - origin[1], world[2] - origin[2]);
        if (d < 1e-3) return { row: row.index, slot };
      }
    }
    return null;
  };
};

/**
 * Wait for the drag to be over, with a bound.
 *
 * A test that hangs for the whole 300 s test timeout instead of failing is worse
 * than no test: J-defect hung here for five minutes the first time the
 * refusal rule changed, and the run reported nothing. So the wait fails after a
 * few seconds and says what the page was actually doing.
 */
const waitIdle = async (page: import('@playwright/test').Page) => {
  await page
    .waitForFunction(() => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      return probe.drag().phase === 'idle';
    }, undefined, { timeout: 5000 })
    .catch(async () => {
      const seen = await page.evaluate(() => {
        const probe = (window as unknown as { __probe: Probe }).__probe;
        return { phase: probe.drag().phase, tape: probe.drag().tape };
      });
      throw new Error(`the drag never went idle: phase ${seen.phase}, tape ${String(seen.tape)}`);
    });
};

test('J-a: take a tape off the shelf and put it back in the same slot', async ({ page }) => {
  await page.addInitScript(installHelpers);
  await page.goto('/?probe=1');
  await page.waitForFunction(() => (window as unknown as { __probe?: { ready: boolean } }).__probe?.ready === true);

  const step = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    const page = window as unknown as {
      __findPick: () => { nx: number; ny: number; id: number } | null;
      __slotOf: (origin: [number, number, number]) => { row: number; slot: number } | null;
    };
    probe.setCamera('04_shelf');
    const hit = page.__findPick();
    if (!hit) return null;
    const m = probe.tapeMatrix(hit.id);
    const origin: [number, number, number] = [m[12], m[13], m[14]];
    const where = page.__slotOf(origin);
    if (!where) return null;
    const world = probe.slotPoint(where.row, where.slot)!;
    const ndc = probe.project(world[0], world[1], world[2]);
    const began = probe.beginDrag(hit.nx, hit.ny);
    probe.updateDrag(ndc[0], ndc[1]);
    const drag = probe.drag();
    const dropped = probe.endDrag();
    return { hit, where, began, distance: drag.distance, aim: drag.aim, dropped, filed: probe.filed(), unfiled: probe.unfiled() };
  });

  expect(step, 'a tape is on screen at the shelf camera and sits in a slot').not.toBeNull();
  expect(step!.began).toBe(true);
  expect(step!.dropped!.kind, 'a tape dropped on its own slot seats').toBe('slot');
  expect(step!.dropped!.row).toBe(step!.where.row);
  expect(step!.dropped!.slot).toBe(step!.where.slot);
  await waitIdle(page);
  const after = await page.evaluate(
    ({ id, row, slot }: { id: number; row: number; slot: number }) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      const m = probe.tapeMatrix(id);
      const world = probe.slotPoint(row, slot)!;
      return { at: [m[12], m[13], m[14]], world, filed: probe.filed().length };
    },
    { id: step!.hit.id, row: step!.where.row, slot: step!.where.slot },
  );
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(after.at[axis] - after.world[axis]), `the tape ended on its slot, axis ${axis}`).toBeLessThan(1e-3);
  }
  expect(after.filed, 'the page counted one filing').toBe(1);
});

test('J-c: take a tape off the shelf and file it into another slot of the row', async ({ page }) => {
  await page.addInitScript(installHelpers);
  await page.goto('/?probe=1');
  await page.waitForFunction(() => (window as unknown as { __probe?: { ready: boolean } }).__probe?.ready === true);

  const step = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    const helpers = window as unknown as {
      __findPick: () => { nx: number; ny: number; id: number } | null;
      __slotOf: (origin: [number, number, number]) => { row: number; slot: number } | null;
    };
    probe.setCamera('04_shelf');
    const hit = helpers.__findPick();
    if (!hit) return null;
    const m = probe.tapeMatrix(hit.id);
    const origin: [number, number, number] = [m[12], m[13], m[14]];
    const where = helpers.__slotOf(origin);
    if (!where) return null;
    // A free slot to file into: the row is full, so empty the neighbour the way
    // the model would when a tape is lifted out of it.
    const target = where.slot === 0 ? 1 : where.slot - 1;
    probe.vacateSlot(where.row, target);
    const world = probe.slotPoint(where.row, target)!;
    const ndc = probe.project(world[0], world[1], world[2]);
    const began = probe.beginDrag(hit.nx, hit.ny);
    probe.updateDrag(ndc[0], ndc[1]);
    const drag = probe.drag();
    const dropped = probe.endDrag();
    return { hit, from: where, to: { row: where.row, slot: target }, began, distance: drag.distance, aim: drag.aim, dropped, filed: probe.filed(), unfiled: probe.unfiled() };
  });

  expect(step, 'a tape is on screen at the shelf camera and sits in a slot').not.toBeNull();
  expect(step!.began).toBe(true);
  expect(step!.dropped!.kind, 'a tape aimed at a free slot in the row seats').toBe('slot');
  expect(step!.dropped!.row).toBe(step!.to.row);
  expect(step!.dropped!.slot).toBe(step!.to.slot);
  await waitIdle(page);
  const after = await page.evaluate(
    ({ id, row, slot }: { id: number; row: number; slot: number }) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      const m = probe.tapeMatrix(id);
      const world = probe.slotPoint(row, slot)!;
      return { at: [m[12], m[13], m[14]], world, filed: probe.filed() };
    },
    { id: step!.hit.id, row: step!.to.row, slot: step!.to.slot },
  );
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(after.at[axis] - after.world[axis]), `the tape ended on the target slot, axis ${axis}`).toBeLessThan(1e-3);
  }
  expect(after.filed, 'the page counted the filing, with the tape and slot it filed').toEqual([
    { id: step!.hit.id, row: step!.to.row, slot: step!.to.slot },
  ]);
});

test('J-defect: a defective tape finds a free slot and is refused with its own kind', async ({ page }) => {
  await page.addInitScript(installHelpers);
  await page.goto('/?probe=1');
  await page.waitForFunction(() => (window as unknown as { __probe?: { ready: boolean } }).__probe?.ready === true);

  const step = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    const helpers = window as unknown as {
      __findPick: () => { nx: number; ny: number; id: number } | null;
      __slotOf: (origin: [number, number, number]) => { row: number; slot: number } | null;
    };
    probe.setCamera('04_shelf');
    const hit = helpers.__findPick();
    if (!hit) return null;
    const m = probe.tapeMatrix(hit.id);
    const origin: [number, number, number] = [m[12], m[13], m[14]];
    const where = helpers.__slotOf(origin);
    if (!where) return null;
    const target = where.slot === 0 ? 1 : where.slot - 1;
    probe.vacateSlot(where.row, target);
    probe.setBlocked(hit.id, true);
    const world = probe.slotPoint(where.row, target)!;
    const ndc = probe.project(world[0], world[1], world[2]);
    probe.beginDrag(hit.nx, hit.ny);
    probe.updateDrag(ndc[0], ndc[1]);
    const aim = probe.drag().aim;
    const dropped = probe.endDrag();
    // The sound is played by the drop, so it is in the state after it.
    const sounds = probe.drag().sounds;
    probe.setBlocked(hit.id, false);
    return { hit, from: where, to: { row: where.row, slot: target }, aim, dropped, sounds, filed: probe.filed() };
  });

  expect(step, 'a tape is on screen at the shelf camera and sits in a slot').not.toBeNull();
  // The slot is free and in reach: this is a refusal, not a miss.
  expect(step!.dropped!.kind, 'a defective tape is refused by its own kind, not as a miss').toBe('blocked-defect');
  expect(step!.dropped!.row).toBe(step!.to.row);
  expect(step!.dropped!.slot).toBe(step!.to.slot);
  expect(step!.sounds, 'a refusal sounds like a refusal').toContain('invalid');
  expect(step!.filed, 'a refused tape files nowhere').toEqual([]);

  // STEP: the refusal keeps the tape in the hand.
  // His rule for empty air, applied to a refusal: the tape does not fly back,
  // the player still holds it, and he can try another slot without re-grabbing.
  // One named step so that if he chooses the other way (a refusal returns the
  // tape), this is the block that inverts.
  const held = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    return { phase: probe.drag().phase, tape: probe.drag().tape, input: probe.input().mode };
  });
  expect(held.phase, 'a refusal leaves the drag live, not idle').toBe('dragging');
  expect(held.tape).toBe(step!.hit.id);
  expect(held.input, 'and the input layer is still in drag mode, so Escape still reaches it').toBe('drag');

  // The way out is a cancel, and it puts the tape back where it came from.
  await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.cancelDrag();
  });
  await waitIdle(page);
  const after = await page.evaluate(
    ({ id, row, slot }: { id: number; row: number; slot: number }) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      const m = probe.tapeMatrix(id);
      const world = probe.slotPoint(row, slot)!;
      return { at: [m[12], m[13], m[14]], world, at2: probe.drag().phase };
    },
    { id: step!.hit.id, row: step!.from.row, slot: step!.from.slot },
  );
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(after.at[axis] - after.world[axis]), `a refused tape goes home, axis ${axis}`).toBeLessThan(1e-3);
  }
});
