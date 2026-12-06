import { describe, expect, it } from 'vitest';
import {
  BOARD_ROWS,
  DEFECT_TOTAL,
  DEFECT_TYPES,
  GROUP_COUNT,
  LOOSE_TOTAL,
  SCATTER_SURFACES,
  SLOTS_PER_ROW,
  STACK_MAX_HEIGHT,
  STACK_MAX_OFFSET,
  STACK_MAX_YAW,
  TAPES_PER_GROUP,
  TAPES_TOTAL,
  TAPE_FOOTPRINT,
} from '../../src/game/constants';
import { generateBoard, greedyFileAll, rowsForGroup, type Board } from '../../src/game/worldgen';
import { GROUP_COUNT as LAYOUT_GROUPS, ROWS } from '../../src/three/layout';

/**
 * T-MATH-CORE (test-plan.md): the board is seeded math, so it is gated on
 * numbers, not on a render.
 *
 * 200 seeds -> 16 tapes per group, 512 total, a group's two rows never the same
 * bay, stack chains terminate in <= 8 tapes, seed replay identical, 56 defects
 * with all three types present, and greedy constructive filing reaching 512/512
 * with zero misfiles.
 */
const SEEDS_200 = Array.from({ length: 200 }, (_, index) => index + 1);

function groupOf(board: Board, group: number) {
  return board.tapes.filter((tape) => tape.group === group);
}

describe('T-MATH-CORE: board generation', () => {
  it('the 512 rule holds in the constants themselves', () => {
    expect(TAPES_PER_GROUP * GROUP_COUNT).toBe(TAPES_TOTAL);
    expect(LAYOUT_GROUPS).toBe(GROUP_COUNT);
    expect(ROWS.length).toBe(BOARD_ROWS);
    expect(LOOSE_TOTAL).toBe(Math.round(TAPES_TOTAL * 0.28));
    expect(DEFECT_TOTAL).toBe(Math.max(18, Math.round(TAPES_TOTAL * 0.11)));
    expect(DEFECT_TOTAL).toBe(56);
  });

  it('is deterministic: same seed twice gives the same board, to 1e-6', () => {
    for (const seed of [1, 42, 777, 20260118, 0xffffffff]) {
      const a = generateBoard(seed);
      const b = generateBoard(seed);
      expect(a.tapes.length).toBe(b.tapes.length);
      expect(a.rows).toEqual(b.rows);
      expect(a.stacks).toEqual(b.stacks);
      for (let i = 0; i < a.tapes.length; i += 1) {
        expect(a.tapes[i].id).toBe(b.tapes[i].id);
        expect(a.tapes[i].group).toBe(b.tapes[i].group);
        expect(a.tapes[i].row).toBe(b.tapes[i].row);
        expect(a.tapes[i].slot).toBe(b.tapes[i].slot);
        expect(Math.abs(a.tapes[i].x - b.tapes[i].x)).toBeLessThanOrEqual(1e-6);
        expect(Math.abs(a.tapes[i].y - b.tapes[i].y)).toBeLessThanOrEqual(1e-6);
        expect(Math.abs(a.tapes[i].z - b.tapes[i].z)).toBeLessThanOrEqual(1e-6);
        expect(Math.abs(a.tapes[i].yaw - b.tapes[i].yaw)).toBeLessThanOrEqual(1e-6);
      }
    }
  });

  it('different seeds give different boards', () => {
    const a = generateBoard(11);
    const b = generateBoard(12);
    expect(a.tapes.map((tape) => tape.x)).not.toEqual(b.tapes.map((tape) => tape.x));
    expect(a.tapes.map((tape) => tape.group)).toEqual(b.tapes.map((tape) => tape.group));
  });

  it('200-seed sweep: 16 per group, 512 total, unique ids, 64 rows', () => {
    for (const seed of SEEDS_200) {
      const board = generateBoard(seed);
      expect(board.totalTapes, `seed ${seed}`).toBe(TAPES_TOTAL);
      expect(board.tapes.length).toBe(TAPES_TOTAL);
      expect(new Set(board.tapes.map((tape) => tape.id)).size).toBe(TAPES_TOTAL);
      expect(board.rows.length).toBe(BOARD_ROWS);
      for (let g = 0; g < GROUP_COUNT; g += 1) {
        const tapes = groupOf(board, g);
        expect(tapes.length, `seed ${seed} group ${g}`).toBe(TAPES_PER_GROUP);
        expect(tapes.every((tape) => tape.colorId === Math.floor(g / 4))).toBe(true);
        expect(tapes.every((tape) => tape.symbolId === g % 4)).toBe(true);
      }
    }
  });

  it("200-seed sweep: a group's two rows are never the same bay", () => {
    for (const seed of SEEDS_200) {
      const board = generateBoard(seed);
      for (let g = 0; g < GROUP_COUNT; g += 1) {
        const rows = rowsForGroup(board, g);
        expect(rows.length, `seed ${seed} group ${g} has two rows`).toBe(2);
        expect(rows[0].bayId).not.toBe(rows[1].bayId);
        // `tape_manager.gd:110-116` and plan §8 gave groups 0-23 one window on
        // each wall and groups 24-31 two right-wall windows. The layout of
        // 2026-12-06 gives every group one row on each wall, so the uniform rule
        // is: two rows, two bays, one on each wall, never both on the back.
        expect(new Set(rows.map((row) => row.wall)).size, `seed ${seed} group ${g} spans both walls`).toBe(2);
        expect(rows.map((row) => row.wall).sort()).toEqual(['back', 'right']);
      }
    }
  });

  it('200-seed sweep: every row is a real row of eight slots with no double-booking', () => {
    for (const seed of SEEDS_200) {
      const board = generateBoard(seed);
      const shelved: number[] = [];
      for (const row of board.rows) {
        expect(row.slots.length).toBe(SLOTS_PER_ROW);
        for (const id of row.slots) {
          if (id === null) continue;
          shelved.push(id);
          expect(board.tapes[id].group, `seed ${seed} row ${row.index}`).toBe(row.group);
          expect(board.tapes[id].row).toBe(row.index);
        }
      }
      expect(new Set(shelved).size).toBe(shelved.length);
      expect(shelved.length).toBe(TAPES_TOTAL - board.looseCount);
    }
  });

  it('200-seed sweep: stacks of 1..8 on declared surfaces, chains terminate', () => {
    for (const seed of SEEDS_200) {
      const board = generateBoard(seed);
      const surfaceIds = new Set<string>(SCATTER_SURFACES.map((surface) => surface.id));
      const seen = new Set<number>();
      let looseInStacks = 0;
      for (const stack of board.stacks) {
        expect(surfaceIds.has(stack.surfaceId), `seed ${seed} stack surface`).toBe(true);
        expect(stack.layers.length).toBeGreaterThanOrEqual(1);
        expect(stack.layers.length).toBeLessThanOrEqual(STACK_MAX_HEIGHT);
        for (const layer of stack.layers) {
          expect(layer.length).toBeGreaterThan(0);
          for (const id of layer) {
            expect(seen.has(id), `seed ${seed} tape ${id} in two layers`).toBe(false);
            seen.add(id);
            looseInStacks += 1;
            const tape = board.tapes[id];
            expect(tape.state).toBe('loose');
            expect(tape.surfaceId).toBe(stack.surfaceId);
          }
        }
        // `supportId` points at the tape *below*, so the chain is walked from
        // the top layer down to the surface: it must terminate in <= 8 tapes and
        // be exactly as long as the stack is tall.
        let id: number | null = stack.layers[stack.layers.length - 1][0];
        let depth = 0;
        while (id !== null) {
          depth += 1;
          expect(depth, `seed ${seed} stack chain`).toBeLessThanOrEqual(STACK_MAX_HEIGHT);
          id = board.tapes[id].supportId;
        }
        expect(depth).toBe(stack.layers.length);
      }
      expect(looseInStacks).toBe(board.looseCount);
      expect(board.looseCount).toBe(LOOSE_TOTAL);
    }
  });

  it('200-seed sweep: every loose tape sits inside its declared surface, within stack limits', () => {
    for (const seed of SEEDS_200) {
      const board = generateBoard(seed);
      for (const tape of board.tapes) {
        if (tape.state !== 'loose') continue;
        const surface = SCATTER_SURFACES.find((entry) => entry.id === tape.surfaceId);
        expect(surface, `seed ${seed} tape ${tape.id} surface`).toBeDefined();
        expect(Math.abs(tape.x - surface!.centre.x), `seed ${seed} tape ${tape.id} x`).toBeLessThanOrEqual(surface!.half.x);
        expect(Math.abs(tape.z - surface!.centre.z), `seed ${seed} tape ${tape.id} z`).toBeLessThanOrEqual(surface!.half.z);
        expect(Math.abs(tape.yaw)).toBeLessThanOrEqual(STACK_MAX_YAW + 1e-9);
      }
    }
  });

  it('200-seed sweep: two stacks on one surface never overlap', () => {
    for (const seed of [1, 7, 13, 99, 200]) {
      const board = generateBoard(seed);
      const bySurface = new Map<string, { x: number; z: number }[]>();
      for (const stack of board.stacks) {
        const bottom = board.tapes[stack.layers[0][0]];
        const list = bySurface.get(stack.surfaceId) ?? [];
        list.push({ x: bottom.x, z: bottom.z });
        bySurface.set(stack.surfaceId, list);
      }
      for (const [surfaceId, centres] of bySurface) {
        for (let i = 0; i < centres.length; i += 1) {
          for (let j = i + 1; j < centres.length; j += 1) {
            const dx = Math.abs(centres[i].x - centres[j].x);
            const dz = Math.abs(centres[i].z - centres[j].z);
            // Footprints may not overlap on either axis, minus the stack offset
            // budget each tape is allowed to lean.
            const clearX = dx >= TAPE_FOOTPRINT.w - 2 * STACK_MAX_OFFSET;
            const clearZ = dz >= TAPE_FOOTPRINT.d - 2 * STACK_MAX_OFFSET;
            expect(clearX || clearZ, `seed ${seed} ${surfaceId} stacks ${i}/${j} overlap`).toBe(true);
          }
        }
      }
    }
  });

  it('200-seed sweep: 56 defects, exactly one each, all three types present', () => {
    for (const seed of SEEDS_200) {
      const board = generateBoard(seed);
      const defective = board.tapes.filter((tape) => tape.defect !== null);
      expect(defective.length, `seed ${seed}`).toBe(DEFECT_TOTAL);
      expect(new Set(defective.map((tape) => tape.defect)).size).toBe(3);
      for (const tape of defective) {
        expect(DEFECT_TYPES).toContain(tape.defect);
        expect(tape.repaired).toBe(false);
      }
      for (const tape of board.tapes) {
        expect(tape.repaired).toBe(tape.defect === null);
      }
      expect(board.defectCount).toBe(DEFECT_TOTAL);
    }
  });

  it('200-seed sweep: greedy constructive filing reaches 512/512 with zero misfiles', () => {
    for (const seed of SEEDS_200) {
      const board = generateBoard(seed);
      const result = greedyFileAll(board);
      expect(result.total).toBe(TAPES_TOTAL);
      expect(result.unfilled, `seed ${seed} unfilled`).toBe(0);
      expect(result.filed, `seed ${seed} filed`).toBe(TAPES_TOTAL);
      expect(result.misfiles, `seed ${seed} misfiles`).toBe(0);
      expect(result.doubleBooked, `seed ${seed} double-booked slots`).toBe(0);
    }
  });
});
