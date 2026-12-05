import * as THREE from 'three';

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

  const refresh = (): void => {
    tapes.updateWorldMatrix(true, false);
    proxies = proxiesFromInstances(tapes, isLoaded);
    proxiesAt = performance.now();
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
    tapes.setMatrixAt(hoveredId, hoverBase);
    tapes.instanceMatrix.needsUpdate = true;
  };

  const setHover = (id: number | null): void => {
    if (id === hoveredId) return;
    restore();
    hoveredId = id;
    hoverStart = performance.now();
    if (id !== null) tapes.getMatrixAt(id, hoverBase);
    options.onHover?.(id);
  };

  const onPointerMove = (event: PointerEvent): void => {
    const rect = dom.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    if (proxiesAt < 0 || performance.now() - proxiesAt > 250) refresh();
    setHover(pickAt(x, y));
  };

  const onPointerDown = (event: PointerEvent): void => {
    const rect = dom.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    options.onPick?.(pickAt(x, y));
  };

  const onPointerLeave = (): void => setHover(null);

  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointerleave', onPointerLeave);

  return {
    hovered: () => hoveredId,
    setPointer: (x, y) => {
      setHover(pickAt(x, y));
    },
    pickAt,
    update: (nowMs) => {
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
      tapes.setMatrixAt(hoveredId, written);
      tapes.instanceMatrix.needsUpdate = true;
    },
    stats: () => ({ hovered: hoveredId, writes, lastLift, lastScale, reducedMotion }),
    dispose: () => {
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerleave', onPointerLeave);
    },
  };
}
