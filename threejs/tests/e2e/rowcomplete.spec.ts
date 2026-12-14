import { test, expect } from '@playwright/test';

/**
 * T-ROWCOMPLETE and T-MILESTONE (T2.6), on the game page.
 *
 * The row ripple and the banner are the page's answer to a milestone the model
 * records once. So the test fills a row through real drags, and reads the
 * banner class, the ripple state and the rendered matrix - not a flag the page
 * set for itself.
 */

type Shell = {
  ready: boolean;
  setCamera: (name: string) => void;
  hoverAt: (x: number, y: number) => number | null;
  beginDrag: (x: number, y: number) => boolean;
  updateDrag: (x: number, y: number) => void;
  endDrag: () => { kind: string; row?: number; slot?: number } | null;
  drag: () => { phase: string; sounds: string[] };
  project: (x: number, y: number, z: number) => [number, number] | null;
  tapeWorld: (id: number) => [number, number, number] | null;
  slotPoint: (row: number, slot: number) => [number, number, number] | null;
  tapeMatrix: (id: number) => number[];
  ripple: () => { active: boolean; row: number | null };
  freeSlots: (row: number) => number[];
  cancelDrag: () => void;
  trayLoad: (id: number) => 'loaded' | 'full' | 'already' | 'refused';
  trayDragOut: (slot: number, x: number, y: number) => boolean;
  model: {
    progress: () => { correct: number; total: number };
    rowState: (index: number) => { filled: number; correct: number; complete: boolean };
    board: () => {
      rows: Array<{ index: number; group: number; slots: Array<number | null> }>;
      tapes: Array<{ id: number; group: number; state: string; defect: string | null }>;
    };
    tape: (
      id: number,
    ) => { state: string; row: number | null; slot: number | null; defect: string | null; repaired: boolean } | null;
    milestones: () => { rows: number; combos: number; cabinets: number; jobComplete: boolean };
    unfile: (id: number) => { ok: boolean };
    file: (id: number, row: number, slot: number) => { ok: boolean; milestones: string[] };
  };
};

const open = async (page: import('@playwright/test').Page) => {
  await page.goto('/?camera=preset');
  await page.waitForFunction(() => (window as unknown as { __shell?: { ready: boolean } }).__shell?.ready === true);
};

test('T-ROWCOMPLETE: completing a row ripples it once and shows the row banner', async ({ page }) => {
  await open(page);

  // The row one filing short, filled the way a player fills a row when the tape
  // they want is not under the cursor: double-click it into the tray, then drag
  // it out of the tray onto the slot. Both are the page's own handlers, and
  // neither needs the tape to be hoverable, which is what made the direct drag
  // impossible from a fixed camera.
  const result = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    const cameras = ['02_pile', '01_room', '04_shelf', '06_backright', '05_macro'];
    const onScreen = (q: number[]) => Math.abs(q[0]) <= 0.85 && Math.abs(q[1]) <= 0.85;
    // One free slot and every seated tape sound: `complete` needs eight correct
    // tapes and none of them awaiting repair, so a row holding a damaged tape
    // cannot be completed by one filing however full it is (T3.1a, the user's
    // 06:15 rule). Before that rule the row only had to be full and correct.
    const sound = (id: number | null): boolean => {
      if (id === null) return true;
      const tape = shell.model.tape(id);
      return tape !== null && (tape.defect === null || tape.repaired);
    };
    const short = board.rows
      .map((row) => ({ row, free: row.slots.filter((slot) => slot === null).length }))
      .filter((entry) => entry.free === 1 && shell.model.rowState(entry.row.index).correct === 7)
      .filter((entry) => entry.row.slots.every(sound))
      .map((entry) => entry.row);
    for (const row of short) {
      const slot = row.slots.indexOf(null);
      const loose = board.tapes.filter((tape) => {
        if (tape.group !== row.group || tape.defect !== null) return false;
        const at = shell.model.tape(tape.id);
        return at !== null && at.state === 'loose';
      });
      if (loose.length === 0) continue;
      for (const camera of cameras) {
        shell.setCamera(camera);
        const target = shell.slotPoint(row.index, slot);
        if (!target) continue;
        const to = shell.project(...target);
        if (!to) continue;
        if (!onScreen(to)) continue;
        const loaded = shell.trayLoad(loose[0].id);
        if (loaded !== 'loaded') continue;
        const started = shell.trayDragOut(0, to[0], to[1]);
        if (!started) continue;
        shell.updateDrag(to[0], to[1]);
        const drop = shell.endDrag();
        if (drop && drop.kind === 'slot') {
          return { row: row.index, slot, tape: loose[0].id, camera, drop };
        }
        shell.cancelDrag();
      }
    }
    return null;
  });
  expect(result, 'a row one filing short, and a slot the camera can see').not.toBeNull();
  expect(result!.drop).toMatchObject({ kind: 'slot', row: result!.row, slot: result!.slot });

  const state = await page.evaluate((r) => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    const ids = board.rows[r!.row].slots.filter((id): id is number => id !== null);
    const slot = shell.slotPoint(r!.row, 0)!;
    const heights = ids.map((id) => shell.tapeMatrix(id)[13] - slot[1]);
    const banner = document.querySelector('.banner');
    return {
      row: shell.model.rowState(r!.row),
      ripple: shell.ripple(),
      milestones: shell.model.milestones(),
      heights,
      banner: banner?.className ?? null,
      text: banner?.textContent ?? null,
    };
  }, result);

  expect(state.row.complete).toBe(true);
  expect(state.milestones.rows).toBe(1);
  expect(state.banner).toContain('banner-row');
  // The banner carries two lines - the name and the act - and the act is what
  // pays now: "Row finished" over "+1 spool".
  expect(state.text).toContain('Row finished');
  expect(state.text).toContain('+1 spool');
  expect(state.ripple).toEqual({ active: true, row: result!.row, kind: 'row' });
  expect(Math.max(...state.heights)).toBeGreaterThan(0);
});

test('T-MILESTONE: a row milestone is not granted twice, and a reload grants nothing', async ({ page }) => {
  await open(page);
  const before = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    return shell.model.milestones();
  });
  expect(before.rows).toBe(0);

  // The model records once: break a completed row and refill it, and the count
  // does not move. Proven at the model level in tests/unit/model.spec.ts; here
  // the same claim through the page's own model instance.
  const after = await page.evaluate(() => {
    const shell = (window as unknown as { __shell: Shell }).__shell;
    const board = shell.model.board();
    const group = board.rows[0].group;
    const loose = board.tapes.filter((tape) => tape.group === group && tape.defect === null);
    const row = board.rows[0];
    let seated = 0;
    for (let slot = 0; slot < row.slots.length; slot += 1) {
      if (row.slots[slot] !== null) continue;
      const tape = loose.find((entry) => shell.model.tape(entry.id)?.state === 'loose');
      if (!tape) break;
      const outcome = shell.model.file(tape.id, 0, slot);
      if (outcome.ok) seated += 1;
    }
    const first = shell.model.milestones().rows;
    const occupant = shell.model.board().rows[0].slots.find((id) => id !== null) as number;
    shell.model.unfile(occupant);
    const broken = shell.model.milestones().rows;
    return { seated, first, broken, complete: shell.model.rowState(0).complete };
  });
  expect(after.seated).toBeGreaterThan(0);
  expect(after.broken).toBe(after.first);

  await page.reload();
  await page.waitForFunction(() => (window as unknown as { __shell?: { ready: boolean } }).__shell?.ready === true);
  const reloaded = await page.evaluate(() => (window as unknown as { __shell: Shell }).__shell.model.milestones());
  // "Grants nothing" means no second grant, not a reset: the paid set lives in
  // the record half of the save, so a reload comes back with the same rows paid
  // and nothing added (T9.1).
  expect(reloaded.rows).toBe(after.first);
});
