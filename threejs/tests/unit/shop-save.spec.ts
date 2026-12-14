import { describe, expect, it } from 'vitest';
import { CABINETS } from '../../src/three/cabinets';
import { createShopJob } from '../../src/game/shop-job';
import {
  CARRY_SLOT_COUNT,
  SHOP_SAVE_KEY,
  decodeShopRecord,
  encodeShopRecord,
  jobHashOf,
  layoutHashOf,
  recheckPendingDelivery,
  acknowledge,
  autosaveDue,
  emptyAutosave,
  flushNow,
  freezeAutosave,
  markDirty,
  markWriting,
  planShopBoot,
  recoveryViewFor,
  canStartFresh,
  suppressesWrites,
  type ShopRecord,
} from '../../src/game/shop-save';

/**
 * P03a — the v3 record's boundary.
 *
 * Every case is a way a file can arrive that the shop must not play: too big,
 * cut off, the wrong version, a number that is not a number, a quaternion that
 * is not a rotation, one tape in two places, a key the job does not have, a
 * cabinet issued more than it holds, or a job that is not the job the record was
 * written against. Each one comes back as a named recovery reason, never as a
 * half-restored run.
 */
const job = () => createShopJob(CABINETS, 90210);

const recordFor = (built = job()): ShopRecord => {
  const cabinet = built.cabinets[0];
  const keys = [...cabinet.homeKeys];
  return {
    version: 3,
    rules: 1,
    revision: 1,
    savedAtMs: 1_760_000_000_000,
    layoutHash: 'a'.repeat(64),
    jobHash: jobHashOf(built),
    sizePercent: 100,
    seed: built.seed,
    settings: { sensitivity: 1, muted: false, channelGains: { master: 1 }, preferences: { reduceMotion: false } },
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
      elapsedSeconds: 12.5,
      cabinetOrder: built.cabinets.map((entry) => entry.id),
      openCount: 1,
      issued: { [cabinet.id]: 2 },
      repairedKeys: [],
      carryKeys: new Array(CARRY_SLOT_COUNT).fill(null),
      seated: [
        { homeKey: keys[0], destinationKey: keys[0] },
        { homeKey: keys[1], destinationKey: keys[1] },
      ],
      loose: [],
      stacks: [],
      camera: { x: 0, y: 1.6, z: 2, yaw: 0, pitch: 0 },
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
  };
};

const roundTrip = (record: ShopRecord) => {
  const encoded = encodeShopRecord(record);
  expect(encoded.kind).toBe('ok');
  if (encoded.kind !== 'ok') throw new Error('unreachable');
  return encoded;
};

describe('the v3 record (P03a)', () => {
  it('lives under its own key and round-trips unchanged', () => {
    expect(SHOP_SAVE_KEY).toBe('tidy-tapes-3d-shop-v3');
    const built = job();
    const record = recordFor(built);
    const encoded = roundTrip(record);
    const decoded = decodeShopRecord(encoded.text, { job: built });
    expect(decoded.kind).toBe('ok');
    if (decoded.kind !== 'ok') return;
    expect(decoded.record.revision).toBe(1);
    expect(decoded.record.run.seated).toHaveLength(2);
    expect(decoded.record.jobHash).toBe(record.jobHash);
  });

  it('refuses an oversized record before anything else', () => {
    const encoded = encodeShopRecord(recordFor(), 100);
    expect(encoded).toMatchObject({ kind: 'recovery', reason: 'oversized' });
    const decoded = decodeShopRecord('{"version":3}', { limit: 4 });
    expect(decoded).toMatchObject({ kind: 'recovery', reason: 'oversized' });
  });

  it('refuses a cut-off file, a wrong version and a wrong rules version', () => {
    const text = roundTrip(recordFor()).text;
    expect(decodeShopRecord(text.slice(0, text.length - 20))).toMatchObject({ kind: 'recovery', reason: 'truncated' });
    expect(decodeShopRecord(JSON.stringify({ ...JSON.parse(text), version: 2 }))).toMatchObject({
      kind: 'recovery',
      reason: 'unknown-version',
    });
    expect(decodeShopRecord(JSON.stringify({ ...JSON.parse(text), rules: 9 }))).toMatchObject({
      kind: 'recovery',
      reason: 'unknown-rules',
    });
    expect(decodeShopRecord(JSON.stringify({ ...JSON.parse(text), revision: 0 }))).toMatchObject({
      kind: 'recovery',
      reason: 'bad-revision',
    });
  });

  it('refuses a quaternion that is not a rotation', () => {
    const record = recordFor();
    record.run.loose.push({ key: record.run.seated[0].homeKey, surface: 'table-1', parentKey: null, x: 0, y: 0, z: 0, qx: 1, qy: 1, qz: 0, qw: 0 });
    const text = roundTrip(record).text;
    expect(decodeShopRecord(text)).toMatchObject({ kind: 'recovery', reason: 'bad-quaternion' });
  });

  it('refuses one tape in two places', () => {
    const record = recordFor();
    record.run.carryKeys[0] = record.run.seated[0].homeKey;
    const decoded = decodeShopRecord(roundTrip(record).text, { job: job() });
    expect(decoded.kind).toBe('recovery');
    if (decoded.kind === 'recovery') expect(['duplicate-key']).toContain(decoded.reason);
  });

  it('refuses a key the job does not have, and a cabinet issued more than it holds', () => {
    const built = job();
    const record = recordFor(built);
    record.run.seated[0].destinationKey = 'no-such/0/0';
    const decoded = decodeShopRecord(roundTrip(record).text, { job: built });
    expect(decoded).toMatchObject({ kind: 'recovery', reason: 'unknown-key' });

    const overfull = recordFor(built);
    overfull.run.seated = [];
    overfull.run.issued = { [built.cabinets[0].id]: built.cabinets[0].homeKeys.length + 1 };
    expect(decodeShopRecord(roundTrip(overfull).text, { job: built })).toMatchObject({
      kind: 'recovery',
      reason: 'over-capacity',
    });
  });

  it('refuses a record written against another job', () => {
    const record = recordFor();
    record.jobHash = 'b'.repeat(64);
    expect(decodeShopRecord(roundTrip(record).text, { job: job() })).toMatchObject({
      kind: 'recovery',
      reason: 'job-mismatch',
    });
  });

  it('a job hash is stable for a seed and moves when the job does', () => {
    expect(jobHashOf(job())).toBe(jobHashOf(job()));
    expect(jobHashOf(job())).not.toBe(jobHashOf(createShopJob(CABINETS, 90211)));
  });

  it('a layout hash ignores file order and notices a real change', () => {
    const one = layoutHashOf({ cabinets: [{ id: 'c1', x: 1 }, { id: 'c0', x: 2 }], props: [{ id: 'p0', y: 1 }] });
    const two = layoutHashOf({ cabinets: [{ id: 'c0', x: 2 }, { id: 'c1', x: 1 }], props: [{ id: 'p0', y: 1 }] });
    const moved = layoutHashOf({ cabinets: [{ id: 'c1', x: 1 }, { id: 'c0', x: 3 }], props: [{ id: 'p0', y: 1 }] });
    expect(one).toBe(two);
    expect(one).not.toBe(moved);
  });
});

describe('the acts, the loads and the pending token (P03a)', () => {
  it('carries placement facts and a monotonic load ledger', () => {
    const built = job();
    const record = recordFor(built);
    record.run.acts.placements = [
      { key: record.run.seated[0].homeKey, path: 'carry', carryLoadId: 1, distanceM: 6.2 },
      { key: record.run.seated[1].homeKey, path: 'hand', carryLoadId: null, distanceM: 0.4 },
    ];
    record.run.loads = { nextLoadId: 2, activeLoadId: null, loads: [{ id: 1, keys: [record.run.seated[0].homeKey], creditedRow: 'c0/0' }] };
    const decoded = decodeShopRecord(roundTrip(record).text, { job: built });
    expect(decoded.kind).toBe('ok');
    if (decoded.kind !== 'ok') return;
    expect(decoded.record.run.acts.placements).toHaveLength(2);
    expect(decoded.record.run.loads.nextLoadId).toBe(2);
  });

  it('refuses a negative distance, a reused load id and an active load that is not there', () => {
    const built = job();
    const negative = recordFor(built);
    negative.run.acts.placements = [{ key: negative.run.seated[0].homeKey, path: 'hand', carryLoadId: null, distanceM: -1 }];
    expect(decodeShopRecord(roundTrip(negative).text, { job: built })).toMatchObject({
      kind: 'recovery',
      reason: 'bad-number',
    });

    const reused = recordFor(built);
    reused.run.loads = {
      nextLoadId: 3,
      activeLoadId: null,
      loads: [
        { id: 1, keys: [], creditedRow: null },
        { id: 1, keys: [], creditedRow: null },
      ],
    };
    expect(decodeShopRecord(roundTrip(reused).text, { job: built })).toMatchObject({
      kind: 'recovery',
      reason: 'duplicate-key',
    });

    const ghost = recordFor(built);
    ghost.run.loads = { nextLoadId: 4, activeLoadId: 3, loads: [{ id: 1, keys: [], creditedRow: null }] };
    expect(decodeShopRecord(roundTrip(ghost).text, { job: built })).toMatchObject({
      kind: 'recovery',
      reason: 'bad-structure',
    });
  });

  it('applies a pending delivery only when it still matches the cursors', () => {
    const built = job();
    const record = recordFor(built);
    const cabinetId = built.cabinets[0].id;
    record.run.pendingDelivery = { kind: 'refill', cabinetId, expectedIssued: 2 };
    expect(recheckPendingDelivery(record, built)).toMatchObject({ kind: 'apply' });

    record.run.pendingDelivery = { kind: 'refill', cabinetId, expectedIssued: 1 };
    expect(recheckPendingDelivery(record, built)).toEqual({ kind: 'drop', reason: 'stale' });

    record.run.pendingDelivery = { kind: 'refill', cabinetId: 'no-such', expectedIssued: 0 };
    expect(recheckPendingDelivery(record, built)).toEqual({ kind: 'drop', reason: 'unknown-cabinet' });

    record.run.pendingDelivery = { kind: 'advance', cabinetId, expectedIssued: 2 };
    record.run.openCount = 2;
    expect(recheckPendingDelivery(record, built)).toEqual({ kind: 'drop', reason: 'stale' });

    record.run.pendingDelivery = null;
    expect(recheckPendingDelivery(record, built)).toEqual({ kind: 'drop', reason: 'none' });
  });
});

describe('the writer discipline (P03a)', () => {
  it('writes once after 250 ms of quiet, and at 1 s even without quiet', () => {
    let state = emptyAutosave();
    state = markDirty(state, 1, 0);
    expect(autosaveDue(state, 100)).toMatchObject({ kind: 'wait' });
    state = markDirty(state, 2, 200);
    expect(autosaveDue(state, 400)).toMatchObject({ kind: 'wait' });
    expect(autosaveDue(state, 450)).toEqual({ kind: 'flush', generation: 2 });

    // A player who never stops filing still gets a save a second in.
    let busy = emptyAutosave();
    for (let tick = 0; tick < 1000; tick += 100) busy = markDirty(busy, tick / 100 + 1, tick);
    expect(autosaveDue(busy, 1000)).toMatchObject({ kind: 'flush' });
  });

  it('keeps one writer and acknowledges only the newest generation', () => {
    let state = emptyAutosave();
    state = markDirty(state, 5, 0);
    state = markWriting(state, 5);
    expect(autosaveDue(state, 5000)).toMatchObject({ kind: 'busy', generation: 5 });

    state = markDirty(state, 6, 10);
    state = acknowledge(state, 5);
    expect(state.acknowledged).toBe(5);
    expect(state.dirty).toBe(6);
    expect(autosaveDue(state, 5000)).toEqual({ kind: 'flush', generation: 6 });

    state = markWriting(state, 6);
    state = acknowledge(state, 6);
    expect(state).toMatchObject({ dirty: null, writing: null, acknowledged: 6 });
    expect(autosaveDue(state, 9000)).toEqual({ kind: 'idle' });
  });

  it('a stale writer freezes autosave instead of overwriting', () => {
    let state = emptyAutosave();
    state = markDirty(state, 3, 0);
    state = freezeAutosave(state);
    expect(autosaveDue(state, 10_000)).toEqual({ kind: 'frozen' });
    expect(markDirty(state, 4, 10_000).dirty).toBe(3);
    expect(flushNow(state)).toEqual({ kind: 'frozen' });
  });

  it('flushes immediately when asked, and does nothing when clean', () => {
    let state = emptyAutosave();
    expect(flushNow(state)).toEqual({ kind: 'idle' });
    state = markDirty(state, 7, 0);
    expect(flushNow(state)).toEqual({ kind: 'flush', generation: 7 });
    state = markWriting(state, 7);
    expect(flushNow(state)).toMatchObject({ kind: 'busy' });
  });
});

describe('the boot order (P03a)', () => {
  const built = job();
  const sizes = new Set([100, 125, 150]);
  const input = (patch: Partial<Parameters<typeof planShopBoot>[0]> = {}) => ({
    stored: null as string | null,
    requestedSize: null as number | null,
    v1Present: false,
    isValidSize: (size: number) => sizes.has(size),
    jobForSize: (size: number, seed: number) => (sizes.has(size) && seed === built.seed ? built : null),
    ...patch,
  });

  it('starts fresh at a valid requested size, or at 150', () => {
    expect(planShopBoot(input())).toMatchObject({ kind: 'fresh', sizePercent: 150, source: 'default' });
    expect(planShopBoot(input({ requestedSize: 125 }))).toMatchObject({
      kind: 'fresh',
      sizePercent: 125,
      source: 'requested',
    });
    // An invalid request with no record falls back rather than failing.
    expect(planShopBoot(input({ requestedSize: 137 }))).toMatchObject({ kind: 'fresh', sizePercent: 150 });
    expect(planShopBoot(input({ v1Present: true }))).toMatchObject({ kind: 'fresh', v1Present: true });
  });

  it('resumes at the saved size and refuses a conflicting request', () => {
    const text = roundTrip(recordFor(built)).text;
    expect(planShopBoot(input({ stored: text }))).toMatchObject({ kind: 'resume', sizePercent: 100 });
    expect(planShopBoot(input({ stored: text, requestedSize: 100 }))).toMatchObject({ kind: 'resume' });
    const conflict = planShopBoot(input({ stored: text, requestedSize: 150 }));
    expect(conflict).toMatchObject({ kind: 'recovery', reason: 'size-conflict', offerResumeAt: 100 });
    const invalid = planShopBoot(input({ stored: text, requestedSize: 137 }));
    expect(invalid).toMatchObject({ kind: 'recovery', reason: 'size-invalid', offerResumeAt: 100 });
  });

  it('a broken record goes to recovery with its own reason, and writes stop', () => {
    const text = roundTrip(recordFor(built)).text;
    const truncated = planShopBoot(input({ stored: text.slice(0, 40) }));
    expect(truncated).toMatchObject({ kind: 'recovery', reason: 'truncated' });
    expect(suppressesWrites(truncated)).toBe(true);
    expect(suppressesWrites(planShopBoot(input()))).toBe(false);

    const foreign = recordFor(built);
    foreign.jobHash = 'c'.repeat(64);
    expect(planShopBoot(input({ stored: roundTrip(foreign).text }))).toMatchObject({
      kind: 'recovery',
      reason: 'job-mismatch',
      offerResumeAt: 100,
    });
  });

  it('a fresh job needs a working export first', () => {
    const plan = planShopBoot(input({ stored: '{"version":3}' }));
    expect(plan.kind).toBe('recovery');
    if (plan.kind !== 'recovery') return;
    const view = recoveryViewFor(plan, '{"broken":true}');
    expect(view.exported).toBe(false);
    expect(canStartFresh(view)).toBe(false);
    expect(canStartFresh({ ...view, exported: true })).toBe(true);
    expect(canStartFresh(recoveryViewFor(plan, null))).toBe(false);
  });
});
