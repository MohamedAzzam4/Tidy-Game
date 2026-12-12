import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CassettePools, poseFor, tapeGeometry, type TapePose } from '../../src/three/cassettes';
import { TAPE_D, TAPE_H, TAPE_W } from '../../src/three/layout';
import { TAPES_TOTAL } from '../../src/game/constants';
import { FORMATS, FORMAT_IDS, formatOf, type FormatId } from '../../src/three/formats';
import { triangleBudgetFor } from '../../src/three/tape-art';

/**
 * T-INST (test-plan.md): the pools are the only way a tape reaches the screen,
 * so their invariants are gated on numbers a renderer is not needed to check.
 *
 *  - pool counts match plan §5 as revised for the five formats
 *  - every tape id maps 1:1 to an (format, instance) pair
 *  - a state change rewrites attributes and changes no draw call
 *  - each format's shell is its descriptor within a fraction of a millimetre
 *  - a single-format pool set is the shape the live game boots with
 */
const box = (geometry: THREE.BufferGeometry) => {
  geometry.computeBoundingBox();
  const size = new THREE.Vector3();
  geometry.boundingBox!.getSize(size);
  return size;
};

const fiveFormats = (): { formats: typeof FORMATS; tapeFormats: FormatId[] } => ({
  formats: FORMATS,
  // 3 tapes per format, 15 total: enough to prove the mapping, small enough to read.
  tapeFormats: FORMATS.flatMap((format) => [format.id, format.id, format.id]),
});

describe('T-INST: cassette pools', () => {
  it('matches the pool counts for a single-format board', () => {
    const pools = new CassettePools({ capacity: TAPES_TOTAL });
    // shell + decal + flash + three defect pools; the held tape is a separate Mesh.
    expect(pools.drawCalls).toBe(6);
    expect(pools.group.children.filter((child) => child instanceof THREE.InstancedMesh)).toHaveLength(6);
    expect(pools.group.children.filter((child) => child === pools.held[0])).toHaveLength(1);
    expect(pools.defectPools).toHaveLength(3);
    expect(pools.shell.count).toBe(TAPES_TOTAL);
    expect(pools.label.count).toBe(TAPES_TOTAL);
    expect(pools.held[0].visible).toBe(false);
    expect(pools.hulls).toHaveLength(0);
  });

  it('gives every format its own pools, and one permanent hull for the translucent one', () => {
    const { formats, tapeFormats } = fiveFormats();
    const pools = new CassettePools({ capacity: tapeFormats.length, formats, tapeFormats });
    expect(pools.shells).toHaveLength(5);
    expect(pools.decals).toHaveLength(5);
    expect(pools.flashes).toHaveLength(5);
    // Only the transparent shell carries a printed ink edge; the other four are
    // lineless, which is the user's 3 Dec decision, kept.
    expect(pools.hulls).toHaveLength(1);
    expect(pools.hulls[0].name).toBe('cassette-hull-transparent');
    expect(pools.drawCalls).toBe(5 + 5 + 5 + 1 + 3);

    // A single-format accessor on a five-format set is a bug, not a default.
    expect(() => pools.shell).toThrow(/more than one format/);
    expect(() => pools.label).toThrow(/more than one format/);
  });

  it('refuses a pool set whose tape formats are missing or unknown', () => {
    expect(() => new CassettePools({ capacity: 4, formats: FORMATS })).toThrow(/tapeFormats/);
    expect(
      () => new CassettePools({ capacity: 2, formats: [formatOf('standard')], tapeFormats: ['standard', 'micro'] }),
    ).toThrow(/not in play/);
    expect(
      () => new CassettePools({ capacity: 2, formats: [formatOf('standard')], tapeFormats: ['standard'] }),
    ).toThrow(/2 tapes/);
  });

  it('maps every id to one (format, instance) pair, and back', () => {
    const { formats, tapeFormats } = fiveFormats();
    const pools = new CassettePools({ capacity: tapeFormats.length, formats, tapeFormats });
    const seen = new Set<string>();
    for (let id = 0; id < tapeFormats.length; id += 1) {
      const instance = pools.instanceOf(id);
      expect(instance).toBeGreaterThanOrEqual(0);
      expect(instance).toBeLessThan(3);
      const format = pools.formatOfTape(id);
      expect(format.id).toBe(tapeFormats[id]);
      expect(pools.tapeOf(instance, format.id)).toBe(id);
      seen.add(`${format.id}:${instance}`);
    }
    expect(seen.size).toBe(tapeFormats.length);
    expect(() => pools.instanceOf(tapeFormats.length)).toThrow();
    expect(() => pools.tapeOf(3, 'standard')).toThrow();
  });

  it('maps 512 ids to 512 instances one to one on the live board', () => {
    const pools = new CassettePools({ capacity: TAPES_TOTAL });
    const instances = new Set<number>();
    for (let id = 0; id < TAPES_TOTAL; id += 1) {
      const instance = pools.instanceOf(id);
      expect(instance).toBeGreaterThanOrEqual(0);
      expect(instance).toBeLessThan(TAPES_TOTAL);
      instances.add(instance);
      expect(pools.tapeOf(instance)).toBe(id);
    }
    expect(instances.size).toBe(TAPES_TOTAL);
    expect(() => pools.instanceOf(TAPES_TOTAL)).toThrow();
    expect(() => pools.tapeOf(TAPES_TOTAL)).toThrow();
  });

  it('a state change rewrites the matrix and changes no draw call', () => {
    const pools = new CassettePools({ capacity: TAPES_TOTAL });
    const drawCalls = pools.drawCalls;
    const childCount = pools.group.children.length;
    const counts = pools.group.children.map((child) =>
      child instanceof THREE.InstancedMesh ? child.count : 1,
    );

    const matrix = new THREE.Matrix4();
    pools.shell.getMatrixAt(pools.instanceOf(7), matrix);
    const before = matrix.clone();
    const poses: TapePose[] = ['seated', 'tray', 'held', 'repair', 'loose'];
    for (const pose of poses) {
      pools.setTapeState(7, pose, { x: 1, y: 0.5, z: -2 }, 0.3);
      expect(pools.getPose(7)).toBe(pose);
      const now = new THREE.Matrix4();
      pools.shell.getMatrixAt(pools.instanceOf(7), now);
      expect(now.equals(before)).toBe(false);
    }

    // Nothing was added, removed, re-parented or resized by any of that.
    expect(pools.drawCalls).toBe(drawCalls);
    expect(pools.group.children.length).toBe(childCount);
    expect(pools.group.children.map((child) => (child instanceof THREE.InstancedMesh ? child.count : 1))).toEqual(counts);
    expect(pools.shell.count).toBe(TAPES_TOTAL);
  });

  it('the legacy box is still the OQ-1 tape size within 1 mm', () => {
    const size = box(tapeGeometry());
    const expected = [TAPE_W, TAPE_H, TAPE_D].sort((a, b) => a - b);
    const actual = [size.x, size.y, size.z].sort((a, b) => a - b);
    for (let i = 0; i < 3; i += 1) expect(Math.abs(actual[i] - expected[i])).toBeLessThan(0.001);
    // The OQ-1 tape at the size the user's own commit set (2026-12-06, 150%):
    // 0.138 wide x 0.090 deep x 0.023625 thick.
    expect(actual[2]).toBeCloseTo(0.138, 4);
    expect(actual[1]).toBeCloseTo(0.09, 4);
    expect(actual[0]).toBeCloseTo(0.023625, 5);
  });

  it("every format's shell is its descriptor exactly, in the seated frame", () => {
    const pools = new CassettePools({ capacity: 1, formats: FORMATS, tapeFormats: ['standard'] });
    for (const format of FORMATS) {
      const size = box(pools.artOf(format.id).shell);
      // local x is depth, y is the long edge, z is thickness.
      expect(size.x).toBeCloseTo(format.depthM, 6);
      expect(size.y).toBeCloseTo(format.widthM, 6);
      expect(size.z).toBeCloseTo(format.thicknessM, 6);
    }
  });

  it('stays inside the per-format triangle budget', () => {
    const pools = new CassettePools({ capacity: 1, formats: FORMATS, tapeFormats: ['standard'] });
    for (const format of FORMATS) {
      const art = pools.artOf(format.id);
      expect(art.triangles).toBeGreaterThan(0);
      expect(art.triangles).toBeLessThanOrEqual(triangleBudgetFor(format));
    }
  });

  it('carries a face card and two spine cards on every format', () => {
    const pools = new CassettePools({ capacity: 1, formats: FORMATS, tapeFormats: ['standard'] });
    for (const format of FORMATS) {
      const art = pools.artOf(format.id);
      const block = art.decal.getAttribute('aBlock');
      expect(block).toBeTruthy();
      let face = 0;
      let spine = 0;
      for (let i = 0; i < block.count; i += 1) {
        if (block.getX(i) === 0) face += 1;
        else spine += 1;
      }
      // One quad is two triangles is six vertices; two spine quads on ±x.
      expect(face).toBe(6);
      expect(spine).toBe(12);
    }
  });

  it('the held mesh reads a tape matrix and the tape keeps its instance', () => {
    const pools = new CassettePools({ capacity: TAPES_TOTAL });
    pools.setTapeState(11, 'seated', { x: 3.7, y: 0.5, z: -1.2 });
    const instance = pools.instanceOf(11);
    const tapeMatrix = new THREE.Matrix4();
    pools.shell.getMatrixAt(instance, tapeMatrix);

    pools.setHeld(11);
    expect(pools.held[0].visible).toBe(true);
    expect(pools.held[0].matrix.equals(tapeMatrix)).toBe(true);
    expect(pools.instanceOf(11)).toBe(instance);
    expect(pools.drawCalls).toBe(6);

    pools.setHeld(null);
    expect(pools.held[0].visible).toBe(false);
    expect(pools.instanceOf(11)).toBe(instance);
  });

  it('shows the held tape through the mesh of its own format', () => {
    const { formats, tapeFormats } = fiveFormats();
    const pools = new CassettePools({ capacity: tapeFormats.length, formats, tapeFormats });
    const microId = tapeFormats.findIndex((id) => id === 'micro');
    pools.setHeld(microId);
    const visible = pools.held.filter((mesh) => mesh.visible);
    expect(visible).toHaveLength(1);
    expect(visible[0].name).toBe('cassette-held-micro');
  });

  it('defects allocate fixed pool instances and never resize a pool', () => {
    const pools = new CassettePools({ capacity: TAPES_TOTAL });
    const counts = pools.defectPools.map((pool) => pool.count);
    pools.setTapeState(3, 'seated', { x: 3.7, y: 0.5, z: -1.2 });
    pools.setDefect(3, 'rewind');
    expect(pools.defectCount('rewind')).toBe(1);
    expect(pools.defectCount('sticker')).toBe(0);
    pools.setDefect(3, 'sticker');
    expect(pools.defectCount('rewind')).toBe(0);
    expect(pools.defectCount('sticker')).toBe(1);
    pools.setDefect(3, null);
    expect(pools.defectCount('sticker')).toBe(0);
    expect(pools.defectPools.map((pool) => pool.count)).toEqual(counts);
    expect(pools.drawCalls).toBe(6);
  });

  it('keeps a flash pool that draws nothing until a flash lights it', () => {
    const pools = new CassettePools({ capacity: TAPES_TOTAL });
    const flash = pools.flashes[0];
    expect(flash.name).toBe('cassette-flash-standard');
    expect(flash.renderOrder).toBe(1);
    const material = flash.material as THREE.MeshBasicMaterial & { allowOverride?: boolean };
    // BackSide, so only the shell standing proud of the body draws; the ink pass
    // must not take it over, which is what `allowOverride` false is for.
    expect(material.side).toBe(THREE.BackSide);
    expect(material.depthWrite).toBe(false);
    expect(material.toneMapped).toBe(false);
    expect(material.allowOverride).toBe(false);
    const size = box(flash.geometry);
    expect(size.x).toBeCloseTo(TAPE_D + 0.004, 6);
    expect(size.y).toBeCloseTo(TAPE_W + 0.004, 6);
    expect(size.z).toBeCloseTo(TAPE_H + 0.0035, 6);

    // Every instance at zero scale at construction: the pool costs a draw call
    // and draws nothing until a flash writes a matrix.
    const matrix = new THREE.Matrix4();
    const scaleOf = (index: number): number => {
      flash.getMatrixAt(index, matrix);
      return new THREE.Vector3().setFromMatrixScale(matrix).length();
    };
    let visible = 0;
    for (let i = 0; i < flash.count; i += 1) if (scaleOf(i) > 0) visible += 1;
    expect(visible).toBe(0);

    // Light one tape, then put it out: the matrix is the tape's own, so the
    // outline cannot drift off the body it outlines.
    const instance = pools.instanceOf(4);
    const lit = poseFor('seated', { x: 1, y: 0.5, z: -2 });
    pools.writeOutline(4, lit, new THREE.Color('#ffd9a0'));
    flash.getMatrixAt(instance, matrix);
    expect(matrix.equals(lit)).toBe(true);
    expect(flash.instanceColor).not.toBeNull();
    pools.writeOutline(4, null);
    expect(scaleOf(instance)).toBe(0);
  });

  it('poseFor is pure, and each state has its own orientation', () => {
    const at = { x: 0.5, y: 0.25, z: -1 };
    const a = poseFor('loose', at, 0.4);
    const b = poseFor('loose', at, 0.4);
    expect(a.equals(b)).toBe(true);
    expect(new THREE.Vector3().setFromMatrixPosition(a).toArray()).toEqual([0.5, 0.25, -1]);

    const seen = new Set<string>();
    for (const pose of ['seated', 'loose', 'tray', 'held', 'repair'] as TapePose[]) {
      const matrix = poseFor(pose, at, 0);
      const quaternion = new THREE.Quaternion().setFromRotationMatrix(matrix);
      seen.add(quaternion.toArray().map((value) => value.toFixed(6)).join(','));
    }
    // seated / loose / held / repair are four distinct orientations; tray is the
    // same orientation as loose, which is correct and why 4 is the expected size.
    expect(seen.size).toBe(4);

    // A seated tape stands its long edge up; a loose one lies with thickness up,
    // so the two orientations are far apart (a quarter turn or more).
    const seatedQuat = new THREE.Quaternion().setFromRotationMatrix(poseFor('seated', at, 0));
    const looseQuat = new THREE.Quaternion().setFromRotationMatrix(poseFor('loose', at, 0));
    expect(seatedQuat.angleTo(looseQuat)).toBeGreaterThan(1.5);
  });

  it('names every format it knows', () => {
    expect(FORMAT_IDS).toEqual(['standard', 'double_wide', 'micro', 'transparent', 'slipcase']);
    expect(FORMATS).toHaveLength(5);
  });
});
