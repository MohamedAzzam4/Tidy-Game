import * as THREE from 'three';
import { clampPitch } from './input';
import { PLAYER_EYE, PLAYER_RADIUS, ROOM } from './layout';
import { ACCELERATION, LOOK_SENSITIVITY, MAX_STEP_MS, WALK_SPEED } from '../game/constants';

/**
 * T3.1b — the player controller. `plan.md` §8.1: eye 1.62 m, walk 2.6 m/s,
 * acceleration 12 m/s², look 0.0022 rad/px, pitch clamp ±1.2 rad. The user's
 * answer of 2026-12-06 06:10 is that this is the foundation and has to be built
 * properly, so the collision and the feel are the deliverable, not the plumbing:
 * a walker that moves but walks through the bench has not done the task.
 *
 * Pure enough to test at a fixed step: no DOM, no clock. The shell feeds it
 * milliseconds and a move axis, and reads the camera back.
 *
 * What it deliberately does not do (`plan-m3.md` §3.2): sprint, crouch, jump,
 * head bob, footsteps, gravity, step-up. The eye height is constant because
 * there is no stair anywhere in the room.
 */

/** An XZ box the player cannot walk through, built from the room's named meshes. */
export interface Collider {
  name: string;
  min: { x: number; z: number };
  max: { x: number; z: number };
}

/** One frame's movement intent: forward/back and strafe, each -1, 0 or 1. */
export interface Move {
  forward: number;
  strafe: number;
}

export interface Walker {
  /** Where the body is, in world space, with y the floor under the eye. */
  position(): { x: number; y: number; z: number };
  /** The eye, 1.62 m above the floor. */
  eye(): { x: number; y: number; z: number };
  yaw(): number;
  pitch(): number;
  /** Turn by a pointer delta in pixels, clamped. */
  look(dxPx: number, dyPx: number): void;
  /** Advance by `dtMs`, resolving collisions axis by axis. */
  step(move: Move, dtMs: number): void;
  /** Write position and rotation onto the camera, and the fov if it changed. */
  applyTo(camera: THREE.PerspectiveCamera, fov?: number): void;
  colliders(): readonly Collider[];
  /** The body's speed right now, m/s. A test reads it; nothing else does. */
  speed(): number;
}

/**
 * The room's inner walls as four boxes just outside the walkable rectangle. The
 * walls themselves are named meshes too, but a box derived from `ROOM` cannot
 * disagree with the room the layout declares, and `ROOM` is the one placement
 * source in this build.
 */
export function roomColliders(): Collider[] {
  const t = 0.5;
  return [
    { name: 'wall-left', min: { x: -ROOM.halfX - t, z: -ROOM.halfZ - t }, max: { x: -ROOM.halfX, z: ROOM.halfZ + t } },
    { name: 'wall-right', min: { x: ROOM.halfX, z: -ROOM.halfZ - t }, max: { x: ROOM.halfX + t, z: ROOM.halfZ + t } },
    { name: 'wall-back', min: { x: -ROOM.halfX - t, z: -ROOM.halfZ - t }, max: { x: ROOM.halfX + t, z: -ROOM.halfZ } },
    { name: 'wall-front', min: { x: -ROOM.halfX - t, z: ROOM.halfZ }, max: { x: ROOM.halfX + t, z: ROOM.halfZ + t } },
  ];
}

const clamp = (value: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, value));

export function createWalker(options: {
  spawn: { x: number; z: number };
  /** Facing, radians, 0 = -Z. */
  yaw: number;
  colliders: readonly Collider[];
}): Walker {
  const colliders = [...options.colliders];
  let x = options.spawn.x;
  let z = options.spawn.z;
  let facing = options.yaw;
  let pitch = 0;
  let vx = 0;
  let vz = 0;

  /** Does a circle of PLAYER_RADIUS at (px, pz) overlap this box? */
  const overlaps = (box: Collider, px: number, pz: number): boolean => {
    const nx = clamp(px, box.min.x, box.max.x);
    const nz = clamp(pz, box.min.z, box.max.z);
    const dx = px - nx;
    const dz = pz - nz;
    return dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS;
  };

  /**
   * Axis-separated resolution: move X, push out along X, then move Z and push
   * out along Z. A single combined push loses sliding along a face, and sliding
   * is what walking along the bench needs.
   */
  const moveAxis = (axis: 'x' | 'z', delta: number): void => {
    if (delta === 0) return;
    if (axis === 'x') x += delta;
    else z += delta;
    for (const box of colliders) {
      if (!overlaps(box, x, z)) continue;
      if (axis === 'x') {
        x = delta > 0 ? box.min.x - PLAYER_RADIUS : box.max.x + PLAYER_RADIUS;
        vx = 0;
      } else {
        z = delta > 0 ? box.min.z - PLAYER_RADIUS : box.max.z + PLAYER_RADIUS;
        vz = 0;
      }
    }
  };

  return {
    position: () => ({ x, y: 0, z }),
    eye: () => ({ x, y: PLAYER_EYE, z }),
    yaw: () => facing,
    pitch: () => pitch,
    speed: () => Math.hypot(vx, vz),

    look: (dxPx: number, dyPx: number) => {
      facing -= dxPx * LOOK_SENSITIVITY;
      // Screen y grows downward, so a pointer moved down looks down.
      pitch = clampPitch(pitch - dyPx * LOOK_SENSITIVITY);
    },

    step: (move: Move, dtMs: number) => {
      // A tab that was asleep must not teleport the player: the step is clamped,
      // and the clamp is asserted rather than assumed.
      const dt = clamp(dtMs, 0, MAX_STEP_MS) / 1000;
      if (dt === 0) return;
      const length = Math.hypot(move.forward, move.strafe);
      const wantedX = length === 0 ? 0 : (move.strafe / length) * WALK_SPEED;
      const wantedZ = length === 0 ? 0 : (-move.forward / length) * WALK_SPEED;
      // Rotate the intent into the world by the facing, so W walks where he looks.
      // The basis is the camera's: `applyTo` writes `rotation.y = facing`, so the
      // forward axis is (-sin, -cos) and the strafe axis is (cos, -sin). Getting
      // this sign wrong walks him sideways at every yaw but zero, which is why the
      // yaw-zero unit tests could not see it and the page test did.
      const cos = Math.cos(facing);
      const sin = Math.sin(facing);
      const targetX = wantedX * cos + wantedZ * sin;
      const targetZ = -wantedX * sin + wantedZ * cos;
      const maxDelta = ACCELERATION * dt;
      vx += clamp(targetX - vx, -maxDelta, maxDelta);
      vz += clamp(targetZ - vz, -maxDelta, maxDelta);
      if (length === 0 && Math.hypot(vx, vz) < 0.01) {
        // Stop dead rather than creep: an idle player does not drift.
        vx = 0;
        vz = 0;
      }
      moveAxis('x', vx * dt);
      moveAxis('z', vz * dt);
    },

    applyTo: (camera: THREE.PerspectiveCamera, fov?: number) => {
      camera.position.set(x, PLAYER_EYE, z);
      camera.rotation.set(pitch, facing, 0, 'YXZ');
      if (fov !== undefined && camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld(true);
    },

    colliders: () => colliders,
  };
}
