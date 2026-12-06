import { test, expect } from '@playwright/test';

/**
 * T-SHELL (T2.7): the join, proven through the page.
 *
 * The claim is not that the model works or that the drag works - T2.1 and T2.3
 * proved those separately. It is that the two are one system: a drag through
 * the game page into a real row moves `model.progress()` by exactly one filing,
 * a misfile seats silently and moves it by zero, and the model's occupancy
 * agrees with the instance matrices the page rendered.
 */

type Vec3 = [number, number, number];
type Shell = {
  ready: boolean;
  setCamera: (name: string) => void;
  hoverAt: (x: number, y: number) => number | null;
  beginDrag: (x: number, y: number) => boolean;
  updateDrag: (x: number, y: number) => void;
  endDrag: () => { kind: string; row?: number; slot?: number } | null;
  drag: () => { phase: string; sounds: string[]; aim: [number, number, number] | null };
  project: (x: number, y: number, z: number) => [number, number] | null;
  tapeWorld: (id: number) => Vec3 | null;
  slotPoint: (row: number, slot: number) => Vec3 | null;
  tapeMatrix: (id: number) => number[];
  input: () => { mode: string; held: number | null; pointerLocked: boolean };
  freeSlots: (row: number) => number[];
  tray: () => { slots: Array<number | null> };
  trayLoad: (id: number) => 'loaded' | 'full' | 'already' | 'refused';
  trayDragOut: (slot: number, x: number, y: number) => boolean;
  cancelDrag: () => void;
  model: {
    progress: () => { correct: number; total: number; percent: number };
    rowState: (index: number) => { filled: number; correct: number };
    board: () => {
      rows: Array<{ index: number; group: number; slots: Array<number | null> }>;
      tapes: Array<{ id: number; group: number; state: string; defect: string | null }>;
    };
    tape: (id: number) => { state: string; row: number | null; slot: number | null } | null;
  };
};

const idle = async (page: import('@playwright/test').Page) => {
  await page.waitForFunction(
    () => (window as unknown as { __shell: Shell }).__shell.drag().phase === 'idle',
    undefined,
    { polling: 50, timeout: 20_000 },
  );
};

const open = async (page: import('@playwright/test').Page) => {
  await page.goto('/?camera=preset');
  await page.waitForFunction(() => (window as unknown as { __shell?: { ready: boolean } }).__shell?.ready === true);
};

test('T-SHELL: a correct filing through the page moves progress by exactly 1/512', async ({ page }) => {
  await open(page);

  const setup = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    const cameras = ['01_room', '02_pile', '04_shelf', '06_backright', '05_macro'];
    const onScreen = (p: [number, number]): boolean => Math.abs(p[0]) <= 0.85 && Math.abs(p[1]) <= 0.85;
    // Pick where the tape can be grabbed, aim where the slot can be reached. A
    // drag survives a camera change, and a player who picks a tape up turns to
    // the shelf before letting go. Requiring both points on one screen was a
    // single-camera assumption this board does not satisfy (2026-12-06).
    for (const tape of board.tapes) {
      if (tape.state !== 'loose' || tape.defect !== null) continue;
      const row = board.rows.find((entry) => entry.group === tape.group && entry.slots.includes(null));
      if (!row) continue;
      const slot = row.slots.indexOf(null);
      const world = shell.tapeWorld(tape.id);
      const slotWorld = shell.slotPoint(row.index, slot);
      if (!world || !slotWorld) continue;
      for (const fromCamera of cameras) {
        shell.setCamera(fromCamera);
        const a = shell.project(...world);
        if (!a || !onScreen(a)) continue;
        if (shell.hoverAt(a[0], a[1]) !== tape.id) continue;
        for (const toCamera of cameras) {
          shell.setCamera(toCamera);
          const b = shell.project(...slotWorld);
          if (!b || !onScreen(b)) continue;
          // The candidate has to pass the drop's own aim, not a projection of
          // it: aim at the slot and keep it only if the ray lands on the slot.
          shell.setCamera(fromCamera);
          if (!shell.beginDrag(a[0], a[1])) continue;
          shell.setCamera(toCamera);
          shell.updateDrag(b[0], b[1]);
          const aim = shell.drag().aim;
          shell.cancelDrag();
          if (!aim) continue;
          if (Math.hypot(aim[0] - slotWorld[0], aim[1] - slotWorld[1], aim[2] - slotWorld[2]) > 0.001) continue;
          return {
            tape: tape.id,
            row: row.index,
            slot,
            from: { camera: fromCamera, ndc: a },
            to: { camera: toCamera, ndc: b },
            toWorld: slotWorld,
            progress: shell.model.progress(),
            rowState: shell.model.rowState(row.index),
          };
        }
      }
    }
    return null;
  });
  expect(setup, 'a loose sound tape the camera can pick, and its own row it can aim at').not.toBeNull();

  const result = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.from.camera);
    const started = shell.beginDrag(plan.from.ndc[0], plan.from.ndc[1]);
    shell.setCamera(plan.to.camera);
    shell.updateDrag(plan.to.ndc[0], plan.to.ndc[1]);
    const drop = shell.endDrag();
    return { started, drop, progress: shell.model.progress(), rowState: shell.model.rowState(plan.row) };
  }, setup!);

  expect(result.started).toBe(true);
  expect(result.drop!.kind).toBe('slot');
  expect(result.drop!.row).toBe(setup!.row);
  expect(result.drop!.slot).toBe(setup!.slot);

  await page.waitForFunction(
    () => (window as unknown as { __shell: Shell }).__shell.drag().phase === 'idle',
    undefined,
    { polling: 50, timeout: 20_000 },
  );

  const after = await page.evaluate(
    (plan) => {
      const shell = (window as unknown as { __shell: Shell }).__shell;
      const tape = shell.model.tape(plan.tape);
      return { progress: shell.model.progress(), rowState: shell.model.rowState(plan.row), tape, matrix: shell.tapeMatrix(plan.tape) };
    },
    setup!,
  );

  // One filing, counted by the model, not by the page's own counter.
  expect(after.progress.correct).toBe(setup!.progress.correct + 1);
  expect(after.progress.total).toBe(512);
  expect(after.progress.correct / after.progress.total - setup!.progress.correct / setup!.progress.total).toBeCloseTo(1 / 512, 12);
  expect(after.rowState.filled).toBe(setup!.rowState.filled + 1);
  expect(after.rowState.correct).toBe(setup!.rowState.correct + 1);
  expect(after.tape).toMatchObject({ state: 'shelved', row: setup!.row, slot: setup!.slot });
  // The model's occupancy and the rendered matrix are the same place.
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(after.matrix[12 + axis] - setup!.toWorld[axis])).toBeLessThan(1e-6);
  }
});

test('T-SHELL: a misfile seats silently and moves progress by zero', async ({ page }) => {
  await open(page);

  const setup = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    const cameras = ['01_room', '02_pile', '04_shelf', '06_backright', '05_macro'];
    const onScreen = (p: [number, number]): boolean => Math.abs(p[0]) <= 0.85 && Math.abs(p[1]) <= 0.85;
    for (const tape of board.tapes) {
      if (tape.state !== 'loose' || tape.defect !== null) continue;
      const row = board.rows.find((entry) => entry.group !== tape.group && entry.slots.includes(null));
      if (!row) continue;
      const slot = row.slots.indexOf(null);
      const world = shell.tapeWorld(tape.id);
      const slotWorld = shell.slotPoint(row.index, slot);
      if (!world || !slotWorld) continue;
      for (const fromCamera of cameras) {
        shell.setCamera(fromCamera);
        const a = shell.project(...world);
        if (!a || !onScreen(a)) continue;
        if (shell.hoverAt(a[0], a[1]) !== tape.id) continue;
        for (const toCamera of cameras) {
          shell.setCamera(toCamera);
          const b = shell.project(...slotWorld);
          if (!b || !onScreen(b)) continue;
          shell.setCamera(fromCamera);
          if (!shell.beginDrag(a[0], a[1])) continue;
          shell.setCamera(toCamera);
          shell.updateDrag(b[0], b[1]);
          const aim = shell.drag().aim;
          shell.cancelDrag();
          if (!aim) continue;
          if (Math.hypot(aim[0] - slotWorld[0], aim[1] - slotWorld[1], aim[2] - slotWorld[2]) > 0.001) continue;
          return {
            tape: tape.id,
            row: row.index,
            slot,
            from: { camera: fromCamera, ndc: a },
            to: { camera: toCamera, ndc: b },
            progress: shell.model.progress(),
            rowState: shell.model.rowState(row.index),
          };
        }
      }
    }
    return null;
  });
  expect(setup, 'a loose tape and a row of another group with a free slot').not.toBeNull();

  const result = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    // The sound log is the page's whole session, so a misfile is only silent if
    // the slice from before this drag to after it is empty of refusals.
    const before = shell.drag().sounds.length;
    shell.setCamera(plan.from.camera);
    shell.beginDrag(plan.from.ndc[0], plan.from.ndc[1]);
    shell.setCamera(plan.to.camera);
    shell.updateDrag(plan.to.ndc[0], plan.to.ndc[1]);
    const drop = shell.endDrag();
    const sounds = shell.drag().sounds.slice(before);
    return { drop, sounds };
  }, setup!);

  expect(result.drop!.kind).toBe('slot');
  await page.waitForFunction(
    () => (window as unknown as { __shell: Shell }).__shell.drag().phase === 'idle',
    undefined,
    { polling: 50, timeout: 20_000 },
  );

  const after = await page.evaluate(
    (plan) => {
      const shell = (window as unknown as { __shell: Shell }).__shell;
      return { progress: shell.model.progress(), rowState: shell.model.rowState(plan.row), tape: shell.model.tape(plan.tape) };
    },
    setup!,
  );

  // Seated, and counted as nothing: a misfile is silent acceptance. The slice
  // above is this drag alone: no refusal and no tuck.
  expect(result.sounds).not.toContain('invalid');
  expect(result.sounds).not.toContain('tuck');
  // This test asserts "nothing changed", which would also be true if the model
  // never counted anything at all. It is only meaningful paired with the
  // correct-filing test above, which proves the counter does move.
  expect(after.tape).toMatchObject({ state: 'shelved', row: setup!.row, slot: setup!.slot });
  expect(after.rowState.filled).toBe(setup!.rowState.filled + 1);
  expect(after.rowState.correct).toBe(setup!.rowState.correct);
  expect(after.progress.correct).toBe(setup!.progress.correct);
});

test('T-SHELL: a tape moves between rows through the tray, and each filing is counted once', async ({ page }) => {
  await open(page);

  // The tray path, which is how a tape changes rows once its own row is full.
  // This board is not full at the start (143 tapes are loose and 143 slots are
  // free, spread over all 64 rows), so the journey is proven in the shape the
  // board can actually reach: a tape is seated in a wrong row, lifted back into
  // the tray, and filed into its own row. A misfile counts nothing, the correct
  // filing counts one, and the tape ends where the model says it is.
  const setup = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    const cameras = ['01_room', '02_pile', '04_shelf', '06_backright', '05_macro'];
    const onScreen = (p: [number, number]): boolean => Math.abs(p[0]) <= 0.85 && Math.abs(p[1]) <= 0.85;
    for (const loose of board.tapes) {
      if (loose.defect !== null) continue;
      const at = shell.model.tape(loose.id);
      if (!at || at.state !== 'loose') continue;
      const homeRow = board.rows.find((row) => row.group === loose.group && row.slots.includes(null));
      if (!homeRow) continue;
      const wrongRow = board.rows.find((row) => row.group !== loose.group && row.slots.includes(null));
      if (!wrongRow) continue;
      const homeSlot = homeRow.slots.indexOf(null);
      const wrongSlot = wrongRow.slots.indexOf(null);
      const world = shell.tapeWorld(loose.id);
      const wrongPoint = shell.slotPoint(wrongRow.index, wrongSlot);
      const homePoint = shell.slotPoint(homeRow.index, homeSlot);
      if (!world || !wrongPoint || !homePoint) continue;
      for (const fromCamera of cameras) {
        shell.setCamera(fromCamera);
        const aPoint = shell.project(...world);
        if (!aPoint || !onScreen(aPoint)) continue;
        if (shell.hoverAt(aPoint[0], aPoint[1]) !== loose.id) continue;
        for (const toCamera of cameras) {
          shell.setCamera(toCamera);
          const wPoint = shell.project(...wrongPoint);
          const hPoint = shell.project(...homePoint);
          if (!wPoint || !hPoint) continue;
          if (!onScreen(wPoint) || !onScreen(hPoint)) continue;
          // Both targets have to pass the drop's own aim: aim at each and keep
          // the candidate only if the ray lands on that slot.
          const aimsAt = (point: [number, number], target: [number, number, number]): boolean => {
            shell.setCamera(fromCamera);
            if (!shell.beginDrag(aPoint[0], aPoint[1])) return false;
            shell.setCamera(toCamera);
            shell.updateDrag(point[0], point[1]);
            const aim = shell.drag().aim;
            shell.cancelDrag();
            if (!aim) return false;
            return Math.hypot(aim[0] - target[0], aim[1] - target[1], aim[2] - target[2]) <= 0.001;
          };
          if (!aimsAt(wPoint, wrongPoint)) continue;
          if (!aimsAt(hPoint, homePoint)) continue;
          return {
            loose: loose.id,
            wrongRow: wrongRow.index,
            wrongSlot,
            homeRow: homeRow.index,
            homeSlot,
            from: { camera: fromCamera, ndc: aPoint },
            to: { camera: toCamera, ndc: wPoint, homeNdc: hPoint },
            progress: shell.model.progress(),
            wrongRowState: shell.model.rowState(wrongRow.index),
            homeRowState: shell.model.rowState(homeRow.index),
          };
        }
      }
    }
    return null;
  });
  expect(setup, 'a loose tape with a free slot in its own row and a free slot in another row').not.toBeNull();

  // 1. The tape is seated in a row that is not its own: a misfile, silent.
  const first = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.from.camera);
    const started = shell.beginDrag(plan.from.ndc[0], plan.from.ndc[1]);
    shell.setCamera(plan.to.camera);
    shell.updateDrag(plan.to.ndc[0], plan.to.ndc[1]);
    return { started, drop: shell.endDrag() };
  }, setup!);
  expect(first.started).toBe(true);
  expect(first.drop).toMatchObject({ kind: 'slot', row: setup!.wrongRow, slot: setup!.wrongSlot });
  await idle(page);

  const seated = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    return { tape: shell.model.tape(plan.loose), progress: shell.model.progress() };
  }, setup!);
  expect(seated.tape).toMatchObject({ state: 'shelved', row: setup!.wrongRow, slot: setup!.wrongSlot });
  expect(seated.progress.correct).toBe(setup!.progress.correct); // a misfile counts nothing

  // 2. The tape is lifted back into the tray, which frees the slot it took.
  const lifted = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.to.camera);
    const outcome = shell.trayLoad(plan.loose);
    return { outcome, tray: shell.tray(), tape: shell.model.tape(plan.loose), free: shell.freeSlots(plan.wrongRow) };
  }, setup!);
  expect(lifted.outcome).toBe('loaded');
  expect(lifted.tray.slots[0]).toBe(setup!.loose);
  expect(lifted.tape).toMatchObject({ state: 'loose' });
  expect(lifted.free).toContain(setup!.wrongSlot);

  // 3. Out of the tray and into its own row: the filing that counts.
  const filed = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.to.camera);
    const started = shell.trayDragOut(0, plan.to.homeNdc[0], plan.to.homeNdc[1]);
    shell.updateDrag(plan.to.homeNdc[0], plan.to.homeNdc[1]);
    return { started, drop: shell.endDrag(), tray: shell.tray() };
  }, setup!);
  expect(filed.started).toBe(true);
  expect(filed.drop).toMatchObject({ kind: 'slot', row: setup!.homeRow, slot: setup!.homeSlot });
  expect(filed.tray.slots.every((slot) => slot === null)).toBe(true);
  await idle(page);

  const after = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    return {
      progress: shell.model.progress(),
      tape: shell.model.tape(plan.loose),
      wrongRowState: shell.model.rowState(plan.wrongRow),
      homeRowState: shell.model.rowState(plan.homeRow),
      tray: shell.tray(),
      matrix: shell.tapeMatrix(plan.loose),
      homePoint: shell.slotPoint(plan.homeRow, plan.homeSlot),
    };
  }, setup!);

  // One correct filing, counted by the model, not by the page's own counter.
  expect(after.progress.correct).toBe(setup!.progress.correct + 1);
  expect(after.progress.total).toBe(512);
  expect(after.tape).toMatchObject({ state: 'shelved', row: setup!.homeRow, slot: setup!.homeSlot });
  expect(after.homeRowState.correct).toBe(setup!.homeRowState.correct + 1);
  expect(after.homeRowState.filled).toBe(setup!.homeRowState.filled + 1);
  expect(after.wrongRowState.filled).toBe(setup!.wrongRowState.filled);
  expect(after.wrongRowState.correct).toBe(setup!.wrongRowState.correct);
  expect(after.tray.slots.every((slot) => slot === null)).toBe(true);
  // The rendered instance sits where the model says the tape is.
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(after.matrix[12 + axis] - after.homePoint![axis])).toBeLessThan(1e-6);
  }
});

test('T-SHELL: a cancel puts a defective tape back, and a pointer that leaves cancels', async ({ page }) => {
  await open(page);

  // The verifier's data-corruption case: cancelling a defective tape out of its
  // slot. The filing rule refuses that tape, so a cancel that re-files would
  // leave the model loose, the slot free and the matrix on the slot centre -
  // and a second tape could be filed into it.
  const setup = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    for (const tape of board.tapes) {
      if (tape.defect === null) continue;
      const at = shell.model.tape(tape.id);
      if (!at || at.state !== 'shelved' || at.row === null || at.slot === null) continue;
      for (const camera of ['01_room', '02_pile', '04_shelf', '06_backright', '05_macro']) {
        shell.setCamera(camera);
        const world = shell.tapeWorld(tape.id);
        if (!world) continue;
        const point = shell.project(...world);
        if (!point) continue;
        if (Math.abs(point[0]) > 0.85 || Math.abs(point[1]) > 0.85) continue;
        if (shell.hoverAt(point[0], point[1]) !== tape.id) continue;
        return { camera, tape: tape.id, row: at.row, slot: at.slot, point };
      }
    }
    return null;
  });
  expect(setup, 'a defective seated tape the camera can pick').not.toBeNull();

  const result = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.camera);
    const started = shell.beginDrag(plan.point[0], plan.point[1]);
    shell.updateDrag(plan.point[0] + 0.25, plan.point[1] + 0.2);
    shell.cancelDrag();
    const tape = shell.model.tape(plan.tape);
    const matrix = shell.tapeMatrix(plan.tape);
    const slot = shell.slotPoint(plan.row, plan.slot)!;
    return { started, tape, matrix, slot, phase: shell.drag().phase, free: shell.freeSlots(plan.row) };
  }, setup!);

  expect(result.started).toBe(true);
  // Back in its slot in the model, and the matrix is on the slot centre.
  expect(result.tape).toMatchObject({ state: 'shelved', row: setup!.row, slot: setup!.slot });
  expect(result.free).not.toContain(setup!.slot);
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(result.matrix[12 + axis] - result.slot[axis])).toBeLessThan(1e-6);
  }
  expect(result.phase).toBe('idle');

  // A pointer that leaves the canvas mid-drag is a cancel, not a release.
  const left = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.camera);
    const started = shell.beginDrag(plan.point[0], plan.point[1]);
    shell.updateDrag(plan.point[0] + 0.3, plan.point[1] + 0.25);
    const canvas = document.querySelector('canvas') as HTMLCanvasElement;
    canvas.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }));
    const tape = shell.model.tape(plan.tape);
    const free = shell.freeSlots(plan.row);
    const matrix = shell.tapeMatrix(plan.tape);
    return { started, tape, free, matrix, phase: shell.drag().phase, slot: shell.slotPoint(plan.row, plan.slot)! };
  }, setup!);
  expect(left.started).toBe(true);
  expect(left.phase).toBe('idle');
  expect(left.tape).toMatchObject({ state: 'shelved', row: setup!.row, slot: setup!.slot });
  expect(left.free).not.toContain(setup!.slot);
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(left.matrix[12 + axis] - left.slot[axis])).toBeLessThan(1e-6);
  }
});

test('T-SHELL: after a real invalid click the tape is still in the hand, and Escape puts it back', async ({ page }) => {
  await open(page);
  const size = page.viewportSize()!;

  const setup = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    for (const tape of board.tapes) {
      if (tape.defect !== null) continue;
      const at = shell.model.tape(tape.id);
      if (!at || at.state !== 'shelved' || at.row === null || at.slot === null) continue;
      for (const camera of ['01_room', '02_pile', '04_shelf', '06_backright', '05_macro']) {
        shell.setCamera(camera);
        const world = shell.tapeWorld(tape.id);
        if (!world) continue;
        const point = shell.project(...world);
        if (!point) continue;
        if (Math.abs(point[0]) > 0.7 || Math.abs(point[1]) > 0.7) continue;
        if (shell.hoverAt(point[0], point[1]) !== tape.id) continue;
        // The empty point is chosen by the page's own drop rule: start the drag
        // and ask what a release there would do. Only a 'return' is empty air -
        // a point over the desk or a row is a real target and ends the drag
        // legitimately, which is why the first version of this test read
        // 'settling' instead of 'dragging'.
        let empty: number[] | null = null;
        for (const candidate of [
          [0.95, 0.9], [0.9, -0.9], [-0.95, 0.9], [0.95, 0.0],
          [-0.9, -0.9], [0.0, 0.95], [-0.6, 0.95], [0.6, -0.95],
        ]) {
          if (shell.beginDrag(point[0], point[1]) !== true) continue;
          shell.updateDrag(candidate[0], candidate[1]);
          const probe = shell.endDrag();
          shell.cancelDrag();
          if (probe && probe.kind === 'return') {
            empty = candidate;
            break;
          }
        }
        if (empty === null) continue;
        return { camera, tape: tape.id, row: at.row, slot: at.slot, point, empty };
      }
    }
    return null;
  });
  expect(setup, 'a sound seated tape the camera can pick').not.toBeNull();

  const toClient = (point: number[]) => ({
    x: ((point[0] + 1) / 2) * size.width,
    y: ((1 - point[1]) / 2) * size.height,
  });
  const onTape = toClient(setup!.point);
  const emptyAt = toClient(setup!.empty);

  // A real pointer: press on the tape, move to empty air, release. This is the
  // sequence the verifier broke - the release must not end the drag.
  await page.mouse.move(onTape.x, onTape.y);
  await page.mouse.down();
  await page.mouse.move(emptyAt.x, emptyAt.y, { steps: 4 });
  await page.mouse.up();

  const held = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    return { phase: shell.drag().phase, sounds: shell.drag().sounds, input: shell.input() };
  });
  expect(held.phase).toBe('dragging');
  expect(held.sounds).toContain('invalid');
  // The input layer must still be in drag mode, or Escape has nothing to cancel.
  expect(held.input.mode).toBe('drag');

  // Escape still reaches a cancel, because the input layer was never told the
  // drag had ended.
  await page.keyboard.press('Escape');
  const after = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const slot = shell.slotPoint(plan.row, plan.slot)!;
    const matrix = shell.tapeMatrix(plan.tape);
    return {
      phase: shell.drag().phase,
      tape: shell.model.tape(plan.tape),
      matrix,
      slot,
      free: shell.freeSlots(plan.row),
    };
  }, setup!);

  expect(after.phase).toBe('idle');
  expect(after.tape).toMatchObject({ state: 'shelved', row: setup!.row, slot: setup!.slot });
  expect(after.free).not.toContain(setup!.slot);
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(after.matrix[12 + axis] - after.slot[axis])).toBeLessThan(1e-6);
  }
});
