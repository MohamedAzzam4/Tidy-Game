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
  drag: () => { phase: string; sounds: string[] };
  project: (x: number, y: number, z: number) => [number, number];
  tapeWorld: (id: number) => Vec3 | null;
  slotPoint: (row: number, slot: number) => Vec3 | null;
  tapeMatrix: (id: number) => number[];
  freeSlots: (row: number) => number[];
  tray: () => { slots: Array<number | null> };
  trayLoad: (id: number) => 'loaded' | 'full' | 'already' | 'refused';
  trayDragOut: (slot: number, x: number, y: number) => boolean;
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
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __shell?: { ready: boolean } }).__shell?.ready === true);
};

test('T-SHELL: a correct filing through the page moves progress by exactly 1/512', async ({ page }) => {
  await open(page);

  const setup = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    for (const tape of board.tapes) {
      if (tape.state !== 'loose' || tape.defect !== null) continue;
      const row = board.rows.find((entry) => entry.group === tape.group && entry.slots.includes(null));
      if (!row) continue;
      const slot = row.slots.indexOf(null);
      for (const camera of ['01_room', '02_pile', '04_shelf', '06_backright', '05_macro']) {
        shell.setCamera(camera);
        const from = shell.tapeWorld(tape.id);
        const to = shell.slotPoint(row.index, slot);
        if (!from || !to) continue;
        const a = shell.project(...from);
        const b = shell.project(...to);
        if (Math.abs(a[0]) > 0.85 || Math.abs(a[1]) > 0.85) continue;
        if (Math.abs(b[0]) > 0.85 || Math.abs(b[1]) > 0.85) continue;
        if (shell.hoverAt(a[0], a[1]) !== tape.id) continue;
        return {
          camera,
          tape: tape.id,
          row: row.index,
          slot,
          a,
          b,
          progress: shell.model.progress(),
          rowState: shell.model.rowState(row.index),
          to,
        };
      }
    }
    return null;
  });
  expect(setup, 'a loose sound tape visible with its own row on screen').not.toBeNull();

  const result = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.camera);
    const started = shell.beginDrag(plan.a[0], plan.a[1]);
    shell.updateDrag(plan.b[0], plan.b[1]);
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
    expect(Math.abs(after.matrix[12 + axis] - setup!.to[axis])).toBeLessThan(1e-6);
  }
});

test('T-SHELL: a misfile seats silently and moves progress by zero', async ({ page }) => {
  await open(page);

  const setup = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    for (const tape of board.tapes) {
      if (tape.state !== 'loose' || tape.defect !== null) continue;
      const row = board.rows.find((entry) => entry.group !== tape.group && entry.slots.includes(null));
      if (!row) continue;
      const slot = row.slots.indexOf(null);
      for (const camera of ['01_room', '02_pile', '04_shelf', '06_backright', '05_macro']) {
        shell.setCamera(camera);
        const from = shell.tapeWorld(tape.id);
        const to = shell.slotPoint(row.index, slot);
        if (!from || !to) continue;
        const a = shell.project(...from);
        const b = shell.project(...to);
        if (Math.abs(a[0]) > 0.85 || Math.abs(a[1]) > 0.85) continue;
        if (Math.abs(b[0]) > 0.85 || Math.abs(b[1]) > 0.85) continue;
        if (shell.hoverAt(a[0], a[1]) !== tape.id) continue;
        return {
          camera,
          tape: tape.id,
          row: row.index,
          slot,
          a,
          b,
          progress: shell.model.progress(),
          rowState: shell.model.rowState(row.index),
        };
      }
    }
    return null;
  });
  expect(setup, 'a loose tape and a row of another group with a free slot').not.toBeNull();

  const result = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.camera);
    shell.beginDrag(plan.a[0], plan.a[1]);
    shell.updateDrag(plan.b[0], plan.b[1]);
    const drop = shell.endDrag();
    const sounds = shell.drag().sounds;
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

  // Seated, and counted as nothing: a misfile is silent acceptance.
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
    for (const loose of board.tapes) {
      if (loose.defect !== null) continue;
      const looseAt = shell.model.tape(loose.id);
      if (!looseAt || looseAt.state !== 'loose') continue;
      const homeRow = board.rows.find((row) => row.group === loose.group && row.slots.includes(null));
      if (!homeRow) continue;
      const wrongRow = board.rows.find((row) => row.group !== loose.group && row.slots.includes(null));
      if (!wrongRow) continue;
      const homeSlot = homeRow.slots.indexOf(null);
      const wrongSlot = wrongRow.slots.indexOf(null);
      for (const camera of ['02_pile', '01_room', '04_shelf', '06_backright', '05_macro']) {
        shell.setCamera(camera);
        const looseWorld = shell.tapeWorld(loose.id);
        const wrongPoint = shell.slotPoint(wrongRow.index, wrongSlot);
        const homePoint = shell.slotPoint(homeRow.index, homeSlot);
        if (!looseWorld || !wrongPoint || !homePoint) continue;
        const aPoint = shell.project(...looseWorld);
        const wPoint = shell.project(...wrongPoint);
        const hPoint = shell.project(...homePoint);
        const onScreen = (p: number[]) => Math.abs(p[0]) <= 0.85 && Math.abs(p[1]) <= 0.85;
        if (![aPoint, wPoint, hPoint].every(onScreen)) continue;
        if (shell.hoverAt(aPoint[0], aPoint[1]) !== loose.id) continue;
        return {
          camera,
          loose: loose.id,
          wrongRow: wrongRow.index,
          wrongSlot,
          homeRow: homeRow.index,
          homeSlot,
          aPoint,
          wPoint,
          hPoint,
          progress: shell.model.progress(),
          wrongRowState: shell.model.rowState(wrongRow.index),
          homeRowState: shell.model.rowState(homeRow.index),
        };
      }
    }
    return null;
  });
  expect(setup, 'a loose tape with a free slot in its own row and a free slot in another row').not.toBeNull();

  // 1. The tape is seated in a row that is not its own: a misfile, silent.
  const first = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.camera);
    const started = shell.beginDrag(plan.aPoint[0], plan.aPoint[1]);
    shell.updateDrag(plan.wPoint[0], plan.wPoint[1]);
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
    shell.setCamera(plan.camera);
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
    shell.setCamera(plan.camera);
    const started = shell.trayDragOut(0, plan.hPoint[0], plan.hPoint[1]);
    shell.updateDrag(plan.hPoint[0], plan.hPoint[1]);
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
