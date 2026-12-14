import { describe, expect, it } from 'vitest';
import { CABINETS } from '../../src/three/cabinets';
import { createShopJob } from '../../src/game/shop-job';
import { shopBoard, shopModelOptions } from '../../src/game/shop-worldgen';
import { createModel } from '../../src/game/model';
import { rowComplete } from '../../src/game/shop-job';
import { arrive, emptyInventory, pickUp, seat, seatsOf } from '../../src/game/shop-inventory';

/**
 * P02b — the shop's board, built from the job.
 *
 * The point of the extraction is that the model can run a shop at all: rows at
 * their own length, one tape per home key, the job's groups and defects, and
 * ids that survive a rebuild. The last test files a whole cabinet through the
 * model and the inventory to prove the two halves fit.
 */
const job = () => createShopJob(CABINETS, 424242);

describe('the shop board from the job (P02b)', () => {
  it('builds one row per planned row, at that row\'s capacity', () => {
    const built = job();
    const { board } = shopBoard(built);
    expect(board.rows).toHaveLength(built.rows.length);
    built.rows.forEach((row, index) => {
      expect(board.rows[index].slots).toHaveLength(row.slotCount);
      expect(board.rows[index].group).toBe(row.group);
    });
    expect(board.tapes).toHaveLength(built.homeKeys.length);
    expect(board.totalTapes).toBe(built.homeKeys.length);
  });

  it('names every tape by its home key, with the job\'s group and defect', () => {
    const built = job();
    const { board, idOfKey, keyOfId } = shopBoard(built);
    expect(idOfKey.size).toBe(built.homeKeys.length);
    for (const key of built.homeKeys) {
      const id = idOfKey.get(key);
      expect(id).toBeDefined();
      expect(keyOfId[id!]).toBe(key);
      // Match on the row's own key: several rows share a cabinet id, so a
      // cabinet-id prefix would find the first row of the cabinet, not this one.
      const row = built.rows.find((candidate) => key.startsWith(`${candidate.rowKey}/`))!;
      expect(board.tapes[id!].group).toBe(row.group);
    }
    const damaged = built.cabinets.flatMap((cabinet) => [...cabinet.defects.keys()]);
    expect(board.defectCount).toBe(damaged.length);
    for (const key of damaged) expect(board.tapes[idOfKey.get(key)!].defect).not.toBeNull();
  });

  it('a rebuild of the same seed lands on the same ids', () => {
    const one = shopBoard(job());
    const two = shopBoard(job());
    expect([...one.idOfKey.entries()]).toEqual([...two.idOfKey.entries()]);
  });


  it('files a whole cabinet through the board, the model and the inventory', () => {
    const built = job();
    const { board, idOfKey } = shopBoard(built);
    const model = createModel(board, shopModelOptions(built));
    const inventory = emptyInventory();
    const cabinet = built.cabinets[0];
    const keys = [...cabinet.homeKeys];
    expect(arrive(inventory, new Map(keys.map((key, index) => [key, index])))).toBe(true);

    for (const key of keys) {
      // Match on the row's own key: several rows share a cabinet id.
      const rowIndex = built.rows.findIndex((row) => key.startsWith(`${row.rowKey}/`));
      const row = built.rows[rowIndex];
      const slot = row.homeKeys.indexOf(key);
      expect(pickUp(inventory, key)).toBe(true);
      expect(seat(inventory, key, key)).toBe(true);
      expect(model.file(idOfKey.get(key)!, rowIndex, slot).ok).toBe(true);
    }

    const seats = seatsOf(inventory, (key) => {
      const row = built.rows.find((candidate) => key.startsWith(`${candidate.rowKey}/`));
      return row?.group;
    });
    for (const row of cabinet.rows) expect(rowComplete(row, seats)).toBe(true);
    expect(model.milestones()).toMatchObject({ cabinets: 1, jobComplete: false });
    expect(model.progress().misfiles).toBe(0);
  });
});
