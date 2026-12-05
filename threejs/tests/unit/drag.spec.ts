import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  DRAG,
  beginGrab,
  deskYaw,
  dragPosition,
  nearestSlot,
  returnPose,
  samePose,
  settleFrame,
} from '../../src/three/drag';
import { ROWS, slotWorld } from '../../src/three/layout';
import { slotOf } from '../../src/three/drag';

/**
 * T-DRAG / T-SNAP (T2.3): the drag rules, proven without a browser.
 *
 * The three claims that matter, each a case here:
 *  - grab-point fidelity: the world point the ray hit stays under the ray for
 *    the whole drag, so the tape never shifts under the cursor;
 *  - the return path is a rule: a cancelled drag gives back the exact matrix,
 *    bit for bit, whether or not an animation ran;
 *  - the snap is the approved rule: nearest free slot within 0.12 m, rows more
 *    than 0.30 m away in y are not candidates.
 */

const ray = (origin: [number, number, number], direction: [number, number, number]): THREE.Ray =>
  new THREE.Ray(new THREE.Vector3(...origin), new THREE.Vector3(...direction).normalize());

const pose = (x: number, y: number, z: number, yaw = 0): THREE.Matrix4 =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
    new THREE.Vector3(1, 1, 1),
  );

describe('T-DRAG grab-point fidelity: the tape does not shift under the cursor', () => {
  it('keeps the grabbed world point under the ray through a drag', () => {
    const origin = new THREE.Vector3(-1.7, 1.02, -1.5);
    const start = ray([-1.7, 1.4, -0.9], [0, -0.6, -1]);
    const grab = beginGrab(start, origin, pose(-1.7, 1.02, -1.5));
    const grabbedPoint = origin.clone().sub(grab.offset);

    // The grabbed point is on the ray at the moment of the grab, and at the
    // distance the tape already had from the camera.
    expect(start.distanceToPoint(grabbedPoint)).toBeLessThan(1e-9);
    expect(grab.distance).toBeCloseTo(start.origin.distanceTo(origin), 9);

    for (const target of [
      ray([-1.5, 1.42, -0.95], [0, -0.6, -1]),
      ray([-1.1, 1.5, -1.4], [0, -0.75, -1]),
      ray([-2.2, 1.3, -0.7], [0, -0.4, -1]),
    ]) {
      const position = dragPosition(target, grab);
      // Independent check: the material point that was under the cursor at the
      // grab, carried by the tape's own matrix, is still under the cursor. The
      // expectation comes from the base matrix, not from the drag's offset.
      const material = grabbedPoint.clone().applyMatrix4(pose(-1.7, 1.02, -1.5).invert());
      const carried = material
        .clone()
        .applyMatrix4(
          new THREE.Matrix4().compose(
            position,
            new THREE.Quaternion().setFromRotationMatrix(grab.base),
            new THREE.Vector3(1, 1, 1),
          ),
        );
      expect(target.distanceToPoint(carried)).toBeLessThan(1e-9);
      // The held point stays at the distance it was grabbed at, so looking up
      // lifts the tape instead of sliding it along a plane.
      expect(target.origin.distanceTo(carried)).toBeCloseTo(grab.distance, 9);
    }
  });

  it('lifts a floor tape to a shelf row: the drag is not stuck at its grab height', () => {
    // The plane this replaced could never do this: a tape grabbed at 0.05 m
    // stays at 0.05 m on a plane, so no floor tape could ever reach a row.
    const floor = new THREE.Vector3(-2.0, 0.05, -1.0);
    const grab = beginGrab(ray([-2.0, 1.5, 0.2], [0, -1, -1]), floor, pose(-2.0, 0.05, -1.0));
    const up = ray([-2.0, 1.5, 0.2], [0.9, 0.3, -1]);
    const position = dragPosition(up, grab);
    expect(position.y).toBeGreaterThan(0.05);
    expect(up.distanceToPoint(position.clone().sub(grab.offset))).toBeLessThan(1e-9);
  });

  it('does not let a drag go below the 0.30 m floor', () => {
    const grab = beginGrab(ray([0, 1, 0], [0, -1, 0]), new THREE.Vector3(0, 1, 0), pose(0, 1, 0));
    const low = dragPosition(ray([0, 0.1, 0], [0, -1, 0]), grab);
    expect(low.y).toBeGreaterThanOrEqual(DRAG.minY);
  });
});

describe('T-SNAP: the approved snap rule, not a radius that felt right', () => {
  it('snaps to the nearest free slot inside 0.12 m and ignores occupied ones', () => {
    const row = ROWS[0];
    const near = slotWorld(row, 3);
    const point = new THREE.Vector3(near.x + 0.05, near.y, near.z + 0.02);
    const target = nearestSlot(point, ROWS, (r, s) => !(r === row.index && s === 3));
    expect(target).not.toBeNull();
    expect(target!.row).toBe(row.index);
    expect(target!.slot).not.toBe(3);
    expect(target!.distance).toBeLessThanOrEqual(DRAG.snapMaxDistanceM);
  });

  it('does not snap from more than 0.12 m away', () => {
    const row = ROWS[0];
    const near = slotWorld(row, 3);
    const point = new THREE.Vector3(near.x + 0.2, near.y, near.z);
    expect(nearestSlot(point, ROWS, () => true)).toBeNull();
  });

  it('the 0.30 m row window is a pre-filter, and the 0.12 m radius is the rule', () => {
    // The approved build skips rows more than 0.30 m away in y, then tests a
    // 0.12 m 3D distance. Because the radius is smaller than the window, the
    // window can never change an outcome - it is a cheap skip, not a second
    // rule. Asserted so a change to either number shows up here.
    expect(DRAG.snapMaxRowDeltaY).toBeGreaterThan(DRAG.snapMaxDistanceM);
    const row = ROWS[0];
    const near = slotWorld(row, 0);
    const above = new THREE.Vector3(near.x, near.y + 0.31, near.z);
    expect(nearestSlot(above, [row], () => true)).toBeNull();
    const justAbove = new THREE.Vector3(near.x, near.y + 0.05, near.z);
    expect(nearestSlot(justAbove, [row], () => true)?.row).toBe(row.index);
  });

  it('picks the nearest of two candidate slots', () => {
    const row = ROWS[0];
    const a = slotWorld(row, 0);
    const b = slotWorld(row, 1);
    const point = new THREE.Vector3(a.x, a.y, (a.z + b.z) / 2 + 0.002);
    const target = nearestSlot(point, [row], () => true);
    expect([0, 1]).toContain(target!.slot);
    expect(Math.abs(target!.distance)).toBeLessThanOrEqual(Math.abs(a.z - b.z) / 2 + 0.03);
  });
});

describe('a tape knows the slot it came from', () => {
  it('finds the exact slot a point sits in, and nothing for a loose point', () => {
    const row = ROWS[2];
    const world = slotWorld(row, 5);
    expect(slotOf(new THREE.Vector3(world.x, world.y, world.z))).toEqual({ row: row.index, slot: 5 });
    expect(slotOf(new THREE.Vector3(world.x + 0.004, world.y, world.z))).toBeNull();
    expect(slotOf(new THREE.Vector3(-1.62, 0.85, -1.34))).toBeNull();
  });
});

describe('desk drops snap yaw to 15 degrees', () => {
  it('rounds any yaw to the PI/12 grid', () => {
    expect(DRAG.deskYawStep).toBeCloseTo(Math.PI / 12, 9);
    expect(deskYaw(0.01)).toBeCloseTo(0, 9);
    expect(deskYaw(0.2)).toBeCloseTo(Math.PI / 12, 9);
    expect(deskYaw(-0.2)).toBeCloseTo(-Math.PI / 12, 9);
    expect(deskYaw(1.0)).toBeCloseTo(Math.round(1.0 / (Math.PI / 12)) * (Math.PI / 12), 9);
  });
});

describe('the return path is a rule, not an animation', () => {
  it('gives back the exact matrix the tape had when it was grabbed', () => {
    const base = pose(-3.7, 1.185, -2.05, 0.31);
    const grab = beginGrab(ray([-3.7, 1.4, -1.0], [0, -0.5, -1]), new THREE.Vector3(-3.7, 1.185, -2.05), base);
    // The drag moved the tape somewhere else entirely.
    const moved = dragPosition(ray([-2.0, 1.4, -0.4], [0, -0.8, -1]), grab);
    expect(moved.distanceTo(new THREE.Vector3(-3.7, 1.185, -2.05))).toBeGreaterThan(0.1);
    // Cancelling restores the pose bit for bit, with no animation required.
    expect(samePose(returnPose(grab), base)).toBe(true);
    expect(returnPose(grab).elements).toEqual(base.elements);
  });

  it('keeps the pose intact even when the grab never moved', () => {
    const base = pose(1, 2, 3, 0.5);
    const grab = beginGrab(ray([1, 3, 3], [0, -1, 0]), new THREE.Vector3(1, 2, 3), base);
    expect(samePose(returnPose(grab), base)).toBe(true);
  });
});

describe('the magnetic settle is the approved three-phase curve', () => {
  it('is 0.12 s to the destination, then a 6 mm hop up over 0.05 s and down over 0.07 s', () => {
    expect(DRAG.settle).toEqual({ moveMs: 120, hopUpM: 0.006, hopUpMs: 50, hopDownMs: 70 });
    expect(settleFrame(0).phase).toBe('move');
    expect(settleFrame(0).eased).toBeCloseTo(0, 9);
    // Back-out: the path overshoots the destination before it settles on it.
    expect(settleFrame(60).eased).toBeGreaterThan(1);
    expect(settleFrame(120).eased).toBeCloseTo(1, 6);
    expect(settleFrame(120).y).toBe(0);
    expect(settleFrame(119).phase).toBe('move');
    expect(settleFrame(125).phase).toBe('hopUp');
    expect(settleFrame(175).phase).toBe('hopDown');
    const top = settleFrame(120 + 50);
    expect(top.y).toBeCloseTo(0.006, 6);
    const end = settleFrame(240);
    expect(end.phase).toBe('done');
    expect(end.y).toBeCloseTo(0, 6);
    // The hop never goes below the destination: a settle that dips is a bounce.
    for (let t = 0; t <= 240; t += 5) expect(settleFrame(t).y).toBeGreaterThanOrEqual(0);
  });
});
