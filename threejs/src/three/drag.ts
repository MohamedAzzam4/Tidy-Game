import * as THREE from 'three';
import { ROWS, SLOTS_PER_ROW, slotWorld, type Row } from './layout';

/**
 * T2.3 — the drag rules, as pure functions. The page wires them to pointers;
 * these functions decide what a drag means.
 *
 * Numbers are the approved Godot build's, not tuning:
 *  - the tape is held at the camera distance it was grabbed at
 *    (`interaction.gd:204` `_drag_dist`), with a y floor of 0.30 m. A fixed
 *    plane cannot work for this game: a tape on the floor would never reach a
 *    shelf row, because the plane it was grabbed on never rises. Constant
 *    distance keeps the grab point under the cursor and lets the tape follow
 *    the view up and down;
 *  - a drop snaps to the nearest free slot within 0.12 m, skipping rows more
 *    than 0.30 m away in y (`tape_manager.gd:166-170`);
 *  - a desk drop snaps yaw to 15 degrees (`interaction.gd:286`, PI/12);
 *  - the settle is 0.12 s back-out to the destination, then +0.006 m up over
 *    0.05 s, then back down over 0.07 s (`interaction.gd:342-347`).
 *
 * The return path is a rule, not an animation: `returnPose` gives back the
 * matrix the tape had before the drag, so a cancelled or interrupted glide
 * still lands the tape exactly where it came from.
 */

export const DRAG = {
  /** Nothing may be dragged below this height. */
  minY: 0.3,
  snapMaxDistanceM: 0.12,
  snapMaxRowDeltaY: 0.3,
  /**
   * How far the player can reach to file: the camera-to-target distance a drop
   * is allowed from. Placeholder, and the only place this number lives.
   *
   * The build had no cap because the player walks; ours does not yet, and the
   * camera presets sit 3.0-4.75 m from the shelves, so an arm's-length value
   * would block every filing. Set generously for now. When the player can walk,
   * tighten this to about arm's length (~0.8 m) - one line, nothing else reads
   * it.
   */
  maxReachM: 6.0,
  settle: { moveMs: 120, hopUpM: 0.006, hopUpMs: 50, hopDownMs: 70 },
  deskYawStep: Math.PI / 12,
  /**
   * Gesture thresholds from the input matrix (plan §7): below `tapMs` a press is
   * a click, past `dragMs` it is a drag, past `holdMs` it is a hold. The input
   * matrix that consumes them is T2.4; they live here with the drag's numbers
   * so one file owns the gesture vocabulary.
   */
  gesture: { tapMs: 90, dragMs: 110, holdMs: 140 },
} as const;

export interface GrabState {
  /** Tape origin minus the grabbed point, in world space. */
  offset: THREE.Vector3;
  /** The camera distance the tape is held at: `interaction.gd:204`. */
  distance: number;
  /** The tape's pose when it was grabbed: the return path. */
  base: THREE.Matrix4;
}

/**
 * Start a drag. The offset is what keeps the tape from jumping under the
 * cursor: the grabbed point, not the tape's origin, stays under the ray, and
 * the distance is the one the tape already had from the camera.
 */
export function beginGrab(ray: THREE.Ray, tapeOrigin: THREE.Vector3, base: THREE.Matrix4): GrabState {
  const distance = ray.origin.distanceTo(tapeOrigin);
  const held = ray.origin.clone().addScaledVector(ray.direction, distance);
  return { offset: tapeOrigin.clone().sub(held), distance, base: base.clone() };
}

/**
 * Tape origin for the current ray: the same material point stays under the
 * cursor, at the same camera distance, with the y floor at 0.30 m.
 */
/**
 * The point under the cursor at the hold distance, floored at `DRAG.minY`.
 * A drop tests this point, because the approved build does: `interaction.gd`
 * builds `target = ray[0] + ray[1] * _drag_dist`, floors `target.y`, and hands
 * that same `target` to both the ghost and the release. The held tape's own
 * origin carries the grab offset on top, and at a standing distance that offset
 * is enough to push the origin out of the row while the cursor sits on a slot.
 */
export function dragAim(ray: THREE.Ray, grab: GrabState): THREE.Vector3 {
  const point = ray.origin.clone().addScaledVector(ray.direction, grab.distance);
  point.y = Math.max(point.y, DRAG.minY);
  return point;
}

/**
 * The point under the cursor on the surface being pointed at, which is what a
 * drop tests.
 *
 * The build aims at a fixed distance along the ray (`interaction.gd:204`,
 * `:208-218`) because its player stands at arm's length from the shelf. Our
 * shell's cameras sit metres away, so a fixed distance puts the aim point
 * metres short of the board and no filing lands. Here the ray is crossed with
 * the shelf planes instead, and a row is only a candidate when the crossing
 * lands near one of its slots; the nearest crossing is not the answer, because
 * a ray aimed at an upper shelf crosses every lower row's plane first. The desk
 * top is the fallback surface, and `dragAim` remains the last resort so an aim
 * at nothing behaves exactly as before.
 *
 * The held tape's own depth is untouched: it stays at the distance it was
 * grabbed at, so sweeping across near and far surfaces does not push the tape
 * toward or away from the camera. Only the drop point follows the surface.
 */
export function surfaceAim(
  ray: THREE.Ray,
  grab: GrabState,
  rows: readonly Row[] = ROWS,
  deskTopY = 0.82,
  maxReach = DRAG.maxReachM,
): THREE.Vector3 {
  const fallback = dragAim(ray, grab);
  const dirY = ray.direction.y;
  if (Math.abs(dirY) < 1e-6) return fallback;

  const onPlane = (y: number): THREE.Vector3 | null => {
    const t = (y - ray.origin.y) / dirY;
    if (!(t > 0) || t > maxReach) return null;
    return ray.origin.clone().addScaledVector(ray.direction, t);
  };

  let best: { point: THREE.Vector3; score: number } | null = null;
  for (const row of rows) {
    const point = onPlane(row.y);
    if (point === null) continue;
    let nearest = Infinity;
    for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
      const world = slotWorld(row, slot);
      nearest = Math.min(nearest, Math.hypot(world.x - point.x, world.z - point.z));
    }
    if (nearest > 0.35) continue;
    if (best === null || nearest < best.score) best = { point, score: nearest };
  }
  if (best !== null) return best.point;

  const desk = onPlane(deskTopY);
  if (desk !== null) return desk;
  return fallback;
}

export function dragPosition(ray: THREE.Ray, grab: GrabState): THREE.Vector3 {
  const held = ray.origin.clone().addScaledVector(ray.direction, grab.distance);
  const position = held.add(grab.offset);
  position.y = Math.max(position.y, DRAG.minY);
  return position;
}

export interface SlotTarget {
  row: number;
  slot: number;
  distance: number;
}

/**
 * Nearest free slot to a dropped tape, or null when nothing is close enough.
 * The row's own channel is what a drop tests against; rows further than 0.30 m
 * in y are not candidates at all.
 */
export function nearestSlot(
  point: THREE.Vector3,
  rows: readonly Row[] = ROWS,
  isFree: (row: number, slot: number) => boolean = () => true,
): SlotTarget | null {
  let best: SlotTarget | null = null;
  for (const row of rows) {
    if (Math.abs(point.y - row.y) > DRAG.snapMaxRowDeltaY) continue;
    for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
      if (!isFree(row.index, slot)) continue;
      const world = slotWorld(row, slot);
      const distance = Math.hypot(world.x - point.x, world.y - point.y, world.z - point.z);
      if (distance <= DRAG.snapMaxDistanceM && (best === null || distance < best.distance)) {
        best = { row: row.index, slot, distance };
      }
    }
  }
  return best;
}

/** Desk drop yaw: snapped to the 15-degree grid, never smoothed. */
export function deskYaw(yaw: number): number {
  return Math.round(yaw / DRAG.deskYawStep) * DRAG.deskYawStep;
}

export interface SettleFrame {
  /** 0..1 through the whole settle. */
  progress: number;
  /** 0..1 along the path, back-out eased: it overshoots slightly, then settles. */
  eased: number;
  /** Vertical offset above the destination, in metres. Zero during the move. */
  y: number;
  phase: 'move' | 'hopUp' | 'hopDown' | 'done';
}

/** The magnetic settle, sampled: 0.12 s to the destination, then a 6 mm hop. */
export function settleFrame(elapsedMs: number): SettleFrame {
  const { moveMs, hopUpM, hopUpMs, hopDownMs } = DRAG.settle;
  const total = moveMs + hopUpMs + hopDownMs;
  const t = Math.min(Math.max(elapsedMs, 0), total);
  const progress = t / total;
  if (t < moveMs) {
    const p = t / moveMs;
    // TRANS_BACK / EASE_OUT: overshoot along the path, then settle on it.
    const back = 1.70158;
    const eased = 1 + (back + 1) * Math.pow(p - 1, 3) + back * Math.pow(p - 1, 2);
    return { progress, eased, y: 0, phase: 'move' };
  }
  if (t < moveMs + hopUpMs) {
    const p = (t - moveMs) / hopUpMs;
    return { progress, eased: 1, y: hopUpM * (1 - (1 - p) * (1 - p)), phase: 'hopUp' };
  }
  const p = (t - moveMs - hopUpMs) / hopDownMs;
  return { progress, eased: 1, y: hopUpM * (1 - p * p), phase: p >= 1 ? 'done' : 'hopDown' };
}

/**
 * The return path. A cancelled drag restores the pose the tape had when it was
 * grabbed - the same matrix, not a re-derived one - whether or not the glide
 * animation gets to finish.
 */
export function returnPose(grab: GrabState): THREE.Matrix4 {
  return grab.base.clone();
}

/** The slot a world point sits in exactly, or null. A tape knows its home. */
export function slotOf(
  point: THREE.Vector3,
  rows: readonly Row[] = ROWS,
  epsilon = 1e-6,
): { row: number; slot: number } | null {
  for (const row of rows) {
    for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
      const world = slotWorld(row, slot);
      if (
        Math.abs(world.x - point.x) <= epsilon &&
        Math.abs(world.y - point.y) <= epsilon &&
        Math.abs(world.z - point.z) <= epsilon
      ) {
        return { row: row.index, slot };
      }
    }
  }
  return null;
}

/** True when two matrices are the same pose to float equality. */
export function samePose(a: THREE.Matrix4, b: THREE.Matrix4, epsilon = 0): boolean {
  return a.elements.every((value, index) => Math.abs(value - b.elements[index]) <= epsilon);
}
