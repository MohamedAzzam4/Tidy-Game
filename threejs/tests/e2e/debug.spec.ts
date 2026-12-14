import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * T-DEBUG: the `window.__TIDY_DEBUG__` surface (plan §6).
 *
 * The three assertions that matter:
 *
 * 1. `boxes()` returns one box per tape and every box centre sits on the
 *    rendered instance matrix, within 0.1 mm. That is what makes the surface a
 *    read of the frame the user sees rather than a second opinion.
 * 2. Moving one instance's matrix moves its reported box by the same offset.
 *    This is the M3 fix made falsifiable: a surface that re-derived geometry
 *    from `layout.ts` would keep reporting the old position.
 * 3. All six camera presets render distinct frames, so a preset that silently
 *    stopped applying cannot pass.
 */

type Vec3 = { x: number; y: number; z: number };
type Box = { min: Vec3; max: Vec3 };

type Debug = {
  version: number;
  ready: () => boolean;
  boxes: () => Array<{ id: string; kind: string; box: Box; supportId: string | null }>;
  tapeBox: (id: number) => Box | null;
  setCamera: (preset: string) => void;
  state: () => { total: number; counts: { drawCalls: number; triangles: number; instances: number } };
  waitFor: (predicate: string, timeoutMs?: number) => Promise<void>;
};

type Probe = {
  ready: boolean;
  cameras: string[];
  moveTapeInstance: (index: number, offset: [number, number, number]) => void;
  tapeCentres: () => Array<[number, number, number]>;
  debugScene: () => { tapes: number; shellCount: number; poolMeshes: number; boards: number };
  readPixels: (step?: number) => { width: number; height: number; data: number[] };
  setCamera: (name: string) => void;
};

const centreOf = (box: Box): Vec3 => ({
  x: (box.min.x + box.max.x) / 2,
  y: (box.min.y + box.max.y) / 2,
  z: (box.min.z + box.max.z) / 2,
});

test('T-DEBUG: boxes read the rendered mesh, and the six presets render differently', async ({ page }, testInfo) => {
  await page.goto('/?probe=1');
  await page.waitForFunction(() => (window as unknown as { __probe?: Probe }).__probe?.ready === true);

  const debugVersion = await page.evaluate(() => (window as unknown as { __TIDY_DEBUG__: Debug }).__TIDY_DEBUG__.version);
  expect(debugVersion, 'the debug surface is installed with the documented version').toBe(1);

  const scene = await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.debugScene());
  const report = await page.evaluate(() => {
    const debug = (window as unknown as { __TIDY_DEBUG__: Debug }).__TIDY_DEBUG__;
    const probe = (window as unknown as { __probe: Probe }).__probe;
    const boxes = debug.boxes().filter((entry) => entry.kind === 'tape');
    const centres = probe.tapeCentres();
    const drifts = boxes.map((entry, index) => {
      const centre = {
        x: (entry.box.min.x + entry.box.max.x) / 2,
        y: (entry.box.min.y + entry.box.max.y) / 2,
        z: (entry.box.min.z + entry.box.max.z) / 2,
      };
      const at = centres[index];
      return Math.max(Math.abs(centre.x - at[0]), Math.abs(centre.y - at[1]), Math.abs(centre.z - at[2]));
    });
    return { boxCount: boxes.length, tapeCount: probe.debugScene().tapes, worstDrift: Math.max(...drifts), state: debug.state() };
  });

  // One box per tape, and every centre on its instance matrix within 0.1 mm.
  expect(report.boxCount, 'one box per rendered tape').toBe(scene.tapes);
  // `boxes()` reads the shell pool and nothing else. The label pool and the three
  // defect pools are separate instanced meshes with their own instances, so a
  // surface pointed at "every instanced mesh" would report five boxes per tape.
  expect(report.boxCount, 'boxes() reads the shell pool alone').toBe(scene.shellCount);
  // Five part pools - shell, label, flash, hull, proxy - plus the outline pool the
  // row ripple lights. The count is asserted so a pool that stops being drawn is
  // noticed, so it has to name the six that exist.
  expect(scene.poolMeshes, 'the scene holds five part pools and the outline pool').toBe(6);
  expect(report.worstDrift, `worst box-centre drift from the instance matrix (${report.worstDrift} m)`).toBeLessThanOrEqual(0.0001);
  expect(report.state.total, 'state().total is the tape count').toBe(scene.tapes);
  expect(report.state.counts.instances, 'state().counts.instances is the tape count').toBe(scene.tapes);

  // Move one tape and prove the surface follows the mesh, not the config.
  const moved = await page.evaluate(() => {
    const debug = (window as unknown as { __TIDY_DEBUG__: Debug }).__TIDY_DEBUG__;
    const probe = (window as unknown as { __probe: Probe }).__probe;
    const before = debug.tapeBox(3);
    const neighbours = [debug.tapeBox(2), debug.tapeBox(4)];
    probe.moveTapeInstance(3, [0, 0.25, 0]);
    const after = debug.tapeBox(3);
    const neighboursAfter = [debug.tapeBox(2), debug.tapeBox(4)];
    // Put it back through the same pool write path and read again: a write that
    // is not restored leaves the board wrong for every later assertion.
    probe.moveTapeInstance(3, [0, -0.25, 0]);
    const restored = debug.tapeBox(3);
    return { before, after, restored, neighbours, neighboursAfter };
  });
  expect(moved.before, 'tape 3 has a box').not.toBeNull();
  expect(moved.after, 'tape 3 has a box after the move').not.toBeNull();
  const before = centreOf(moved.before as Box);
  const after = centreOf(moved.after as Box);
  expect(after.y - before.y, 'the reported box followed a 0.25 m instance move').toBeCloseTo(0.25, 4);
  expect(Math.abs(after.x - before.x), 'the move was vertical only').toBeLessThan(1e-6);
  // The write touched its own instance and nothing else.
  for (let i = 0; i < 2; i += 1) {
    expect(moved.neighboursAfter[i], `neighbour ${i} still has a box`).not.toBeNull();
    expect(centreOf(moved.neighboursAfter[i] as Box).y, `neighbour ${i} did not move`).toBeCloseTo(
      centreOf(moved.neighbours[i] as Box).y,
      9,
    );
  }
  // Restored: the box is back where it started, so the frames captured below are
  // the shipped layout and not a board with one floating tape.
  // 1 micron, not 1 nanometre: the matrix is float32, so a +0.25 then -0.25 round
  // trip lands within float32 rounding of where it started, not on the bit.
  expect(centreOf(moved.restored as Box).y, 'the move was restored').toBeCloseTo(centreOf(moved.before as Box).y, 6);
  expect(centreOf(moved.restored as Box).x).toBeCloseTo(centreOf(moved.before as Box).x, 6);
  expect(centreOf(moved.restored as Box).z).toBeCloseTo(centreOf(moved.before as Box).z, 6);

  // Six presets, six different pictures.
  const frames = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    const out: Record<string, number[]> = {};
    for (const camera of probe.cameras) {
      probe.setCamera(camera);
      out[camera] = probe.readPixels(12).data;
    }
    return out;
  });
  const names = Object.keys(frames);
  expect(names.length, 'six approved camera presets').toBe(6);
  let closestPair = { a: '', b: '', fraction: 1 };
  for (let i = 0; i < names.length; i += 1) {
    for (let j = i + 1; j < names.length; j += 1) {
      const a = frames[names[i]];
      const b = frames[names[j]];
      let differing = 0;
      for (let k = 0; k < a.length; k += 1) {
        if (Math.abs(a[k] - b[k]) > 6) differing += 1;
      }
      const fraction = differing / a.length;
      if (fraction < closestPair.fraction) closestPair = { a: names[i], b: names[j], fraction };
      expect(fraction, `${names[i]} and ${names[j]} must render different frames`).toBeGreaterThan(0.05);
    }
  }
  // Printed so each checkpoint can quote what the surface actually measured.
  console.log(
    `T-DEBUG ${testInfo.project.name}: ${report.boxCount} tape boxes, worst centre drift ${(report.worstDrift * 1000).toFixed(4)} mm, ` +
      `closest preset pair ${closestPair.a}/${closestPair.b} differs in ${(closestPair.fraction * 100).toFixed(1)}% of sampled pixels, ` +
      `drawCalls ${report.state.counts.drawCalls}, instances ${report.state.counts.instances}`,
  );

  // Evidence for the checkpoint: one screenshot per preset, taken through
  // `debug.setCamera`, so the frames come from the shipped surface rather than
  // a test-only path.
  const shotDir = path.resolve(`tests/visual/shots/t1.5/${testInfo.project.name}`);
  fs.mkdirSync(shotDir, { recursive: true });
  for (const camera of names) {
    await page.evaluate((name) => (window as unknown as { __TIDY_DEBUG__: Debug }).__TIDY_DEBUG__.setCamera(name), camera);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shotDir, `${camera}.png`) });
  }
  const captured = fs.readdirSync(shotDir).filter((file) => file.endsWith('.png')).length;
  expect(captured, 'six preset frames written for the checkpoint').toBeGreaterThanOrEqual(6);

  // waitFor resolves on a predicate that is already true and rejects on junk.  await page.evaluate(() => (window as unknown as { __TIDY_DEBUG__: Debug }).__TIDY_DEBUG__.waitFor('drag.idle', 1000));
  const unknown = await page.evaluate(async () => {
    try {
      await (window as unknown as { __TIDY_DEBUG__: Debug }).__TIDY_DEBUG__.waitFor('not.a.predicate', 200);
      return 'resolved';
    } catch (error) {
      return String(error);
    }
  });
  expect(unknown, 'an unknown predicate is an error, not a silent pass').toContain('unknown waitFor predicate');
});

test('T-DEBUG: the debug surface is installed on the game page, not only on the probe', async ({ page }) => {
  await page.goto('/?camera=preset');
  await page.waitForFunction(() => (window as unknown as { __booted?: boolean }).__booted === true);
  const game = await page.evaluate(() => {
    const debug = (window as unknown as { __TIDY_DEBUG__?: Debug }).__TIDY_DEBUG__;
    if (!debug) return null;
    const boxes = debug.boxes().filter((entry) => entry.kind === 'tape');
    debug.setCamera('01_room');
    return { version: debug.version, ready: debug.ready(), boxes: boxes.length };
  });
  expect(game, 'window.__TIDY_DEBUG__ exists on the game boot').not.toBeNull();
  expect(game?.version).toBe(1);
  expect(game?.ready).toBe(true);
  // The game page now boots the room and the model (T2.7): the board's 512
  // tapes are drawn through the pools. The probe's 530 includes its 18 desk
  // stack tapes, which the board does not have.
  expect(game?.boxes).toBe(512);
});
