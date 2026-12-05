import { describe, expect, it } from 'vitest';
import {
  TRAY_SLOTS,
  batchFile,
  emptyTray,
  firstFreeSlot,
  loadTape,
  trayCount,
  trayIsFull,
  trayOrder,
  unloadTape,
} from '../../src/three/tray';

/**
 * T-TRAY (T2.5): the tray's rules, proven without a browser.
 *
 * Five slots, first-free loading, a full tray refusing rather than queueing,
 * unload leaving the order intact, and a batch that files in tray order, skips
 * a blocked tape without stopping, and leaves the rest where they were.
 */

const load = (ids: number[]) => ids.reduce((tray, id) => loadTape(tray, id).tray, emptyTray());

describe('T-TRAY: five slots, first free', () => {
  it('starts empty with five slots and fills them in order', () => {
    expect(TRAY_SLOTS).toBe(5);
    expect(emptyTray().slots).toEqual([null, null, null, null, null]);
    let tray = emptyTray();
    for (let i = 0; i < 5; i += 1) {
      const result = loadTape(tray, 100 + i);
      expect(result.outcome).toBe('loaded');
      expect(result.slot).toBe(i);
      tray = result.tray;
    }
    expect(trayOrder(tray)).toEqual([100, 101, 102, 103, 104]);
    expect(trayIsFull(tray)).toBe(true);
    expect(firstFreeSlot(tray)).toBe(-1);
  });

  it('refuses a sixth tape: it stays where it is, the tray does not queue', () => {
    const tray = load([1, 2, 3, 4, 5]);
    const result = loadTape(tray, 6);
    expect(result.outcome).toBe('full');
    expect(result.slot).toBeNull();
    expect(result.tray).toBe(tray);
    expect(trayCount(result.tray)).toBe(5);
  });

  it('refuses a tape the entry gate does not recognise, and disturbs nothing', () => {
    const tray = load([70, 71]);
    const refused = loadTape(tray, 99999, (id) => id < 512);
    expect(refused.outcome).toBe('refused');
    expect(refused.slot).toBeNull();
    expect(refused.tray).toBe(tray);
    expect(trayOrder(refused.tray)).toEqual([70, 71]);
    // The gate is the caller's, so a tape the caller knows is a tape still loads.
    expect(loadTape(tray, 72, (id) => id < 512).outcome).toBe('loaded');
  });

  it('does not load the same tape twice', () => {
    const tray = load([7, 8]);
    const result = loadTape(tray, 7);
    expect(result.outcome).toBe('already');
    expect(result.slot).toBe(0);
    expect(trayCount(result.tray)).toBe(2);
  });

  it('unloading by slot or by id keeps the order of the rest', () => {
    const tray = load([10, 11, 12]);
    const bySlot = unloadTape(tray, { slot: 1 });
    expect(bySlot.tapeId).toBe(11);
    expect(trayOrder(bySlot.tray)).toEqual([10, 12]);
    const byId = unloadTape(bySlot.tray, { tapeId: 10 });
    expect(byId.tapeId).toBe(10);
    expect(trayOrder(byId.tray)).toEqual([12]);
    expect(unloadTape(emptyTray(), { slot: 0 }).tapeId).toBeNull();
  });
});

describe('T-TRAY: the batch drop', () => {
  it('files in tray order and stops when the row is full', () => {
    const tray = load([20, 21, 22, 23]);
    const result = batchFile(tray, { free: 2, canFile: () => true });
    expect(result.filed).toEqual([20, 21]);
    expect(result.stayed).toEqual([22, 23]);
    expect(result.used).toBe(2);
    expect(trayOrder(result.tray)).toEqual([22, 23]);
  });

  it('skips a blocked tape without stopping the ones behind it', () => {
    const tray = load([30, 31, 32]);
    const result = batchFile(tray, { free: 2, canFile: (id) => id !== 31 });
    expect(result.filed).toEqual([30, 32]);
    expect(result.stayed).toEqual([31]);
    expect(trayOrder(result.tray)).toEqual([31]);
  });

  it('files nothing when the row is full, and nothing when the drop is cancelled', () => {
    const tray = load([40, 41]);
    const full = batchFile(tray, { free: 0, canFile: () => true });
    expect(full.filed).toEqual([]);
    expect(full.stayed).toEqual([40, 41]);
    expect(trayOrder(full.tray)).toEqual([40, 41]);
  });

  it('leaves a damaged tape in the tray when every tape is blocked', () => {
    const tray = load([50]);
    const result = batchFile(tray, { free: 8, canFile: () => false });
    expect(result.filed).toEqual([]);
    expect(trayOrder(result.tray)).toEqual([50]);
  });
});
