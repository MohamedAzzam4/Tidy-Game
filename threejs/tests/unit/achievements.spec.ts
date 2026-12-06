import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_IDS,
  LONG_CARRY_M,
  collectAchievements,
  createActLog,
  entryById,
  evaluateAchievements,
  isAchievementId,
  placementOfRow,
  type AchievementInput,
  type BoardFacts,
} from '../../src/game/achievements';
import { emptyActs, type SavedActs } from '../../src/game/save';
import { ROWS, SLOTS_PER_ROW } from '../../src/three/layout';

/**
 * T4.4 — the achievement catalogue and the act log.
 *
 * Two things are being held here. First that the catalogue is honest: every
 * entry earns on its act and not before, and every field it declares it reads is
 * a field it actually reads (R7's Proxy test). Second that the counters are
 * right, one test per counter, because that is where the real bugs are: what
 * counts as a hand-filed row, what counts as one tray load, how the five metres
 * are measured.
 *
 * What this suite cannot answer: whether an entry feels like something worth
 * telling someone, and whether the banner is legible when it fires. Those are
 * his.
 */

const emptyInput = (): AchievementInput => ({
  progress: { filed: 0 },
  milestones: { jobComplete: false },
  loose: { onFloor: 3 },
  tray: { damaged: 0, capacity: 5 },
  acts: emptyActs(),
});

const fullActs = (): SavedActs => ({
  everMisfiled: true,
  misfileRecovered: 1,
  handFiledRows: [0],
  batchRows: [1],
  stackRows: [2],
  longCarryFiled: 1,
  wallExtremes: {
    right: { top: true, bottom: true },
    back: { top: true, bottom: true },
  },
});

const fullInput = (): AchievementInput => ({
  progress: { filed: 512 },
  milestones: { jobComplete: true },
  loose: { onFloor: 0 },
  tray: { damaged: 3, capacity: 8 },
  acts: fullActs(),
});

describe('the catalogue (R7)', () => {
  it('holds eleven entries with stable ids in catalogue order', () => {
    expect(ACHIEVEMENTS).toHaveLength(11);
    expect(ACHIEVEMENT_IDS).toEqual([
      'second-thoughts',
      'by-hand',
      'one-trip',
      'one-stack',
      'clear-floor',
      'two-walls',
      'top-and-bottom',
      'long-way',
      'three-to-fix',
      'full-house',
      'clean-finish',
    ]);
    expect(new Set(ACHIEVEMENT_IDS).size).toBe(11);
    for (const entry of ACHIEVEMENTS) {
      expect(entry.name.length).toBeGreaterThan(0);
      expect(entry.line.length).toBeGreaterThan(0);
      expect(entry.reads.length).toBeGreaterThan(0);
    }
  });

  it('answers id questions from the catalogue', () => {
    expect(isAchievementId('full-house')).toBe(true);
    expect(isAchievementId('desk-again')).toBe(false);
    expect(entryById('clean-finish')?.name).toBe('Clean Finish');
    expect(entryById('nope')).toBeNull();
  });

  /**
   * R7's real claim: the `reads` list is checked against the code, not asserted.
   * Every predicate is run against a Proxy that records the property paths it
   * touches, on two inputs (nothing earned, everything earned) so a predicate
   * that short-circuits still has both branches exercised. The union of touched
   * paths must equal the declared list, entry by entry, and the catalogue's
   * union must be every field of the input — so a field nothing reads fails, and
   * so does an entry whose `reads` list has gone stale.
   */
  const touchedPaths = (input: AchievementInput, entryIndex: number): Set<string> => {
    const touched = new Set<string>();
    const wrap = (value: unknown, path: string): unknown => {
      if (value === null || typeof value !== 'object') return value;
      return new Proxy(value as object, {
        get(target, key) {
          const next = path === '' ? String(key) : `${path}.${String(key)}`;
          const raw = (target as Record<string, unknown>)[String(key)];
          if (Array.isArray(raw)) {
            touched.add(next);
            return raw;
          }
          if (raw !== null && typeof raw === 'object') return wrap(raw, next);
          touched.add(next);
          return raw;
        },
      });
    };
    const wrapped = wrap(input, '') as AchievementInput;
    ACHIEVEMENTS[entryIndex].earned(wrapped);
    return touched;
  };

  it('reads exactly the fields each entry declares', () => {
    for (let index = 0; index < ACHIEVEMENTS.length; index += 1) {
      const entry = ACHIEVEMENTS[index];
      const touched = new Set([
        ...touchedPaths(emptyInput(), index),
        ...touchedPaths(fullInput(), index),
      ]);
      expect([...touched].sort(), `${entry.id} reads`).toEqual([...entry.reads].sort());
    }
  });

  it('leaves no field of the input unread by the catalogue', () => {
    const touched = new Set<string>();
    for (let index = 0; index < ACHIEVEMENTS.length; index += 1) {
      for (const path of touchedPaths(emptyInput(), index)) touched.add(path);
      for (const path of touchedPaths(fullInput(), index)) touched.add(path);
    }
    expect([...touched].sort()).toEqual([
      'acts.everMisfiled',
      'acts.wallExtremes.back.bottom',
      'acts.wallExtremes.back.top',
      'acts.wallExtremes.right.bottom',
      'acts.wallExtremes.right.top',
      'acts.batchRows',
      'acts.handFiledRows',
      'acts.longCarryFiled',
      'acts.misfileRecovered',
      'acts.stackRows',
      'loose.onFloor',
      'milestones.jobComplete',
      'progress.filed',
      'tray.capacity',
      'tray.damaged',
    ].sort());
  });
});

describe('each entry earns on its act and not before', () => {
  const earnsWith = (id: string, patch: (input: AchievementInput) => void): boolean => {
    const entry = entryById(id);
    if (!entry) throw new Error(`no entry ${id}`);
    const input = emptyInput();
    patch(input);
    return entry.earned(input);
  };

  it('earns nothing on an untouched board', () => {
    for (const entry of ACHIEVEMENTS) expect(entry.earned(emptyInput()), entry.id).toBe(false);
  });

  it('earns each entry from its own act', () => {
    expect(earnsWith('second-thoughts', (i) => { i.acts.misfileRecovered = 1; })).toBe(true);
    expect(earnsWith('by-hand', (i) => { i.acts.handFiledRows = [3]; })).toBe(true);
    expect(earnsWith('one-trip', (i) => { i.acts.batchRows = [3]; i.tray.capacity = 8; })).toBe(true);
    expect(earnsWith('one-stack', (i) => { i.acts.stackRows = [3]; })).toBe(true);
    expect(earnsWith('clear-floor', (i) => { i.loose.onFloor = 0; i.progress.filed = 4; })).toBe(true);
    expect(earnsWith('two-walls', (i) => {
      i.acts.wallExtremes.right.top = true;
      i.acts.wallExtremes.back.bottom = true;
    })).toBe(true);
    expect(earnsWith('top-and-bottom', (i) => {
      i.acts.wallExtremes.back.top = true;
      i.acts.wallExtremes.back.bottom = true;
    })).toBe(true);
    expect(earnsWith('long-way', (i) => { i.acts.longCarryFiled = 1; })).toBe(true);
    expect(earnsWith('three-to-fix', (i) => { i.tray.damaged = 3; })).toBe(true);
    expect(earnsWith('full-house', (i) => { i.milestones.jobComplete = true; })).toBe(true);
    expect(earnsWith('clean-finish', (i) => { i.milestones.jobComplete = true; })).toBe(true);
  });

  it('refuses One Trip at a capacity that cannot hold a row', () => {
    expect(earnsWith('one-trip', (i) => { i.acts.batchRows = [3]; i.tray.capacity = 5; })).toBe(false);
  });

  it('refuses Clear Floor on a board that started empty', () => {
    expect(earnsWith('clear-floor', (i) => { i.loose.onFloor = 0; i.progress.filed = 0; })).toBe(false);
  });

  it('refuses Two Walls on one wall, and Top and Bottom on two middles', () => {
    expect(earnsWith('two-walls', (i) => { i.acts.wallExtremes.right.top = true; })).toBe(false);
    expect(earnsWith('top-and-bottom', (i) => {
      i.acts.wallExtremes.right.top = true;
      i.acts.wallExtremes.back.bottom = true;
    })).toBe(false);
  });

  it('denies Clean Finish to a run that ever misfiled, even if he fixed it', () => {
    expect(earnsWith('clean-finish', (i) => {
      i.milestones.jobComplete = true;
      i.acts.everMisfiled = true;
    })).toBe(false);
  });
});

describe('evaluating and collecting', () => {
  it('returns only what is new, in catalogue order', () => {
    const input = emptyInput();
    input.acts.handFiledRows = [1];
    input.acts.longCarryFiled = 2;
    const fired = evaluateAchievements(input, new Set());
    expect(fired.map((entry) => entry.id)).toEqual(['by-hand', 'long-way']);
    const again = evaluateAchievements(input, new Set(['by-hand']));
    expect(again.map((entry) => entry.id)).toEqual(['long-way']);
  });

  it('returns nothing when he already has everything it would give', () => {
    expect(evaluateAchievements(fullInput(), new Set(ACHIEVEMENT_IDS))).toEqual([]);
  });

  it('records the moment each entry was earned, appended to the record', () => {
    const input = emptyInput();
    input.acts.misfileRecovered = 1;
    const fired = evaluateAchievements(input, new Set());
    const record = collectAchievements([], fired, { at: 1700000000000, correct: 137, playSeconds: 1320 });
    expect(record).toEqual([
      { id: 'second-thoughts', at: 1700000000000, correct: 137, playSeconds: 1320 },
    ]);
    const second = collectAchievements(record, fired, { at: 1, correct: 1, playSeconds: 1 });
    expect(second).toHaveLength(2);
  });
});

// --- The act log, one test per counter ---------------------------------------

const ROW_TAPES: number[][] = ROWS.map((row) =>
  Array.from({ length: SLOTS_PER_ROW }, (_, slot) => row.index * SLOTS_PER_ROW + slot),
);

const facts = (roots: Map<number, number> = new Map()): BoardFacts => ({
  stackRoot: (id) => roots.get(id) ?? null,
});

const rowOf = (predicate: (row: number) => boolean): number => {
  const index = ROW_TAPES.findIndex((_, row) => predicate(row));
  if (index < 0) throw new Error('no such row');
  return index;
};

const fillRow = (
  log: ReturnType<typeof createActLog>,
  row: number,
  options: { from?: 'hand' | 'tray'; trayLoad?: number; correct?: boolean; carryM?: number } = {},
): void => {
  const tapes = ROW_TAPES[row];
  tapes.forEach((tapeId, slot) => {
    const rowComplete = slot === tapes.length - 1;
    log.file({
      tapeId,
      row,
      slot,
      correct: options.correct ?? true,
      rowComplete,
      rowTapes: rowComplete ? tapes : undefined,
      from: options.from ?? 'hand',
      trayLoad: options.trayLoad ?? null,
      carryM: options.carryM ?? 0,
    });
  });
};

describe('the act log records what happened and never un-records it', () => {
  it('starts from the acts a save carries', () => {
    const initial = emptyActs();
    initial.longCarryFiled = 4;
    const log = createActLog(initial, facts());
    expect(log.acts().longCarryFiled).toBe(4);
  });

  it('hands back a copy, so a caller cannot rewrite the log', () => {
    const log = createActLog(emptyActs(), facts());
    const first = log.acts();
    first.handFiledRows.push(99);
    expect(log.acts().handFiledRows).toEqual([]);
  });

  it('everMisfiled: a wrong row sets it, a right one does not', () => {
    const log = createActLog(emptyActs(), facts());
    log.file({ tapeId: 0, row: 0, slot: 0, correct: true, rowComplete: false, from: 'hand', trayLoad: null, carryM: 0 });
    expect(log.acts().everMisfiled).toBe(false);
    log.file({ tapeId: 1, row: 1, slot: 0, correct: false, rowComplete: false, from: 'hand', trayLoad: null, carryM: 0 });
    expect(log.acts().everMisfiled).toBe(true);
  });

  it('misfileRecovered: counts the tapes he pulled out of a wrong row, and only those', () => {
    const log = createActLog(emptyActs(), facts());
    log.unfile({ tapeId: 3, wasMisfiled: false });
    expect(log.acts().misfileRecovered).toBe(0);
    log.unfile({ tapeId: 3, wasMisfiled: true });
    log.unfile({ tapeId: 4, wasMisfiled: true });
    expect(log.acts().misfileRecovered).toBe(2);
  });

  it('handFiledRows: a row is his hand only when all eight were carried by hand', () => {
    const log = createActLog(emptyActs(), facts());
    fillRow(log, 2);
    expect(log.acts().handFiledRows).toEqual([2]);
  });

  it('handFiledRows: one tray tape in the row means it is not a hand row', () => {
    const log = createActLog(emptyActs(), facts());
    const tapes = ROW_TAPES[2];
    tapes.forEach((tapeId, slot) => {
      const rowComplete = slot === tapes.length - 1;
      log.file({
        tapeId,
        row: 2,
        slot,
        correct: true,
        rowComplete,
        rowTapes: rowComplete ? tapes : undefined,
        from: slot === 4 ? 'tray' : 'hand',
        trayLoad: slot === 4 ? 1 : null,
        carryM: 0,
      });
    });
    expect(log.acts().handFiledRows).toEqual([]);
  });

  it('records nothing for a completion that arrives without the row\'s tapes', () => {
    const log = createActLog(emptyActs(), facts());
    for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
      log.file({
        tapeId: slot,
        row: 3,
        slot,
        correct: true,
        rowComplete: slot === SLOTS_PER_ROW - 1,
        from: 'hand',
        trayLoad: null,
        carryM: 0,
      });
    }
    expect(log.acts().handFiledRows).toEqual([]);
    expect(log.acts().stackRows).toEqual([]);
  });

  it('handFiledRows: a row is recorded once, however often it is refilled', () => {
    const log = createActLog(emptyActs(), facts());
    fillRow(log, 2);
    fillRow(log, 2);
    expect(log.acts().handFiledRows).toEqual([2]);
  });

  it('batchRows: one tray load filling a row counts, two loads do not', () => {
    const one = createActLog(emptyActs(), facts());
    fillRow(one, 5, { from: 'tray', trayLoad: 1 });
    expect(one.acts().batchRows).toEqual([5]);

    const two = createActLog(emptyActs(), facts());
    const tapes = ROW_TAPES[6];
    tapes.forEach((tapeId, slot) => {
      const rowComplete = slot === tapes.length - 1;
      two.file({
        tapeId,
        row: 6,
        slot,
        correct: true,
        rowComplete,
        rowTapes: rowComplete ? tapes : undefined,
        from: 'tray',
        trayLoad: slot < 4 ? 1 : 2,
        carryM: 0,
      });
    });
    expect(two.acts().batchRows).toEqual([]);
  });

  it('stackRows: a row of tapes that all started in one stack counts', () => {
    const roots = new Map<number, number>();
    for (const tapeId of ROW_TAPES[7]) roots.set(tapeId, ROW_TAPES[7][0]);
    const log = createActLog(emptyActs(), facts(roots));
    fillRow(log, 7);
    expect(log.acts().stackRows).toEqual([7]);
  });

  it('stackRows: two stacks, or a tape that started alone, does not count', () => {
    const split = new Map<number, number>();
    ROW_TAPES[8].forEach((tapeId, slot) => split.set(tapeId, ROW_TAPES[8][slot < 4 ? 0 : 4]));
    const mixed = createActLog(emptyActs(), facts(split));
    fillRow(mixed, 8);
    expect(mixed.acts().stackRows).toEqual([]);

    const alone = new Map<number, number>();
    ROW_TAPES[9].slice(1).forEach((tapeId) => alone.set(tapeId, ROW_TAPES[9][0]));
    const partly = createActLog(emptyActs(), facts(alone));
    fillRow(partly, 9);
    expect(partly.acts().stackRows).toEqual([]);
  });

  it('longCarryFiled: counts a carry past five metres, and not one at exactly five', () => {
    const log = createActLog(emptyActs(), facts());
    log.file({ tapeId: 0, row: 0, slot: 0, correct: true, rowComplete: false, from: 'hand', trayLoad: null, carryM: LONG_CARRY_M });
    expect(log.acts().longCarryFiled).toBe(0);
    log.file({ tapeId: 1, row: 0, slot: 1, correct: true, rowComplete: false, from: 'hand', trayLoad: null, carryM: LONG_CARRY_M + 0.01 });
    expect(log.acts().longCarryFiled).toBe(1);
    log.file({ tapeId: 2, row: 0, slot: 2, correct: true, rowComplete: false, from: 'hand', trayLoad: null, carryM: 11 });
    expect(log.acts().longCarryFiled).toBe(2);
  });

  it('wallExtremes: only a wall\'s highest and lowest row set a flag', () => {
    const topRight = rowOf((row) => placementOfRow(row)?.wall === 'right' && placementOfRow(row)?.extreme === 'top');
    const bottomBack = rowOf((row) => placementOfRow(row)?.wall === 'back' && placementOfRow(row)?.extreme === 'bottom');
    const middle = rowOf((row) => placementOfRow(row)?.extreme === null);
    const log = createActLog(emptyActs(), facts());
    log.file({ tapeId: 0, row: middle, slot: 0, correct: true, rowComplete: false, from: 'hand', trayLoad: null, carryM: 0 });
    expect(log.acts().wallExtremes).toEqual({
      right: { top: false, bottom: false },
      back: { top: false, bottom: false },
    });
    log.file({ tapeId: 1, row: topRight, slot: 0, correct: true, rowComplete: false, from: 'hand', trayLoad: null, carryM: 0 });
    log.file({ tapeId: 2, row: bottomBack, slot: 0, correct: true, rowComplete: false, from: 'hand', trayLoad: null, carryM: 0 });
    expect(log.acts().wallExtremes.right.top).toBe(true);
    expect(log.acts().wallExtremes.back.bottom).toBe(true);
    expect(log.acts().wallExtremes.right.bottom).toBe(false);
  });
});
