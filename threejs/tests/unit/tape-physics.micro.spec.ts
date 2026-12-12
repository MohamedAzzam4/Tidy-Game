import { describe, expect, it } from 'vitest';
import { createTapePhysics } from '../../src/three/tape-physics';
import { poseFor } from '../../src/three/cassettes';
import { buildFormats, formatOf } from '../../src/three/formats';
import { TAPE_D, TAPE_H, TAPE_W } from '../../src/three/layout';

/**
 * T-PHYS-MICRO (Step 1): a microcassette must not fall through a table.
 *
 * The measured hazard: at the crowded timestep (1/60 s) a body moving 1 m/s
 * travels 16.7 mm in one step, and a micro tape at the 75% tape size is 8.5 mm
 * thick. Before Step 1 the crowded mode dropped `maxCcdSubsteps` to 1, so the
 * thinnest format on a five-format board could tunnel through a surface. The
 * two guards are the collider's 12 mm thickness floor and keeping the CCD
 * substeps whenever a thin body is awake; this suite drops real bodies at the
 * real crowded rate and checks where they end up.
 */
const FLOOR = { min: { x: -1.2, y: -0.2, z: -1.2 }, max: { x: 1.2, y: 0, z: 1.2 } };

const drop = async (
  count: number,
  formatId: 'micro' | 'standard',
  relative = 1,
): Promise<{ settledMinY: number; transientMinY: number; resting: number }> => {
  const format = buildFormats(relative).find((entry) => entry.id === formatId)!;
  const physics = await createTapePhysics([FLOOR], { x: TAPE_D, y: TAPE_W, z: TAPE_H });
  physics.setMinThickness(format.thicknessM);
  const dims = { x: format.depthM, y: format.widthM, z: format.thicknessM };
  for (let id = 0; id < count; id += 1) {
    // An 8 x 8 grid with 0.1 m spacing: the tapes are 0.076-0.09 m across, so
    // nothing starts interpenetrating. A pile would test the solver, not CCD.
    const column = id % 8;
    const row = Math.floor(id / 8);
    physics.put(
      id,
      poseFor('loose', { x: (column - 3.5) * 0.1, y: 0.45, z: (row - 3.5) * 0.1 }, 0),
      false,
      false,
      undefined,
      dims,
    );
  }
  let transientMinY = Infinity;
  let settledMinY = Infinity;
  const settled = new Map<number, number>();
  for (let frame = 0; frame < 260; frame += 1) {
    physics.step(16.7, (id, matrix) => {
      const y = matrix.elements[13];
      settled.set(id, y);
      if (y < transientMinY) transientMinY = y;
      // Once the drop has settled, nothing may still be under the table top.
      if (frame > 220 && y < settledMinY) settledMinY = y;
    });
  }
  let resting = 0;
  for (const y of settled.values()) if (y > format.thicknessM * 0.3) resting += 1;
  physics.dispose();
  return { settledMinY, transientMinY, resting };
};

describe('T-PHYS-MICRO: the thin format stays on the table', () => {
  it('keeps the CCD substeps while a thin format is in play', async () => {
    const physics = await createTapePhysics([FLOOR], { x: TAPE_D, y: TAPE_W, z: TAPE_H });
    const standard = formatOf('standard');
    // The microcassette at the 75% tape size is 8.5 mm thick, under the 12 mm
    // floor where the crowded step can outrun the collider.
    const thinMicro = buildFormats(0.5).find((format) => format.id === 'micro');
    expect(thinMicro).toBeTruthy();
    expect(thinMicro!.thicknessM).toBeLessThan(0.012);
    expect(physics.stats().ccdSubsteps).toBe(1);
    physics.setMinThickness(thinMicro!.thicknessM);
    expect(physics.stats().ccdSubsteps).toBe(3);
    physics.setMinThickness(standard.thicknessM);
    expect(physics.stats().ccdSubsteps).toBe(1);
    physics.dispose();
  });

  it('drops 64 microcassettes at the smallest tape size without one passing the floor', async () => {
    const { settledMinY, transientMinY, resting } = await drop(64, 'micro', 0.5);
    // The floor top is y = 0. A tape that tunnelled would keep falling and be
    // metres below by the end; one that never landed would still be in the air.
    expect(settledMinY).toBeGreaterThan(-0.001);
    // A single crowded step may penetrate a little before the solver resolves
    // it. That is a contact, not a tunnel: bounded, and gone by the end.
    expect(transientMinY).toBeGreaterThan(-0.06);
    expect(resting).toBeGreaterThan(48);
  });

  it('drops 64 standard tapes the same way', async () => {
    const { settledMinY, transientMinY, resting } = await drop(64, 'standard');
    expect(settledMinY).toBeGreaterThan(-0.001);
    expect(transientMinY).toBeGreaterThan(-0.06);
    expect(resting).toBeGreaterThan(48);
  });
});
