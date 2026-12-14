import { describe, expect, it } from 'vitest';
import {
  awardAchievements,
  buySkill,
  ledgerOf,
  milestonesOf,
  noteOpenCabinets,
  payCompletedRows,
  sessionNotebook,
  type SessionBoard,
  type SessionRow,
} from '../../src/game/shop-session';
import { notebookPages } from '../../src/game/notebook';
import { EMPTY_SHOP_FACTS } from '../../src/game/shop-achievements';
import type { ShopRecord } from '../../src/game/shop-save';

/**
 * P03c — the session's rules, without a page.
 *
 * These are the four things a shop can get wrong quietly: paying a row twice, a
 * misfile earning a spool, a purchase spending a balance it does not have, and a
 * reload forgetting which cabinet was open.
 */

const row = (rowKey: string, cabinetId: string, group: number, complete: boolean): SessionRow => ({
  rowKey,
  cabinetId,
  group,
  complete,
});

const board = (rows: SessionRow[]): SessionBoard => ({ rows, tapes: rows.length * 2 });

const record = (over: Partial<ShopRecord> = {}): ShopRecord => ({
  version: 3,
  rules: 1,
  revision: 4,
  savedAtMs: 1_000,
  layoutHash: 'layout',
  jobHash: 'job',
  sizePercent: 150,
  seed: 7,
  settings: { sensitivity: 1, muted: false, channelGains: {}, preferences: {} },
  lifetime: {
    paidRowKeys: [],
    ownedSkills: [],
    flags: {},
    achievements: [],
    progress: 0,
    playSeconds: 0,
    notebookReadAtMs: 0,
  },
  run: {
    elapsedSeconds: 0,
    cabinetOrder: ['a', 'b', 'c'],
    openCount: 1,
    issued: { a: 0, b: 0, c: 0 },
    repairedKeys: [],
    carryKeys: [null, null, null, null, null],
    seated: [],
    loose: [],
    stacks: [],
    camera: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 },
    milestones: { rows: [], combos: [], cabinets: [], job: false },
    pendingDelivery: null,
    acts: {
      everMisfiled: false,
      misfileRecovered: 0,
      longCarryFiled: 0,
      handFiledRows: [],
      batchRows: [],
      stackRows: [],
      cabinetExtremes: {},
      placements: [],
      priorMistakes: [],
    },
    loads: { nextLoadId: 1, activeLoadId: null, loads: [] },
  },
  ...over,
});

describe('paying a row', () => {
  const rows = [
    row('a/0', 'a', 0, true),
    row('a/1', 'a', 0, false),
    row('b/0', 'b', 1, true),
  ];

  it('pays a completed row once and remembers the key', () => {
    const first = payCompletedRows(record(), board(rows));
    expect(first.paid).toEqual(['a/0', 'b/0']);
    expect(first.changed).toBe(true);
    expect(first.record.lifetime.paidRowKeys).toEqual(['a/0', 'b/0']);
  });

  it('pays nothing the second time, so a reload cannot re-pay a row', () => {
    const first = payCompletedRows(record(), board(rows));
    const second = payCompletedRows(first.record, board(rows));
    expect(second.paid).toEqual([]);
    expect(second.changed).toBe(false);
    expect(second.record).toBe(first.record);
  });

  it('pays nothing for a row that is not complete, which is what a misfile leaves', () => {
    const misfiled = [row('a/0', 'a', 0, false)];
    expect(payCompletedRows(record(), board(misfiled)).paid).toEqual([]);
  });

  it('pays again once the misfile is corrected, and only then', () => {
    const misfiled = [row('a/0', 'a', 0, false)];
    const afterMisfile = payCompletedRows(record(), board(misfiled));
    expect(afterMisfile.record.lifetime.paidRowKeys).toEqual([]);
    const corrected = payCompletedRows(afterMisfile.record, board([row('a/0', 'a', 0, true)]));
    expect(corrected.paid).toEqual(['a/0']);
  });

  it('records the ids a combo and a cabinet need, not just counts', () => {
    const paid = payCompletedRows(record(), board(rows)).record.lifetime.paidRowKeys;
    const milestones = milestonesOf(paid, board(rows));
    expect(milestones.rows).toEqual(['a/0', 'b/0']);
    // Group 1 has one row in this board and it paid, so it is finished; group 0
    // has two and one is still open, so it is not.
    expect(milestones.combos).toEqual([1]);
    expect(milestones.cabinets).toEqual(['b']);
    expect(milestones.job).toBe(false);
    const all = milestonesOf(['a/0', 'a/1', 'b/0'], board(rows));
    expect(all.combos).toEqual([0, 1]);
    expect(all.cabinets).toEqual(['a', 'b']);
    expect(all.job).toBe(true);
  });

  it('writes the milestone record into the run as it pays', () => {
    const paid = payCompletedRows(record(), board(rows));
    expect(paid.record.run.milestones.rows).toEqual(['a/0', 'b/0']);
  });
});

describe('the spool ledger', () => {
  it('counts distinct rows, never a running total', () => {
    const ledger = ledgerOf(record({ lifetime: { ...record().lifetime, paidRowKeys: ['a/0', 'a/0', 'b/0'] } }), board([]));
    expect(ledger.rows).toBe(2);
  });

  it('sums what is owned rather than what was paid for it', () => {
    const base = record();
    const ledger = ledgerOf(
      { ...base, lifetime: { ...base.lifetime, paidRowKeys: ['a/0', 'a/1'], ownedSkills: ['far-tray'] } },
      board([]),
    );
    expect(ledger.spent).toBe(6);
    expect(ledger.available).toBe(0);
  });
});

describe('buying from the notebook', () => {
  const boardWith = (count: number): SessionBoard =>
    board(Array.from({ length: count }, (_, index) => row(`a/${index}`, 'a', 0, true)));
  /** A record whose rows have already paid, which is how income arrives in play. */
  const earned = (count: number): ShopRecord => payCompletedRows(record(), boardWith(count)).record;

  it('refuses what he cannot afford and says how far short he is', () => {
    const result = buySkill(earned(2), boardWith(2), 'lamp');
    expect(result.outcome).toBe('short');
    expect(result.missing).toBe(28);
    expect(result.changed).toBe(false);
    expect(result.record.lifetime.ownedSkills).toEqual([]);
  });

  it('buys at 6, 16 and 30, each once', () => {
    // 52 is the catalogue's own total, which is the most this shop can ever ask.
    const rich = earned(52);
    const six = buySkill(rich, boardWith(52), 'far-tray');
    expect(six.outcome).toBe('bought');
    expect(six.record.lifetime.ownedSkills).toEqual(['far-tray']);
    const sixteen = buySkill(six.record, boardWith(52), 'cart');
    expect(sixteen.outcome).toBe('bought');
    const thirty = buySkill(sixteen.record, boardWith(52), 'lamp');
    expect(thirty.outcome).toBe('bought');
    expect(thirty.record.lifetime.ownedSkills).toEqual(['far-tray', 'cart', 'lamp']);
    expect(ledgerOf(thirty.record, boardWith(52)).available).toBe(0);
  });

  it('refuses the lamp at 30 earned, which is where the catalogue prices it out', () => {
    const thirty = earned(30);
    expect(buySkill(thirty, boardWith(30), 'far-tray').outcome).toBe('bought');
    const withTray = buySkill(thirty, boardWith(30), 'far-tray').record;
    expect(buySkill(withTray, boardWith(30), 'cart').outcome).toBe('bought');
    const withCart = buySkill(withTray, boardWith(30), 'cart').record;
    expect(buySkill(withCart, boardWith(30), 'lamp').outcome).toBe('short');
  });

  it('refuses a repeat buy without charging twice', () => {
    const first = buySkill(earned(6), boardWith(6), 'far-tray');
    const again = buySkill(first.record, boardWith(6), 'far-tray');
    expect(again.outcome).toBe('owned');
    expect(again.changed).toBe(false);
    expect(ledgerOf(again.record, boardWith(6)).spent).toBe(6);
    expect(ledgerOf(again.record, boardWith(6)).available).toBe(0);
  });

  it('refuses an id the catalogue does not have', () => {
    expect(buySkill(earned(30), boardWith(30), 'chandelier').outcome).toBe('unknown');
  });
});

describe('opening a cabinet', () => {
  it('only ever opens, never closes', () => {
    const opened = noteOpenCabinets(record(), 2);
    expect(opened.opened).toBe(1);
    expect(opened.record.run.openCount).toBe(2);
    const back = noteOpenCabinets(opened.record, 1);
    expect(back.changed).toBe(false);
    expect(back.record.run.openCount).toBe(2);
  });

  it('never opens more cabinets than the job has', () => {
    expect(noteOpenCabinets(record(), 9).record.run.openCount).toBe(3);
  });
});

describe('achievements', () => {
  it('keeps what was earned and never earns a second copy', () => {
    const facts = { ...EMPTY_SHOP_FACTS, misfileRecovered: 1 };
    const first = awardAchievements(record(), facts, 5_000);
    expect(first.earned).toEqual(['second-thoughts']);
    expect(first.record.lifetime.achievements).toEqual([{ id: 'second-thoughts', atMs: 5_000 }]);
    const again = awardAchievements(first.record, facts, 9_000);
    expect(again.earned).toEqual([]);
    expect(again.changed).toBe(false);
  });
});

describe('the notebook the session builds', () => {
  it('prints the shop ledger and the job totals, not a fixed catalogue', () => {
    const rows = [row('a/0', 'a', 0, true), row('a/1', 'a', 0, true)];
    const paid = payCompletedRows(record(), board(rows)).record;
    const input = sessionNotebook(paid, board(rows), { filed: 2, correct: 2, rowsWithTab: 0, playSeconds: 61 }, {
      rows: 2,
      groups: 1,
      blocks: 1,
    });
    const pages = notebookPages(input);
    const unlocks = pages.find((page) => page.id === 'unlocks');
    expect(unlocks?.note).toContain('2 spools to spend');
    const run = pages.find((page) => page.id === 'run');
    expect(run?.rows.find((entry) => entry.id === 'filed')?.line).toBe('2 of 4');
    expect(run?.rows.find((entry) => entry.id === 'time')?.line).toBe('1 minute 1 second');
    expect(run?.note).toBe('Every row is full.');
  });

  it('offers the first thing he can afford and marks the rest short', () => {
    const rows = Array.from({ length: 6 }, (_, index) => row(`a/${index}`, 'a', 0, true));
    const paid = payCompletedRows(record(), board(rows)).record;
    const pages = notebookPages(
      sessionNotebook(paid, board(rows), { filed: 6, correct: 6, rowsWithTab: 0, playSeconds: 0 }, {
        rows: 6,
        groups: 1,
        blocks: 1,
      }),
    );
    const unlocks = pages.find((page) => page.id === 'unlocks');
    expect(unlocks?.rows.map((entry) => [entry.id, entry.state])).toEqual([
      ['far-tray', 'buyable'],
      ['cart', 'short'],
      ['lamp', 'short'],
    ]);
  });
});

describe('a new profile', () => {
  it('writes a record the reader accepts, hashed against its own job and layout', async () => {
    const { createShopRecord } = await import('../../src/game/shop-save');
    const { decodeShopRecord } = await import('../../src/game/shop-save');
    const { encodeShopRecord } = await import('../../src/game/shop-save');
    const { createShopJob } = await import('../../src/game/shop-job');
    const { CABINETS } = await import('../../src/three/cabinets');
    const { SHOP_LAYOUT } = await import('../../src/three/shop-layout');
    const job = createShopJob(CABINETS, 424242);
    const layout = { cabinets: SHOP_LAYOUT.cabinets, props: SHOP_LAYOUT.props } as unknown as Parameters<typeof createShopRecord>[0]['layout'];
    const fresh = createShopRecord({ sizePercent: 150, seed: 424242, job, layout, nowMs: 1 });
    expect(fresh.run.openCount).toBe(1);
    expect(fresh.run.cabinetOrder.length).toBe(job.cabinets.length);
    expect(fresh.lifetime.paidRowKeys).toEqual([]);
    const encoded = encodeShopRecord(fresh);
    expect(encoded.kind).toBe('ok');
    if (encoded.kind !== 'ok') return;
    const decoded = decodeShopRecord(encoded.text, { job });
    expect(decoded.kind).toBe('ok');
    if (decoded.kind === 'ok') expect(decoded.record.run.cabinetOrder).toEqual(fresh.run.cabinetOrder);
  });
});
