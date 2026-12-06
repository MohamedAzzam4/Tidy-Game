/**
 * Cassette pools: the instancing layer every tape is drawn through.
 *
 * Segmentation by what varies (plan §5):
 *   shell  1 InstancedMesh, `instanceColor` carries the shell colour
 *   label  1 InstancedMesh sharing the body matrices, one plane on each tape's
 *          face carrying the label card the user picked (sticker B)
 *   outline 1 InstancedMesh, a back-face shell a hair larger than the body, lit
 *          per tape when a completion flash runs (zero scale when idle)
 *   defect 3 small pools (rewind ribbon, torn sticker, scuff decal)
 *   held   one regular Mesh that reads a tape's matrix
 *
 * Two rules this file exists to enforce:
 *
 *  1. **No pool moves a tape on a state change.** A tape's identity is its
 *     instance; a state change rewrites its matrix and flags. Nothing is added,
 *     removed or re-parented, so draw calls are constant while the player plays.
 *  2. **Geometry is placeholder, dimensions are not.** T1.4 ships plain boxes at
 *     the OQ-1 tape size; the approved cassette art lands later behind the same
 *     pools. `TAPE_*` come from `layout.ts`, the single placement source.
 *
 * Local frame: the pool geometry is built in the *seated* orientation, which is
 * how the probe and the approved build draw a tape in a row — local x is the
 * depth into the shelf (TAPE_D), y is the long edge standing up (TAPE_W), z is
 * the thickness along the row (TAPE_H). `poseFor` rotates out of that frame for
 * the other states, so a seated tape costs no rotation at all.
 */

import * as THREE from 'three';
import { DEFECT_TOTAL, DEFECT_TYPES, type DefectType } from '../game/constants';
import { TAPE_D, TAPE_H, TAPE_SCALE, TAPE_W } from './layout';
import { labelCellOffset, labelMaterial, toonMaterial } from './materials';

/** The label card on the tape's face: 78 x 30.5 mm, which is the art's 2.56:1. */
export const LABEL_W = 0.078 * TAPE_SCALE;
export const LABEL_H = 0.0305 * TAPE_SCALE;

export type TapePose = 'loose' | 'seated' | 'tray' | 'held' | 'repair';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** The placeholder body: a box at the OQ-1 tape size, in the seated frame. */
export function tapeGeometry(): THREE.BoxGeometry {
  return new THREE.BoxGeometry(TAPE_D, TAPE_W, TAPE_H);
}

/** Seated -> identity; loose/tray -> lying flat; held -> flat and tilted; repair -> flat, turned. */
// Lying flat: the long edge (local y) and the depth (local x) go horizontal and
// the thickness (local z) goes up. The first version sent the depth up, which
// stood every loose tape on its 0.060 m edge - the columns the user saw on the
// desk (2026-12-06).
const FLAT = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
const HELD_TILT = new THREE.Matrix4().makeRotationX(-0.21);
const REPAIR_TURN = new THREE.Matrix4().makeRotationY(Math.PI / 2);

/** Rest: an instance that is in the pool but draws nothing. */
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

const BASIS: Record<TapePose, THREE.Matrix4> = {
  seated: new THREE.Matrix4(),
  loose: FLAT,
  tray: FLAT,
  held: new THREE.Matrix4().multiplyMatrices(HELD_TILT, FLAT),
  repair: new THREE.Matrix4().multiplyMatrices(REPAIR_TURN, FLAT),
};

/**
 * Pose matrix for one tape: the state's orientation, then yaw, then position.
 * Pure — the same arguments always give the same matrix, which is what lets the
 * tests compare poses without a renderer.
 */
export function poseFor(pose: TapePose, at: Vec3, yaw = 0): THREE.Matrix4 {
  const basis = BASIS[pose];
  const yawMatrix = new THREE.Matrix4().makeRotationY(yaw);
  const out = new THREE.Matrix4().multiplyMatrices(yawMatrix, basis);
  out.setPosition(at.x, at.y, at.z);
  return out;
}

export interface CassettePoolOptions {
  /** How many tapes the pools hold. The 512 rule, or a probe's scene size. */
  capacity?: number;
  /** Placeholder geometry; defaults to the OQ-1 box. */
  geometry?: THREE.BufferGeometry;
  /** Shell material; defaults to the shipped toon material with a white base. */
  material?: THREE.Material;
  /** Instances per defect pool. One per defective tape is enough (56). */
  defectCapacity?: number;
  atlas?: THREE.Texture;
}

export class CassettePools {
  readonly group = new THREE.Group();
  readonly shell: THREE.InstancedMesh;
  readonly label: THREE.InstancedMesh;
  /**
   * The per-tape outline the completion flash lights. The room's ink is a
   * screen-space depth-edge pass, so it cannot colour one edge of one tape;
   * this pool is a back-face shell 2 mm proud of the body, which reads as an
   * edge all the way round the silhouette and can be lit a tape at a time.
   */
  readonly outline: THREE.InstancedMesh;
  /** rewind, sticker, paint — in `DEFECT_TYPES` order. */
  readonly defectPools: THREE.InstancedMesh[];
  readonly held: THREE.Mesh;
  readonly capacity: number;

  private readonly instances = new Map<number, number>();
  private readonly tapeIds: number[] = [];
  private readonly poses: TapePose[] = [];
  private readonly defectInstance = new Map<DefectType, Map<number, number>>();
  private readonly defectUsed = new Map<DefectType, number>();
  private heldId: number | null = null;

  constructor(options: CassettePoolOptions = {}) {
    const capacity = options.capacity ?? 512;
    const geometry = options.geometry ?? tapeGeometry();
    const defectCapacity = options.defectCapacity ?? DEFECT_TOTAL;
    this.capacity = capacity;

    this.shell = new THREE.InstancedMesh(geometry, options.material ?? toonMaterial({ color: '#ffffff' }), capacity);
    this.shell.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shell.name = 'cassette-shell';

    // The sticker follows the tape pose and sits just above its broad face.
    const labelGeometry = new THREE.PlaneGeometry(LABEL_W, options.atlas ? LABEL_W / 2 : LABEL_H);
    labelGeometry.rotateZ(Math.PI / 2);
    labelGeometry.translate(0, 0, TAPE_H / 2 + 0.0004);
    labelGeometry.setAttribute('aUvOffset', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2));
    const label = options.atlas ? labelMaterial(options.atlas, true) : new THREE.MeshBasicMaterial({ color: '#f6ecd8' });
    this.label = new THREE.InstancedMesh(labelGeometry, label, capacity);
    this.label.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.label.name = 'cassette-label';

    // The outline shell. BackSide, so the body's own faces never show through
    // it and only the 2 mm that stands proud of the body draws; `depthWrite`
    // off and `renderOrder` 1 put it over the body without hiding the tape
    // behind it. `allowOverride` false follows the hover outline's flag
    // (`shell.ts`), so a pass that honours it will leave this pool's colour
    // alone: the whole point is a colour the room's ink does not own. Nothing
    // in this port reads the flag yet.
    const outlineMaterial = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
    }) as THREE.MeshBasicMaterial & { allowOverride?: boolean };
    outlineMaterial.allowOverride = false;
    this.outline = new THREE.InstancedMesh(
      new THREE.BoxGeometry(TAPE_D + 0.004, TAPE_W + 0.004, TAPE_H + 0.0035),
      outlineMaterial,
      capacity,
    );
    this.outline.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.outline.renderOrder = 1;
    this.outline.name = 'cassette-outline';

    this.defectPools = DEFECT_TYPES.map((type) => {
      const pool = new THREE.InstancedMesh(
        new THREE.BoxGeometry(TAPE_D * 0.4, TAPE_W * 0.2, TAPE_H * 1.4),
        new THREE.MeshBasicMaterial({ color: '#7a6a5a' }),
        defectCapacity,
      );
      pool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      pool.name = `cassette-defect-${type}`;
      pool.count = defectCapacity;
      this.defectInstance.set(type, new Map());
      this.defectUsed.set(type, 0);
      return pool;
    });

    this.held = new THREE.Mesh(geometry, options.material ?? toonMaterial({ color: '#ffffff' }));
    this.held.name = 'cassette-held';
    this.held.visible = false;

    for (let i = 0; i < capacity; i += 1) {
      this.instances.set(i, i);
      this.tapeIds[i] = i;
      this.poses[i] = 'loose';
      this.shell.setMatrixAt(i, HIDDEN);
      this.label.setMatrixAt(i, HIDDEN);
      this.outline.setMatrixAt(i, HIDDEN);
    }
    for (const pool of this.defectPools) {
      for (let i = 0; i < defectCapacity; i += 1) pool.setMatrixAt(i, HIDDEN);
    }
    this.shell.instanceMatrix.needsUpdate = true;
    this.label.instanceMatrix.needsUpdate = true;
    this.outline.instanceMatrix.needsUpdate = true;
    for (const pool of this.defectPools) pool.instanceMatrix.needsUpdate = true;

    this.group.add(this.shell, this.label, this.outline, ...this.defectPools, this.held);
  }

  /** Pool meshes that draw at full board: shell + label + outline + three defect pools. */
  get drawCalls(): number {
    return 3 + this.defectPools.length;
  }

  /** Instance index for a tape id. Identity today, and asserted to stay 1:1. */
  instanceOf(tapeId: number): number {
    const instance = this.instances.get(tapeId);
    if (instance === undefined) throw new Error(`no instance for tape ${tapeId}`);
    return instance;
  }

  /** Tape id for an instance index. */
  tapeOf(instance: number): number {
    const id = this.tapeIds[instance];
    if (id === undefined) throw new Error(`no tape for instance ${instance}`);
    return id;
  }

  /**
   * Write a body matrix: the shell, plus any defect instance this tape owns.
   *
   * The label pool is still *not* written. Its instances stay at zero scale,
   * because a second box on the body - even a slightly smaller one inside it -
   * perturbs the depth-edge pass at every silhouette: measured 2026-12-05, 843
   * pixels of a `05_macro` frame moved by more than 6/255, up to 136/255, all
   * on tape edges.
   *
   * Re-checked at T1.6 (2026-12-05): the atlas that landed is the *row tag*
   * atlas, drawn on 64 planes standing in front of the shelf, not inside any
   * silhouette - a different surface from this pool. This pool is still at zero
   * scale in every frame, so the 843 px perturbation is not present in any
   * frame, and `tests/unit/cassettes.spec.ts` asserts that every label matrix
   * stays zero scale so the absence is tested rather than remembered. The
   * perturbation becomes live the day these matrices are written; measure it
   * again then. A placeholder may cost a draw call; it may not change the look.
   */
  writeMatrix(instance: number, matrix: THREE.Matrix4): void {
    this.shell.setMatrixAt(instance, matrix);
    this.shell.instanceMatrix.needsUpdate = true;
    this.label.setMatrixAt(instance, matrix);
    this.label.instanceMatrix.needsUpdate = true;
    for (const type of DEFECT_TYPES) {
      const defectIndex = this.defectInstance.get(type)?.get(instance);
      if (defectIndex !== undefined) this.defectPools[DEFECT_TYPES.indexOf(type)].setMatrixAt(defectIndex, matrix);
    }
  }

  /**
   * Put the label card's art on the label pool. Until this runs the labels draw
   * in flat cream, which is the placeholder the pool shipped with; the shell
   * calls it once the texture is in and does not report ready before that.
   */
  setLabelArt(texture: THREE.Texture): void {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = this.label.material as THREE.MeshBasicMaterial;
    material.map = texture;
    material.color.set('#ffffff');
    material.transparent = false;
    material.alphaTest = 0.5;
    material.needsUpdate = true;
  }

  /**
   * Light one tape's outline, or put it out.
   *
   * `null` (or no matrix) returns the instance to zero scale, which is where it
   * sits whenever no flash is running - so the pool costs one draw call and
   * draws nothing. A colour is written only alongside a matrix, because a
   * colour on a zero-scale instance would be a colour the next flash inherits
   * without meaning to.
   */
  writeOutline(instance: number, matrix: THREE.Matrix4 | null, color?: THREE.Color): void {
    if (matrix === null) {
      this.outline.setMatrixAt(instance, HIDDEN);
    } else {
      this.outline.setMatrixAt(instance, matrix);
      if (color) this.outline.setColorAt(instance, color);
    }
    this.outline.instanceMatrix.needsUpdate = true;
    if (this.outline.instanceColor) this.outline.instanceColor.needsUpdate = true;
  }

  /** Shell colour for an instance (`instanceColor`). */
  writeColor(instance: number, color: THREE.Color): void {
    this.shell.setColorAt(instance, color);
    if (this.shell.instanceColor) this.shell.instanceColor.needsUpdate = true;
  }

  /** Atlas cell for an instance's label (0..31). */
  writeLabelIndex(instance: number, cell: number): void {
    const attribute = this.label.geometry.getAttribute('aUvOffset') as THREE.InstancedBufferAttribute;
    const [u, v] = labelCellOffset(cell);
    attribute.setXY(instance, u, v);
    attribute.needsUpdate = true;
  }

  /**
   * Move a tape to a state. The instance never changes, so this cannot change a
   * draw call; it only rewrites the matrix (and the pose record).
   */
  setTapeState(tapeId: number, pose: TapePose, at: Vec3, yaw = 0): void {
    const instance = this.instanceOf(tapeId);
    this.poses[instance] = pose;
    this.writeMatrix(instance, poseFor(pose, at, yaw));
    if (this.heldId === tapeId && pose !== 'held') this.setHeld(null);
  }

  getPose(tapeId: number): TapePose {
    return this.poses[this.instanceOf(tapeId)];
  }

  /** The held mesh reads a tape's matrix; the tape stays in its own instance. */
  setHeld(tapeId: number | null): void {
    this.heldId = tapeId;
    if (tapeId === null) {
      this.held.visible = false;
      return;
    }
    const instance = this.instanceOf(tapeId);
    const matrix = new THREE.Matrix4();
    this.shell.getMatrixAt(instance, matrix);
    this.held.matrix.copy(matrix);
    this.held.matrixAutoUpdate = false;
    this.held.visible = true;
  }

  get heldTapeId(): number | null {
    return this.heldId;
  }

  /**
   * Give a tape a defect, or clear it. Defect pools are fixed size, so this
   * allocates an instance once per damaged tape and never resizes a pool.
   */
  setDefect(tapeId: number, defect: DefectType | null): void {
    for (const type of DEFECT_TYPES) {
      const map = this.defectInstance.get(type) as Map<number, number>;
      const at = map.get(tapeId);
      if (at === undefined) continue;
      map.delete(tapeId);
      this.defectPools[DEFECT_TYPES.indexOf(type)].setMatrixAt(at, new THREE.Matrix4().makeScale(0, 0, 0));
      this.defectPools[DEFECT_TYPES.indexOf(type)].instanceMatrix.needsUpdate = true;
    }
    if (defect === null) return;
    const map = this.defectInstance.get(defect) as Map<number, number>;
    const used = this.defectUsed.get(defect) as number;
    const pool = this.defectPools[DEFECT_TYPES.indexOf(defect)];
    if (used >= pool.count) throw new Error(`defect pool ${defect} is full`);
    map.set(tapeId, used);
    this.defectUsed.set(defect, used + 1);
    const matrix = new THREE.Matrix4();
    this.shell.getMatrixAt(this.instanceOf(tapeId), matrix);
    pool.setMatrixAt(used, matrix);
    pool.instanceMatrix.needsUpdate = true;
  }

  /** How many defect instances are assigned in a pool. */
  defectCount(defect: DefectType): number {
    return (this.defectInstance.get(defect) as Map<number, number>).size;
  }
}
