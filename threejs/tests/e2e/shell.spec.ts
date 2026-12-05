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

// fixme: blocked on the drop-aim decision, not on the journey. The build aims
// at a point a fixed grab distance along the ray (`interaction.gd:204,208-218`)
// and snaps within 0.12 m (`tape_manager.gd:166-179`), which works because the
// player walks to arm's length of the shelf. This shell's cameras sit 3.0-4.75 m
// away, so the aim point lands short: measured from the tray, 2.5-4.3 m short at
// every preset. The journey below is the one a player performs; it goes live
// when the aim is settled.
test.fixme('T-SHELL: a swap through the tray moves a misfiled tape between rows and counts both filings', async ({ page }) => {
  await open(page);

  // The journey a player actually performs, because the board is full: the
  // occupant of the target slot goes into the tray, which frees the slot; the
  // misfiled tape goes into the slot the occupant left; the tray tape goes into
  // the slot the misfiled tape left. Two correct filings, two rows repaired.
  const setup = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    for (const occupant of board.tapes) {
      if (occupant.defect !== null) continue;
      const bAt = shell.model.tape(occupant.id);
      if (!bAt || bAt.state !== 'shelved' || bAt.row === null || bAt.slot === null) continue;
      const rIndex = bAt.row;
      const rowR = board.rows[rIndex];
      if (rowR.group === occupant.group) continue; // the occupant must be misfiled
      for (const misfiled of board.tapes) {
        if (misfiled.defect !== null || misfiled.group !== rowR.group) continue;
        const aAt = shell.model.tape(misfiled.id);
        if (!aAt || aAt.state !== 'shelved' || aAt.row === null || aAt.slot === null) continue;
        const sIndex = aAt.row;
        if (sIndex === rIndex) continue;
        if (board.rows[sIndex].group !== occupant.group) continue; // the occupant belongs there
        for (const camera of ['01_room', '02_pile', '04_shelf', '06_backright', '05_macro']) {
          shell.setCamera(camera);
          const occupantWorld = shell.tapeWorld(occupant.id);
          const misfiledWorld = shell.tapeWorld(misfiled.id);
          const targetR = shell.slotPoint(rIndex, bAt.slot);
          const targetS = shell.slotPoint(sIndex, aAt.slot);
          if (!occupantWorld || !misfiledWorld || !targetR || !targetS) continue;
          const bPoint = shell.project(...occupantWorld);
          const aPoint = shell.project(...misfiledWorld);
          const rPoint = shell.project(...targetR);
          const sPoint = shell.project(...targetS);
          const onScreen = (p: number[]) => Math.abs(p[0]) <= 0.85 && Math.abs(p[1]) <= 0.85;
          if (![bPoint, aPoint, rPoint, sPoint].every(onScreen)) continue;
          if (shell.hoverAt(bPoint[0], bPoint[1]) !== occupant.id) continue;
          if (shell.hoverAt(aPoint[0], aPoint[1]) !== misfiled.id) continue;
          return {
            camera,
            occupant: occupant.id,
            misfiled: misfiled.id,
            rIndex,
            sIndex,
            rSlot: bAt.slot,
            sSlot: aAt.slot,
            aPoint,
            rPoint,
            sPoint,
            progress: shell.model.progress(),
            rowR: shell.model.rowState(rIndex),
            rowS: shell.model.rowState(sIndex),
          };
        }
      }
    }
    return null;
  });
  expect(setup, 'a misfiled pair in two rows, both visible in one camera').not.toBeNull();

  // 1. The occupant goes into the tray, which frees the target slot.
  const first = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.camera);
    const outcome = shell.trayLoad(plan.occupant);
    return {
      outcome,
      tray: shell.tray(),
      occupant: shell.model.tape(plan.occupant),
      free: shell.freeSlots(plan.rIndex),
    };
  }, setup!);
  expect(first.outcome).toBe('loaded');
  expect(first.tray.slots[0]).toBe(setup!.occupant);
  expect(first.occupant).toMatchObject({ state: 'loose' });
  expect(first.free).toContain(setup!.rSlot);

  // 2. The misfiled tape goes into the slot the occupant left: correct.
  const second = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.camera);
    const started = shell.beginDrag(plan.aPoint[0], plan.aPoint[1]);
    shell.updateDrag(plan.rPoint[0], plan.rPoint[1]);
    return { started, drop: shell.endDrag() };
  }, setup!);
  expect(second.started).toBe(true);
  expect(second.drop).toMatchObject({ kind: 'slot', row: setup!.rIndex, slot: setup!.rSlot });
  await idle(page);

  // 3. The tray tape goes into the slot the misfiled tape left: correct.
  const third = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    shell.setCamera(plan.camera);
    const started = shell.trayDragOut(0, plan.sPoint[0], plan.sPoint[1]);
    shell.updateDrag(plan.sPoint[0], plan.sPoint[1]);
    return { started, drop: shell.endDrag(), tray: shell.tray() };
  }, setup!);
  expect(third.started).toBe(true);
  expect(third.drop).toMatchObject({ kind: 'slot', row: setup!.sIndex, slot: setup!.sSlot });
  expect(third.tray.slots.every((slot) => slot === null)).toBe(true);
  await idle(page);

  const after = await page.evaluate((plan) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    return {
      progress: shell.model.progress(),
      misfiled: shell.model.tape(plan.misfiled),
      occupant: shell.model.tape(plan.occupant),
      rowR: shell.model.rowState(plan.rIndex),
      rowS: shell.model.rowState(plan.sIndex),
      tray: shell.tray(),
      misfiledMatrix: shell.tapeMatrix(plan.misfiled),
      occupantMatrix: shell.tapeMatrix(plan.occupant),
      rPoint: shell.slotPoint(plan.rIndex, plan.rSlot),
      sPoint: shell.slotPoint(plan.sIndex, plan.sSlot),
    };
  }, setup!);

  // Two filings, counted by the model: one for each tape that reached its row.
  expect(after.progress.correct).toBe(setup!.progress.correct + 2);
  expect(after.progress.total).toBe(512);
  expect(after.misfiled).toMatchObject({ state: 'shelved', row: setup!.rIndex, slot: setup!.rSlot });
  expect(after.occupant).toMatchObject({ state: 'shelved', row: setup!.sIndex, slot: setup!.sSlot });
  expect(after.rowR.correct).toBe(setup!.rowR.correct + 1);
  expect(after.rowS.correct).toBe(setup!.rowS.correct + 1);
  expect(after.rowR.filled).toBe(setup!.rowR.filled);
  expect(after.rowS.filled).toBe(setup!.rowS.filled);
  expect(after.tray.slots.every((slot) => slot === null)).toBe(true);
  // The rendered instances sit where the model says the tapes are.
  for (let axis = 0; axis < 3; axis += 1) {
    expect(Math.abs(after.misfiledMatrix[12 + axis] - after.rPoint![axis])).toBeLessThan(1e-6);
    expect(Math.abs(after.occupantMatrix[12 + axis] - after.sPoint![axis])).toBeLessThan(1e-6);
  }
});
