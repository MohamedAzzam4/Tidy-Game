import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CassettePools, LABEL_H, LABEL_W, poseFor, tapeGeometry, type TapePose } from '../../src/three/cassettes';
import { TAPE_D, TAPE_H, TAPE_W } from '../../src/three/layout';
import { TAPES_TOTAL } from '../../src/game/constants';

/**
 * T-INST (test-plan.md): the pools are the only way a tape reaches the screen,
 * so their invariants are gated on numbers a renderer is not needed to check.
 *
 *  - pool counts match plan §5 (shell 1, label 1, defects 3, held 1 mesh)
 *  - 512 ids map 1:1 to instances
 *  - a state change rewrites attributes and changes no draw call
 *  - the body geometry is the OQ-1 tape size within 1 mm
 */
const box = (geometry: THREE.BufferGeometry) => {
  geometry.computeBoundingBox();
  const size = new THREE.Vector3();
  geometry.boundingBox!.getSize(size);
  return size;
};

describe('T-INST: cassette pools', () => {
  it('matches the plan §5 pool counts', () => {
    const pools = new CassettePools({ capacity: TAPES_TOTAL });
    // shell + label + outline + three defect pools; the held tape is a separate Mesh.
    expect(pools.drawCalls).toBe(6);
    expect(pools.group.children.filter((child) => child instanceof THREE.InstancedMesh)).toHaveLength(6);
    expect(pools.group.children.filter((child) => child === pools.held)).toHaveLength(1);
    expect(pools.defectPools).toHaveLength(3);
    expect(pools.shell.count).toBe(TAPES_TOTAL);
    expect(pools.label.count).toBe(TAPES_TOTAL);
    expect(pools.held.visible).toBe(false);
  });

  it('maps 512 ids to 512 instances one to one', () => {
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

  it('the body geometry is the OQ-1 tape size within 1 mm', () => {
    const size = box(tapeGeometry());
    const expected = [TAPE_W, TAPE_H, TAPE_D].sort((a, b) => a - b);
    const actual = [size.x, size.y, size.z].sort((a, b) => a - b);
    expect(actual[0]).toBeCloseTo(expected[0], 3);
    expect(actual[1]).toBeCloseTo(expected[1], 3);
    expect(actual[2]).toBeCloseTo(expected[2], 3);
    for (let i = 0; i < 3; i += 1) expect(Math.abs(actual[i] - expected[i])).toBeLessThan(0.001);
    // The OQ-1 tape at the size the user's own commit set (2026-12-06, 150%):
    // 0.138 wide x 0.090 deep x 0.023625 thick.
    expect(actual[2]).toBeCloseTo(0.138, 4);
    expect(actual[1]).toBeCloseTo(0.09, 4);
    expect(actual[0]).toBeCloseTo(0.023625, 5);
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

  it('the held mesh reads a tape matrix and the tape keeps its instance', () => {
    const pools = new CassettePools({ capacity: TAPES_TOTAL });
    pools.setTapeState(11, 'seated', { x: 3.7, y: 0.5, z: -1.2 });
    const instance = pools.instanceOf(11);
    const tapeMatrix = new THREE.Matrix4();
    pools.shell.getMatrixAt(instance, tapeMatrix);

    pools.setHeld(11);
    expect(pools.held.visible).toBe(true);
    expect(pools.held.matrix.equals(tapeMatrix)).toBe(true);
    expect(pools.instanceOf(11)).toBe(instance);
    expect(pools.drawCalls).toBe(6);

    pools.setHeld(null);
    expect(pools.held.visible).toBe(false);
    expect(pools.instanceOf(11)).toBe(instance);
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

  it('keeps an outline pool that draws nothing until a flash lights it', () => {
    const pools = new CassettePools({ capacity: TAPES_TOTAL });
    expect(pools.outline.name).toBe('cassette-outline');
    expect(pools.outline.renderOrder).toBe(1);
    const material = pools.outline.material as THREE.MeshBasicMaterial & { allowOverride?: boolean };
    // BackSide, so only the shell standing proud of the body draws; the ink pass
    // must not take it over, which is what `allowOverride` false is for.
    expect(material.side).toBe(THREE.BackSide);
    expect(material.depthWrite).toBe(false);
    expect(material.toneMapped).toBe(false);
    expect(material.allowOverride).toBe(false);
    const size = box(pools.outline.geometry);
    expect(size.x).toBeCloseTo(TAPE_D + 0.004, 6);
    expect(size.y).toBeCloseTo(TAPE_W + 0.004, 6);
    expect(size.z).toBeCloseTo(TAPE_H + 0.0035, 6);

    // Every instance at zero scale at construction: the pool costs a draw call
    // and draws nothing until a flash writes a matrix.
    const matrix = new THREE.Matrix4();
    const scaleOf = (index: number): number => {
      pools.outline.getMatrixAt(index, matrix);
      return new THREE.Vector3().setFromMatrixScale(matrix).length();
    };
    let visible = 0;
    for (let i = 0; i < pools.outline.count; i += 1) if (scaleOf(i) > 0) visible += 1;
    expect(visible).toBe(0);

    // Light one tape, then put it out: the matrix is the tape's own, so the
    // outline cannot drift off the body it outlines.
    const instance = pools.instanceOf(4);
    const lit = poseFor('seated', { x: 1, y: 0.5, z: -2 });
    pools.writeOutline(instance, lit, new THREE.Color('#ffd9a0'));
    pools.outline.getMatrixAt(instance, matrix);
    expect(matrix.equals(lit)).toBe(true);
    expect(pools.outline.instanceColor).not.toBeNull();
    pools.writeOutline(instance, null);
    expect(scaleOf(instance)).toBe(0);
  });
});

describe("T-INST: every label rides its tape's face", () => {
  it('writes the same matrix as the body, on a card sized and placed for the face', () => {
    const pools = new CassettePools({ capacity: TAPES_TOTAL });
    const body = new THREE.Matrix4();
    const label = new THREE.Matrix4();
    const poses: TapePose[] = ['seated', 'loose', 'tray', 'held', 'repair'];
    for (let i = 0; i < TAPES_TOTAL; i += 1) {
      const pose = poses[i % poses.length];
      pools.writeMatrix(i, poseFor(pose, { x: i * 0.01, y: 0.5, z: 0 }, 0));
    }
    // The card is the body's matrix: one write moves the tape and its label
    // together, so the label cannot drift off its own tape.
    let mismatched = 0;
    for (let i = 0; i < pools.label.count; i += 1) {
      pools.shell.getMatrixAt(i, body);
      pools.label.getMatrixAt(i, label);
      if (!body.equals(label)) mismatched += 1;
    }
    expect(mismatched).toBe(0);

    // The card's own geometry: 78 x 30.5 mm, long axis along the tape's width,
    // 0.4 mm proud of the face along the tape's thickness axis.
    const geometry = pools.label.geometry;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    expect(box).not.toBeNull();
    if (!box) return;
    expect(box.max.x - box.min.x).toBeCloseTo(LABEL_H, 6);
    expect(box.max.y - box.min.y).toBeCloseTo(LABEL_W, 6);
    expect(box.max.z).toBeCloseTo(TAPE_H / 2 + 0.0004, 6);
    expect(box.max.z - box.min.z).toBeLessThan(1e-6);
    expect(box.max.x - box.min.x).toBeLessThan(TAPE_D);
    expect(box.max.y - box.min.y).toBeLessThan(TAPE_W);
  });
});
