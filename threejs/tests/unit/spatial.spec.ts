import { describe, expect, it } from 'vitest';
import { generateBoard, type Board, type BoardTape } from '../../src/game/worldgen';
import { SCATTER_SURFACES, TAPES_TOTAL } from '../../src/game/constants';
import { ROW_LEN, SLOT_PITCH, TAPE_D, TAPE_H, TAPE_W, slotWorld, ROWS } from '../../src/three/layout';

/**
 * T1.8 — spatial suites, the part that does not need a room.
 *
 * SP-1, SP-2, SP-3 and SP-6 run over the *generated* board: poses come from
 * `worldgen` and the declared `SURFACES` list, so they are checkable before
 * T1.6 builds the room. SP-4 (approach corridors) and SP-5 (framing per preset)
 * are about room geometry and the rendered frame, so they are declared here and
 * left skipped with the reason rather than faked against probe boxes.
 *
 * The box model is axis-aligned from the pose. That is exact for a seated tape
 * (yaw 0) and a conservative over-estimate for a loose one (yaw <= 6 degrees),
 * so a pass here cannot hide an overlap.
 */
interface Aabb {
  id: number;
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
  seated: boolean;
}

const SEEDS = [1, 7, 42, 777, 20260118];

function aabbOf(tape: BoardTape): Aabb {
  if (tape.state === 'shelved') {
    return {
      id: tape.id,
      seated: true,
      min: { x: tape.x - TAPE_D / 2, y: tape.y - TAPE_W / 2, z: tape.z - TAPE_H / 2 },
      max: { x: tape.x + TAPE_D / 2, y: tape.y + TAPE_W / 2, z: tape.z + TAPE_H / 2 },
    };
  }
  const c = Math.abs(Math.cos(tape.yaw));
  const s = Math.abs(Math.sin(tape.yaw));
  const halfX = (TAPE_W * c + TAPE_D * s) / 2;
  const halfZ = (TAPE_W * s + TAPE_D * c) / 2;
  return {
    id: tape.id,
    seated: false,
    min: { x: tape.x - halfX, y: tape.y - TAPE_H / 2, z: tape.z - halfZ },
    max: { x: tape.x + halfX, y: tape.y + TAPE_H / 2, z: tape.z + halfZ },
  };
}

/** Overlap depth on the smallest axis; negative means separated. */
function penetration(a: Aabb, b: Aabb): number {
  const dx = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
  const dy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
  const dz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
  return Math.min(dx, dy, dz);
}

const boxes = (board: Board): Aabb[] => board.tapes.map(aabbOf);

describe('SP-1 support chains: every tape rests on its declared support', () => {
  it('a loose tape sits on its declared surface or on the tape below, within 5 mm', () => {
    for (const seed of SEEDS) {
      const board = generateBoard(seed);
      const byId = new Map(board.tapes.map((tape) => [tape.id, tape]));
      for (const tape of board.tapes) {
        if (tape.state !== 'loose') continue;
        const box = aabbOf(tape);
        if (tape.supportId === null) {
          const surface = SCATTER_SURFACES.find((entry) => entry.id === tape.surfaceId);
          expect(surface, `seed ${seed} tape ${tape.id} surface`).toBeDefined();
          expect(Math.abs(box.min.y - surface!.centre.y), `seed ${seed} tape ${tape.id} contact`).toBeLessThanOrEqual(0.005);
        } else {
          const below = byId.get(tape.supportId);
          expect(below, `seed ${seed} tape ${tape.id} support`).toBeDefined();
          expect(below!.state).toBe('loose');
          expect(below!.surfaceId).toBe(tape.surfaceId);
          const belowBox = aabbOf(below!);
          expect(Math.abs(box.min.y - belowBox.max.y), `seed ${seed} tape ${tape.id} on tape ${below!.id}`).toBeLessThanOrEqual(0.005);
          // Stacked, not floating: the layer above is over the layer below.
          const dx = Math.abs(tape.x - below!.x);
          const dz = Math.abs(tape.z - below!.z);
          expect(Math.max(dx, dz), `seed ${seed} tape ${tape.id} offset`).toBeLessThan(TAPE_D);
        }
      }
    }
  });

  it('a shelved tape sits in its slot exactly, and the row agrees', () => {
    for (const seed of SEEDS) {
      const board = generateBoard(seed);
      for (const tape of board.tapes) {
        if (tape.state !== 'shelved') continue;
        expect(tape.row).not.toBeNull();
        expect(tape.slot).not.toBeNull();
        const seat = slotWorld(ROWS[tape.row as number], tape.slot as number);
        expect(tape.x).toBeCloseTo(seat.x, 9);
        expect(tape.y).toBeCloseTo(seat.y, 9);
        expect(tape.z).toBeCloseTo(seat.z, 9);
        expect(board.rows[tape.row as number].slots[tape.slot as number]).toBe(tape.id);
      }
    }
  });
});

describe('SP-2 no unintended interpenetration', () => {
  it('no two tapes on the board overlap by more than 0.5 mm', () => {
    for (const seed of SEEDS) {
      const board = generateBoard(seed);
      const all = boxes(board);
      let worst = { a: -1, b: -1, depth: Number.NEGATIVE_INFINITY };
      for (let i = 0; i < all.length; i += 1) {
        for (let j = i + 1; j < all.length; j += 1) {
          const depth = penetration(all[i], all[j]);
          if (depth > worst.depth) worst = { a: all[i].id, b: all[j].id, depth };
        }
      }
      expect(worst.depth, `seed ${seed} worst pair ${worst.a}/${worst.b} (${worst.depth} m)`).toBeLessThanOrEqual(0.0005);
    }
  });

  it('a stacked tape never interpenetrates the tape it rests on', () => {
    for (const seed of SEEDS) {
      const board = generateBoard(seed);
      const byId = new Map(board.tapes.map((tape) => [tape.id, tape]));
      for (const tape of board.tapes) {
        if (tape.supportId === null) continue;
        const depth = penetration(aabbOf(tape), aabbOf(byId.get(tape.supportId)!));
        expect(depth, `seed ${seed} tape ${tape.id} into ${tape.supportId}`).toBeLessThanOrEqual(0.0005);
      }
    }
  });
});

describe('SP-3 pitch keeps seated spines apart', () => {
  it('adjacent seated tapes in a row never touch', () => {
    // The gap the shipped pitch gives. `tasks.md` T1.8 says 4.6 mm, which no
    // constant in the build produces; the real figure is pitch - thickness.
    const gap = SLOT_PITCH - TAPE_H;
    // 0.02625 pitch - 0.023625 thickness, at the tape size the user set on
    // 2026-12-06 (150% of the OQ-1 numbers this line was pinned to).
    expect(gap).toBeCloseTo(0.002625, 6);
    expect(gap).toBeGreaterThan(0);
    for (const seed of SEEDS) {
      const board = generateBoard(seed);
      for (const row of board.rows) {
        const seated = row.slots.filter((id): id is number => id !== null).map((id) => board.tapes[id]);
        const sorted = [...seated].sort((a, b) => (a.z as number) - (b.z as number));
        for (let i = 1; i < sorted.length; i += 1) {
          const spineGap = Math.abs((sorted[i].z as number) - (sorted[i - 1].z as number)) - TAPE_H;
          expect(spineGap, `seed ${seed} row ${row.index} gap`).toBeGreaterThanOrEqual(gap - 1e-9);
        }
        // And the row stays inside its own length.
        for (const tape of seated) {
          const fromStart = (tape.z as number) - ROWS[row.index].z0;
          expect(fromStart).toBeGreaterThanOrEqual(-1e-9);
          expect(fromStart + TAPE_H).toBeLessThanOrEqual(ROW_LEN + 1e-9);
        }
      }
    }
  });
});

describe('SP-6 float-epsilon determinism', () => {
  it('the same seed gives bit-identical poses, and no pose is NaN', () => {
    for (const seed of SEEDS) {
      const a = generateBoard(seed);
      const b = generateBoard(seed);
      for (let i = 0; i < a.tapes.length; i += 1) {
        const left = a.tapes[i];
        const right = b.tapes[i];
        expect(left.x).toBe(right.x);
        expect(left.y).toBe(right.y);
        expect(left.z).toBe(right.z);
        expect(left.yaw).toBe(right.yaw);
        for (const value of [left.x, left.y, left.z, left.yaw]) {
          expect(Number.isFinite(value), `seed ${seed} tape ${left.id}`).toBe(true);
        }
      }
      expect(a.tapes.length).toBe(TAPES_TOTAL);
    }
  });

  it('the spatial result itself is stable: same overlaps on a re-run', () => {
    const once = boxes(generateBoard(42));
    const twice = boxes(generateBoard(42));
    for (let i = 0; i < once.length; i += 1) {
      expect(once[i].min).toEqual(twice[i].min);
      expect(once[i].max).toEqual(twice[i].max);
    }
  });
});

// SP-4 and SP-5 need room geometry and a camera, and moved to
// `spatial-room.spec.ts` when T1.6 landed. They are not faked here against
// probe boxes.
