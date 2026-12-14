import * as THREE from 'three';
import { InkPass } from './ink';
import type { CassettePools } from './cassettes';
import { buildShopScene } from './shop-room';
import { createShopRig, SHOP_LIGHTING } from './shop-lighting';
import { PLAYER_FOV } from './layout';
import type { Cabinet } from './cabinets';

/**
 * P03b — the shop's scene, in one place.
 *
 * Both shop routes draw the same room: the same renderer settings, the same
 * fog, the same rig, the same ink pass and the same floor. Only what stands in
 * it differs - the preview stocks every slot of every cabinet, the game stocks
 * the job it was given - so the room is built here once and each route adds its
 * own contents. Two renderers, two loops or two audio contexts would each be a
 * bug, and this is what makes that impossible rather than merely discouraged.
 *
 * Nothing here knows about the save, the model or the player: the caller passes
 * a per-frame callback and owns whatever moves.
 */
/** The most one frame may advance, in milliseconds (P03b's clamp). */
export const MAX_FRAME_MS = 50;

export interface ShopSceneOptions {
  container: HTMLElement;
  /** `capture=1`: cheaper shadows and pixel count, for the evidence runs. */
  capture?: boolean;
  /** `rig=1`: keep every light and the shadow pass, for the look check. */
  keepRig?: boolean;
  /** `bare=1`: the room without its props. */
  bare?: boolean;
  /** Overrides from the address, already parsed by the caller. */
  exposure?: number;
  sunIntensity?: number;
  /** P03c: the cabinets to build. Defaults to the catalogue's own. */
  cabinets?: readonly Cabinet[];
}

export interface ShopScene {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  lighting: ReturnType<typeof createShopRig>;
  sun: THREE.DirectionalLight;
  ink: InkPass;
  room: ReturnType<typeof buildShopScene>;
  /** True once two frames have been drawn. */
  ready(): boolean;
  frames(): number;
  /** Draw calls and triangles of the last composite pass. */
  stats(): { calls: number; triangles: number; meanMs: number };
  /** The caller's per-frame work, before the composite. */
  onFrame(callback: (deltaMs: number, nowMs: number) => void): void;
  /** A camera the caller sets every frame (a preset or the walker's eye). */
  onCamera(callback: () => void): void;
  /** Begins the loop. Safe to call twice. */
  start(): void;
  dispose(): void;
}

export function createShopScene(options: ShopSceneOptions): ShopScene {
  const capture = options.capture === true;
  const keepRig = options.keepRig === true;
  const bare = options.bare === true;

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure =
    Number.isFinite(options.exposure) && (options.exposure as number) > 0 ? (options.exposure as number) : 0.8;
  renderer.shadowMap.enabled = true;
  // The ink pass renders the scene several times; without this the counters are
  // reset by the last composite and report a full-screen quad.
  renderer.info.autoReset = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  options.container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F2D5B1');
  scene.fog = new THREE.FogExp2(SHOP_LIGHTING.fog.colour, SHOP_LIGHTING.fog.density);

  const camera = new THREE.PerspectiveCamera(PLAYER_FOV, window.innerWidth / window.innerHeight, 0.02, 80);

  const lighting = createShopRig(scene);
  const ink = new InkPass(renderer, window.innerWidth, window.innerHeight, { background: '#F2D5B1' });

  // The shop's floor is 65% larger than the old room's, so the sun's shadow
  // camera is widened to the plan's 7.0 m half-extent.
  const sun = lighting.sun;
  if (Number.isFinite(options.sunIntensity) && (options.sunIntensity as number) > 0) {
    sun.intensity = options.sunIntensity as number;
  }
  sun.position.set(9.0, 7.5, 2.0);
  sun.target.position.set(0, 1.2, 0);
  sun.shadow.camera.left = -7.0;
  sun.shadow.camera.right = 7.0;
  sun.shadow.camera.top = 7.0;
  sun.shadow.camera.bottom = -7.0;
  sun.shadow.camera.far = 40;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(capture ? 512 : 1024, capture ? 512 : 1024);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
  scene.add(sun.target);

  if (capture && !keepRig) {
    // The sandbox renders in software and pays per light per fragment, so the
    // capture page keeps the sun and the ambient and drops the rest of the rig
    // and the shadow pass. It is a geometry and placement check, not a look
    // check: the look gate's frames are shot with the full rig.
    for (const node of [
      lighting.cool,
      lighting.floorBounce,
      lighting.shelfFill,
      lighting.shelfFillRight,
      lighting.tableFill,
      lighting.pendantA,
      lighting.pendantB,
      lighting.terracotta,
    ]) {
      scene.remove(node);
      if ('target' in node && node.target) scene.remove(node.target as THREE.Object3D);
    }
    renderer.shadowMap.enabled = false;
    sun.castShadow = false;
    scene.fog = null;
  }

  const room = buildShopScene({ bare, cabinets: options.cabinets });
  scene.add(room.group);

  let ready = false;
  let frames = 0;
  let lastStats = { calls: 0, triangles: 0, meanMs: 0 };
  const frameMs: number[] = [];
  let lastFrameAt = performance.now();
  let frameCallback: ((deltaMs: number, nowMs: number) => void) | null = null;
  let cameraCallback: (() => void) | null = null;
  let running = false;

  const onResize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    ink.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const loop = (): void => {
    if (!running) return;
    const now = performance.now();
    // P03b: one clamped loop. A tab that was asleep must not hand the frame a
    // half-second step, and no caller may see a delta above 50 ms.
    const deltaMs = Math.min(now - lastFrameAt, MAX_FRAME_MS);
    if (cameraCallback) cameraCallback();
    if (frameCallback) frameCallback(deltaMs, now);
    renderer.info.reset();
    ink.render(scene, camera);
    frameMs.push(deltaMs);
    lastFrameAt = now;
    if (frameMs.length > 60) frameMs.shift();
    const mean = frameMs.reduce((a, b) => a + b, 0) / Math.max(1, frameMs.length);
    lastStats = {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      meanMs: Math.round(mean * 10) / 10,
    };
    frames += 1;
    if (frames >= 2) ready = true;
    requestAnimationFrame(loop);
  };

  return {
    renderer,
    scene,
    camera,
    lighting,
    sun,
    ink,
    room,
    ready: () => ready,
    frames: () => frames,
    stats: () => ({ ...lastStats }),
    onFrame: (callback) => {
      frameCallback = callback;
    },
    onCamera: (callback) => {
      cameraCallback = callback;
    },
    dispose: () => {
      running = false;
      window.removeEventListener('resize', onResize);
      ink.dispose();
      room.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
    },
    // Starting is separate so a caller can wire its camera before frame one.
    start: () => {
      if (running) return;
      running = true;
      lastFrameAt = performance.now();
      requestAnimationFrame(loop);
    },
  };
}

// --- Home key to instance -------------------------------------------------
//
// P03b item 3: every tape lookup goes home key -> logical handle -> the format's
// pool instance, with the reverse for picking. `CassettePools` owns the geometry
// and already answers handle <-> instance inside one format; what the shop adds
// is the name the save, the job and the player all use.
//
// One map each way, so a move is one write on both sides and a pick cannot find
// a tape that has already gone somewhere else. Hiding is explicit rather than a
// second instance: a hidden tape keeps its handle and loses its reverse lookup,
// which is what "not on the board right now" means.

export interface TapeIndex {
  /** Home key -> the tape's handle (its pool tape id). */
  handleOf(homeKey: string): number | null;
  /** The handle's home key, or null when it is not placed. */
  homeOf(handle: number): string | null;
  /** Where a home key's tape is drawn: its format's pool and instance. */
  instanceOf(homeKey: string): { formatId: string; instance: number } | null;
  /** The reverse: which home key is drawn at this instance of this format. */
  tapeAt(formatId: string, instance: number): string | null;
  /** Give a home key its handle. Refuses a handle that is already placed. */
  place(homeKey: string, handle: number): boolean;
  /** Move a handle from one home key to another, both directions at once. */
  move(fromKey: string, toKey: string): boolean;
  /** The tape leaves the board: its handle stays known, its instance does not. */
  hide(homeKey: string): boolean;
  /** How many keys are drawn right now. */
  placed(): number;
  /** Every home key with a handle, placed or hidden. */
  keys(): string[];
}

export function createTapeIndex(pools: CassettePools): TapeIndex {
  const byKey = new Map<string, number>();
  const byHandle = new Map<number, string>();
  const hidden = new Set<string>();
  const instanceOf = new Map<number, { formatId: string; instance: number }>();

  const remember = (homeKey: string, handle: number): void => {
    instanceOf.set(handle, { formatId: pools.formatOfTape(handle).id, instance: pools.instanceOf(handle) });
    hidden.delete(homeKey);
  };

  return {
    handleOf: (homeKey) => byKey.get(homeKey) ?? null,
    homeOf: (handle) => byHandle.get(handle) ?? null,
    instanceOf: (homeKey) => {
      const handle = byKey.get(homeKey);
      if (handle === undefined || hidden.has(homeKey)) return null;
      return instanceOf.get(handle) ?? null;
    },
    tapeAt: (formatId, instance) => {
      for (const [handle, where] of instanceOf) {
        if (where.formatId !== formatId || where.instance !== instance) continue;
        const homeKey = byHandle.get(handle);
        if (homeKey === undefined || hidden.has(homeKey)) return null;
        return homeKey;
      }
      return null;
    },
    place: (homeKey, handle) => {
      const taken = byHandle.get(handle);
      if (taken !== undefined && taken !== homeKey) return false;
      const existing = byKey.get(homeKey);
      if (existing !== undefined && existing !== handle) return false;
      byKey.set(homeKey, handle);
      byHandle.set(handle, homeKey);
      remember(homeKey, handle);
      return true;
    },
    move: (fromKey, toKey) => {
      const handle = byKey.get(fromKey);
      if (handle === undefined) return false;
      const occupant = byKey.get(toKey);
      if (occupant !== undefined && occupant !== handle) return false;
      byKey.delete(fromKey);
      byKey.set(toKey, handle);
      byHandle.set(handle, toKey);
      remember(toKey, handle);
      return true;
    },
    hide: (homeKey) => {
      const handle = byKey.get(homeKey);
      if (handle === undefined) return false;
      hidden.add(homeKey);
      instanceOf.delete(handle);
      return true;
    },
    placed: () => {
      let count = 0;
      for (const homeKey of byKey.keys()) if (!hidden.has(homeKey)) count += 1;
      return count;
    },
    keys: () => [...byKey.keys()],
  };
}
