import { test, expect } from '@playwright/test';

/**
 * T-HOVER / T-PICK (T2.2) on the rendered page.
 *
 * The unit suite proves the rules; this proves the page wires them: a real
 * pointer over a real tape hovers it, a pointer over empty wall hovers nothing,
 * the nudge lifts the instance and puts it back, and hovering changes no state.
 */

type Probe = {
  setCamera: (name: string) => void;
  hoverAt: (x: number, y: number) => number | null;
  hovered: () => number | null;
  tapeCentres: () => Array<[number, number, number]>;
  ready: boolean;
};

const open = async (page: import('@playwright/test').Page) => {
  // The nudge is motion: the page must be told motion is welcome, or the
  // reduced-motion branch correctly refuses to move anything.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?probe=1');
  await page.waitForFunction(() => (window as unknown as { __probe?: { ready: boolean } }).__probe?.ready === true);
};

test('the pointer picks tapes across the board, and nothing over wall', async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.setCamera('01_room'));
  await page.waitForTimeout(150);

  // Sweep a grid: wherever a tape is on screen the pick lands on one, and every
  // id it returns is a live body in the pool (530 tapes, instance == tape id).
  const sweep = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    const hits: Array<{ id: number; x: number; y: number }> = [];
    // A tape is about 11 px wide at this camera, so the sweep has to be fine:
    // 0.02 NDC is roughly 13 px at 1280 wide.
    for (let x = -0.95; x <= 0.95 && hits.length < 25; x += 0.02) {
      for (let y = -0.95; y <= 0.95 && hits.length < 25; y += 0.02) {
        const id = probe.hoverAt(x, y);
        if (id !== null) hits.push({ id, x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) });
      }
    }
    return hits;
  });
  expect(sweep.length).toBeGreaterThan(20);
  expect(sweep.every((hit) => hit.id >= 0 && hit.id < 530)).toBe(true);

  // Top-left corner is wall and ceiling: no tape there.
  const miss = await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.hoverAt(-0.97, 0.97));
  expect(miss).toBeNull();

  // And a gap: a point one pixel off a hit is either the same tape or nothing,
  // never a different tape picked through the one in front.
  const probe = sweep[0];
  const neighbour = await page.evaluate(({ x, y }) => (window as unknown as { __probe: Probe }).__probe.hoverAt(x + 0.002, y), probe);
  expect([probe.id, null]).toContain(neighbour);
});

test('hovering nudges the instance by the approved lift and restores it exactly', async ({ page }) => {
  await open(page);
  // A real before-and-after: every tape box straight off the mesh. The old
  // check compared the debug state, which has no hover field, and a draw-call
  // count, which changes with the frame - blind and flake-prone at once.
  const boxes = () =>
    page.evaluate(() =>
      (window as unknown as { __TIDY_DEBUG__: { boxes: () => Array<{ kind: string; id: number; min: number[]; max: number[] }> } })
        .__TIDY_DEBUG__.boxes()
        .filter((entry) => entry.kind === 'tape'),
    );
  const before = await boxes();

  await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.setCamera('01_room'));
  await page.waitForTimeout(150);

  // Find a tape, then leave it: the baseline has to be the un-nudged pose. The
  // first version of this test measured the baseline while the sweep had left
  // the tape hovered, so it compared a nudge against itself and read 0.0011 m.
  const found = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    for (let x = -0.95; x <= 0.95; x += 0.02) {
      for (let y = -0.95; y <= 0.95; y += 0.02) {
        const id = probe.hoverAt(x, y);
        if (id !== null) {
          probe.hoverAt(-0.97, 0.97); // pointer away: restore the pose
          return { id, x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) };
        }
      }
    }
    return null;
  });
  expect(found).not.toBeNull();
  const target = found as { id: number; x: number; y: number };
  // The height the nudge has to raise is the box's own, not a nominal one. The
  // sweep can find a seated tape (0.092 m tall) or a loose one lying 0.01575 m
  // thick, and guessing from the id was wrong: it read a 0.046 m tape as seated
  // and expected a rise 1.15 mm larger than the nudge can produce.

  const readBox = (id: number) =>
    page.evaluate((tapeId) => {
      const debug = (window as unknown as { __TIDY_DEBUG__: { tapeBox: (id: number) => unknown } }).__TIDY_DEBUG__;
      return debug.tapeBox(tapeId) as { min: { y: number }; max: { y: number } };
    }, id);

  await page.waitForTimeout(80);
  const base = await readBox(target.id);

  // Hover it and wait for the nudge to actually reach its end. A fixed sleep is
  // not enough: headless Chrome schedules animation frames sparsely, so a 200 ms
  // wait can land on the first frame after the hover, where the nudge has barely
  // started (measured: progress 0.0025, lift 0.00004 m). Poll the nudge's own
  // reported lift instead, so the assertion is about the nudge and not about
  // how often the headless page happened to render.
  await page.evaluate(({ x, y }) => (window as unknown as { __probe: Probe }).__probe.hoverAt(x, y), target);
  // Both halves of the nudge settle: the lift and the 1.05x scale are animated
  // separately, so waiting on the lift alone can read the box while the scale is
  // still short of 1.05 - which shows up as a top rise a millimetre low.
  await page.waitForFunction(
    () => {
      const probe = (window as unknown as { __probe?: { nudge?: () => { lastLift: number; lastScale: number } } }).__probe;
      const stats = probe?.nudge?.();
      return (stats?.lastLift ?? 0) > 0.0149 && (stats?.lastScale ?? 0) > 1.0495;
    },
    undefined,
    { timeout: 5000 },
  );
  const nudged = await readBox(target.id);

  // The nudge is a 0.015 m lift and a 1.05x scale. The box's top edge therefore
  // rises by lift + 2.5% of the tape's height, and its height grows by 5%.
  const height = (b: { min: { y: number }; max: { y: number } }) => b.max.y - b.min.y;
  const topRise = nudged.max.y - base.max.y;
  const growth = height(nudged) / height(base);
  expect(growth).toBeGreaterThan(1.045);
  expect(growth).toBeLessThan(1.055);
  // The top rises by the lift plus half of the 5% scale growth: 0.015 + 0.025 *
  // height. Asserted against the pose the sweep found, not against a seated
  // tape assumed in advance.
  const tapeHeight = base.max.y - base.min.y;
  const expectedRise = 0.015 + 0.025 * tapeHeight;
  expect(Math.abs(topRise - expectedRise)).toBeLessThan(0.0005);

  // Pointer away: the pose comes back exactly, and the hover is gone.
  const after = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.hoverAt(-0.97, 0.97);
    return probe.hovered();
  });
  expect(after).toBeNull();
  await page.waitForFunction(
    () => {
      const probe = (window as unknown as { __probe?: { nudge?: () => { hovered: number | null } } }).__probe;
      return probe?.nudge?.().hovered === null;
    },
    undefined,
    { timeout: 5000 },
  );
  const restored = await readBox(target.id);
  expect(restored.min.y).toBeCloseTo(base.min.y, 6);
  expect(restored.max.y).toBeCloseTo(base.max.y, 6);

  // Nothing about the board moved: every tape box is where it was. Hover is
  // display only, and the display is back.
  expect(await boxes()).toEqual(before);
});
