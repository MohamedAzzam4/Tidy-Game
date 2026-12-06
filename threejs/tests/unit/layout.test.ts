import { describe, expect, it } from 'vitest';
import {
  BAYS,
  DECOR_BAYS,
  DIAGNOSTIC_CAMERAS,
  GROUPS,
  ROOM,
  REPAIR_VIEW,
  ROWS,
  ROW_LEN,
  SLOTS_PER_ROW,
  SLOT_PITCH,
  STACK_LIMITS,
  STATIONS,
  SURFACES,
  TAPE_D,
  TAPE_H,
  TAPE_W,
  rowChannel,
  slotWorld,
  supportGraphSchema,
} from '../../src/three/layout';

const insideRoom = (p: readonly [number, number, number]): boolean =>
  Math.abs(p[0]) <= ROOM.halfX && Math.abs(p[2]) <= ROOM.halfZ && p[1] >= 0 && p[1] <= ROOM.height;

describe('layout', () => {
  it('has 512 slots in 64 rows of 8', () => {
    expect(ROWS).toHaveLength(64);
    expect(ROWS.length * SLOTS_PER_ROW).toBe(512);
    for (const row of ROWS) {
      const first = slotWorld(row, 0);
      const last = slotWorld(row, SLOTS_PER_ROW - 1);
      expect(last.z - first.z).toBeCloseTo(ROW_LEN - SLOT_PITCH, 9);
    }
  });

  it('gives every group two rows in two different bays', () => {
    expect(GROUPS).toHaveLength(32);
    let crossingWalls = 0;
    for (const group of GROUPS) {
      const [a, b] = group.rowIds.map((id) => ROWS[id]);
      expect(a.bayId).not.toBe(b.bayId);
      if (a.wall !== b.wall) crossingWalls += 1;
    }
    // Every group now takes one row on each wall (2026-12-06 layout): 32 of 32
    // cross, so no group can ever have both rows in one bay.
    expect(crossingWalls).toBe(GROUPS.length);
    expect(crossingWalls).toBe(32);
  });

  it('accounts for all 64 bays, every one of them a row bay', () => {
    // The layout carries no decor bays since 2026-12-06: the two that were
    // declared are gone, so every bay holds a row.
    expect(BAYS).toHaveLength(64);
    expect(ROWS).toHaveLength(64);
    expect(DECOR_BAYS).toHaveLength(0);
    const rowBays = new Set(ROWS.map((row) => row.bayId));
    expect(rowBays.size).toBe(BAYS.length);
    for (const decor of DECOR_BAYS) expect(rowBays.has(decor.id)).toBe(false);
  });

  it('keeps the pitch wider than the tape and the row length exact', () => {
    expect(SLOT_PITCH).toBeGreaterThan(TAPE_H);
    expect(ROW_LEN).toBeCloseTo(SLOTS_PER_ROW * SLOT_PITCH, 12);
    expect(TAPE_W).toBe(0.138);
  });

  it('puts every station and camera inside the room, with the approved transforms', () => {
    for (const station of Object.values(STATIONS)) {
      expect(insideRoom(station.position)).toBe(true);
      expect(insideRoom(station.lookAt)).toBe(true);
    }
    const expected: Record<string, { position: number[]; lookAt: number[]; fov: number }> = {
      '01_room': { position: [-0.1, 1.56, 0.6], lookAt: [-0.95, 1.05, -2.9], fov: 62 },
      '02_pile': { position: [-0.75, 1.35, -0.55], lookAt: [-1.8, 0.92, -1.5], fov: 58 },
      '03_bench': { position: [1.55, 1.45, 0.55], lookAt: [2.6, 0.95, 1.6], fov: 62 },
      '04_shelf': { position: [1.7, 1.6, 0.35], lookAt: [3.5, 1.45, -1.0], fov: 70 },
      '05_macro': { position: [-1.15, 1.12, -0.85], lookAt: [-1.6, 0.9, -1.3], fov: 46 },
      '06_backright': { position: [0.9, 1.45, 1.1], lookAt: [2.75, 1.1, -3.2], fov: 68 },
    };
    expect(DIAGNOSTIC_CAMERAS).toHaveLength(6);
    for (const camera of DIAGNOSTIC_CAMERAS) {
      expect(camera.position).toEqual(expected[camera.name].position);
      expect(camera.lookAt).toEqual(expected[camera.name].lookAt);
      expect(camera.fov).toBe(expected[camera.name].fov);
      expect(insideRoom(camera.position)).toBe(true);
      expect(insideRoom(camera.lookAt)).toBe(true);
    }
  });

  it('builds a row channel wider than one tape in every axis', () => {
    const row = ROWS[0];
    const channel = rowChannel(row);
    expect(channel.max.x - channel.min.x).toBeGreaterThan(TAPE_D);
    expect(channel.max.y - channel.min.y).toBeGreaterThan(TAPE_W);
    expect(channel.max.z - channel.min.z).toBeGreaterThan(ROW_LEN);
  });

  it('validates support graphs and rejects bad ones', () => {
    const surface = SURFACES[0].id;
    expect(supportGraphSchema({ surfaceId: surface, layers: [[1, 2], [3]] })).toEqual([]);
    expect(supportGraphSchema({ surfaceId: 'nope', layers: [[1]] })).not.toEqual([]);
    expect(supportGraphSchema({ surfaceId: surface, layers: [[1], [1]] })).not.toEqual([]);
    expect(
      supportGraphSchema({ surfaceId: surface, layers: Array.from({ length: STACK_LIMITS.maxHeight + 1 }, (_, i) => [i]) }),
    ).not.toEqual([]);
  });
});

describe('T3.2: the bench view is declared, and never worn by the camera', () => {
  it('carries the plan pose, its 60 deg lens and an explicit up vector', () => {
    // plan-m3.md 3.2, verbatim: 2.86, 1.55, 1.78 -> 2.86, 0.87, 1.75, fov 60,
    // up (0, 1, 0). The up vector is explicit because a look-at whose target is
    // almost directly below the camera is how a view rolls.
    expect(REPAIR_VIEW.position).toEqual([2.86, 1.55, 1.78]);
    expect(REPAIR_VIEW.lookAt).toEqual([2.86, 0.87, 1.75]);
    expect(REPAIR_VIEW.fov).toBe(60);
    expect(REPAIR_VIEW.up).toEqual([0, 1, 0]);
  });

  it('is not one of the six presets, so no camera can be sent to it by name', () => {
    // The bench is a place, not a screen: if this view were reachable through
    // setCamera, the close-up would be a preset again.
    const names = DIAGNOSTIC_CAMERAS.map((camera) => camera.name);
    expect(names).not.toContain('repair');
    const poses = DIAGNOSTIC_CAMERAS.map((camera) => JSON.stringify(camera.position));
    expect(poses).not.toContain(JSON.stringify(REPAIR_VIEW.position));
  });
});
