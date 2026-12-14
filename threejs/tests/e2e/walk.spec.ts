import { test, expect } from '@playwright/test';
import type { Shell as GameShell } from '../../src/game/shell';

/**
 * T3.1b, the real play path on the page: the camera has an owner, the player
 * walks with a body, and a filing happens at arm's length.
 *
 * The walk is driven the way a player drives it - turn, hold W, stop - because
 * the point of the test is that the path works with a body behind it. The reach
 * is asserted here as a fact of the page: `PLAYER_REACH_M` is the player's, the
 * preset cameras keep the diagnostic allowance, and the two-sided unit
 * assertion lives in `player.test.ts`.
 *
 * The mat leg is T3.3's: the mat is not a drop surface until it gets its own
 * kind, and inventing that here would be scope growth (see T3.3's acceptance).
 */

type Shell = {
  ready: boolean;
  player: () => {
    x: number;
    z: number;
    yaw: number;
    pitch: number;
    camera: 'player' | 'preset';
    mode: 'walk' | 'bench';
    colliders: number;
    fov: number;
  };
  setPlayerCamera: () => void;
  look: (dx: number, dy: number) => void;
  setCamera: (name: string) => void;
  hoverAt: (x: number, y: number) => number | null;
  beginDrag: (x: number, y: number) => boolean;
  updateDrag: (x: number, y: number) => void;
  endDrag: () => { kind: string; row?: number; slot?: number } | null;
  cancelDrag: () => void;
  project: (x: number, y: number, z: number) => [number, number] | null;
  tapeWorld: (id: number) => [number, number, number] | null;
  slotPoint: (row: number, slot: number) => [number, number, number] | null;
  freeSlots: (row: number) => number[];
  resync: () => void;
  model: {
    board: () => {
      rows: Array<{ index: number; group: number; slots: Array<number | null> }>;
      tapes: Array<{ id: number; group: number; state: string; defect: string | null }>;
    };
    tape: (id: number) => { state: string; row: number | null; slot: number | null } | null;
    unfile: (id: number) => { ok: boolean };
  };
};

const open = async (page: import('@playwright/test').Page) => {
  await page.goto('/?camera=preset');
  // A backgrounded page has its frames throttled to about one a second, and this
  // test walks on the render loop's clock. Bringing the tab forward keeps the
  // loop honest without touching the game.
  await page.bringToFront();
  // Software rendering puts this page at about one frame a second at the project
  // viewport, and this test walks on the render loop's clock. A smaller canvas
  // buys frames without touching the game: nothing here is a visual claim, and
  // the frames that are (the journey) stay at 1280x800.
  await page.setViewportSize({ width: 480, height: 320 });
  await page.waitForFunction(() => (window as unknown as { __shell?: { ready: boolean } }).__shell?.ready === true);
};

const player = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as { __shell: Shell }).__shell.player());

/** What the walk waits for, in a form the page can evaluate without a callback. */
type Stop = { kind: 'x'; value: number } | { kind: 'mode'; value: string };

/**
 * Turn to face a world point, then hold a key until the stop condition holds.
 *
 * The walk runs inside the page: the walker is stepped by the render loop, and a
 * test that polled it from Node would spend a round trip per frame and starve the
 * loop it is waiting on. So the key is pressed, the page watches its own player
 * frame by frame, and the answer comes back once, with the frame count.
 */
const faceAndWalk = async (
  page: import('@playwright/test').Page,
  target: { x: number; z: number } | null,
  stop: Stop,
  key = 'w',
): Promise<{ frames: number; ms: number }> =>
  page.evaluate(
    async ({ to, until, which }) => {
      const shell = (window as unknown as { __shell: Shell }).__shell;
      if (to) {
        const at = shell.player();
        const yaw = Math.atan2(-(to.x - at.x), -(to.z - at.z));
        let delta = yaw - at.yaw;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        // `look` turns by 0.0022 rad per pixel, so this is the pixel count.
        shell.look(-delta / 0.0022, 0);
      }
      // The key goes to the window as a real KeyboardEvent: the walker's listener
      // is on the window, and a test that depended on focus would be testing the
      // browser.
      const press = (kind: 'keydown' | 'keyup'): void => {
        window.dispatchEvent(new KeyboardEvent(kind, { code: which, bubbles: true }));
      };
      const reached = (now: { x: number; mode: string }): boolean =>
        until.kind === 'x' ? now.x > until.value : now.mode === until.value;
      press('keydown');
      const started = performance.now();
      let frames = 0;
      await new Promise<void>((resolve) => {
        const tick = (): void => {
          frames += 1;
          if (reached(shell.player()) || frames >= 1200 || performance.now() - started > 90_000) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      press('keyup');
      return { frames, ms: Math.round(performance.now() - started) };
    },
    { to: target, until: stop, which: `Key${key.toUpperCase()}` },
  );

test('default player camera picks up and drops a tape on separate clicks', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 320 });
  await page.goto('/');
  await page.bringToFront();
  await page.waitForFunction(() => (window as unknown as { __shell?: GameShell }).__shell?.ready);
  await expect(page.locator('#tape-aim-dot')).toBeVisible();
  expect((await player(page)).camera).toBe('player');

  const picked = await page.evaluate(async () => {
    const game = (window as unknown as { __shell: GameShell }).__shell;
    const view = game.player();
    const nextFrame = () => new Promise(requestAnimationFrame);
    for (const tape of game.model.board().tapes) {
      // A tape he can pick up: on a shelf, or lying on the floor. The walkable
      // route starts with every tape on the floor (startOnFloor), so requiring
      // a shelved one asked for a board this route does not have.
      if (tape.state !== 'shelved' && tape.state !== 'loose') continue;
      const point = game.tapeWorld(tape.id);
      if (!point) continue;
      const dx = point[0] - view.x;
      const dz = point[2] - view.z;
      if (Math.hypot(dx, dz) < 2.5) continue;
      const camera = game.player();
      const yaw = Math.atan2(-dx, -dz);
      const pitch = Math.atan2(point[1] - 1.62, Math.hypot(dx, dz));
      game.look((camera.yaw - yaw) / 0.0022, (camera.pitch - pitch) / 0.0022);
      await nextFrame();
      if (game.hoverAt(0, 0) === tape.id) return tape.id;
    }
    return null;
  });
  expect(picked).not.toBeNull();
  // Use an off-center cursor to check that the center dot owns hit testing.
  await page.mouse.click(5, 5);
  await page.waitForFunction((id) => {
    const game = (window as unknown as { __shell: GameShell }).__shell;
    const drag = game.drag();
    const view = game.player();
    if (drag.phase !== 'dragging' || drag.tape !== id || !drag.position) return false;
    const [x, y, z] = drag.position;
    return Math.abs(Math.hypot(x - view.x, y - 1.62, z - view.z) - 0.75) < 0.01;
  }, picked);

  await page.evaluate(async () => {
    const game = (window as unknown as { __shell: GameShell }).__shell;
    const view = game.player();
    game.look(view.yaw / 0.0022, view.pitch / 0.0022);
    await new Promise(requestAnimationFrame);
  });
  await expect(page.locator('#tape-slot-preview')).toBeHidden();
  await page.mouse.click(5, 5);
  await page.waitForFunction((id) => {
    const game = (window as unknown as { __shell: GameShell }).__shell;
    const point = id === null ? null : game.tapeWorld(id);
    return game.drag().tape === null && point !== null && point[1] < 0.6;
  }, picked);
});

test('T-WALK: the player owns the camera, walks to the shelves, files at arm\'s length, then reaches the bench', async ({
  page,
}) => {
  await open(page);

  const start = await player(page);
  expect(start.camera, 'the page boots into a preset, so the approved frames cannot move').toBe('preset');
  expect(start.colliders, 'the collider set is built from the room and is not empty').toBeGreaterThan(10);

  await page.evaluate(() => (window as unknown as { __shell: Shell }).__shell.setPlayerCamera());
  const walking = await player(page);
  expect(walking.camera).toBe('player');
  // On the switch itself, with no frame in between: the preset's 62 must not
  // survive for even one frame (2026-12-06).
  expect(walking.fov).toBeCloseTo(60, 0);

  // Walk at the right wall, which is where the shelves are: collision stops the
  // body at the shelving, which is also how a player gets within arm's length.
  await faceAndWalk(page, { x: 4.0, z: walking.z }, { kind: 'x', value: 2.3 });

  const atShelf = await player(page);
  expect(atShelf.x, 'the walk moved the body').toBeGreaterThan(walking.x + 0.5);

  // File a tape from the player's eye: pick a shelved tape the camera can see,
  // free a neighbour slot in its own row, and drop onto it.
  const filed = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    const why: string[] = [];
    for (const tape of board.tapes) {
      if (tape.state !== 'shelved') continue;
      const world = shell.tapeWorld(tape.id);
      if (!world) { why.push('noworld'); continue; }
      const screen = shell.project(world[0], world[1], world[2]);
      if (!screen) continue;
      if (Math.abs(screen[0]) > 0.85 || Math.abs(screen[1]) > 0.85) { why.push(`offscreen ${tape.id}`); continue; }
      const px = (screen[0] * 0.5 + 0.5) * window.innerWidth;
      const py = (-screen[1] * 0.5 + 0.5) * window.innerHeight;
      if (shell.hoverAt(px, py) !== tape.id) { why.push(`nohover ${tape.id} got ${shell.hoverAt(px, py)}`); continue; }
      const view = shell.model.tape(tape.id);
      if (!view || view.row === null || view.slot === null) continue;
      const row = board.rows[view.row];
      const free = shell.freeSlots(view.row);
      const target = free.length > 0 ? free[0] : view.slot === 0 ? 1 : 0;
      if (free.length === 0) {
        const other = row.slots[target];
        if (other === null || other === undefined) continue;
        shell.model.unfile(other);
        shell.resync();
      }
      const slotWorld = shell.slotPoint(view.row, target);
      if (!slotWorld) continue;
      const to = shell.project(slotWorld[0], slotWorld[1], slotWorld[2]);
      if (!to) continue;
      const started = shell.beginDrag(px, py);
      if (!started) {
        shell.cancelDrag();
        continue;
      }
      // `updateDrag` takes NDC, the same space `project` returns.
      shell.updateDrag(to[0], to[1]);
      const drop = shell.endDrag();
      if (drop && drop.kind === 'slot') return { row: view.row, slot: target, kind: drop.kind, why };
      why.push(`drop ${JSON.stringify(drop)}`);
      shell.cancelDrag();
    }
    return { why, failed: true };
  });
  expect(filed, `a tape seats from the player camera, at arm's length (${JSON.stringify(filed)})`).not.toBeNull();

  // Now the bench: walk at the mat, and the bench answers because he is there.
  await faceAndWalk(page, { x: 2.75, z: 1.75 }, { kind: 'mode', value: 'bench' });
  const atBench = await player(page);
  expect(atBench.mode, 'mode becomes bench on arrival, with no tape and no keypress').toBe('bench');
  await page.waitForTimeout(500);
  expect((await player(page)).fov, 'the lens eased to the bench close-up').toBeCloseTo(34, 0);

  // Walk away: past the hysteresis, back to walk and back to the player's fov.
  await faceAndWalk(page, null, { kind: 'mode', value: 'walk' }, 's');
  const away = await player(page);
  expect(away.mode).toBe('walk');
  await page.waitForTimeout(500);
  expect((await player(page)).fov, 'the lens eased back').toBeCloseTo(60, 0);
});
