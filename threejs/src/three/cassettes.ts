/**
 * Cassette pools: the instancing layer every tape is drawn through, now per
 * format.
 *
 * Segmentation by what varies (plan §5, revised 2026-12-12 for the five
 * formats):
 *
 *   shell    one `InstancedMesh` per format, `instanceColor` carries the colour
 *   decal    one per format, sharing the body matrices, two cards per tape
 *            (face + both spines) from that format's atlas
 *   flash    one per format, the back-face shell the completion flash lights
 *   hull     translucent formats only: a permanent ink edge, drawn as printed
 *            art so it lands at #2C1B15 without the ink pass touching a tape
 *   defect   three small pools (rewind ribbon, torn sticker, scuff decal)
 *   held     one regular Mesh per format; only the held tape's is visible
 *
 * Two rules this file exists to enforce:
 *
 *  1. **No pool moves a tape on a state change.** A tape's identity is
 *     (format, instance); a state change rewrites its matrix and flags. Nothing
 *     is added, removed or re-parented, so draw calls are constant while the
 *     player plays.
 *  2. **A tape's format never changes after construction.** The format decides
 *     the pool, the geometry and the collider, so it is passed once, as
 *     `tapeFormats`, and asserted here. `shell` and `label` are single-format
 *     accessors that throw when a pool set holds more than one format, so a
 *     call site that forgets cannot silently draw one format out of five.
 *
 * Local frame: the pool geometry is built in the *seated* orientation, which is
 * how the probe and the approved build draw a tape in a row — local x is the
 * depth into the shelf, y is the long edge standing up, z is the thickness
 * along the row. `poseFor` rotates out of that frame for the other states, so a
 * seated tape costs no rotation at all.
 */

import * as THREE from 'three';
import { DEFECT_TOTAL, DEFECT_TYPES, type DefectType } from '../game/constants';
import { TAPE_D, TAPE_H, TAPE_W } from './layout';
import { formatOf, type Format, type FormatId } from './formats';
import { buildDecalAtlas, decalMaterial, decalOffsets, type AtlasLayout } from './decals';
import { buildTapeArt, disposeTapeArt, type TapeArt } from './tape-art';
import { INK, printedArtMaterial, toonMaterial, translucentShellMaterial } from './materials';

export type TapePose = 'loose' | 'seated' | 'tray' | 'held' | 'repair';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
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

/** The single-format body geometry, kept for the probe and the old tests. */
export function tapeGeometry(): THREE.BoxGeometry {
  return new THREE.BoxGeometry(TAPE_D, TAPE_W, TAPE_H);
}

export interface CassettePoolOptions {
  /** How many tapes the pools hold. */
  capacity?: number;
  /** Which formats are in play. Default: the standard cassette alone. */
  formats?: readonly Format[];
  /** The format of each tape, by tape id. Required when more than one format. */
  tapeFormats?: readonly FormatId[];
  /** Instances per defect pool. One per defective tape is enough. */
  defectCapacity?: number;
  /** Build the printed decal atlases. Browser only: needs a 2D canvas. */
  decals?: boolean;
}

interface FormatPools {
  format: Format;
  art: TapeArt;
  shell: THREE.InstancedMesh;
  decal: THREE.InstancedMesh;
  flash: THREE.InstancedMesh;
  hull: THREE.InstancedMesh | null;
  held: THREE.Mesh;
  count: number;
  /** The atlas grid this format's decals are drawn from, when decals are on. */
  atlasLayout: AtlasLayout | null;
}

export class CassettePools {
  readonly group = new THREE.Group();
  readonly shells: THREE.InstancedMesh[] = [];
  readonly decals: THREE.InstancedMesh[] = [];
  readonly flashes: THREE.InstancedMesh[] = [];
  readonly hulls: THREE.InstancedMesh[] = [];
  readonly defectPools: THREE.InstancedMesh[] = [];
  readonly held: THREE.Mesh[] = [];
  readonly capacity: number;
  readonly formats: readonly Format[];

  private readonly pools: FormatPools[] = [];
  private readonly home = new Map<number, { pool: number; instance: number }>();
  private readonly tapeIds: number[][] = [];
  private readonly poses: TapePose[][] = [];
  private readonly defectInstance = new Map<DefectType, Map<number, number>>();
  private readonly defectUsed = new Map<DefectType, number>();
  private heldId: number | null = null;

  constructor(options: CassettePoolOptions = {}) {
    const capacity = options.capacity ?? 512;
    const formats = options.formats && options.formats.length > 0 ? options.formats : [formatOf('standard')];
    const defectCapacity = options.defectCapacity ?? DEFECT_TOTAL;
    this.capacity = capacity;
    this.formats = formats;

    if (formats.length > 1 && !options.tapeFormats) {
      throw new Error('CassettePools: tapeFormats is required when more than one format is in play');
    }
    const tapeFormats: FormatId[] = options.tapeFormats
      ? [...options.tapeFormats]
      : Array.from({ length: capacity }, () => formats[0].id);
    if (tapeFormats.length !== capacity) {
      throw new Error(`CassettePools: ${tapeFormats.length} tapeFormats for ${capacity} tapes`);
    }

    const perFormat = new Map<FormatId, number>();
    for (const id of tapeFormats) perFormat.set(id, (perFormat.get(id) ?? 0) + 1);

    for (const format of formats) {
      const count = perFormat.get(format.id) ?? 0;
      const art = buildTapeArt(format);
      const atlas: { texture: THREE.Texture; layout: AtlasLayout } | null = options.decals ? buildDecalAtlas(format) : null;

      const shellMaterial = format.shell === 'translucent'
        ? translucentShellMaterial()
        : toonMaterial({ color: '#ffffff', vertexColors: true });
      const shell = new THREE.InstancedMesh(art.shell, shellMaterial, Math.max(1, count));
      shell.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // The pool's instances move, and an InstancedMesh's bounding sphere is
      // computed once from where they started. A camera close to a row then
      // culls the whole pool and the tapes vanish from the picture while the
      // model still has them seated. The pools are a handful of meshes in one
      // room, so they are simply never culled.
      shell.frustumCulled = false;
      shell.name = `cassette-shell-${format.id}`;
      shell.count = count;

      const decalGeometry = art.decal;
      const decalMat = atlas
        ? decalMaterial(atlas.texture, atlas.layout)
        : new THREE.MeshBasicMaterial({ color: '#f6ecd8' });
      const decal = new THREE.InstancedMesh(decalGeometry, decalMat, Math.max(1, count));
      decal.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      decal.frustumCulled = false;
      decal.name = `cassette-decal-${format.id}`;
      decal.count = count;
      if (atlas) {
        decal.geometry.setAttribute(
          'aFaceUv',
          new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * 2), 2),
        );
        decal.geometry.setAttribute(
          'aSpineUv',
          new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * 2), 2),
        );
      }

      const flashMaterial = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
      }) as THREE.MeshBasicMaterial & { allowOverride?: boolean };
      flashMaterial.allowOverride = false;
      const flash = new THREE.InstancedMesh(
        new THREE.BoxGeometry(
          format.depthM + 0.004,
          format.widthM + 0.004,
          format.thicknessM + 0.0035,
        ),
        flashMaterial,
        Math.max(1, count),
      );
      flash.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      flash.renderOrder = 1;
      flash.name = `cassette-flash-${format.id}`;
      flash.count = count;

      let hull: THREE.InstancedMesh | null = null;
      if (art.hull) {
        hull = new THREE.InstancedMesh(art.hull, printedArtMaterial(INK.line, THREE.BackSide), Math.max(1, count));
        hull.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        hull.renderOrder = 1;
        hull.name = `cassette-hull-${format.id}`;
        hull.count = count;
      }

      const held = new THREE.Mesh(
        art.shell,
        format.shell === 'translucent' ? translucentShellMaterial() : toonMaterial({ color: '#ffffff', vertexColors: true }),
      );
      held.name = `cassette-held-${format.id}`;
      held.visible = false;

      const entry: FormatPools = { format, art, shell, decal, flash, hull, held, count, atlasLayout: atlas ? atlas.layout : null };
      this.pools.push(entry);
      this.shells.push(shell);
      this.decals.push(decal);
      this.flashes.push(flash);
      if (hull) this.hulls.push(hull);
      this.held.push(held);
      this.tapeIds.push([]);
      this.poses.push([]);
      this.group.add(shell, decal, flash);
      if (hull) this.group.add(hull);
      this.group.add(held);
    }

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
    this.group.add(...this.defectPools);

    // Assign every tape its (pool, instance) once, in id order.
    const next = formats.map(() => 0);
    for (let id = 0; id < capacity; id += 1) {
      const formatIndex = formats.findIndex((format) => format.id === tapeFormats[id]);
      if (formatIndex < 0) throw new Error(`CassettePools: tape ${id} has format ${tapeFormats[id]} which is not in play`);
      const instance = next[formatIndex];
      next[formatIndex] += 1;
      this.home.set(id, { pool: formatIndex, instance });
      this.tapeIds[formatIndex][instance] = id;
      this.poses[formatIndex][instance] = 'loose';
    }

    for (const entry of this.pools) {
      for (let i = 0; i < entry.count; i += 1) {
        entry.shell.setMatrixAt(i, HIDDEN);
        entry.decal.setMatrixAt(i, HIDDEN);
        entry.flash.setMatrixAt(i, HIDDEN);
        entry.hull?.setMatrixAt(i, HIDDEN);
      }
      entry.shell.instanceMatrix.needsUpdate = true;
      entry.decal.instanceMatrix.needsUpdate = true;
      entry.flash.instanceMatrix.needsUpdate = true;
      if (entry.hull) entry.hull.instanceMatrix.needsUpdate = true;
    }
    for (const pool of this.defectPools) {
      for (let i = 0; i < defectCapacity; i += 1) pool.setMatrixAt(i, HIDDEN);
      pool.instanceMatrix.needsUpdate = true;
    }
  }

  /** The one shell pool, when there is exactly one format. */
  get shell(): THREE.InstancedMesh {
    if (this.shells.length !== 1) {
      throw new Error('CassettePools.shell: more than one format in play, use shells');
    }
    return this.shells[0];
  }

  /** The one decal pool, when there is exactly one format. */
  get label(): THREE.InstancedMesh {
    if (this.decals.length !== 1) {
      throw new Error('CassettePools.label: more than one format in play, use decals');
    }
    return this.decals[0];
  }

  /** Pool meshes that draw at full board. */
  get drawCalls(): number {
    return this.shells.length + this.decals.length + this.flashes.length + this.hulls.length + this.defectPools.length;
  }

  /** The geometry and atlas a format draws through, for tests and disposal. */
  artOf(formatId: FormatId): TapeArt {
    const entry = this.pools.find((pool) => pool.format.id === formatId);
    if (!entry) throw new Error(`no pool for format ${formatId}`);
    return entry.art;
  }

  private entryOf(tapeId: number): { entry: FormatPools; instance: number } {
    const home = this.home.get(tapeId);
    if (!home) throw new Error(`no instance for tape ${tapeId}`);
    return { entry: this.pools[home.pool], instance: home.instance };
  }

  /** Instance index for a tape id, within the tape's own format pool. */
  instanceOf(tapeId: number): number {
    return this.entryOf(tapeId).instance;
  }

  /** Tape id for an instance index in a pool (default: the first format). */
  tapeOf(instance: number, formatId?: FormatId): number {
    const poolIndex = formatId ? this.pools.findIndex((pool) => pool.format.id === formatId) : 0;
    const id = this.tapeIds[poolIndex]?.[instance];
    if (id === undefined) throw new Error(`no tape for instance ${instance}`);
    return id;
  }

  /** The format a tape is drawn as. */
  formatOfTape(tapeId: number): Format {
    return this.entryOf(tapeId).entry.format;
  }

  /**
   * Write a body matrix: the shell, the decal, the permanent hull if the format
   * has one, and any defect instance this tape owns.
   */
  writeMatrix(tapeId: number, matrix: THREE.Matrix4): void {
    const { entry, instance } = this.entryOf(tapeId);
    entry.shell.setMatrixAt(instance, matrix);
    entry.shell.instanceMatrix.needsUpdate = true;
    entry.decal.setMatrixAt(instance, matrix);
    entry.decal.instanceMatrix.needsUpdate = true;
    if (entry.hull) {
      entry.hull.setMatrixAt(instance, matrix);
      entry.hull.instanceMatrix.needsUpdate = true;
    }
    for (const type of DEFECT_TYPES) {
      const defectIndex = this.defectInstance.get(type)?.get(tapeId);
      if (defectIndex !== undefined) {
        this.defectPools[DEFECT_TYPES.indexOf(type)].setMatrixAt(defectIndex, matrix);
        this.defectPools[DEFECT_TYPES.indexOf(type)].instanceMatrix.needsUpdate = true;
      }
    }
  }

  /** Shell colour for an instance (`instanceColor`). */
  writeColor(tapeId: number, color: THREE.Color): void {
    const { entry, instance } = this.entryOf(tapeId);
    entry.shell.setColorAt(instance, color);
    if (entry.shell.instanceColor) entry.shell.instanceColor.needsUpdate = true;
  }

  /** Atlas cells for an instance's two cards. */
  writeLabelIndex(tapeId: number, group: number): void {
    const { entry, instance } = this.entryOf(tapeId);
    if (!entry.atlasLayout) return;
    const geometry = entry.decal.geometry;
    const face = geometry.getAttribute('aFaceUv') as THREE.InstancedBufferAttribute | undefined;
    const spine = geometry.getAttribute('aSpineUv') as THREE.InstancedBufferAttribute | undefined;
    if (!face || !spine) return;
    const offsets = decalOffsets(entry.atlasLayout, group);
    face.setXY(instance, offsets.face[0], offsets.face[1]);
    spine.setXY(instance, offsets.spine[0], offsets.spine[1]);
    face.needsUpdate = true;
    spine.needsUpdate = true;
  }

  /**
   * Move a tape to a state. The instance never changes, so this cannot change a
   * draw call; it only rewrites the matrix (and the pose record).
   */
  setTapeState(tapeId: number, pose: TapePose, at: Vec3, yaw = 0): void {
    const { entry, instance } = this.entryOf(tapeId);
    this.poses[this.pools.indexOf(entry)][instance] = pose;
    this.writeMatrix(tapeId, poseFor(pose, at, yaw));
    if (this.heldId === tapeId && pose !== 'held') this.setHeld(null);
  }

  getPose(tapeId: number): TapePose {
    const { entry, instance } = this.entryOf(tapeId);
    return this.poses[this.pools.indexOf(entry)][instance];
  }

  /** The held mesh reads a tape's matrix; the tape stays in its own instance. */
  setHeld(tapeId: number | null): void {
    this.heldId = tapeId;
    for (const mesh of this.held) mesh.visible = false;
    if (tapeId === null) return;
    const { entry, instance } = this.entryOf(tapeId);
    const matrix = new THREE.Matrix4();
    entry.shell.getMatrixAt(instance, matrix);
    entry.held.matrix.copy(matrix);
    entry.held.matrixAutoUpdate = false;
    entry.held.visible = true;
  }

  get heldTapeId(): number | null {
    return this.heldId;
  }

  /**
   * Light one tape's flash outline, or put it out.
   *
   * `null` returns the instance to zero scale, which is where it sits whenever
   * no flash is running. A colour is written only alongside a matrix, because a
   * colour on a zero-scale instance would be a colour the next flash inherits
   * without meaning to.
   */
  writeOutline(tapeId: number, matrix: THREE.Matrix4 | null, color?: THREE.Color): void {
    const { entry, instance } = this.entryOf(tapeId);
    if (matrix === null) {
      entry.flash.setMatrixAt(instance, HIDDEN);
    } else {
      entry.flash.setMatrixAt(instance, matrix);
      if (color) entry.flash.setColorAt(instance, color);
    }
    entry.flash.instanceMatrix.needsUpdate = true;
    if (entry.flash.instanceColor) entry.flash.instanceColor.needsUpdate = true;
  }

  /**
   * Give a tape a defect, or clear it. Defect pools are fixed size, so this
   * allocates an instance once per damaged tape and never resizes a pool.
   *
   * The defect geometry is sized off the standard tape: Step 1's live board is
   * standard-only, so a defect never lands on another format yet. When Step 2
   * brings defects to the five-format board this becomes one pool per format.
   */
  setDefect(tapeId: number, defect: DefectType | null): void {
    for (const type of DEFECT_TYPES) {
      const map = this.defectInstance.get(type) as Map<number, number>;
      const at = map.get(tapeId);
      if (at === undefined) continue;
      map.delete(tapeId);
      this.defectPools[DEFECT_TYPES.indexOf(type)].setMatrixAt(at, HIDDEN);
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
    this.entryOf(tapeId).entry.shell.getMatrixAt(this.instanceOf(tapeId), matrix);
    pool.setMatrixAt(used, matrix);
    pool.instanceMatrix.needsUpdate = true;
  }

  /** How many defect instances are assigned in a pool. */
  defectCount(defect: DefectType): number {
    return (this.defectInstance.get(defect) as Map<number, number>).size;
  }

  dispose(): void {
    for (const entry of this.pools) {
      disposeTapeArt(entry.art);
      entry.flash.geometry.dispose();
      (entry.flash.material as THREE.Material).dispose();
      entry.hull?.geometry.dispose();
      if (entry.hull) (entry.hull.material as THREE.Material).dispose();
      const decalMaterialRef = entry.decal.material as THREE.Material & { map?: THREE.Texture };
      decalMaterialRef.dispose();
      entry.shell.material && (entry.shell.material as THREE.Material).dispose();
      entry.held.material && (entry.held.material as THREE.Material).dispose();
    }
    for (const pool of this.defectPools) {
      pool.geometry.dispose();
      (pool.material as THREE.Material).dispose();
    }
  }
}
