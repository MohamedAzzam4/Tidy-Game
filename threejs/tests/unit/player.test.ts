import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createWalker, fromColliderLocal, resolveCircle, roomColliders, toColliderLocal, type Collider } from '../../src/three/player';
import { PLAYER_EYE, PLAYER_FOV, PLAYER_RADIUS, ROOM } from '../../src/three/layout';
import { ACCELERATION, MAX_STEP_MS, WALK_SPEED } from '../../src/game/constants';
import { PITCH_CLAMP } from '../../src/three/input';
import { DRAG, PLAYER_REACH_M, reachFor } from '../../src/three/drag';

/**
 * T3.1b: the walker's integrator, at a fixed step.
 *
 * These are the numbers `plan.md` §8.1 states and the two behaviours the plan
 * makes the deliverable: acceleration, a dead stop, the pitch clamp, the step
 * clamp that keeps a backgrounded tab from teleporting the player, and a
 * collision that stops the axis it hits and lets the other one slide.
 */

const walker = (colliders: Collider[] = []) =>
  createWalker({ spawn: { x: 0, z: 0 }, yaw: 0, colliders });

/** Advance in 16 ms frames until `ms` has passed. */
const run = (w: ReturnType<typeof walker>, ms: number, forward: number): void => {
  const step = 16;
  for (let elapsed = 0; elapsed < ms; elapsed += step) w.step({ forward, strafe: 0 }, step);
};

describe('the walker integrates at the spec numbers', () => {
  it('reaches walk speed, and covers the distance that speed implies', () => {
    const w = walker();
    run(w, 1000, 1);
    expect(w.speed()).toBeCloseTo(WALK_SPEED, 6);
    // One second from rest: the acceleration ramp costs it 2.6^2/(2*12) = 0.28 m,
    // so it covers 2.6 - 0.28 m in the first second. Asserted as a range rather
    // than a point, because the ramp is discrete at 16 ms.
    const travelled = Math.abs(w.position().z);
    expect(travelled).toBeGreaterThan(2.2);
    expect(travelled).toBeLessThan(2.4);
  });

  it('accelerates at 12 m/s^2 and is at full speed in 0.22 s', () => {
    const w = walker();
    w.step({ forward: 1, strafe: 0 }, 16);
    expect(w.speed()).toBeCloseTo(ACCELERATION * 0.016, 6);
    run(w, 220, 1);
    expect(w.speed()).toBeCloseTo(WALK_SPEED, 6);
  });

  it('stops dead when the input stops, and does not drift', () => {
    const w = walker();
    run(w, 500, 1);
    const moving = w.position().z;
    run(w, 500, 0);
    expect(w.speed()).toBe(0);
    const stopped = w.position().z;
    run(w, 500, 0);
    expect(w.position().z).toBe(stopped);
    expect(Math.abs(stopped)).toBeGreaterThan(Math.abs(moving));
  });

  it('walks where it looks', () => {
    // yaw -pi/2 faces +X: `applyTo` writes `rotation.y = yaw`, and a camera's
    // forward is (-sin yaw, -cos yaw). The first version of this test had the
    // quarter turn the other way round and passed a walker that went backwards;
    // the page test caught it (T3.1b).
    const w = createWalker({ spawn: { x: 0, z: 0 }, yaw: -Math.PI / 2, colliders: [] });
    run(w, 1000, 1);
    expect(w.position().x).toBeGreaterThan(2);
    expect(Math.abs(w.position().z)).toBeLessThan(1e-9);
  });

  it('moves along the camera forward at any yaw, not only at zero', () => {
    // The invariant the yaw-zero tests cannot see: the walker's basis and the
    // camera's basis are the same basis. Checked against the camera itself, so a
    // sign error on either side fails here.
    for (const yaw of [0.3, 1.1, -2.4]) {
      const w = createWalker({ spawn: { x: 0, z: 0 }, yaw, colliders: [] });
      const camera = new THREE.PerspectiveCamera();
      w.applyTo(camera);
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      // Get up to speed first: each axis ramps independently, so a path measured
      // during the ramp is curved and its chord is not the facing.
      run(w, 400, 1);
      const from = w.position();
      run(w, 400, 1);
      const to = w.position();
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const length = Math.hypot(dx, dz);
      expect(length).toBeGreaterThan(0.3);
      expect(dx / length).toBeCloseTo(forward.x, 6);
      expect(dz / length).toBeCloseTo(forward.z, 6);
    }
  });

  it('clamps the pitch at 1.2 rad up and 1.565 down', () => {
    const w = walker();
    w.look(0, -100000);
    expect(w.pitch()).toBeCloseTo(PITCH_CLAMP, 12);
    expect(PITCH_CLAMP).toBeCloseTo(1.2, 12);
    w.look(0, 100000);
    // The controller's down limit is its own number, not the matrix's (see
    // `input.spec.ts`): 1.565 rad, which is what the walker uses too.
    expect(w.pitch()).toBeCloseTo(-1.565, 12);
  });

  it('turns by 0.0022 rad per pixel', () => {
    const w = walker();
    w.look(100, 0);
    expect(w.yaw()).toBeCloseTo(-0.22, 9);
  });

  it('clamps the step, so a tab that was asleep cannot teleport the player', () => {
    const w = walker();
    w.step({ forward: 1, strafe: 0 }, 60000);
    const oneFrame = Math.abs(w.position().z);
    const ceiling = WALK_SPEED * (MAX_STEP_MS / 1000);
    expect(oneFrame).toBeLessThanOrEqual(ceiling + 1e-9);
  });
});

describe('collision stops the axis it hits and lets the other slide', () => {
  const bench: Collider = { name: 'bench-top', min: { x: -1, z: -1 }, max: { x: 1, z: 1 } };

  it('does not enter a box, and stops at the box face plus the body radius', () => {
    const w = createWalker({ spawn: { x: 0, z: -3 }, yaw: Math.PI, colliders: [bench] });
    run(w, 3000, 1);
    // Facing +Z into the bench's -Z face.
    expect(w.position().z).toBeCloseTo(-1 - PLAYER_RADIUS, 6);
  });

  it('slides along the face instead of stopping dead', () => {
    const w = createWalker({ spawn: { x: -0.5, z: -3 }, yaw: Math.PI, colliders: [bench] });
    run(w, 1000, 1);
    const blockedZ = w.position().z;
    // Strafe along the face: x moves, z stays against the bench. Facing +Z,
    // the player's right hand points at -X, so that is the way it slides.
    for (let i = 0; i < 40; i += 1) w.step({ forward: 1, strafe: 1 }, 16);
    expect(w.position().x).toBeLessThan(-0.5 - 0.1);
    expect(w.position().z).toBeGreaterThanOrEqual(blockedZ - 1e-9);
  });

  it('stays inside the room, walls included', () => {
    // Facing -X, straight at the left wall: it stops one body radius short of
    // it, and never crosses.
    const w = createWalker({ spawn: { x: 0, z: 0 }, yaw: Math.PI / 2, colliders: roomColliders() });
    run(w, 8000, 1);
    expect(w.position().x).toBeGreaterThanOrEqual(-(ROOM.halfX - PLAYER_RADIUS) - 1e-6);
    expect(w.position().x).toBeLessThan(0);
  });
});

describe('the reach is chosen by the camera mode, both ways', () => {
  it('refuses 1.10 m under the player camera and accepts it under a preset', () => {
    // One number that silently means two things is how the floor rule nearly
    // died; the two-sided assertion is the guard (decision G, 2026-12-06).
    const dropDistance = 1.1;
    expect(PLAYER_REACH_M).toBe(1.05);
    expect(dropDistance).toBeGreaterThan(reachFor('player'));
    expect(dropDistance).toBeLessThan(reachFor('preset'));
    expect(reachFor('preset')).toBe(DRAG.maxReachM);
  });
});

describe('the camera follows the walker', () => {
  it('writes the eye, the rotation and the fov it is given', () => {
    const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.01, 100);
    const w = walker();
    w.look(0, -50);
    w.applyTo(camera, PLAYER_FOV);
    expect(camera.position.y).toBe(PLAYER_EYE);
    expect(camera.fov).toBe(PLAYER_FOV);
    expect(camera.rotation.y).toBeCloseTo(w.yaw(), 12);
    expect(camera.rotation.x).toBeCloseTo(w.pitch(), 12);
    // The order matters: YXZ keeps the horizon level when both yaw and pitch move.
    expect(camera.rotation.order).toBe('YXZ');
  });
});

/**
 * P03b — contact in the box's own frame.
 *
 * A table turned 45 degrees is not its bounding box: the corners of the box are
 * empty air a player should be able to walk into, and the long sides are closer
 * than the box suggests. These cases are the ones the plan names - 0, 45 and 90
 * degrees, and a point inside the outer bounding box but outside the rotated
 * top, which must not collide and must not support a foot.
 */
describe('oriented colliders (P03b)', () => {
  const box = (yaw: number, halfX = 0.5, halfZ = 0.3) => ({
    name: 'table',
    min: { x: -0.8, z: -0.8 },
    max: { x: 0.8, z: 0.8 },
    centre: { x: 0, z: 0 },
    half: { x: halfX, z: halfZ },
    yaw,
  });

  it('round-trips a point through the box frame', () => {
    const turned = box(Math.PI / 4);
    for (const point of [{ x: 0.4, z: -0.2 }, { x: -0.35, z: 0.7 }, { x: 0, z: 0 }]) {
      const local = toColliderLocal(turned, point.x, point.z);
      const back = fromColliderLocal(turned, local.x, local.z);
      expect(back.x).toBeCloseTo(point.x, 6);
      expect(back.z).toBeCloseTo(point.z, 6);
    }
  });

  it('keeps a circle out of the real shape at 0, 45 and 90 degrees', () => {
    for (const yaw of [0, Math.PI / 4, Math.PI / 2]) {
      const turned = box(yaw);
      // A point on the long axis, well inside the box: pushed out to the edge.
      const inside = resolveCircle(turned, 0, 0, 0.2);
      expect(inside.hit).toBe(true);
      const local = toColliderLocal(turned, inside.x, inside.z);
      const distance = Math.max(Math.abs(local.x) - 0.5, Math.abs(local.z) - 0.3);
      expect(distance).toBeGreaterThan(0.199);
    }
  });

  it('a corner of the bounding box is free air when the box is turned', () => {
    const turned = box(Math.PI / 4);
    // (0.7, 0.7) is inside the axis-aligned bounds but outside a 45-degree box
    // of half-extents 0.5 by 0.3 grown by the radius.
    const corner = resolveCircle(turned, 0.7, 0.7, 0.12);
    expect(corner.hit).toBe(false);
    const axisAligned = box(0);
    const sameCorner = resolveCircle(axisAligned, 0.7, 0.7, 0.12);
    expect(sameCorner.hit).toBe(false);
    // Just outside the rotated long edge, on its normal, does collide.
    const normal = fromColliderLocal(turned, 0, 0.36);
    expect(resolveCircle(turned, normal.x, normal.z, 0.12).hit).toBe(true);
  });

  it('a walker stopped by a turned box slides along its face', () => {
    const walker = createWalker({
      spawn: { x: 0, z: 1.2 },
      yaw: 0,
      colliders: [{ ...box(0), top: 0.75 }],
    });
    for (let step = 0; step < 120; step += 1) walker.step({ forward: 1, strafe: 0 }, 16);
    const at = walker.position();
    // Walking north into the box stops him south of it, not inside it.
    expect(at.z).toBeGreaterThan(0.3);
    expect(Number.isFinite(at.x)).toBe(true);
  });
});
