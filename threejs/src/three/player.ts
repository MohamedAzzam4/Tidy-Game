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
 * Room walls and shelves block at every height. Table parts carry a height,
 * and only their designated tops support a landing.
 */

/** A room footprint, optionally passable above its top. */
export interface Collider {
  name: string;
  /** World axis-aligned bounds. Broad phase only - the real shape is below. */
  min: { x: number; z: number };
  max: { x: number; z: number };
  /**
   * P03b: the box's own frame. A shop's furniture is turned - a table at 45
   * degrees, a cabinet against a wall - and a circle pushed out of its bounding
   * box would stop a player a hand's width away from the corner it can see. So
   * contact is resolved in the box's local frame, and only the broad phase is
   * axis-aligned. Absent means the box is axis-aligned and `min`/`max` are its
   * true shape.
   */
  centre?: { x: number; z: number };
  half?: { x: number; z: number };
  /** Rotation about the centre, radians. */
  yaw?: number;
  top?: number;
  landable?: boolean;
}

/**
 * A point in a collider's own frame: the world point rotated back about the
 * box's centre. Exported because the tape physics and the pick rays have to use
 * the same frame as the walker, and three copies of this rotation would drift.
 */
export const toColliderLocal = (
  box: Pick<Collider, 'centre' | 'yaw'>,
  x: number,
  z: number,
): { x: number; z: number } => {
  const centre = box.centre;
  if (!centre || !box.yaw) return { x, z };
  const cos = Math.cos(-box.yaw);
  const sin = Math.sin(-box.yaw);
  const dx = x - centre.x;
  const dz = z - centre.z;
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
};

/** The inverse: a point in the box's frame, back in the world. */
export const fromColliderLocal = (
  box: Pick<Collider, 'centre' | 'yaw'>,
  x: number,
  z: number,
): { x: number; z: number } => {
  const centre = box.centre;
  if (!centre || !box.yaw) return { x, z };
  const cos = Math.cos(box.yaw);
  const sin = Math.sin(box.yaw);
  return { x: centre.x + x * cos - z * sin, z: centre.z + x * sin + z * cos };
};

/**
 * Push a circle out of a box, in the box's own frame, and answer where it now
 * is. A point inside the box leaves by the shorter way out, which is what keeps
 * a player from being launched across a table they clipped a corner of.
 */
export const resolveCircle = (
  box: Collider,
  x: number,
  z: number,
  radius: number,
): { x: number; z: number; hit: boolean } => {
  const local = toColliderLocal(box, x, z);
  const half = box.half ?? {
    x: (box.max.x - box.min.x) / 2,
    z: (box.max.z - box.min.z) / 2,
  };
  const centreLocal = box.half && box.centre ? { x: 0, z: 0 } : toColliderLocal(box, (box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2);
  const lx = local.x - centreLocal.x;
  const lz = local.z - centreLocal.z;
  const clampedX = Math.max(-half.x, Math.min(half.x, lx));
  const clampedZ = Math.max(-half.z, Math.min(half.z, lz));
  const inside = clampedX === lx && clampedZ === lz;
  let outX = lx;
  let outZ = lz;
  let hit = false;
  if (inside) {
    // The shorter way out, along the box's own axes.
    const penX = half.x - Math.abs(lx);
    const penZ = half.z - Math.abs(lz);
    if (penX < penZ) outX = Math.sign(lx || 1) * (half.x + radius);
    else outZ = Math.sign(lz || 1) * (half.z + radius);
    hit = true;
  } else {
    const dx = lx - clampedX;
    const dz = lz - clampedZ;
    const distance = Math.hypot(dx, dz);
    if (distance < radius) {
      hit = true;
      if (distance === 0) {
        outX = clampedX;
        outZ = clampedZ;
      } else {
        outX = clampedX + (dx / distance) * radius;
        outZ = clampedZ + (dz / distance) * radius;
      }
    }
  }
  if (!hit) return { x, z, hit: false };
  const world = fromColliderLocal(box, outX + centreLocal.x, outZ + centreLocal.z);
  return { x: world.x, z: world.z, hit: true };
};

/** One frame's movement intent: forward/back and strafe, each -1, 0 or 1. */
export interface Move {
  forward: number;
  strafe: number;
  crouch?: boolean;
  jump?: boolean;
}

export interface Walker {
  /** Where the body is, in world space, with y the floor under the eye. */
  position(): { x: number; y: number; z: number };
  /** Stand somewhere else, for an evidence run that needs to frame a shot. */
  setPosition(x: number, z: number): void;
  /** The eye after stance and jump are applied. */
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
  /**
   * Replace the collider set. The bought props are furniture that arrives after
   * the walker exists, so the walker has to be able to take them (T9.2).
   */
  setColliders(next: readonly Collider[]): void;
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
  pitch?: number;
  colliders: readonly Collider[];
}): Walker {
  const colliders = [...options.colliders];
  let x = options.spawn.x;
  let z = options.spawn.z;
  let facing = options.yaw;
  let pitch = clampPitch(options.pitch ?? 0);
  let vx = 0;
  let vz = 0;
  let y = 0;
  let vy = 0;
  let grounded = true;
  let eyeHeight = PLAYER_EYE;
  const maxFeetY = ROOM.height - PLAYER_EYE - 0.12;
  let platforms = colliders.filter((box) => box.landable && box.top !== undefined);

  /** Does a circle of PLAYER_RADIUS at (px, pz) touch this box? */
  const overlaps = (box: Collider, px: number, pz: number): boolean => {
    // Broad phase first: an oriented box can only be touched inside its own
    // bounding box grown by the radius.
    if (px < box.min.x - PLAYER_RADIUS || px > box.max.x + PLAYER_RADIUS) return false;
    if (pz < box.min.z - PLAYER_RADIUS || pz > box.max.z + PLAYER_RADIUS) return false;
    if (!box.half || !box.centre || !box.yaw) {
      const nx = clamp(px, box.min.x, box.max.x);
      const nz = clamp(pz, box.min.z, box.max.z);
      const dx = px - nx;
      const dz = pz - nz;
      return dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS;
    }
    return resolveCircle(box, px, pz, PLAYER_RADIUS).hit;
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
      if (box.top !== undefined && y >= box.top) continue;
      if (!overlaps(box, x, z)) continue;
      if (box.half && box.centre && box.yaw) {
        // The box's own frame decides where the player stops, then the
        // separation vector comes back to the world.
        const resolved = resolveCircle(box, x, z, PLAYER_RADIUS);
        x = resolved.x;
        z = resolved.z;
      } else if (axis === 'x') {
        x = delta > 0 ? box.min.x - PLAYER_RADIUS : box.max.x + PLAYER_RADIUS;
      } else {
        z = delta > 0 ? box.min.z - PLAYER_RADIUS : box.max.z + PLAYER_RADIUS;
      }
      if (axis === 'x') vx = 0;
      else vz = 0;
    }
  };

  return {
    position: () => ({ x, y, z }),
    /** Stand somewhere else. Used by the evidence runs to frame a shot. */
    setPosition: (nextX: number, nextZ: number) => {
      x = nextX;
      z = nextZ;
      vx = 0;
      vz = 0;
    },
    eye: () => ({ x, y: y + eyeHeight, z }),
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
      const stanceHeight = move.crouch ? 1.02 : PLAYER_EYE;
      eyeHeight += clamp(stanceHeight - eyeHeight, -4.2 * dt, 4.2 * dt);
      if (move.jump && !move.crouch && grounded) vy = 4.8;

      const length = Math.hypot(move.forward, move.strafe);
      const speed = move.crouch ? WALK_SPEED * 0.55 : WALK_SPEED;
      const wantedX = length === 0 ? 0 : (move.strafe / length) * speed;
      const wantedZ = length === 0 ? 0 : (-move.forward / length) * speed;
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

      const nextY = y + vy * dt - 4.9 * dt * dt;
      vy -= 9.8 * dt;
      let supportY = 0;
      if (vy <= 0) {
        for (const box of platforms) {
          const top = box.top ?? 0;
          if (top <= y && overlaps(box, x, z)) supportY = Math.max(supportY, top);
        }
      }
      grounded = vy <= 0 && nextY <= supportY;
      y = clamp(nextY, supportY, maxFeetY);
      if (grounded || y === maxFeetY) vy = 0;
    },

    applyTo: (camera: THREE.PerspectiveCamera, fov?: number) => {
      camera.position.set(x, y + eyeHeight, z);
      camera.rotation.set(pitch, facing, 0, 'YXZ');
      if (fov !== undefined && camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld(true);
    },

    colliders: () => colliders,
    setColliders(next: readonly Collider[]): void {
      colliders.length = 0;
      colliders.push(...next);
      platforms = colliders.filter((box) => box.landable && box.top !== undefined);
    },
  };
}
