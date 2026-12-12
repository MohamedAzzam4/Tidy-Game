import { describe, expect, it } from 'vitest';
import {
  CABINETS,
  cabinetColliders,
  cabinetOf,
  rowChannels,
  slotWorld,
  type Cabinet,
} from '../../src/three/cabinets';
import { formatOf, FORMAT_IDS } from '../../src/three/formats';

/**
 * Step 2 phase 1: the cabinet table is derived, and every cabinet closes at 32
 * rows and 256 slots. The numbers here are the ones the plan's section 4 table
 * prints; if the derivation changes, this test and the document disagree out
 * loud rather than silently.
 */
describe('the five cabinets', () => {
  it('declares one cabinet per format', () => {
    expect([...CABINETS.map((cabinet) => cabinet.format)].sort()).toEqual([...FORMAT_IDS].sort());
  });

  it('holds 32 rows and 256 slots in every cabinet', () => {
    for (const cabinet of CABINETS) {
      expect(cabinet.rows).toBe(32);
      expect(cabinet.slotsPerRow).toBe(8);
      expect(cabinet.columns * cabinet.shelves).toBe(32);
      expect(cabinet.rows * cabinet.slotsPerRow).toBe(256);
    }
  });

  it('derives the counts and pitches the plan prints', () => {
    const table = Object.fromEntries(
      CABINETS.map((cabinet) => [
        cabinet.format,
        {
          columns: cabinet.columns,
          shelves: cabinet.shelves,
          columnPitch: Number(cabinet.columnPitch.toFixed(4)),
          shelfPitch: Number(cabinet.shelfPitch.toFixed(4)),
        },
      ]),
    );
    expect(table).toEqual({
      standard: { columns: 4, shelves: 8, columnPitch: 0.8, shelfPitch: 0.2225 },
      double_wide: { columns: 4, shelves: 8, columnPitch: 0.775, shelfPitch: 0.2225 },
      transparent: { columns: 4, shelves: 8, columnPitch: 0.725, shelfPitch: 0.2188 },
      slipcase: { columns: 8, shelves: 4, columnPitch: 0.3375, shelfPitch: 0.25 },
      micro: { columns: 4, shelves: 8, columnPitch: 0.6, shelfPitch: 0.21 },
    });
  });

  it('keeps every shelf band above the tape it holds', () => {
    for (const cabinet of CABINETS) {
      const format = formatOf(cabinet.format);
      expect(cabinet.shelfPitch).toBeGreaterThanOrEqual(format.widthM + 0.0749);
    }
  });

  it('keeps every column wide enough for its row', () => {
    for (const cabinet of CABINETS) {
      expect(cabinet.columnPitch).toBeGreaterThanOrEqual(cabinet.rowLength - 1e-9);
    }
  });
});

describe('slotWorld', () => {
  /** Half a tape, so a slot's centre is inside the carcass by a real margin. */
  const insideCarcass = (cabinet: Cabinet, point: { x: number; y: number; z: number }): boolean => {
    const format = formatOf(cabinet.format);
    const { min, max } = cabinet.box;
    return (
      point.x > min.x + format.depthM / 2 - 1e-9 &&
      point.x < max.x - format.depthM / 2 + 1e-9 &&
      point.y > min.y + format.widthM / 2 - 1e-9 &&
      point.y < max.y - format.widthM / 2 + 1e-9 &&
      point.z > min.z - 1e-9 &&
      point.z < max.z + 1e-9
    );
  };

  it('places all 256 slots of every cabinet inside its carcass', () => {
    for (const cabinet of CABINETS) {
      for (let row = 0; row < cabinet.rows; row += 1) {
        for (let slot = 0; slot < cabinet.slotsPerRow; slot += 1) {
          const point = slotWorld(cabinet, row, slot);
          expect(
            insideCarcass(cabinet, point),
            `${cabinet.format} row ${row} slot ${slot} at ${point.toArray().join(', ')}`,
          ).toBe(true);
        }
      }
    }
  });

  it('places every tape behind the face it is opened from, never in front of it', () => {
    for (const cabinet of CABINETS) {
      for (let row = 0; row < cabinet.rows; row += 1) {
        const point = slotWorld(cabinet, row, 0);
        if (cabinet.facing === '+x') expect(point.x).toBeLessThan(cabinet.box.max.x);
        if (cabinet.facing === '-x') expect(point.x).toBeGreaterThan(cabinet.box.min.x);
        if (cabinet.facing === '+z') expect(point.z).toBeLessThan(cabinet.box.max.z);
        if (cabinet.facing === '-z') expect(point.z).toBeGreaterThan(cabinet.box.min.z);
      }
    }
  });

  it('walks rows along a shelf, then up', () => {
    const cabinet = cabinetOf('standard');
    const first = slotWorld(cabinet, 0, 0);
    const second = slotWorld(cabinet, 1, 0);
    const nextShelf = slotWorld(cabinet, cabinet.columns, 0);
    // Same shelf: same Y, and the next column is one column pitch further along.
    expect(second.y).toBeCloseTo(first.y, 6);
    expect(Math.abs(second.z - first.z)).toBeCloseTo(cabinet.columnPitch, 6);
    // Next shelf: same column, one shelf pitch higher.
    expect(nextShelf.y - first.y).toBeCloseTo(cabinet.shelfPitch, 6);
    expect(nextShelf.z).toBeCloseTo(first.z, 6);
  });

  it('gives each row eight distinct slot positions, in order', () => {
    const cabinet = cabinetOf('transparent');
    const channel = rowChannels(cabinet)[0];
    for (let slot = 1; slot < cabinet.slotsPerRow; slot += 1) {
      const previous = slotWorld(cabinet, 0, slot - 1);
      const current = slotWorld(cabinet, 0, slot);
      expect(current.z - previous.z).toBeCloseTo(cabinet.slotPitch, 6);
      expect(channel.containsPoint(current)).toBe(true);
    }
  });
});

describe('the room the cabinets stand in', () => {
  it('never overlaps two cabinets', () => {
    for (let a = 0; a < CABINETS.length; a += 1) {
      for (let b = a + 1; b < CABINETS.length; b += 1) {
        const one = CABINETS[a].box;
        const two = CABINETS[b].box;
        const apart =
          one.max.x <= two.min.x || two.max.x <= one.min.x || one.max.z <= two.min.z || two.max.z <= one.min.z;
        expect(apart, `${CABINETS[a].format} overlaps ${CABINETS[b].format}`).toBe(true);
      }
    }
  });

  it('keeps the service aisle between the -X bank and the islands at 1.50 m or more', () => {
    const bankFace = Math.max(cabinetOf('standard').box.max.x, cabinetOf('double_wide').box.max.x);
    const islandBack = Math.min(cabinetOf('transparent').box.min.x, cabinetOf('slipcase').box.min.x);
    expect(islandBack - bankFace).toBeGreaterThanOrEqual(1.5 - 1e-9);
  });

  it('keeps every cabinet face reachable', () => {
    for (const cabinet of CABINETS) {
      const reach = 0.3;
      const corridor =
        cabinet.facing === '+x'
          ? { minX: cabinet.box.max.x, maxX: cabinet.box.max.x + reach, minZ: cabinet.box.min.z, maxZ: cabinet.box.max.z }
          : { minX: cabinet.box.min.x, maxX: cabinet.box.max.x, minZ: cabinet.box.max.z, maxZ: cabinet.box.max.z + reach };
      for (const other of CABINETS) {
        if (other.format === cabinet.format) continue;
        const overlaps =
          corridor.minX < other.box.max.x &&
          corridor.maxX > other.box.min.x &&
          corridor.minZ < other.box.max.z &&
          corridor.maxZ > other.box.min.z;
        expect(overlaps, `${cabinet.format}'s corridor runs into ${other.format}`).toBe(false);
      }
    }
  });

  it('collides the five carcasses', () => {
    const colliders = cabinetColliders();
    expect(colliders).toHaveLength(5);
    for (const collider of colliders) {
      expect(collider.max.x).toBeGreaterThan(collider.min.x);
      expect(collider.max.z).toBeGreaterThan(collider.min.z);
    }
  });
});
