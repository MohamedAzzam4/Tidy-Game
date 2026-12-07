import * as THREE from 'three';

/**
 * `window.__TIDY_DEBUG__` — the typed surface of plan §6.
 *
 * The rule that matters: every box read traverses the rendered scene graph.
 * `boxes()` decomposes each instance's matrix and transforms the geometry's
 * own bounding box, so what a test sees is the frame the user sees, not a
 * re-derivation from `layout.ts`. That is the M3 fix, and `debug.spec.ts`
 * proves it by moving an instance and watching its box follow.
 *
 * Everything the surface exposes that belongs to gameplay (filing, the tray,
 * the repair loop, milestones, skills) is wired to a `GameHooks` object that
 * T2 supplies. Until then those calls return false and say why, rather than
 * pretending to have filed a tape into a shelf that has no game loop yet.
 */

export type Vec3 = { x: number; y: number; z: number };
export type Box = { min: Vec3; max: Vec3 };

export type TidyEvent = 'state' | 'rowComplete' | 'milestone' | 'repairDone' | 'saveRejected';

export interface DebugCounts {
  drawCalls: number;
  triangles: number;
  instances: number;
  fps: number;
}

export interface DebugState {
  mode: 'walk' | 'bench';
  pointerLocked: boolean;
  drag: { phase: 'idle' | 'hover' | 'press' | 'drag' | 'return'; tapeId: number | null };
  repair: {
    phase: 'idle' | 'entering' | 'rewind' | 'sticker' | 'paint' | 'finishing';
    tapeId: number | null;
    progress: number;
  };
  correct: number;
  total: number;
  tray: number[];
  trayFull: boolean;
  milestones: { rows: number; combos: number; cabinets: number; jobComplete: boolean };
  /**
   * The skills catalogue, as the order book reads it (T4.3a). Permanent unlocks,
   * not timed ones: a cooldown would turn sorting into rushing.
   */
  skills: Record<string, { unlocked: boolean; cost: number; affordable: boolean }>;
  /** Spools earned, and what is left of them. */
  spools: { earned: number; balance: number };
  /**
   * Whether a save was loaded this boot, and why one was rejected. `rejected`
   * is the durable half: the `saveRejected` event fires once at boot, before a
   * page test can attach a listener, so a test reads the state instead (T4.1a).
   */
  save: { loaded: boolean; rejected: string[] | null };
  counts: DebugCounts;
}

export interface DebugBox {
  id: string;
  kind: 'tape' | 'prop' | 'surface' | 'row';
  box: Box;
  supportId: string | null;
}

/** Gameplay the surface can drive once T2 exists. */
export interface GameHooks {
  fileTape(id: number, rowId: number, slot: number): boolean;
  unfileTape(id: number): boolean;
  loadTray(ids: number[]): boolean;
  state(): Partial<DebugState>;
  /**
   * Run a group's completion celebration again, at `speed` times slower than
   * real time. Optional: only a page that has the celebration can honour it.
   */
  replayCelebration?(row: number, speed?: number): boolean;
  /** Buy one skill by id, through the same rule the game uses. */
  buySkill?(id: string): boolean;
  /** Open the notebook at a page, as walking up to it and pressing E does. */
  openNotebook?(page?: string): boolean;
  /** Every skill the catalogue has, for a probe that wants to see them all. */
  unlockAllSkills?(): void;
}

export interface DebugHost {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  /** The instanced tapes: one instance per tape, id = instance index. */
  tapes: THREE.InstancedMesh;
  /**
   * Instanced shelf boards, reported as surfaces. Optional: the game page has
   * no boards until T1.6, and the surface must exist there too.
   */
  boards?: THREE.InstancedMesh;
  /** Meshes that stand in for props and surfaces, by id. */
  surfaces: Map<string, THREE.Object3D>;
  setCamera(name: string): void;
  /** Live frame rate, supplied by whatever owns the render loop. */
  fps?: () => number;
  /**
   * How many colliders the player's walk is resolved against (T3.1b). A page
   * test reads it to see the set is built and non-empty; the boxes themselves
   * stay private to the walker.
   */
  colliders?: () => number;
  game?: GameHooks;
  /** The save, as the page sees it: loaded this boot, or rejected with reasons. */
  save?: { loaded(): boolean; rejected(): string[] | null };
}

export interface TidyDebug {
  version: 1;
  ready(): boolean;
  state(): DebugState;
  boxes(): DebugBox[];
  colliderCount(): number;
  tapeBox(id: number): Box | null;
  stackChains(): Array<{ ids: number[]; surfaceId: string }>;
  setCamera(preset: string): void;
  fileTape(id: number, rowId: number, slot: number): boolean;
  unfileTape(id: number): boolean;
  loadTray(ids: number[]): boolean;
  setPointerMode(locked: boolean): void;
  unlockAllSkills(): void;
  buySkill(id: string): boolean;
  /** Open the notebook at 'unlocks', 'collected' or 'run'. False if no page. */
  openNotebook(page?: string): boolean;
  grantMilestones(rows: number, combos: number, cabinets: number): void;
  /** Replay a group's flash and lift, `speed` times slower. False if no page. */
  replayCelebration(row: number, speed?: number): boolean;
  on(event: TidyEvent, cb: (payload: unknown) => void): () => void;
  waitFor(predicate: string, timeoutMs?: number): Promise<void>;
}

const instanceMatrix = new THREE.Matrix4();
const scratch = new THREE.Matrix4();
const corner = new THREE.Vector3();

/**
 * World-space AABB of one instance, from its matrix and the geometry's box.
 * Exported since T3.1b: the player's collider set boxes instanced meshes the
 * same way, and a second implementation would be a second answer.
 */
export function instanceBox(mesh: THREE.InstancedMesh, index: number): Box | null {
  const geometry = mesh.geometry;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const local = geometry.boundingBox;
  if (!local) return null;
  mesh.getMatrixAt(index, instanceMatrix);
  scratch.multiplyMatrices(mesh.matrixWorld, instanceMatrix);
  const min: Vec3 = { x: Infinity, y: Infinity, z: Infinity };
  const max: Vec3 = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (let i = 0; i < 8; i += 1) {
    corner.set(
      i & 1 ? local.max.x : local.min.x,
      i & 2 ? local.max.y : local.min.y,
      i & 4 ? local.max.z : local.min.z,
    ).applyMatrix4(scratch);
    min.x = Math.min(min.x, corner.x);
    min.y = Math.min(min.y, corner.y);
    min.z = Math.min(min.z, corner.z);
    max.x = Math.max(max.x, corner.x);
    max.y = Math.max(max.y, corner.y);
    max.z = Math.max(max.z, corner.z);
  }
  return { min, max };
}

/** World-space AABB of a plain mesh, from its own geometry. */
function meshBox(object: THREE.Object3D): Box | null {
  const mesh = object as THREE.Mesh;
  if (!mesh.isMesh || !mesh.geometry) return null;
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const local = mesh.geometry.boundingBox;
  if (!local) return null;
  mesh.updateWorldMatrix(true, false);
  const min: Vec3 = { x: Infinity, y: Infinity, z: Infinity };
  const max: Vec3 = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (let i = 0; i < 8; i += 1) {
    corner.set(
      i & 1 ? local.max.x : local.min.x,
      i & 2 ? local.max.y : local.min.y,
      i & 4 ? local.max.z : local.min.z,
    ).applyMatrix4(mesh.matrixWorld);
    min.x = Math.min(min.x, corner.x);
    min.y = Math.min(min.y, corner.y);
    min.z = Math.min(min.z, corner.z);
    max.x = Math.max(max.x, corner.x);
    max.y = Math.max(max.y, corner.y);
    max.z = Math.max(max.z, corner.z);
  }
  return { min, max };
}

export function installDebug(host: DebugHost): TidyDebug {
  const listeners = new Map<TidyEvent, Set<(payload: unknown) => void>>();
  let pointerLocked = false;
  let milestones = { rows: 0, combos: 0, cabinets: 0, jobComplete: false };
  const saveState = (): DebugState['save'] => ({
    loaded: host.save?.loaded() ?? false,
    rejected: host.save?.rejected() ?? null,
  });

  const emit = (event: TidyEvent, payload: unknown): void => {
    for (const cb of listeners.get(event) ?? []) cb(payload);
  };

  /**
   * The scene's own cost, counted by walking it.
   *
   * `renderer.info.render` is not usable here: the ink pass renders the scene
   * into targets and then draws a full-screen quad, so the renderer's last
   * numbers describe that quad - measured 2026-12-06, a full room reported as
   * 1 draw call and 2 triangles. A budget certified by the wrong pass is worse
   * than no budget, so the counts come from the scene graph: one draw call per
   * visible mesh, triangles per instance times instances.
   */
  const counts = (): DebugCounts => {
    let drawCalls = 0;
    let triangles = 0;
    host.scene.traverseVisible((object) => {
      const mesh = object as THREE.Mesh;
      if (!(mesh as unknown as { isMesh?: boolean }).isMesh) return;
      const geometry = mesh.geometry;
      if (!geometry) return;
      drawCalls += 1;
      const index = geometry.getIndex();
      const position = geometry.getAttribute('position');
      const perInstance = index ? index.count / 3 : position ? position.count / 3 : 0;
      const instances = (mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh
        ? (mesh as unknown as THREE.InstancedMesh).count
        : 1;
      triangles += perInstance * instances;
    });
    return {
      drawCalls,
      triangles: Math.round(triangles),
      instances: host.tapes.count,
      fps: host.fps?.() ?? 0,
    };
  };

  const state = (): DebugState => {
    const game = host.game?.state() ?? {};
    return {
      mode: 'walk',
      pointerLocked,
      drag: { phase: 'idle', tapeId: null },
      repair: { phase: 'idle', tapeId: null, progress: 0 },
      correct: 0,
      total: host.tapes.count,
      tray: [],
      trayFull: false,
      milestones,
      skills: {},
      spools: { earned: 0, balance: 0 },
      save: saveState(),
      counts: counts(),
      ...game,
    };
  };

  const boxes = (): DebugBox[] => {
    const out: DebugBox[] = [];
    for (let i = 0; i < host.tapes.count; i += 1) {
      const box = instanceBox(host.tapes, i);
      if (box) out.push({ id: `tape-${i}`, kind: 'tape', box, supportId: null });
    }
    // `tapes` is the shell pool only. The label pool and the three defect pools
    // are separate instanced meshes with their own instances, so iterating "every
    // instanced mesh" would break the one-box-per-tape rule; passing the shell
    // pool here is the contract, and the suite asserts the count against it.
    if (host.boards) {
      for (let i = 0; i < host.boards.count; i += 1) {
        const box = instanceBox(host.boards, i);
        if (box) out.push({ id: `board-${i}`, kind: 'surface', box, supportId: null });
      }
    }
    for (const [id, object] of host.surfaces) {
      const box = meshBox(object);
      if (box) out.push({ id, kind: 'surface', box, supportId: null });
    }
    return out;
  };

  const tapeBox = (id: number): Box | null => {
    if (!Number.isInteger(id) || id < 0 || id >= host.tapes.count) return null;
    return instanceBox(host.tapes, id);
  };

  const predicates: Record<string, () => boolean> = {
    'drag.idle': () => state().drag.phase === 'idle',
    'repair.idle': () => state().repair.phase === 'idle',
    'milestones.jobComplete': () => state().milestones.jobComplete,
    // Real since T4.1a: true only when this boot actually resumed a save. A
    // fresh room is a legitimate state, and a page test that waits for
    // `save.loaded` on a first visit is waiting for something that never comes.
    'save.loaded': () => saveState().loaded,
  };

  const evaluate = (predicate: string): boolean => {
    const trayCount = /^tray\.count\.(\d+)$/.exec(predicate);
    if (trayCount) return state().tray.length === Number(trayCount[1]);
    const test = predicates[predicate];
    if (!test) throw new Error(`unknown waitFor predicate "${predicate}"`);
    return test();
  };

  const debug: TidyDebug = {
    version: 1,
    ready: () => host.tapes.count > 0,
    state,
    boxes,
    colliderCount: () => host.colliders?.() ?? 0,
    tapeBox,
    // Stack support comes from the game model (which tape rests on which), not
    // from the rendered scene, so it stays empty until T2 owns that model.
    stackChains: () => [],
    setCamera: (preset) => {
      host.setCamera(preset);
      emit('state', { camera: preset });
    },
    fileTape: (id, rowId, slot) => host.game?.fileTape(id, rowId, slot) ?? false,
    unfileTape: (id) => host.game?.unfileTape(id) ?? false,
    loadTray: (ids) => host.game?.loadTray(ids) ?? false,
    setPointerMode: (locked) => {
      pointerLocked = locked;
      emit('state', { pointerLocked });
    },
    // The skills are the game's now (T4.3a): the debug surface asks, it does
    // not keep its own copy. `unlockAllSkills` pays for them by granting the
    // spools rather than by setting the flags behind the ledger's back.
    unlockAllSkills: () => {
      host.game?.unlockAllSkills?.();
      emit('state', { skills: state().skills });
    },
    buySkill: (id) => host.game?.buySkill?.(id) ?? false,
    openNotebook: (page) => host.game?.openNotebook?.(page) ?? false,
    grantMilestones: (rows, combos, cabinets) => {
      milestones = { rows, combos, cabinets, jobComplete: cabinets > 0 && rows > 0 };
      emit('milestone', milestones);
    },
    replayCelebration: (row, speed) => host.game?.replayCelebration?.(row, speed) ?? false,
    on: (event, cb) => {
      const set = listeners.get(event) ?? new Set();
      set.add(cb);
      listeners.set(event, set);
      return () => set.delete(cb);
    },
    waitFor: (predicate, timeoutMs = 5000) =>
      new Promise<void>((resolve, reject) => {
        const started = performance.now();
        const tick = (): void => {
          let done = false;
          try {
            done = evaluate(predicate);
          } catch (error) {
            reject(error);
            return;
          }
          if (done) {
            resolve();
            return;
          }
          if (performance.now() - started > timeoutMs) {
            reject(new Error(`waitFor("${predicate}") timed out after ${timeoutMs} ms`));
            return;
          }
          requestAnimationFrame(tick);
        };
        tick();
      }),
  };

  (window as unknown as { __TIDY_DEBUG__?: TidyDebug }).__TIDY_DEBUG__ = debug;
  // A rejection is decided before the surface exists, so the event is queued a
  // turn later: a page that wants the event registers with an init script, and
  // one that reads it late finds the same answer in `state().save.rejected`.
  setTimeout(() => {
    const rejected = saveState().rejected;
    if (rejected) emit('saveRejected', { problems: rejected });
  }, 0);
  return debug;
}

