import { test, expect } from '@playwright/test';
import path from 'node:path';

/**
 * T3.2 - the bench is a place, not a screen.
 *
 * The rows here are the ones T3.2 can prove on its own, read from
 * `test-plan.md:81-86` (T-BENCH) and `plan-m3.md` 3.2:
 *   1. `mode` becomes bench on arrival in reach, with no tape and no keypress;
 *   2. walking past the hysteresis puts him back in walk;
 *   3. the lens eases 60 -> 34 on arrival and back on leaving;
 *   4. the camera position never changes: the eye is the player's throughout;
 *   5. the bench frame, captured at the project viewports for the user.
 *
 * T-BENCH's last three rows - the right tool starts the phase the tape needs, R
 * with nothing on the mat does nothing, a held tape is not dropped - need the
 * mat (T3.3) and the machines (T3.4/T3.5). They are named in the report rather
 * than asserted here against a bench that cannot yet answer them.
 */

type Shell = {
  ready: boolean;
  player: () => { x: number; z: number; yaw: number; mode: 'walk' | 'bench'; camera: 'player' | 'preset'; fov: number };
  setPlayerCamera: () => void;
  look: (dx: number, dy: number) => void;
};

type Debug = { state: () => { mode: string; repair: { phase: string } } };

const MAT = { x: 2.75, z: 1.75 };

const open = async (page: import('@playwright/test').Page): Promise<void> => {
  await page.goto('/');
  await page.bringToFront();
  await page.waitForFunction(() => (window as unknown as { __shell?: { ready: boolean } }).__shell?.ready === true);
};

const player = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as { __shell: Shell }).__shell.player());

const state = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as { __TIDY_DEBUG__: Debug }).__TIDY_DEBUG__.state());

/**
 * Walk to the mat the way a player does: turn to face it, hold W until the
 * bench answers. The loop runs inside the page because the walker is stepped by
 * the render loop, and software rendering here is a few frames a second.
 */
const walkToBench = (page: import('@playwright/test').Page) =>
  page.evaluate(async (to) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setPlayerCamera();
    const at = shell.player();
    const yaw = Math.atan2(-(to.x - at.x), -(to.z - at.z));
    let delta = yaw - at.yaw;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    shell.look(-delta / 0.0022, 0);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    const started = performance.now();
    let frames = 0;
    await new Promise<void>((resolve) => {
      const tick = (): void => {
        frames += 1;
        if (shell.player().mode === 'bench' || frames >= 900 || performance.now() - started > 120_000) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
    return { frames, ms: Math.round(performance.now() - started), at: shell.player() };
  }, MAT);

test('T-BENCH: standing at the bench is the whole condition, and the lens is the only thing that moves', async ({
  page,
}) => {
  await open(page);
  const start = await player(page);
  expect(start.camera, 'the page still boots into a preset').toBe('preset');
  expect((await state(page)).mode, 'the game says walk before he walks').toBe('walk');

  const arrived = await walkToBench(page);
  expect(arrived.at.mode, 'the bench answers on arrival, with no tape and no keypress').toBe('bench');
  expect((await state(page)).mode, 'the debug state agrees with the page').toBe('bench');

  await page.waitForFunction(
    () => (window as unknown as { __shell: Shell }).__shell.player().fov <= 34.5,
    undefined,
    { polling: 100, timeout: 30_000 },
  );
  const atBench = await player(page);
  expect(atBench.fov).toBeCloseTo(34, 0);
  expect(atBench.x).toBeCloseTo(arrived.at.x, 6);
  expect(atBench.z).toBeCloseTo(arrived.at.z, 6);
  expect(Math.hypot(atBench.x - MAT.x, atBench.z - MAT.z), 'he is inside the 1.2 m reach').toBeLessThan(1.2);

  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', bubbles: true })));
  await page.waitForFunction(
    () => (window as unknown as { __shell: Shell }).__shell.player().mode === 'walk',
    undefined,
    { polling: 100, timeout: 60_000 },
  );
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS', bubbles: true })));
  const away = await player(page);
  expect(away.mode).toBe('walk');
  expect((await state(page)).mode).toBe('walk');
  await page.waitForFunction(
    () => (window as unknown as { __shell: Shell }).__shell.player().fov >= 59.5,
    undefined,
    { polling: 100, timeout: 30_000 },
  );
  expect((await player(page)).fov).toBeCloseTo(60, 0);
});

test('T-BENCH: the bench frame, at the M1 viewports, from his eye at the bench lens', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await open(page);
  await walkToBench(page);
  await page.waitForFunction(
    () => (window as unknown as { __shell: Shell }).__shell.player().fov <= 34.5,
    undefined,
    { polling: 100, timeout: 60_000 },
  );
  // A person standing at the bench looks down at it. The camera's position and
  // fov are the game's; the pitch is his, aimed at the mat, because a level gaze
  // from 1.2 m sees the wall above the bench, not the bench.
  const at = await page.evaluate((mat) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const eye = shell.player();
    const dx = mat.x - eye.x;
    const dz = mat.z - eye.z;
    const yaw = Math.atan2(-dx, -dz);
    let turn = yaw - eye.yaw;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    shell.look(-turn / 0.0022, 0);
    const pitch = -Math.atan2(1.62 - 0.9, Math.hypot(dx, dz));
    shell.look(0, -pitch / 0.0022);
    return shell.player();
  }, MAT);
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  const dir = path.join('tests', 'visual', 'shots', 't3.2', testInfo.project.name);
  await page.screenshot({ path: path.join(dir, 'bench.png') });
  console.log(`[bench-frame] ${JSON.stringify({ ...at, viewport: page.viewportSize(), shot: path.join(dir, 'bench.png') })}`);
  expect(at.mode).toBe('bench');
  expect(at.fov).toBeCloseTo(34, 0);
});
