import { test, expect } from '@playwright/test';

/**
 * T-SWAP: two tapes change rows on a full board, through the tray.
 *
 * T-ROWCOMPLETE fills a row that is one filing short: the tape goes straight
 * in. This is the journey that one cannot reach. Both rows are full and two
 * tapes are in the wrong rows - the state the seed board is in for its misfiled
 * tapes - so nothing can be filed until a slot is freed, and the only route is
 * out to the tray and back. It proves the tray and the drop rule agree about a
 * slot that was occupied a moment ago, and that the second tape lands in the
 * slot the first one left.
 *
 * Both legs start from the tray, which is how a player moves a tape between
 * rows on a full board: double-click it out, drag it where it goes. A shelf drag
 * is not used because a seated tape cannot be addressed reliably by a chosen id
 * (a tape's pickable box is 15.75 mm wide in a row seen at an angle, so the pick
 * gives the nearest visible tape), and that is not what this test is about.
 *
 * The starting position is built on the model - the seed board's own misfile
 * pattern, with both rows filled - and redrawn; every step of the swap itself
 * goes through the page's handlers with real pointer positions from projected
 * slots.
 */

type Shell = {
  ready: boolean;
  setCamera: (name: string) => void;
  project: (x: number, y: number, z: number) => [number, number] | null;
  slotPoint: (row: number, slot: number) => [number, number, number] | null;
  tapeMatrix: (id: number) => number[];
  tray: () => { slots: Array<number | null> };
  trayLoad: (id: number) => 'loaded' | 'full' | 'already' | 'refused';
  trayDragOut: (slot: number, x: number, y: number) => boolean;
  updateDrag: (x: number, y: number) => void;
  endDrag: () => { kind: string; row?: number; slot?: number } | null;
  drag: () => { phase: string; tape: number | null; fromTray: number | null };
  freeSlots: (row: number) => number[];
  resync: () => void;
  model: {
    progress: () => { correct: number; total: number };
    rowState: (index: number) => { filled: number; correct: number; complete: boolean };
    board: () => {
      rows: Array<{ index: number; group: number; slots: Array<number | null> }>;
      tapes: Array<{ id: number; group: number; state: string; defect: string | null }>;
    };
    tape: (id: number) => { state: string; row: number | null; slot: number | null } | null;
    unfile: (id: number) => { ok: boolean };
    file: (id: number, row: number, slot: number) => { ok: boolean; milestones: string[] };
  };
};

const R = 0; // group 0, right wall
const S = 2; // group 1, right wall
const A = 5; // belongs in row R
const B = 17; // belongs in row S

/** Wait for the drag to be over, with a bound, so a stall names itself. */
const waitIdle = async (page: import('@playwright/test').Page) => {
  await page
    .waitForFunction(
      () => (window as unknown as { __shell: Shell }).__shell.drag().phase === 'idle',
      undefined,
      { timeout: 5000 },
    )
    .catch(async () => {
      const seen = await page.evaluate(() => {
        const shell = (window as unknown as { __shell: Shell }).__shell;
        return { phase: shell.drag().phase, tape: shell.drag().tape };
      });
      throw new Error(`the drag never went idle: phase ${seen.phase}, tape ${String(seen.tape)}`);
    });
};

const open = async (page: import('@playwright/test').Page) => {
  await page.goto('/?camera=preset');
  await page.waitForFunction(() => (window as unknown as { __shell?: { ready: boolean } }).__shell?.ready === true);
};

test('T-SWAP: two tapes swap rows through the tray on a full board', async ({ page }) => {
  await open(page);

  // --- the starting position: A in row S, B in row R, both rows 8/8
  const setup = await page.evaluate(
    ({ R, S, A, B }) => {
      const shell = (window as unknown as { __shell: Shell }).__shell;
      const intoA = shell.model.file(A, S, 0);
      const intoB = shell.model.file(B, R, 1);
      // Fill whatever is left in both rows with sound tapes of other groups, so
      // the only way to move a tape between these rows is out through the tray.
      const filled: boolean[] = [];
      for (const row of [R, S]) {
        const view = shell.model.board().rows[row];
        for (let slot = 0; slot < view.slots.length; slot += 1) {
          if (shell.model.board().rows[row].slots[slot] !== null) continue;
          const loose = shell.model
            .board()
            .tapes.filter((tape) => tape.group !== view.group && tape.group !== shell.model.board().rows[row === R ? S : R].group && tape.defect === null)
            .find((tape) => shell.model.tape(tape.id)?.state === 'loose');
          if (!loose) {
            filled.push(false);
            continue;
          }
          filled.push(shell.model.file(loose.id, row, slot).ok);
        }
      }
      shell.resync();
      return {
        intoA: intoA.ok,
        intoB: intoB.ok,
        filled,
        free: [shell.freeSlots(R).length, shell.freeSlots(S).length],
        progress: shell.model.progress().correct,
        rows: { r: shell.model.rowState(R), s: shell.model.rowState(S) },
        at: { a: shell.model.tape(A), b: shell.model.tape(B) },
      };
    },
    { R, S, A, B },
  );
  expect(setup.intoA && setup.intoB, 'A and B are filed into the other row').toBe(true);
  expect(setup.filled.every(Boolean), 'both rows fill').toBe(true);
  expect(setup.free, 'neither row has a free slot').toEqual([0, 0]);
  expect(setup.at.a).toMatchObject({ state: 'shelved', row: S, slot: 0 });
  expect(setup.at.b).toMatchObject({ state: 'shelved', row: R, slot: 1 });

  // --- both out to the tray, which is how a player frees two slots at once
  const loaded = await page.evaluate(
    ({ A, B }) => {
      const shell = (window as unknown as { __shell: Shell }).__shell;
      return { b: shell.trayLoad(B), a: shell.trayLoad(A), tray: shell.tray() };
    },
    { A, B },
  );
  expect(loaded.b).toBe('loaded');
  expect(loaded.a).toBe('loaded');
  expect(loaded.tray.slots).toEqual([B, A, null, null, null]);

  // --- leg 1: A (tray slot 1) into the slot B left in row R
  const leg1 = await page.evaluate(
    ({ R, A }) => {
      const shell = (window as unknown as { __shell: Shell }).__shell;
      for (const camera of ['04_shelf', '01_room', '06_backright', '02_pile', '05_macro']) {
        shell.setCamera(camera);
        const point = shell.slotPoint(R, 1);
        if (!point) continue;
        const ndc = shell.project(...point);
        if (!ndc) continue;
        if (Math.abs(ndc[0]) > 0.86 || Math.abs(ndc[1]) > 0.86) continue;
        const started = shell.trayDragOut(1, ndc[0], ndc[1]);
        if (!started) continue;
        shell.updateDrag(ndc[0], ndc[1]);
        const drop = shell.endDrag();
        return { camera, started, drop, at: shell.model.tape(A), tray: shell.tray(), free: shell.freeSlots(R).length };
      }
      return null;
    },
    { R, A },
  );
  expect(leg1, 'a camera that sees the freed slot in row R').not.toBeNull();
  expect(leg1!.drop).toMatchObject({ kind: 'slot', row: R, slot: 1 });
  expect(leg1!.at).toMatchObject({ state: 'shelved', row: R, slot: 1 });
  expect(leg1!.free).toBe(0);
  expect(leg1!.tray.slots.filter((id) => id !== null)).toEqual([B]);
  // The settle has to finish before the next grab: starting a drag while the
  // previous one is still settling cancels it, and a cancelled tray drag puts
  // its tape back in the tray, which would leave A in the tray and on the shelf.
  await waitIdle(page);

  // --- leg 2: B (now the only tape in the tray) into the slot A left in row S
  const leg2 = await page.evaluate(
    ({ S, B }) => {
      const shell = (window as unknown as { __shell: Shell }).__shell;
      for (const camera of ['04_shelf', '01_room', '06_backright', '02_pile', '05_macro']) {
        shell.setCamera(camera);
        const point = shell.slotPoint(S, 0);
        if (!point) continue;
        const ndc = shell.project(...point);
        if (!ndc) continue;
        if (Math.abs(ndc[0]) > 0.86 || Math.abs(ndc[1]) > 0.86) continue;
        const started = shell.trayDragOut(0, ndc[0], ndc[1]);
        if (!started) continue;
        shell.updateDrag(ndc[0], ndc[1]);
        const drop = shell.endDrag();
        return { camera, started, drop, at: shell.model.tape(B), tray: shell.tray(), free: shell.freeSlots(S).length };
      }
      return null;
    },
    { S, B },
  );
  expect(leg2, 'a camera that sees the freed slot in row S').not.toBeNull();
  expect(leg2!.drop).toMatchObject({ kind: 'slot', row: S, slot: 0 });
  expect(leg2!.at).toMatchObject({ state: 'shelved', row: S, slot: 0 });
  expect(leg2!.free).toBe(0);
  expect(leg2!.tray.slots.every((id) => id === null)).toBe(true);
  await waitIdle(page);

  // --- what the player sees: two more correct filings, both rows full of the
  // right tapes, both instances on their slot centres, the tray empty.
  const after = await page.evaluate(
    ({ R, S, A, B }) => {
      const shell = (window as unknown as { __shell: Shell }).__shell;
      const round = (values: number[]) => values.map((value) => Math.round(value * 1e6) / 1e6);
      const seat = (row: number, slot: number, id: number) => {
        const point = shell.slotPoint(row, slot)!;
        const matrix = shell.tapeMatrix(id);
        return { at: round(matrix.slice(12, 15)), want: round(point) };
      };
      return {
        progress: shell.model.progress().correct,
        rowR: shell.model.rowState(R),
        rowS: shell.model.rowState(S),
        a: seat(R, 1, A),
        b: seat(S, 0, B),
        tray: shell.tray(),
        free: [shell.freeSlots(R).length, shell.freeSlots(S).length],
        phase: shell.drag().phase,
      };
    },
    { R, S, A, B },
  );

  expect(after.progress).toBe(setup.progress + 2);
  // The fill uses tapes of other groups, so these rows are full but not all
  // correct; what the swap must do is make one more tape in each row correct.
  expect(after.rowR.filled).toBe(8);
  expect(after.rowS.filled).toBe(8);
  expect(after.rowR.correct).toBe(setup.rows.r.correct + 1);
  expect(after.rowS.correct).toBe(setup.rows.s.correct + 1);
  expect(after.a.at).toEqual(after.a.want);
  expect(after.b.at).toEqual(after.b.want);
  expect(after.tray.slots.every((id) => id === null)).toBe(true);
  expect(after.free).toEqual([0, 0]);
  expect(after.phase).toBe('idle');
});
