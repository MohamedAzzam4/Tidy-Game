import * as THREE from 'three';
import { poseFor } from './cassettes';
import {
  DRAG,
  beginGrab,
  deskYaw,
  dragPosition,
  surfaceAim,
  nearestSlot,
  returnPose,
  settleFrame,
  slotOf,
  type GrabState,
} from './drag';
import { ROOM, ROWS, SLOTS_PER_ROW, SURFACES, TAPE_D, TAPE_H, TAPE_W, slotWorld, type Row } from './layout';

/** What a support surface has to offer for a drop: a top and a footprint. */
export interface SkillSurfaceBox {
  /** The surface's id in `layout.ts`; absent only for a caller that does not care which. */
  readonly id?: string;
  readonly centre: { readonly x: number; readonly y: number; readonly z: number };
  readonly half: { readonly x: number; readonly z: number };
}

/**
 * The height a dropped tape comes to rest at: the highest surface top at
 * `origin` that is at or below the tape's lowest point. Floor is 0, so an empty
 * answer means the floor. Authored table tops and tape boxes provide support;
 * other furniture does not.
 *
 * Exported since T4.3b so the two bought containers can be proven to hold a tape
 * without a browser: the cart's top is a surface only while it is owned.
 */
export function surfaceTopUnder(
  surfaces: readonly SkillSurfaceBox[],
  origin: { readonly x: number; readonly z: number },
  lowestY: number,
): number {
  return surfaceUnder(surfaces, origin, lowestY)?.centre.y ?? 0;
}

/**
 * The same test, answering with the surface itself rather than its height. The
 * drop only needs the height; a tape's own record needs to know *which* surface
 * it came to rest on (T9.4), and asking twice would let the two disagree.
 */
export function surfaceUnder(
  surfaces: readonly SkillSurfaceBox[],
  origin: { readonly x: number; readonly z: number },
  lowestY: number,
): SkillSurfaceBox | null {
  let best: SkillSurfaceBox | null = null;
  for (const surface of surfaces) {
    const { centre, half } = surface;
    if (centre.y > lowestY + 0.002) continue;
    if (Math.abs(origin.x - centre.x) >= half.x) continue;
    if (Math.abs(origin.z - centre.z) >= half.z) continue;
    if (best === null || centre.y > best.centre.y) best = surface;
  }
  return best;
}
import type { Sfx, SoundName } from '../audio/sfx';
import { batchFile, emptyTray, loadTape, unloadTape, type BatchResult, type TrayState } from './tray';

/**
 * T2.2 — picking and hover. The rules live in pure functions; the DOM wiring is
 * a thin shell around them so the rules are testable without a browser.
 *
 * FR-14: the ray goes against per-tape box proxies, resolved topmost-only. A
 * tape that has another tape resting on it cannot be picked: the click lands on
 * the stack, not on a tape you would have to lift the pile to reach. Picking
 * through a nearer tape is refused too - if the nearest tape is loaded, the
 * answer is "nothing", never the tape behind it.
 *
 * Hover is display-only: +0.015 m lift and 1.05x scale over 0.08 s
 * (`interaction.gd:171-186`). It writes the instance matrix and never touches
 * model state, so hovering cannot file, move or unload anything.
 *
 * T2.3 adds the drag lifecycle on the same pool: `beginDrag`, `updateDrag`,
 * `endDrag`, `cancelDrag`. The rules are `drag.ts`; this file owns the pointer,
 * the instance matrix and the settle clock. Two properties are structural, not
 * cosmetic:
 *  - grab-point fidelity: the drag plane is the grabbed support's plane, and
 *    the offset from the ray hit to the tape origin is fixed, so the same
 *    material point stays under the cursor for the whole drag;
 *  - the return path is a rule: a drop with no valid target restores the exact
 *    matrix the tape had when it was grabbed, immediately, and the glide is
 *    only the picture of that. An interrupted glide changes nothing.
 */

export interface TapeProxy {
  id: number;
  box: THREE.Box3;
  /** A tape is loaded when another tape rests on it. Loaded tapes are not pickable. */
  loaded: boolean;
}

export interface Pick {
  id: number;
  distance: number;
  point: THREE.Vector3;
}

/** Hover lift and scale, from the approved build. */
export const HOVER = {
  liftM: 0.015,
  scale: 1.05,
  durationMs: 80,
} as const;

/** World-space box proxies for every live instance of a pool. */
export function proxiesFromInstances(
  mesh: THREE.InstancedMesh,
  isLoaded: (id: number) => boolean,
): TapeProxy[] {
  const geometry = mesh.geometry;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const local = geometry.boundingBox;
  if (!local) return [];
  const matrix = new THREE.Matrix4();
  const world = new THREE.Matrix4();
  const corner = new THREE.Vector3();
  const proxies: TapeProxy[] = [];
  for (let index = 0; index < mesh.count; index += 1) {
    mesh.getMatrixAt(index, matrix);
    // A parked instance (zero scale) is not on screen and cannot be picked.
    // Read the matrix elements: a zero-scale matrix has no inverse, and
    // `decompose()` is not the place to learn what a degenerate matrix says.
    const linear = matrix.elements.slice(0, 11).reduce((sum, value) => sum + Math.abs(value), 0);
    if (linear < 1e-12) continue;

    world.multiplyMatrices(mesh.matrixWorld, matrix);
    const box = new THREE.Box3();
    for (let i = 0; i < 8; i += 1) {
      corner
        .set(
          i & 1 ? local.max.x : local.min.x,
          i & 2 ? local.max.y : local.min.y,
          i & 4 ? local.max.z : local.min.z,
        )
        .applyMatrix4(world);
      box.expandByPoint(corner);
    }
    proxies.push({ id: index, box, loaded: isLoaded(index) });
  }
  return proxies;
}

/**
 * Topmost-only pick: the nearest tape the ray actually enters, unless that tape
 * is loaded, in which case the click is on the stack and picks nothing.
 */
export function pickTopmost(ray: THREE.Ray, proxies: readonly TapeProxy[]): Pick | null {
  let best: Pick | null = null;
  for (const proxy of proxies) {
    const point = ray.intersectBox(proxy.box, new THREE.Vector3());
    if (!point) continue;
    const distance = point.distanceTo(ray.origin);
    if (best === null || distance < best.distance) best = { id: proxy.id, distance, point };
  }
  if (best === null) return null;
  const winner = proxies.find((proxy) => proxy.id === best!.id);
  if (!winner || winner.loaded) return null;
  return best;
}

/** Nudge offset for a 0..1 progress along the 0.08 s hover transition. */
export function nudgeOffset(progress: number): { lift: number; scale: number } {
  const t = Math.min(1, Math.max(0, progress));
  return { lift: HOVER.liftM * t, scale: 1 + (HOVER.scale - 1) * t };
}

/** Eased progress: ease-out over the approved duration. */
export function hoverProgress(elapsedMs: number): number {
  const t = Math.min(1, Math.max(0, elapsedMs / HOVER.durationMs));
  return 1 - (1 - t) * (1 - t);
}

export interface InteractionOptions {
  camera: THREE.PerspectiveCamera;
  dom: HTMLElement;
  /** The instanced shell pool: hover writes this instance's matrix. */
  tapes: THREE.InstancedMesh;
  /** Loaded = another tape rests on it. */
  isLoaded: (id: number) => boolean;
  /** Reduced motion: keep the hover selection, drop the movement. */
  reducedMotion?: boolean;
  onHover?: (id: number | null) => void;
  onPick?: (id: number | null) => void;
  /** T2.3: sounds on a drop. Omitted in unit tests and in reduced-motion runs. */
  sfx?: Sfx;
  /** The rows a drop may seat into. Defaults to the layout's rows. */
  rows?: readonly Row[];
  /** The desk, as a drop surface: yaw snaps to 15 degrees, rest height stacks. */
  desk?: { centre: { x: number; y: number; z: number }; half: { x: number; z: number } };
  /**
   * A slot accepts the tape when it is free. The tape's own slot is always
   * free to it: picking a tape up and putting it back is not a conflict.
   */
  isSlotFree?: (row: number, slot: number, from: { row: number; slot: number } | null) => boolean;
  onDrop?: (drop: DropResult) => void;
  writePose?: (id: number, matrix: THREE.Matrix4) => void;
  onLooseRest?: (id: number, matrix: THREE.Matrix4, supportId: number | null) => void;
  releaseLoose?: (id: number, matrix: THREE.Matrix4, direction?: THREE.Vector3) => boolean;
  restoreLoose?: (id: number, matrix: THREE.Matrix4) => void;
  isMoving?: (id: number) => boolean;
  onSeat?: (id: number, row: number) => void;
  centerAim?: () => boolean;
  shelfSlot?: (id: number) => { row: number; slot: number } | null;
  /**
   * Spine-pull: picking a shelved tape takes it out of its row. The model hears
   * it here, at the grab, so a tape that is in the air is already loose and the
   * row it came from can be refilled while it is held.
   */
  onUnfile?: (id: number, row: number, slot: number) => void;
  /**
   * May this tape file at all? The tray batch asks it (`trayCanFile` falls
   * back to this), and the drag no longer does: T3.1a deleted the defect rule,
   * so a free slot is the whole of the drop's condition. The shell's answer is
   * "the tape is loose".
   */
  canFile?: (id: number) => boolean;
  /** The drop reached a slot: file it. Returning false turns the drop into a return. */
  onFile?: (id: number, row: number, slot: number) => boolean | void;
  /**
   * Seat a tape back into the slot it came from on a cancel, bypassing the
   * filing rule. A tape that was already in a slot may go back into it even if
   * it could not be filed there today (the page's `canFile` veto is not
   * occupancy).
   */
  onRestore?: (id: number, row: number, slot: number) => boolean;
  /**
   * A drag became live, so the input layer can enter `drag` mode. `from` says
   * whether he picked the tape up in the room or dragged it out of the tray,
   * which is what the act log's hand-filed and one-trip counters turn on
   * (`game/achievements.ts`, R7).
   */
  onDragStart?: (id: number, from: 'world' | 'tray') => void;
  /** The drag is over as an input gesture: dropped, cancelled, or settled. */
  onDragEnd?: () => void;
  /** T2.5: the tray changed, so the HUD can paint it. */
  onTrayChange?: (tray: TrayState) => void;
  /**
   * T4.3b: support surfaces that exist only while the skill that adds them is
   * owned. Read on every drop rather than captured once, because a purchase
   * happens mid-session and a tape dropped on the cart has to land on it.
   */
  extraSurfaces?: () => readonly SkillSurfaceBox[];
  /** A tape entered the tray: the page unfiles it in the model. */
  onTrayEnter?: (id: number) => void;
  /** A tray hint: "tray full" today. */
  onTrayHint?: (text: string) => void;
  /** May this tape file here? The defect rule lives in the model, not here. */
  trayCanFile?: (id: number) => boolean;
  /**
   * The camera-to-target distance a drop may reach, chosen by the caller from
   * the camera mode (`reachFor`). A page with a player passes the player's arm;
   * a measurement harness that has no body may leave it, and gets the preset
   * allowance.
   */
  reachM?: () => number;
  /** May this tape enter the tray at all? An id that is not a tape may not. */
  trayCanEnter?: (id: number) => boolean;
}

type SlotDrop = DropResult & { kind: 'slot'; row: number; slot: number; tape: number };
const PLAYER_HOLD_DISTANCE = 0.75;
const PICKUP_DURATION_MS = 145;
const WALL_CLEARANCE = Math.hypot(TAPE_D, TAPE_H, TAPE_W) / 2 + 0.005;

export interface DropResult {
  /**
   * `blocked-defect` used to sit here as a fourth kind: the drop found a free
   * slot and the tape was not allowed to enter it (`interaction.gd:271-277`).
   * T3.1a deleted it with the rule it carried - a damaged tape files like any
   * other (the user, 06:15) - and the drop consults no veto at all now: a free
   * slot seats the tape. `return` is the release that found nothing, which by
   * the player's rule keeps the tape in the hand.
   */
  kind: 'slot' | 'desk' | 'return' | 'floor' | 'surface';
  row?: number;
  slot?: number;
  /** Where the drop was evaluated, in world space. */
  point: [number, number, number];
}

/**
 * What a drag is doing right now. This is the state a test polls: the harness
 * lesson from T2.2 is that nothing in a headless run may be measured by
 * sleeping, because frames there are sparse.
 */
export interface DragState {
  phase: 'idle' | 'dragging' | 'settling' | 'returning';
  tape: number | null;
  /** Milliseconds since the current settle or return started. */
  elapsedMs: number;
  /** 0..1 through the whole settle (0.12 + 0.05 + 0.07 s). */
  progress: number;
  /** Vertical offset above the destination, in metres. */
  yOffset: number;
  position: [number, number, number] | null;
  /** The point on the drag plane the ray hit: the point under the cursor. */
  grabPoint: [number, number, number] | null;
  /**
   * The point under the cursor at the hold distance, floored at `DRAG.minY`.
   * This is what a drop tests, because it is what the approved build tests:
   * `interaction.gd:208-218` builds `target` as the ray point and passes that
   * same `target` to `_update_ghost` and `_release`. Testing the tape's own
   * origin instead adds the grab offset to the aim and, at a standing distance,
   * pushes it out of the shelf's channel even when the cursor is on the slot.
   */
  aim: [number, number, number] | null;
  /** The camera distance the tape is held at, from the approved build. */
  distance: number | null;
  drop: DropResult | null;
  /** Every sound the drag asked for, in order. */
  sounds: SoundName[];
  /**
   * The authoritative pose. For a return this is the exact matrix the tape had
   * when it was grabbed, from the moment the drop is decided.
   */
  pose: number[] | null;
  /** How many settles were cut short. */
  interruptions: number;
  /** Where the held tape came from: a row (spine-pull) or loose on a surface. */
  grabbed: 'shelf' | 'loose' | null;
  /** The tray slot a held tape was dragged out of, when it came from the tray. */
  fromTray: number | null;
}

export interface Interaction {
  /** Hover state, by tape id. Display only. */
  hovered(): number | null;
  /** Drive the nudge from the render loop. */
  update(nowMs: number): void;
  /** Diagnostic: what the nudge last did. Not part of the game's API. */
  stats(): { hovered: number | null; writes: number; lastLift: number; lastScale: number; reducedMotion: boolean };
  /** Pointer position in NDC, for tests and for a locked cursor. */
  setPointer(x: number, y: number): void;
  /** Raycast now, without a DOM event. */
  pickAt(x: number, y: number): number | null;
  /** T2.3: start a drag on whatever the pointer is over. False when nothing is. */
  beginDrag(x: number, y: number): boolean;
  /** Move the held tape. No-op unless a drag is live. */
  updateDrag(x: number, y: number): void;
  /** Follow the player camera, including when the view moves without pointer events. */
  updateCenteredAim(nowMs: number): void;
  /** Drop it: seat, rest on the desk, or return it. */
  endDrag(): DropResult | null;
  /** Release a held tape along the crosshair ray. */
  throwHeldTape(): DropResult | null;
  /** Esc or a lost pointer: restore the pose now, whatever the glide was doing. */
  cancelDrag(): void;
  cancelHeldTape(): void;
  dragState(): DragState;
  slotPreview(): SlotDrop | null;
  refreshTapePosition(id: number): void;
  /** T2.5: load one tape into the first free slot. */
  trayLoad(id: number): 'loaded' | 'full' | 'already' | 'refused';
  /** T2.5: header drop — files what fits, in tray order. */
  trayBatch(target: {
    free: number;
    canFile?: (id: number) => boolean;
    place?: (tapeId: number, order: number) => void;
  }): BatchResult;
  /** T2.5: start a drag on a tape sitting in the tray. */
  trayDragOut(slot: number, x: number, y: number): boolean;
  trayState(): TrayState;
  dispose(): void;
}

export function installInteraction(options: InteractionOptions): Interaction {
  const { camera, dom, tapes, isLoaded } = options;
  const reducedMotion =
    options.reducedMotion ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false);

  let pointer = new THREE.Vector2(0, 0);
  let hoveredId: number | null = null;
  let hoverStart = 0;
  let writes = 0;
  let lastLift = 0;
  let lastScale = 1;
  /** The pose the model gave the hovered instance, kept so the nudge can be undone. */
  const hoverBase = new THREE.Matrix4();
  const written = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  let proxies: TapeProxy[] = [];
  let proxiesAt = -1;
  const lastAimView = new THREE.Matrix4();
  const lastAimProjection = new THREE.Matrix4();
  let lastAimHoverAt = -Infinity;

  const refresh = (): void => {
    // The display-only lift must not change which tape the next ray can pick.
    restore();
    tapes.updateWorldMatrix(true, false);
    proxies = proxiesFromInstances(tapes, isLoaded);
    proxiesAt = performance.now();
  };

  // ------------------------------------------------------------------ T2.3
  const rows = options.rows ?? ROWS;
  const desk = options.desk ?? null;
  /** The surface a desk drop lands on: the desk top the page gave us. */
  const deskTopY = (): number => desk?.centre.y ?? 0.82;
  const isSlotFree =
    options.isSlotFree ?? ((_row: number, _slot: number, _from: { row: number; slot: number } | null) => true);

  let grab: GrabState | null = null;
  let from: { row: number; slot: number } | null = null;
  let settleStart = new THREE.Vector3();
  let settleDest = new THREE.Matrix4();
  let settleT0 = 0;
  let fall: { supportId: number | null } | null = null;
  let slotPreview: SlotDrop | null = null;
  let slotRotation: THREE.Quaternion | null = null;
  let pickup: { origin: THREE.Vector3; startedAt: number } | null = null;
  let flattenHeldTape = false;
  const sounds: SoundName[] = [];
  let interruptions = 0;
  const drag: DragState = {
    phase: 'idle',
    tape: null,
    elapsedMs: 0,
    progress: 0,
    yOffset: 0,
    position: null,
    grabPoint: null,
    aim: null,
    distance: null,
    drop: null,
    sounds,
    pose: null,
    interruptions: 0,
    grabbed: null,
    fromTray: null,
  };

  const reachM = options.reachM ?? (() => DRAG.maxReachM);

  // ------------------------------------------------------------- T2.5 tray
  let trayState = emptyTray();
  // The tray batch is the one caller left that can veto a tape, so `canFile`
  // still means something: a page that sets only that one option is honoured.
  const trayCanFile = options.trayCanFile ?? options.canFile ?? (() => true);

  const park = (id: number): void => {
    writeMatrix(id, new THREE.Matrix4().compose(new THREE.Vector3(0, -10, 0), new THREE.Quaternion(), new THREE.Vector3(0, 0, 0)));
  };

  const announceTray = (): void => options.onTrayChange?.(trayState);

  const play = (name: SoundName): void => {
    sounds.push(name);
    options.sfx?.play(name);
  };

  const writeMatrix = (id: number, matrix: THREE.Matrix4): void => {
    if (options.writePose) {
      options.writePose(id, matrix);
      return;
    }
    tapes.setMatrixAt(id, matrix);
    tapes.instanceMatrix.needsUpdate = true;
  };

  const setPosition = (id: number, base: THREE.Matrix4, position: THREE.Vector3): void => {
    const matrix = base.clone();
    matrix.setPosition(position);
    writeMatrix(id, matrix);
  };

  const ndc = (x: number, y: number): THREE.Vector2 => new THREE.Vector2(x, y);

  const aim = (x: number, y: number): THREE.Ray => {
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(ndc(x, y), camera);
    return raycaster.ray.clone();
  };

  /**
   * Rest height for a desk drop: the approved build stacks a tape on top of any
   * tape whose footprint it overlaps (`interaction.gd:250-260`), so a drop onto
   * the pile rests on it instead of sinking through.
   */
  const deskRest = (point: THREE.Vector3, skip: number): number => {
    let top = (desk ? desk.centre.y : 0.82) + TAPE_H / 2 + 0.001;
    const matrix = new THREE.Matrix4();
    const other = new THREE.Vector3();
    for (let id = 0; id < tapes.count; id += 1) {
      if (id === skip) continue;
      tapes.getMatrixAt(id, matrix);
      const scale = matrix.elements[0] ** 2 + matrix.elements[1] ** 2 + matrix.elements[2] ** 2;
      if (scale < 1e-12) continue;
      other.setFromMatrixPosition(matrix);
      if (Math.abs(other.x - point.x) < TAPE_W * 0.6 && Math.abs(other.z - point.z) < TAPE_D * 0.6) {
        top = Math.max(top, other.y + TAPE_H / 2);
      }
    }
    return top;
  };

  const overDesk = (point: THREE.Vector3): boolean => {
    if (!desk) return false;
    // `interaction.gd:244`: inside the desk footprint and below 1.6 m.
    return (
      Math.abs(point.x - desk.centre.x) < desk.half.x &&
      Math.abs(point.z - desk.centre.z) < desk.half.z &&
      point.y < 1.6
    );
  };

  /**
   * The drop rule, from the approved build. `tape_manager.gd:166-179` is the
   * whole of it: rows further than 0.30 m away are not candidates, occupied
   * slots are skipped, and the nearest free slot within 0.12 m wins. There is
   * no row-channel box anywhere in the build's drop path - the channel is our
   * picking volume, and gating a drop on it rejected drops the build seats.
   *
   * A free slot is enough to seat a tape. The build refused at release for one
   * reason, a defect (`interaction.gd:271-277`), and T3.1a removed that rule
   * with the user's 06:15 answer, so nothing else stands between a drop and a
   * seat. The slot search is the whole of the drop rule again.
   */
  const dropTarget = (point: THREE.Vector3): DropResult => {
    const at: [number, number, number] = [point.x, point.y, point.z];
    const hit = nearestSlot(point, rows, (row, slot) => isSlotFree(row, slot, from));
    if (hit) return { kind: 'slot', row: hit.row, slot: hit.slot, point: at };
    if (overDesk(point)) return { kind: 'desk', point: at };
    return { kind: 'return', point: at };
  };

  const findSlotPreview = (ray: THREE.Ray, held: THREE.Vector3, tape: number): SlotDrop | null => {
    if (Math.abs(ray.direction.x) < 0.001) return null;
    let best: SlotDrop | null = null;
    let bestScore = Infinity;

    for (const row of rows) {
      const t = (row.x - ray.origin.x) / ray.direction.x;
      if (t <= 0) continue;
      const y = ray.origin.y + t * ray.direction.y;
      const z = ray.origin.z + t * ray.direction.z;
      const rowError = (y - row.y) / 0.085;
      if (Math.abs(rowError) > 1) continue;

      // Check horizontal reach so a player can still aim at the lowest shelf.
      const playerNear = Math.hypot(row.x - ray.origin.x, z - ray.origin.z) <= reachM();
      for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
        const world = slotWorld(row, slot);
        const slotError = (z - world.z) / 0.045;
        const score = rowError ** 2 + slotError ** 2;
        if (score > 1 || score >= bestScore || !isSlotFree(row.index, slot, null)) continue;
        if (!playerNear && Math.hypot(held.x - world.x, held.y - world.y, held.z - world.z) > 0.16) continue;
        best = { kind: 'slot', row: row.index, slot, tape, point: [world.x, world.y, world.z] };
        bestScore = score;
      }
    }
    return best;
  };

  const startPlayerPickup = (held: GrabState, origin: THREE.Vector3): void => {
    held.distance = PLAYER_HOLD_DISTANCE;
    held.offset.set(0, 0, 0);
    pickup = { origin: origin.clone(), startedAt: performance.now() };
  };

  const beginDrag = (x: number, y: number): boolean => {
    if (drag.phase !== 'idle') cancelDrag();
    const id = pickAt(x, y);
    if (id === null) return false;
    setHover(null);
    const base = new THREE.Matrix4();
    tapes.getMatrixAt(id, base);
    const origin = new THREE.Vector3().setFromMatrixPosition(base);
    const ray = aim(x, y);
    grab = beginGrab(ray, origin, base);
    from = options.shelfSlot ? options.shelfSlot(id) : slotOf(origin, rows);
    flattenHeldTape = from !== null && options.centerAim !== undefined;
    if (centerAim()) startPlayerPickup(grab, origin);
    drag.grabbed = from === null ? 'loose' : 'shelf';
    // Established here, every time: a drag that did not start in the tray has no
    // tray slot. Inheriting the previous drag's slot put a shelf tape into the
    // tray on a cancel (found by the verifier, 2026-12-05).
    drag.fromTray = null;
    if (from !== null) options.onUnfile?.(id, from.row, from.slot);
    drag.phase = 'dragging';
    drag.tape = id;
    drag.elapsedMs = 0;
    drag.progress = 0;
    drag.yOffset = 0;
    drag.position = [origin.x, origin.y, origin.z];
    drag.grabPoint = [origin.x - grab.offset.x, origin.y - grab.offset.y, origin.z - grab.offset.z];
    const trayAim = surfaceAim(ray, grab, rows, deskTopY(), reachM());
    drag.aim = [trayAim.x, trayAim.y, trayAim.z];
    drag.distance = grab.distance;
    drag.drop = null;
    drag.pose = base.elements.slice();
    options.onDragStart?.(id, 'tray');
    return true;
  };

  const updateDrag = (x: number, y: number): void => {
    if (drag.phase !== 'dragging' || !grab || drag.tape === null) return;
    const centered = centerAim();
    const ray = aim(x, y);
    const position = dragPosition(ray, grab);
    let progress = 1;
    if (pickup) {
      progress = 1 - (1 - Math.min(1, (performance.now() - pickup.startedAt) / PICKUP_DURATION_MS)) ** 2;
      position.lerp(pickup.origin, 1 - progress);
      if (progress === 1) pickup = null;
    }
    if (centered) {
      // Looking into a wall must leave the held tape on the playable side.
      position.x = THREE.MathUtils.clamp(position.x, -ROOM.halfX + WALL_CLEARANCE, ROOM.halfX - WALL_CLEARANCE);
      position.y = THREE.MathUtils.clamp(position.y, WALL_CLEARANCE, ROOM.height - WALL_CLEARANCE);
      position.z = THREE.MathUtils.clamp(position.z, -ROOM.halfZ + WALL_CLEARANCE, ROOM.halfZ - WALL_CLEARANCE);
      slotPreview = findSlotPreview(ray, position, drag.tape);
    } else {
      slotPreview = null;
    }
    let pose = grab.base;
    if (flattenHeldTape) {
      pose = poseFor('loose', position);
      if (progress < 1) {
        const rotation = new THREE.Quaternion().setFromRotationMatrix(grab.base);
        rotation.slerp(new THREE.Quaternion().setFromRotationMatrix(pose), progress);
        pose.makeRotationFromQuaternion(rotation);
      }
    }
    setPosition(drag.tape, pose, position);
    drag.position = [position.x, position.y, position.z];
    drag.grabPoint = [position.x - grab.offset.x, position.y - grab.offset.y, position.z - grab.offset.z];
    if (centered) {
      drag.aim = slotPreview?.point ?? drag.grabPoint;
    } else {
      const aimPoint = surfaceAim(ray, grab, rows, deskTopY(), reachM());
      drag.aim = [aimPoint.x, aimPoint.y, aimPoint.z];
    }
  };

  const startFall = (id: number, direction?: THREE.Vector3): DropResult => {
    const pose = new THREE.Matrix4();
    tapes.getMatrixAt(id, pose);
    const origin = new THREE.Vector3().setFromMatrixPosition(pose);
    if (options.releaseLoose?.(id, pose, direction)) {
      const drop: DropResult = { kind: 'floor', point: [origin.x, 0, origin.z] };
      drag.drop = drop;
      drag.phase = 'idle';
      drag.tape = null;
      grab = null;
      from = null;
      pickup = null;
      slotPreview = null;
      proxiesAt = -1;
      options.onDrop?.(drop);
      options.onDragEnd?.();
      return drop;
    }

    const geometry = tapes.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!.clone().applyMatrix4(pose);

    let top = surfaceTopUnder([...SURFACES, ...(options.extraSurfaces?.() ?? [])], origin, bounds.min.y);
    let supportId: number | null = null;
    refresh();
    for (const proxy of proxies) {
      const box = proxy.box;
      if (proxy.id !== id && box.max.y > top && box.max.y <= bounds.min.y + 0.002 &&
          bounds.min.x < box.max.x && bounds.max.x > box.min.x &&
          bounds.min.z < box.max.z && bounds.max.z > box.min.z) {
        top = box.max.y;
        supportId = proxy.id;
      }
    }

    settleStart = origin;
    settleDest = pose.setPosition(origin.x, origin.y + top - bounds.min.y, origin.z);
    settleT0 = performance.now();
    fall = { supportId };
    pickup = null;
    slotPreview = null;
    const drop: DropResult = {
      kind: top === 0 ? 'floor' : 'surface',
      point: [origin.x, top, origin.z],
    };
    drag.drop = drop;
    drag.phase = 'settling';
    drag.elapsedMs = 0;
    drag.progress = 0;
    options.onDrop?.(drop);
    options.onDragEnd?.();
    return drop;
  };

  const endDrag = (vertical = false): DropResult | null => {
    if (drag.phase !== 'dragging' || !grab || drag.tape === null) return null;
    const tape = drag.tape;
    const position = new THREE.Vector3(...(drag.position ?? [0, 0, 0]));
    const aimPoint = new THREE.Vector3(...(drag.aim ?? drag.position ?? [0, 0, 0]));
    if (vertical && !slotPreview) return startFall(tape);
    if (vertical && slotPreview && !isSlotFree(slotPreview.row, slotPreview.slot, null)) return null;
    const drop = vertical && slotPreview ? slotPreview : dropTarget(aimPoint);
    drag.drop = drop;
    options.onDrop?.(drop);

    if (drop.kind === 'return') {
      // The player's rule (2026-12-05): a click that lands on nothing does not
      // drop the tape. It stays in his hand, still held, and the drag is not
      // over - he asked for this because it is clearer than the tape flying
      // back. Deliberate departure from `interaction.gd:262-300`, where an
      // invalid release returns the tape to its pose.
      //
      // So `return` is no longer an outcome of a release at all: the tape goes
      // back only on a cancel (pointer left the canvas, input cancelled), which
      // is where the pose restore and the tray restore now live.
      // The drag is not over, so the input layer stays in drag mode and Escape
      // still reaches a cancel. Announcing `onDragEnd` here is what killed
      // Escape after one invalid click (found by the verifier, 2026-12-05).
      play('invalid');
      return drop;
    }

    options.onDragEnd?.();
    pickup = null;
    slotPreview = null;

    if (drop.kind === 'slot') {
      const heldPose = new THREE.Matrix4();
      if (vertical) tapes.getMatrixAt(tape, heldPose);
      const accepted = options.onFile?.(tape, drop.row!, drop.slot!);
      if (accepted === false) {
        // The model refused what the drag believed: the tape goes back.
        drag.drop = { kind: 'return', point: drop.point };
        options.onDrop?.(drag.drop);
        drag.phase = 'returning';
        drag.pose = returnPose(grab).elements.slice();
        settleStart = position.clone();
        settleDest = returnPose(grab);
        settleT0 = performance.now();
        play('invalid');
        return drag.drop;
      }
      const world = slotWorld(rows.find((row) => row.index === drop.row)!, drop.slot!);
      if (vertical) {
        slotRotation = new THREE.Quaternion().setFromRotationMatrix(heldPose);
        settleDest = new THREE.Matrix4().makeTranslation(world.x, world.y, world.z);
        setPosition(tape, heldPose, position);
      } else {
        settleDest = new THREE.Matrix4().compose(
          new THREE.Vector3(world.x, world.y, world.z),
          new THREE.Quaternion().setFromRotationMatrix(grab.base),
          new THREE.Vector3(1, 1, 1),
        );
      }
    } else {
      const yaw = deskYaw(new THREE.Euler().setFromRotationMatrix(grab.base, 'YXZ').y);
      settleDest = new THREE.Matrix4().compose(
        new THREE.Vector3(position.x, deskRest(position, tape), position.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
        new THREE.Vector3(1, 1, 1),
      );
    }
    drag.phase = 'settling';
    settleStart = position.clone();
    settleT0 = performance.now();
    drag.elapsedMs = 0;
    drag.progress = 0;
    return drop;
  };

  const cancelDrag = (): void => {
    fall = null;
    slotPreview = null;
    slotRotation = null;
    pickup = null;
    const wasSettling = drag.phase === 'settling' || drag.phase === 'returning';
    if (drag.tape !== null && grab) {
      writeMatrix(drag.tape, grab.base);
      drag.pose = grab.base.elements.slice();
    }
    if (wasSettling) {
      interruptions += 1;
      drag.interruptions = interruptions;
    }
    if (drag.tape !== null) {
      // A tape taken out of the tray goes back into the slot it came from, on
      // cancel exactly as on a return: the tray is the pose it came from.
      if (drag.fromTray !== null) {
        const slots = trayState.slots.slice();
        slots[drag.fromTray] = drag.tape;
        trayState = { slots };
        park(drag.tape);
        announceTray();
      }
      // Cancel is a return, and a return is a restore, not a filing: the tape
      // goes back into the slot it came from even when the filing rule would
      // refuse it (a defective tape, OQ-3). Using `onFile` here left a refused
      // re-file silent - the model loose, the slot free, the matrix on the slot
      // centre - and a second tape could then be filed into it (verifier,
      // 2026-12-05). `onRestore` seats it without the filing rule, and its
      // return value says whether the model agreed.
      if (drag.fromTray === null && from !== null) {
        const restore = options.onRestore ?? options.onFile;
        restore?.(drag.tape, from.row, from.slot);
      } else if (drag.fromTray === null && grab && drag.phase === 'dragging') {
        options.restoreLoose?.(drag.tape, grab.base);
      }
      options.onDragEnd?.();
    }
    grab = null;
    from = null;
    drag.phase = 'idle';
    drag.tape = null;
    drag.elapsedMs = 0;
    drag.progress = 0;
    drag.yOffset = 0;
    drag.drop = null;
  };

  const trayLoad = (id: number): 'loaded' | 'full' | 'already' | 'refused' => {
    const result = loadTape(trayState, id, options.trayCanEnter ?? (() => true));
    if (result.outcome === 'refused') {
      play('invalid');
    } else if (result.outcome === 'loaded') {
      if (hoveredId === id) setHover(null);
      trayState = result.tray;
      park(id);
      proxiesAt = -1;
      announceTray();
      // A tape lifted off a shelf into the tray leaves its slot in the model as
      // well as on screen, or the slot reads free to a second filing.
      options.onTrayEnter?.(id);
    } else if (result.outcome === 'full') {
      // The tape stays where the player double-clicked it, with the hint and
      // the soft invalid sound - a refusal, not a queue.
      play('invalid');
      options.onTrayHint?.('tray full');
    }
    return result.outcome;
  };

  const trayBatch = (target: {
    free: number;
    canFile?: (id: number) => boolean;
    /** Seat a filed tape: the page owns where the row's free slots are. */
    place?: (tapeId: number, order: number) => void;
  }): BatchResult => {
    const result = batchFile(trayState, { free: target.free, canFile: target.canFile ?? trayCanFile });
    result.filed.forEach((tapeId, order) => target.place?.(tapeId, order));
    trayState = result.tray;
    // One tuck per tape that seated, in the order they seated.
    for (let i = 0; i < result.filed.length; i += 1) play('tuck');
    announceTray();
    return result;
  };

  /**
   * Drag a tape out of a tray slot. The tape leaves the tray at once (so the
   * slot is free while it is in the air) and a return puts it back in the slot
   * it came from, which is the tray's version of "the exact pose it came from".
   */
  const trayDragOut = (slot: number, x: number, y: number): boolean => {
    if (drag.phase !== 'idle') cancelDrag();
    const removed = unloadTape(trayState, { slot });
    if (removed.tapeId === null) return false;
    trayState = removed.tray;
    announceTray();
    const id = removed.tapeId;
    const ray = aim(x, y);
    const at = ray.at(0.5, new THREE.Vector3());
    const base = centerAim() ? poseFor('loose', at) : new THREE.Matrix4().setPosition(at);
    writeMatrix(id, base);
    const origin = new THREE.Vector3().setFromMatrixPosition(base);
    grab = beginGrab(ray, origin, base);
    flattenHeldTape = false;
    if (centerAim()) startPlayerPickup(grab, origin);
    from = null;
    drag.phase = 'dragging';
    drag.tape = id;
    drag.grabbed = 'loose';
    drag.fromTray = slot;
    drag.elapsedMs = 0;
    drag.progress = 0;
    drag.yOffset = 0;
    drag.position = [origin.x, origin.y, origin.z];
    drag.grabPoint = [origin.x - grab.offset.x, origin.y - grab.offset.y, origin.z - grab.offset.z];
    drag.distance = grab.distance;
    drag.drop = null;
    drag.pose = base.elements.slice();
    options.onDragStart?.(id, 'world');
    return true;
  };

  /** One frame of a settle or a return. Driven by `update`, never by a timer. */
  const advance = (nowMs: number): void => {
    if (!grab || drag.tape === null) return;
    const elapsed = nowMs - settleT0;
    const destination = new THREE.Vector3().setFromMatrixPosition(settleDest);
    const distance = settleStart.y - destination.y;
    const fallProgress = distance > 0 ? Math.min(1, 4.905 * (elapsed / 1000) ** 2 / distance) : 1;
    const seatProgress = Math.min(1, elapsed / 170);
    const frame = fall
      ? { progress: fallProgress, eased: fallProgress, phase: fallProgress < 1 ? 'moving' : 'done', y: 0 }
      : slotRotation
        ? { progress: seatProgress, eased: 1 - (1 - seatProgress) ** 3, phase: seatProgress < 1 ? 'moving' : 'done', y: 0 }
        : settleFrame(elapsed);
    drag.elapsedMs = elapsed;
    drag.progress = frame.progress;
    drag.yOffset = frame.y;
    const position = settleStart.clone().lerp(destination, frame.eased);
    if (slotRotation) position.y += frame.y;
    else if (!fall) position.y = destination.y + frame.y;
    drag.position = [position.x, position.y, position.z];
    if (frame.phase === 'done') {
      writeMatrix(drag.tape, settleDest);
      drag.pose = settleDest.elements.slice();
      if (fall) {
        options.onLooseRest?.(drag.tape, settleDest, fall.supportId);
        fall = null;
      } else if (drag.drop?.kind === 'desk') {
        options.onLooseRest?.(drag.tape, settleDest, null);
      }
      slotRotation = null;
      proxiesAt = -1;
      if (drag.phase === 'settling') {
        if (drag.drop?.kind === 'slot' && drag.drop.row !== undefined && options.onSeat) {
          options.onSeat(drag.tape, drag.drop.row);
        } else {
          play('tuck');
        }
      }
      drag.phase = 'idle';
      drag.tape = null;
      grab = null;
      from = null;
      return;
    }
    if (slotRotation) {
      const rotation = slotRotation.clone().slerp(new THREE.Quaternion(), Math.min(1, frame.eased));
      writeMatrix(drag.tape, new THREE.Matrix4().compose(position, rotation, new THREE.Vector3(1, 1, 1)));
    } else {
      setPosition(drag.tape, settleDest, position);
    }
  };

  const pickAt = (x: number, y: number): number | null => {
    if (proxiesAt < 0) refresh();
    pointer = new THREE.Vector2(x, y);
    // A camera that was just moved has no world matrix until something renders;
    // a pick must not use the previous frame's view.
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(pointer, camera);
    const pick = pickTopmost(raycaster.ray, proxies);
    return pick ? pick.id : null;
  };

  const restore = (): void => {
    if (hoveredId === null) return;
    writeMatrix(hoveredId, hoverBase);
  };

  const setHover = (id: number | null): void => {
    if (id !== null && options.isMoving?.(id)) id = null;
    if (id === hoveredId) return;
    restore();
    hoveredId = id;
    hoverStart = performance.now();
    if (id !== null) tapes.getMatrixAt(id, hoverBase);
    options.onHover?.(id);
  };

  const centerAim = (): boolean => options.centerAim?.() === true;

  const pointerNdc = (event: MouseEvent): [number, number] => {
    if (centerAim()) return [0, 0];
    const rect = dom.getBoundingClientRect();
    // Read the rect on every event: a window resize mid-drag must not leave the
    // drag mapped through the old viewport.
    return [
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    ];
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (fall || centerAim()) return;
    const [x, y] = pointerNdc(event);
    if (drag.phase === 'dragging') {
      updateDrag(x, y);
      return;
    }
    if (proxiesAt < 0 || performance.now() - proxiesAt > 250) refresh();
    setHover(pickAt(x, y));
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    if (centerAim()) {
      if (drag.phase === 'dragging') {
        endDrag(true);
        return;
      }
      if (drag.phase !== 'idle') return;
    }
    const [x, y] = pointerNdc(event);
    options.onPick?.(pickAt(x, y));
    beginDrag(x, y);
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (event.button === 0 && !centerAim() && drag.phase === 'dragging') endDrag();
  };

  const onDoubleClick = (event: MouseEvent): void => {
    if (centerAim()) return;
    const [x, y] = pointerNdc(event);
    const id = pickAt(x, y);
    if (id !== null) trayLoad(id);
  };

  const onPointerLeave = (): void => {
    setHover(null);
    // A pointer that leaves the canvas is a cancel, not a release: there is no
    // target under a pointer that is off the canvas, and `endDrag` on the way
    // out left the tape held with nothing restoring it (verifier, 2026-12-05).
    if (!centerAim() && drag.phase === 'dragging') cancelDrag();
  };

  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointerup', onPointerUp);
  dom.addEventListener('pointerleave', onPointerLeave);
  dom.addEventListener('dblclick', onDoubleClick);

  return {
    hovered: () => hoveredId,
    setPointer: (x, y) => {
      setHover(pickAt(x, y));
    },
    pickAt,
    beginDrag,
    updateDrag,
    updateCenteredAim: (nowMs) => {
      if (drag.phase === 'dragging') {
        updateDrag(0, 0);
        return;
      }
      if (drag.phase !== 'idle' || nowMs - lastAimHoverAt < 50) return;
      if (proxiesAt >= 0 && lastAimView.equals(camera.matrixWorld) &&
          lastAimProjection.equals(camera.projectionMatrix)) return;
      lastAimHoverAt = nowMs;
      lastAimView.copy(camera.matrixWorld);
      lastAimProjection.copy(camera.projectionMatrix);
      if (nowMs - proxiesAt > 250 || proxiesAt < 0) refresh();
      setHover(pickAt(0, 0));
    },
    endDrag,
    throwHeldTape: () => {
      if (drag.phase !== 'dragging' || drag.tape === null || !centerAim()) return null;
      const id = drag.tape;
      updateDrag(0, 0);
      return startFall(id, aim(0, 0).direction);
    },
    cancelDrag,
    cancelHeldTape: () => {
      if (drag.phase === 'dragging') cancelDrag();
    },
    slotPreview: () => centerAim() && drag.phase === 'dragging' ? slotPreview : null,
    refreshTapePosition: (id) => {
      proxiesAt = -1;
      if (hoveredId === id) {
        hoveredId = null;
        options.onHover?.(null);
      }
    },
    trayLoad,
    trayBatch,
    trayDragOut,
    trayState: () => ({ slots: trayState.slots.slice() }),
    dragState: () => ({
      ...drag,
      position: drag.position ? ([...drag.position] as [number, number, number]) : null,
      grabPoint: drag.grabPoint ? ([...drag.grabPoint] as [number, number, number]) : null,
      aim: drag.aim ? ([...drag.aim] as [number, number, number]) : null,
      distance: drag.distance,
      pose: drag.pose ? [...drag.pose] : null,
      sounds: [...sounds],
    }),
    update: (nowMs) => {
      if (drag.phase === 'settling' || drag.phase === 'returning') {
        advance(nowMs);
        return;
      }
      if (drag.phase === 'dragging') return;
      if (hoveredId === null || reducedMotion) return;
      const offset = nudgeOffset(hoverProgress(nowMs - hoverStart));
      writes += 1;
      lastLift = offset.lift;
      lastScale = offset.scale;
      hoverBase.decompose(position, quaternion, scale);
      written.compose(
        position.clone().setY(position.y + offset.lift),
        quaternion,
        scale.clone().multiplyScalar(offset.scale),
      );
      writeMatrix(hoveredId, written);
    },
    stats: () => ({ hovered: hoveredId, writes, lastLift, lastScale, reducedMotion }),
    dispose: () => {
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointerleave', onPointerLeave);
      dom.removeEventListener('dblclick', onDoubleClick);
    },
  };
}
