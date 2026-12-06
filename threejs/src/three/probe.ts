import * as THREE from 'three';
import { InkPass } from './ink';
import { applyToneMapping, createLightingRig } from './lighting';
import { buildRoomScene, loadPosterArt } from './room';
import { CassettePools } from './cassettes';
import { installInteraction, type DragState, type DropResult } from './interaction';
import { installInput, type InputState } from './input';
import { installHud } from './hud';
import { type TrayState } from './tray';
import { createSfx } from '../audio/sfx';
import { applyPreset } from './cameras';
import { installDebug } from './debug';
import { GAME_COLORS, SHELL, buildAtlas, loadAtlas, shellColor, shellForColorId } from './materials';
import {
  DIAGNOSTIC_CAMERAS,
  ROWS,
  SURFACES,
  SLOT_PITCH,
  SLOTS_PER_ROW,
  TAPE_D,
  TAPE_H,
  TAPE_W,
  slotWorld,
} from './layout';

export interface Legibility {
  camera: string;
  rowIndex: number;
  distanceM: number;
  pxPerMetre: number;
  tapeLongPx: number;
  tapeSpinePx: number;
  symbolPx: number;
  tapeAt900mmPx: number;
  symbolAt900mmPx: number;
  rect: { x: number; y: number; w: number; h: number };
}

/**
 * One lit tape face measured from rendered pixels. The shell is the instance
 * colour the tape was given; `rect` is where its centre landed on screen, so a
 * reader can reproduce the sample; `flatness` is the largest channel spread
 * inside the 3x3 window, which catches an edge or an occluder.
 */
export interface TapeSample {
  camera: string;
  shell: string;
  rect: { x: number; y: number; w: number; h: number };
  rgb: [number, number, number];
  pxHeight: number;
  flatness: number;
  /** Instance index the sample came from, so a wrong sample is traceable. */
  instance: number;
}

export interface ProbeHandle {
  cameras: string[];
  setCamera(name: string): void;
  setInkStrength(value: number): void;
  legibility(cameraName: string): Legibility;
  readingDistance(): { widthPx: number; distanceM: number; rect: { x: number; y: number; w: number; h: number } };
  readingSurface(): Record<string, unknown>;
  /** Diagnostic: hide or show one named object, for bisecting a frame. */
  setVisible(name: string, visible: boolean): boolean;
  /** Diagnostic: what the scene raycast hits at a client pixel, nearest first. */
  pickScene(x: number, y: number): Array<{ name: string; distance: number; point: number[] }>;
  /** Diagnostic: every named object in the scene, with its draw state. */
  sceneObjects(): Array<Record<string, unknown>>;
  paletteSample(): { rect: { x: number; y: number; w: number; h: number }; shell: string; rgb: [number, number, number] }[];
  tapeSample(cameraName?: string): TapeSample[];
  /**
   * Test hook for T-DEBUG: shift one tape instance so a test can prove the
   * debug surface reads the rendered mesh and not the layout config.
   */
  moveTapeInstance(index: number, offset: [number, number, number]): void;
  /** Instance centres straight off the mesh, for cross-checking the debug surface. */
  tapeCentres(): Array<[number, number, number]>;
  perimeterInk(
    rect: { x: number; y: number; w: number; h: number },
    margin?: number,
    tolerance?: number,
  ): { pixels: number; closest: number; at: { x: number; y: number } | null; scanned: number };
  bodyInk(
    rect: { x: number; y: number; w: number; h: number },
    inset?: number,
    tolerance?: number,
  ): { pixels: number; closest: number; at: { x: number; y: number } | null; scanned: number };
  hoverAt(x: number, y: number): number | null;
  hovered(): number | null;
  nudge(): { hovered: number | null; writes: number; lastLift: number; lastScale: number; reducedMotion: boolean };
  /** T2.3 drag lifecycle, driven from the pointer or straight from a test. */
  beginDrag(x: number, y: number): boolean;
  updateDrag(x: number, y: number): void;
  endDrag(): DropResult | null;
  cancelDrag(): void;
  drag(): DragState;
  /** T2.4: the input matrix's current state. */
  input(): InputState;
  /** Rows this page has seen a spine-pull out of, in order. */
  unfiled(): Array<{ row: number; slot: number }>;
  /** T2.3: what has been filed through a drop, in order. */
  filed(): Array<{ id: number; row: number; slot: number }>;
  /** T2.5 tray surface. */
  tray(): TrayState;
  trayHint(): string | null;
  trayLoad(id: number): 'loaded' | 'full' | 'already' | 'refused';
  doubleClickAt(x: number, y: number): { id: number; outcome: 'loaded' | 'full' | 'already' | 'refused' } | null;
  trayDragOut(slot: number, x: number, y: number): boolean;
  setBlocked(id: number, value: boolean): void;
  freeSlots(row: number): Array<{ row: number; slot: number }>;
  dropHeader(row: number): { filed: number[]; stayed: number[]; used: number; tray: TrayState } | null;
  /** One instance matrix straight off the mesh. */
  tapeMatrix(index: number): number[];
  /** The aim ray at a pointer position, for independent geometry checks. */
  rayAt(x: number, y: number): { origin: [number, number, number]; direction: [number, number, number] };
  /** World point to NDC, so a test can aim at a slot without guessing pixels. */
  project(x: number, y: number, z: number): [number, number] | null;
  /** The layout's rows, so a test can pick a visible one instead of guessing. */
  rows(): Array<{ index: number; wall: string; x: number; y: number; z0: number }>;
  /** A slot's world centre. */
  slotPoint(row: number, slot: number): [number, number, number] | null;
  /** Client pixels to NDC through the current canvas rect. */
  toNdc(clientX: number, clientY: number): [number, number];
  /** Park a slot's tape and mark the slot free, for a seating test. */
  vacateSlot(row: number, slot: number): number;
  labelInkStats(tolerance?: number): { count: number; rect: { x: number; y: number; w: number; h: number }; sample: [number, number, number] };
  /** Ink and printed-art ink from a single render and a single frame read. */
  frameStats(tolerance?: number): {
    ink: ReturnType<ProbeHandle['inkStats']>;
    labelInk: ReturnType<ProbeHandle['labelInkStats']>;
  };
  meanColor(rect: { x: number; y: number; w: number; h: number }): { rgb: [number, number, number]; pixels: number; counts: Record<string, number> };
  inkStrength(): number;
  setExposure(value: number): void;
  debugScene(): { shells: string[]; boards: number; tapes: number; shellCount: number; poolMeshes: number; tags: number; tail: number[][]; board0: number[] };
  readPixels(step?: number): { width: number; height: number; data: number[] };
  inkStats(): {
    darkest: [number, number, number];
    inkLikePixels: number;
    inkExactPixels: number;
    nearestInkDistance: number;
    distinctColors: number;
    luminanceSd: number;
    pixels: number;
  };
  ready: boolean;
}

/**
 * T1.2 look probe: room shell, one shelf row of 8 tapes, a desk stack, the
 * ink pass and the six approved cameras. It measures ink colour, palette
 * separation and tape legibility from rendered pixels; the real room arrives
 * in T1.6.
 */
export function bootProbe(container: HTMLElement): ProbeHandle {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight);
  applyToneMapping(renderer);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // No scene.background: the ink pass clears the scene target with the room
  // colour at alpha 0, so the background is tone-mapped like every surface.
  scene.background = null;
  const tapeScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.02, 60);

  // The rig and the tone curve live in `lighting.ts`, asserted by
  // `tests/unit/lighting.spec.ts` against the constants it exports.
  createLightingRig(scene);

  // The room (T1.6): shell, window, desk, both shelf walls, the bench and the
  // twelve props. It replaces the T1.2 placeholder floor, walls and desk, and
  // it owns the bay boards and the row labels.
  const room = buildRoomScene({ atlas: buildAtlas() });
  scene.add(room.group);
  const floor = room.group.getObjectByName('room-floor') as THREE.Mesh;
  const backWall = room.group.getObjectByName('wall-back') as THREE.Mesh;
  const rightWall = room.group.getObjectByName('wall-right') as THREE.Mesh;
  const desk = room.group.getObjectByName('desk-top') as THREE.Mesh;
  const boards = room.group.getObjectByName('shelf-boards') as THREE.InstancedMesh;
  const tags = room.labels as THREE.InstancedMesh;
  const skyMesh = room.group.getObjectByName('window-sky') as THREE.Mesh;

  // Baked contact AO quads: soft dark gradients where a prop meets the floor,
  // the "contact shadows" of room.gd:142-143. No SSAO anywhere in this build.
  const aoTexture = (() => {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2d context unavailable');
    const gradient = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.5);
    gradient.addColorStop(0, 'rgba(0,0,0,1)');
    gradient.addColorStop(0.55, 'rgba(0,0,0,0.55)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.NoColorSpace;
    return texture;
  })();

  // Alpha 0 keeps these in the lit path: the ink pass tone-maps them with the
  // floor they darken, and the art test never mistakes them for a label.
  const aoMaterial = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: aoTexture }, uStrength: { value: 0.3 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uStrength;
      varying vec2 vUv;
      void main() {
        float a = texture2D(uMap, vUv).a * uStrength;
        gl_FragColor = vec4(0.0, 0.0, 0.0, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const contactShadow = (cx: number, cz: number, sx: number, sz: number): void => {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), aoMaterial);
    quad.rotation.x = -Math.PI / 2;
    quad.position.set(cx, 0.004, cz);
    scene.add(quad);
  };
  contactShadow(-1.7, -1.5, 3.2, 1.7); // under the sorting table
  contactShadow(-3.15, -1.1, 1.1, 3.4); // base of the left shelf wall
  contactShadow(3.55, -0.9, 1.1, 3.4); // base of the right shelf wall

  // One tape per slot in every hosted row (the full 512), plus a desk stack.
  const stackLayers = 12;
  const standing = 6;
  const count = ROWS.length * SLOTS_PER_ROW + stackLayers + standing;
  // Every tape is drawn through the cassette pools (T1.4), so the debug surface,
  // the tests and the player read the same instances. The pool's capacity is the
  // probe scene's tape count, and instance index == tape id.
  const pools = new CassettePools({ capacity: count });
  const tapes = pools.shell;
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const faceQuaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  let index = 0;

  for (const row of ROWS) {
      for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
      const world = slotWorld(row, slot);
      matrix.compose(new THREE.Vector3(world.x, world.y, world.z), quaternion, scale);
      pools.writeMatrix(index, matrix);
      pools.writeColor(index, shellColor(row.group));
      index += 1;
    }
  }

  // The desk pile: a stack of tapes lying flat plus a short standing row.
  const deskTop = 0.82;
  for (let layer = 0; layer < stackLayers; layer += 1) {
    matrix.compose(
      new THREE.Vector3(-1.62 + layer * 0.002, deskTop + TAPE_H / 2 + layer * TAPE_H, -1.34 + layer * 0.0015),
      quaternion.setFromEuler(new THREE.Euler(0, 0.04 * layer, Math.PI / 2)),
      scale,
    );
    pools.writeMatrix(index, matrix);
    pools.writeColor(index, shellForColorId((layer + 2) % 8));
    index += 1;
  }
  for (let i = 0; i < standing; i += 1) {
    matrix.compose(
      new THREE.Vector3(-1.85, deskTop + TAPE_W / 2, -1.62 + i * SLOT_PITCH),
      faceQuaternion.setFromEuler(new THREE.Euler(0, 0, 0)),
      scale,
    );
    pools.writeMatrix(index, matrix);
    pools.writeColor(index, shellForColorId((i + 5) % 8));
    index += 1;
  }

  tapes.count = index;
  scene.add(pools.group);

  // T2.2: picking and hover on the real pool. A tape in the desk stack is
  // loaded while another layer rests on it; a seated tape never is. Instance
  // index is tape id in this scene, so the rule is a range check.
  const STACK_FIRST = ROWS.length * SLOTS_PER_ROW;
  const STACK_LAST = STACK_FIRST + stackLayers - 1;
  // T2.3: slots the drag may seat into. The probe fills every slot, so only a
  // slot a test has vacated is free - plus the held tape's own slot, which is
  // always free to it.
  const vacated = new Set<string>();
  // T2.5: tapes with a blocking defect. The probe has no model, so a test says
  // which tapes are blocked; the rule itself is the model's (OQ-3).
  const blocked = new Set<number>();
  // T2.3: what the page has filed, so a journey can be counted rather than
  // assumed. A filed tape leaves the free list and takes its slot.
  const filed: Array<{ id: number; row: number; slot: number }> = [];
  const hud = installHud(container);
  const slotKey = (row: number, slot: number): string => `${row}:${slot}`;
  const interaction = installInteraction({
    camera,
    dom: renderer.domElement,
    tapes,
    isLoaded: (id) => id >= STACK_FIRST && id < STACK_LAST,
    sfx: createSfx(),
    desk: { centre: SURFACES[0].centre, half: { x: SURFACES[0].half.x, z: SURFACES[0].half.z } },
    isSlotFree: (row, slot, from) =>
      (from !== null && from.row === row && from.slot === slot) || vacated.has(slotKey(row, slot)),
    onUnfile: (_id, row, slot) => unfiled.push({ row, slot }),
    onTrayChange: (state) => hud.tray(state, (id) => String(id)),
    onTrayHint: (text) => hud.hint(text),
    // A synthetic page veto, not the game's rule. The drop no longer consults
    // `canFile` at all: a damaged tape files like any other since T3.1a (the
    // user's 06:15 rule). What is left is the tray batch, which asks
    // `trayCanFile` and skips a tape it refuses, so `setBlocked` is how a test
    // exercises that skip without a model.
    canFile: (id) => !blocked.has(id),
    onFile: (id, row, slot) => {
      // The drag's own settle puts the instance at the slot; the page only has
      // to stop calling the slot free and count what landed.
      vacated.delete(slotKey(row, slot));
      filed.push({ id, row, slot });
      return true;
    },
    trayCanFile: (id) => !blocked.has(id),
    trayCanEnter: (id) => id >= 0 && id < tapes.count,
    // The input layer's mode follows the drag, whichever way the drag started:
    // a pointer or a test hook. Without this the matrix's Esc row cannot fire.
    onDragStart: () => input.send({ type: 'click', onTape: true }),
    onDragEnd: () => input.send({ type: 'release', target: 'none' }),
  });

  // T2.4: the input matrix, wired for what exists on this page. The drag's own
  // pointer handling stays in `installInteraction`; the input layer owns the
  // keys, and Esc reaches the drag through the `cancelDrag` effect.
  const unfiled: Array<{ row: number; slot: number }> = [];
  const input = installInput({
    dom: renderer.domElement,
    requestLock: () => {
      const target = renderer.domElement as HTMLElement & { requestPointerLock?: () => void };
      target.requestPointerLock?.();
    },
    onEvent: (_event, transition) => {
      if (transition.effects.includes('cancelDrag')) interaction.cancelDrag();
    },
  });
  // Mask scene: tapes as flat white, no tint, no shading, so `1 - mask` is a
  // clean 0/1 tape footprint for the line pass to dilate.
  const maskTapes = tapes.clone();
  (maskTapes as THREE.Mesh).material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  maskTapes.instanceColor = null;
  tapeScene.add(maskTapes);

  const ink = new InkPass(renderer, window.innerWidth, window.innerHeight, { background: '#e8d6b4' });

  // One implementation for every caller: the probe, the debug surface and (from
  // T2) the game move the camera through `applyPreset`, so a preset cannot
  // drift between them. An unknown name throws rather than silently framing
  // the first shot.
  const setCamera = (name: string): void => applyPreset(camera, name);
  setCamera('01_room');

  const renderFrame = (): void => ink.render(scene, camera, tapeScene);

  const legibility = (cameraName: string): Legibility => {
    const preset = DIAGNOSTIC_CAMERAS.find((entry) => entry.name === cameraName) ?? DIAGNOSTIC_CAMERAS[0];
    setCamera(cameraName);
    camera.updateMatrixWorld();
    const target = new THREE.Vector3(preset.lookAt[0], preset.lookAt[1], preset.lookAt[2]);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    // The tape a player is reading is the one nearest the camera target that is
    // actually in front of the camera, not whichever row happens to be index 0.
    let bestRow = ROWS[0];
    let bestScore = Infinity;
    for (const candidate of ROWS) {
      const middle = slotWorld(candidate, Math.floor(SLOTS_PER_ROW / 2));
      const point = new THREE.Vector3(middle.x, middle.y, middle.z);
      const depth = point.clone().sub(camera.position).dot(forward);
      if (depth <= 0.05) continue;
      const score = point.distanceTo(target);
      if (score < bestScore) {
        bestScore = score;
        bestRow = candidate;
      }
    }
    const world = slotWorld(bestRow, Math.floor(SLOTS_PER_ROW / 2));
    const centre = new THREE.Vector3(world.x, world.y, world.z);
    const distanceM = centre.distanceTo(camera.position);
    const box = new THREE.Box3(
      new THREE.Vector3(world.x - TAPE_D / 2, world.y - TAPE_W / 2, world.z - TAPE_H / 2),
      new THREE.Vector3(world.x + TAPE_D / 2, world.y + TAPE_W / 2, world.z + TAPE_H / 2),
    );
    const corners = [
      [box.min.x, box.min.y, box.min.z], [box.max.x, box.min.y, box.min.z],
      [box.min.x, box.max.y, box.min.z], [box.max.x, box.max.y, box.min.z],
      [box.min.x, box.min.y, box.max.z], [box.max.x, box.min.y, box.max.z],
      [box.min.x, box.max.y, box.max.z], [box.max.x, box.max.y, box.max.z],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z).project(camera));
    const xs = corners.map((p) => ((p.x + 1) / 2) * window.innerWidth);
    const ys = corners.map((p) => ((1 - p.y) / 2) * window.innerHeight);
    const widthPx = Math.max(...xs) - Math.min(...xs);
    const heightPx = Math.max(...ys) - Math.min(...ys);
    const pxPerMetre = window.innerHeight / 2 / (Math.tan((camera.fov * Math.PI) / 360) * distanceM);
    const tapeAt900mmPx = TAPE_W * (window.innerHeight / 2 / (Math.tan((camera.fov * Math.PI) / 360) * 0.9));
    return {
      camera: cameraName,
      rowIndex: bestRow.index,
      distanceM: Number(distanceM.toFixed(2)),
      pxPerMetre: Number(pxPerMetre.toFixed(0)),
      tapeLongPx: Number(Math.max(widthPx, heightPx).toFixed(2)),
      tapeSpinePx: Number(Math.min(widthPx, heightPx).toFixed(2)),
      symbolPx: Number((Math.max(widthPx, heightPx) * 0.62 * 0.62).toFixed(2)),
      tapeAt900mmPx: Number(tapeAt900mmPx.toFixed(1)),
      symbolAt900mmPx: Number((tapeAt900mmPx * 0.62 * 0.62).toFixed(1)),
      rect: {
        x: Math.round(Math.min(...xs)),
        y: Math.round(Math.min(...ys)),
        w: Math.round(Math.max(...xs) - Math.min(...xs)),
        h: Math.round(Math.max(...ys) - Math.min(...ys)),
      },
    };
  };

  /**
   * The eight gameplay shells as they actually render: for each shell, the
   * largest on-screen tape face carrying it, sampled at the face centre.
   *
   * T-PALETTE and T-LIGHT must measure lit surfaces, not a ShaderMaterial card
   * that emits `uColor` - a gate that measures the colour you typed is not
   * measuring the render. This projects real tape instances instead, so the
   * number that comes back has been through the rig, the tone curve and the
   * grade exactly like the picture.
   */
  const tapeSample = (cameraName?: string): TapeSample[] => {
    if (cameraName) setCamera(cameraName);
    const label = cameraName ?? 'current';
    renderFrame();
    const gl = renderer.getContext();
    const width = renderer.domElement.width;
    const height = renderer.domElement.height;
    const buffer = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    const scaleX = width / window.innerWidth;
    const scaleY = height / window.innerHeight;
    const m = new THREE.Matrix4();
    const colour = new THREE.Color();
    const centre = new THREE.Vector3();
    const top = new THREE.Vector3();
    const bottom = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const best = new Map<string, TapeSample>();
    for (let i = 0; i < tapes.count; i += 1) {
      tapes.getMatrixAt(i, m);
      centre.setFromMatrixPosition(m);
      tapes.getColorAt(i, colour);
      const shell = `#${colour.getHexString()}`;
      const at = centre.clone().project(camera);
      if (at.z > 1) continue;
      top.copy(centre).add(new THREE.Vector3(0, TAPE_W / 2, 0)).project(camera);
      bottom.copy(centre).add(new THREE.Vector3(0, -TAPE_W / 2, 0)).project(camera);
      const pxHeight = Math.abs(top.y - bottom.y) * 0.5 * height;
      if (pxHeight < 8) continue;
      const px = Math.round((at.x * 0.5 + 0.5) * window.innerWidth * scaleX);
      const py = Math.round((-at.y * 0.5 + 0.5) * window.innerHeight * scaleY);
      if (px < 4 || py < 4 || px >= width - 4 || py >= height - 4) continue;
      let sum = [0, 0, 0];
      let lo = [255, 255, 255];
      let hi = [0, 0, 0];
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const i4 = ((height - 1 - (py + dy)) * width + (px + dx)) * 4;
          for (let c = 0; c < 3; c += 1) {
            sum[c] += buffer[i4 + c];
            lo[c] = Math.min(lo[c], buffer[i4 + c]);
            hi[c] = Math.max(hi[c], buffer[i4 + c]);
          }
        }
      }
      const flatness = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
      if (flatness > 4) continue;
      // A tape's centre sits behind whatever tape is stacked above it, so the
      // projected point is not proof that this tape is the one on screen. Cast
      // through that point and keep the sample only when this instance is the
      // first thing the ray hits.
      //
      // The tags are a *separate* instanced mesh standing on the same face, so
      // testing `tapes` alone lets the ray pass while the pixel under the sample
      // is cream label paper: the sample then reports paper, not shell, and two
      // shells read from paper land within a few dE of each other. Test both
      // meshes and require this tape to be in front.
      raycaster.setFromCamera(new THREE.Vector2(at.x, at.y), camera);
      const hit = raycaster.intersectObjects([tapes, tags], false)[0];
      if (!hit || hit.object !== tapes || hit.instanceId !== i) continue;
      const previous = best.get(shell);
      if (previous && previous.pxHeight >= pxHeight) continue;
      best.set(shell, {
        camera: label,
        shell,
        rect: { x: px, y: py, w: 3, h: 3 },
        rgb: [Math.round(sum[0] / 9), Math.round(sum[1] / 9), Math.round(sum[2] / 9)] as [number, number, number],
        pxHeight: Math.round(pxHeight * 10) / 10,
        flatness,
        instance: i,
      });
    }
    return [...best.values()];
  };

  /**
   * Ink on a silhouette: every pixel in a `margin`-wide ring around `rect`,
   * compared with the approved line colour. A hull outline or a depth line
   * drawn on a tape shows up here; a single row through the middle does not
   * prove anything about the rest of the perimeter.
   */
  const perimeterInk = (
    rect: { x: number; y: number; w: number; h: number },
    margin = 3,
    tolerance = 6,
  ): { pixels: number; closest: number; at: { x: number; y: number } | null; scanned: number } => {
    renderFrame();
    const gl = renderer.getContext();
    const width = renderer.domElement.width;
    const height = renderer.domElement.height;
    const buffer = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    const ink = [44, 27, 21];
    const x0 = Math.max(0, Math.round(rect.x) - margin);
    const x1 = Math.min(width - 1, Math.round(rect.x + rect.w) + margin);
    const y0 = Math.max(0, Math.round(rect.y) - margin);
    const y1 = Math.min(height - 1, Math.round(rect.y + rect.h) + margin);
    let pixels = 0;
    let closest = 255;
    let at: { x: number; y: number } | null = null;
    let scanned = 0;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const inside = x > Math.round(rect.x) && x < Math.round(rect.x + rect.w) && y > Math.round(rect.y) && y < Math.round(rect.y + rect.h);
        if (inside) continue;
        const i = ((height - 1 - y) * width + x) * 4;
        const distance = Math.max(
          Math.abs(buffer[i] - ink[0]),
          Math.abs(buffer[i + 1] - ink[1]),
          Math.abs(buffer[i + 2] - ink[2]),
        );
        scanned += 1;
        if (distance < closest) {
          closest = distance;
          at = { x, y };
        }
        if (distance <= tolerance) pixels += 1;
      }
    }
    return { pixels, closest, at, scanned };
  };

  /**
   * Ink on a tape's own face. A hull outline (the `#2b1a12` backstop) or a
   * depth line drawn on a tape shows up as a rim just inside the silhouette,
   * which is what this scans: the rect inset by `inset` px, so the tape's own
   * antialiased boundary against the board is not counted as a line.
   *
   * The ring outside the silhouette is reported separately by `perimeterInk`
   * and is context, not a gate: at `04_shelf` a row is ~5 px wide, so a 3 px
   * ring is mostly shelf board and neighbouring geometry.
   */
  const bodyInk = (
    rect: { x: number; y: number; w: number; h: number },
    inset = 1,
    tolerance = 6,
  ): { pixels: number; closest: number; at: { x: number; y: number } | null; scanned: number } => {
    renderFrame();
    const gl = renderer.getContext();
    const width = renderer.domElement.width;
    const height = renderer.domElement.height;
    const buffer = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    const ink = [44, 27, 21];
    const x0 = Math.round(rect.x) + inset;
    const x1 = Math.round(rect.x + rect.w) - inset;
    const y0 = Math.round(rect.y) + inset;
    const y1 = Math.round(rect.y + rect.h) - inset;
    let pixels = 0;
    let closest = 255;
    let at: { x: number; y: number } | null = null;
    let scanned = 0;
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const i = ((height - 1 - y) * width + x) * 4;
        const distance = Math.max(
          Math.abs(buffer[i] - ink[0]),
          Math.abs(buffer[i + 1] - ink[1]),
          Math.abs(buffer[i + 2] - ink[2]),
        );
        scanned += 1;
        if (distance < closest) {
          closest = distance;
          at = { x, y };
        }
        if (distance <= tolerance) pixels += 1;
      }
    }
    return { pixels, closest, at, scanned };
  };

  const debugScene = () => {
    const m = new THREE.Matrix4();
    const pos: number[][] = [];
    for (let i = tapes.count - 4; i < tapes.count; i += 1) {
      tapes.getMatrixAt(i, m);
      const v = new THREE.Vector3().setFromMatrixPosition(m);
      pos.push([Number(v.x.toFixed(3)), Number(v.y.toFixed(3)), Number(v.z.toFixed(3))]);
    }
    const shellSet = new Set<string>();
    const instanceColour = new THREE.Color();
    for (let i = 0; i < tapes.count; i += 1) {
      tapes.getColorAt(i, instanceColour);
      shellSet.add(`#${instanceColour.getHexString()}`);
    }
    // `tapes` is the shell pool; `poolMeshes` counts every pool mesh in the
    // group, so the suite can prove `boxes()` reads the shell alone.
    const poolMeshes = pools.group.children.filter((child) => child instanceof THREE.InstancedMesh).length;
    return { shells: [...shellSet].sort(), boards: boards.count, tapes: tapes.count, shellCount: pools.shell.count, poolMeshes, tags: tags.count, tail: pos, board0: (() => { const v = new THREE.Vector3(); boards.getMatrixAt(0, m); v.setFromMatrixPosition(m); return [v.x, v.y, v.z]; })() };
  };

  /**
   * One render, one full-frame read. Every pixel gate reads through this, so a
   * measurement that needs two statistics from the same frame does not render
   * and read twice (the independent verifier could not run the ink, palette and
   * legibility gates inside its cap at the old cost).
   */
  const readBuffer = (): { width: number; height: number; buffer: Uint8Array } => {
    renderFrame();
    const gl = renderer.getContext();
    const width = renderer.domElement.width;
    const height = renderer.domElement.height;
    const buffer = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    return { width, height, buffer };
  };

  const decimate = (
    frame: { width: number; height: number; buffer: Uint8Array },
    step: number,
  ): { width: number; height: number; data: number[] } => {
    const { width, height, buffer } = frame;
    const data: number[] = [];
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const i = (y * width + x) * 4;
        data.push(buffer[i], buffer[i + 1], buffer[i + 2]);
      }
    }
    return { width: Math.ceil(width / step), height: Math.ceil(height / step), data };
  };

  const readPixels = (step = 4): { width: number; height: number; data: number[] } => decimate(readBuffer(), step);

  const inkStatsFrom = (frame: { width: number; height: number; buffer: Uint8Array }) => {
    const { data } = decimate(frame, 2);
    let darkest: [number, number, number] = [255, 255, 255];
    let darkestLum = 1e9;
    let inkLikePixels = 0;
    let inkExactPixels = 0;
    let nearestInkDistance = 255;
    const colors = new Set<number>();
    let sum = 0;
    let sumSquares = 0;
    let pixels = 0;
    for (let i = 0; i < data.length; i += 3) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      colors.add((r << 16) | (g << 8) | b);
      const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luminance < darkestLum) {
        darkestLum = luminance;
        darkest = [r, g, b];
      }
      const distance = Math.max(Math.abs(r - 0x2c), Math.abs(g - 0x1b), Math.abs(b - 0x15));
      if (distance <= 8) inkLikePixels += 1;
      if (distance <= 2) inkExactPixels += 1;
      if (distance < nearestInkDistance) nearestInkDistance = distance;
      sum += luminance;
      sumSquares += luminance * luminance;
      pixels += 1;
    }
    const mean = sum / pixels;
    return {
      darkest,
      inkLikePixels,
      inkExactPixels,
      nearestInkDistance,
      distinctColors: colors.size,
      luminanceSd: Number(Math.sqrt(sumSquares / pixels - mean * mean).toFixed(2)),
      pixels,
    };
  };

  const inkStats = () => inkStatsFrom(readBuffer());

  // Palette card: the eight gameplay shells as flat quads 0.40 m in front of
  // the 01_room camera. They render through the same ACES + sRGB + grade
  // pipeline as everything else, so T-PALETTE is measured on rendered pixels
  // with a recorded rectangle per shell.
  const paletteCard = new THREE.Group();
  const paletteRects: { group: number; shell: string; x: number; y: number; w: number; h: number }[] = [];
  GAME_COLORS.forEach((shellIndex, i) => {
    // Linear colour, alpha 0: the card is measured through ACES and the grade,
    // exactly like a lit surface, not treated as printed art.
    const material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(SHELL[shellIndex]) } },
      vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 0.0); }',
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), material);
    mesh.name = `palette-${i}`;
    mesh.userData.group = i;
    paletteCard.add(mesh);
    void shellIndex;
  });
  paletteCard.visible = false;
  scene.add(paletteCard);

  const layoutPaletteCard = (): void => {
    paletteRects.length = 0;
    setCamera('01_room');
    camera.updateMatrixWorld();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const distance = 0.4;
    const spacing = 0.055;
    paletteCard.position.copy(camera.position).addScaledVector(forward, distance);
    paletteCard.quaternion.copy(camera.quaternion);
    paletteCard.children.forEach((child, i) => {
      child.position.copy(right).multiplyScalar((i - 3.5) * spacing).addScaledVector(up, 0.0);
      child.quaternion.identity();
    });
    paletteCard.updateMatrixWorld(true);
    paletteCard.children.forEach((child) => {
      const mesh = child as THREE.Mesh;
      const box = new THREE.Box3().setFromObject(mesh);
      const corners = [
        [box.min.x, box.min.y, box.min.z], [box.max.x, box.min.y, box.min.z],
        [box.min.x, box.max.y, box.min.z], [box.max.x, box.max.y, box.min.z],
        [box.min.x, box.min.y, box.max.z], [box.max.x, box.min.y, box.max.z],
        [box.min.x, box.max.y, box.max.z], [box.max.x, box.max.y, box.max.z],
      ].map(([x, y, z]) => new THREE.Vector3(x, y, z).project(camera));
      const xs = corners.map((p) => ((p.x + 1) / 2) * window.innerWidth);
      const ys = corners.map((p) => ((1 - p.y) / 2) * window.innerHeight);
      const inset = 4;
      paletteRects.push({
        group: mesh.userData.group as number,
        shell: `#${(new THREE.Color(SHELL[GAME_COLORS[mesh.userData.group as number]]).getHexString())}`,
        x: Math.round(Math.min(...xs) + inset),
        y: Math.round(Math.min(...ys) + inset),
        w: Math.max(2, Math.round(Math.max(...xs) - Math.min(...xs) - inset * 2)),
        h: Math.max(2, Math.round(Math.max(...ys) - Math.min(...ys) - inset * 2)),
      });
    });
  };

  /**
   * Measured tape width at the 0.9 m reading distance. Puts a camera 0.9 m
   * square in front of one tape, renders, and counts the contiguous run of
   * tape pixels down the centre column. This is a pixel measurement, not the
   * projection arithmetic the old budget used.
   */
  const readingDistance = (): { widthPx: number; distanceM: number; rect: { x: number; y: number; w: number; h: number } } => {
    const preset = DIAGNOSTIC_CAMERAS.find((entry) => entry.name === '04_shelf')!;
    const target = new THREE.Vector3(preset.lookAt[0], preset.lookAt[1], preset.lookAt[2]);
    let bestRow = ROWS[0];
    let bestScore = Infinity;
    for (const candidate of ROWS) {
      const middle = slotWorld(candidate, 3);
      const score = new THREE.Vector3(middle.x, middle.y, middle.z).distanceTo(target);
      if (score < bestScore) { bestScore = score; bestRow = candidate; }
    }
    const tape = slotWorld(bestRow, 3);
    const intoRoom = bestRow.wall === 'right' ? -1 : 1;
    camera.position.set(tape.x + intoRoom * 0.9, tape.y, tape.z);
    camera.fov = 46;
    camera.updateProjectionMatrix();
    camera.lookAt(new THREE.Vector3(tape.x, tape.y, tape.z));
    camera.updateMatrixWorld();
    renderFrame();

    const gl = renderer.getContext();
    const width = renderer.domElement.width;
    const height = renderer.domElement.height;
    const buffer = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    const cx = Math.round(width / 2);
    // Render the same camera twice, once with the tapes hidden, and count the
    // rows where the two frames differ: that is the tape's pixel height.
    const withTapes = buffer.slice();
    tapes.visible = false;
    tags.visible = false;
    renderFrame();
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    tapes.visible = true;
    tags.visible = true;
    renderFrame();
    // Longest contiguous run of strongly differing pixels in the centre column:
    // hiding the tapes also lifts soft shadow and AO on the board, so only a
    // large difference counts as tape.
    let top = -1;
    let bottom = -1;
    let runStart = -1;
    let bestLen = 0;
    for (let y = 0; y <= height; y += 1) {
      let hit = false;
      if (y < height) {
        const i = (y * width + cx) * 4;
        const diff = Math.abs(withTapes[i] - buffer[i]) + Math.abs(withTapes[i + 1] - buffer[i + 1]) + Math.abs(withTapes[i + 2] - buffer[i + 2]);
        hit = diff > 60;
      }
      if (hit && runStart < 0) runStart = y;
      if (!hit && runStart >= 0) {
        if (y - runStart > bestLen) { bestLen = y - runStart; top = runStart; bottom = y - 1; }
        runStart = -1;
      }
    }
    const widthPx = top >= 0 ? bottom - top + 1 : 0;
    return {
      widthPx,
      distanceM: 0.9,
      rect: { x: cx - 2, y: Math.max(0, height - 1 - bottom), w: 5, h: widthPx },
    };
  };

  /**
   * What the reading camera actually sees, in pixels and in millimetres. The
   * 0.9 m rig reports a 16 px vertical run on a tape that is 92 mm tall and
   * 15.75 mm thick, which is the opposite of what a camera looking along x
   * should see; this reports the projected box, both runs, and whether any
   * cream label paper is in frame, so the rig's number is explained rather than
   * left standing.
   */
  const readingSurface = (): Record<string, unknown> => {
    const measured = readingDistance();
    const preset = DIAGNOSTIC_CAMERAS.find((entry) => entry.name === '04_shelf')!;
    const target = new THREE.Vector3(preset.lookAt[0], preset.lookAt[1], preset.lookAt[2]);
    let bestRow = ROWS[0];
    let bestScore = Infinity;
    for (const candidate of ROWS) {
      const middle = slotWorld(candidate, 3);
      const score = new THREE.Vector3(middle.x, middle.y, middle.z).distanceTo(target);
      if (score < bestScore) {
        bestScore = score;
        bestRow = candidate;
      }
    }
    const tape = slotWorld(bestRow, 3);
    // The camera is already at the reading position; project the seated box's
    // eight corners to get the on-screen extent of the surface it faces.
    const corners: Array<[number, number, number]> = [];
    for (const dx of [-TAPE_D / 2, TAPE_D / 2]) {
      for (const dy of [-TAPE_W / 2, TAPE_W / 2]) {
        for (const dz of [-TAPE_H / 2, TAPE_H / 2]) corners.push([tape.x + dx, tape.y + dy, tape.z + dz]);
      }
    }
    const projected = corners.map(([x, y, z]) => {
      const p = new THREE.Vector3(x, y, z).project(camera);
      return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
    });
    const box = {
      x: Math.min(...projected.map((p) => p.x)),
      y: Math.min(...projected.map((p) => p.y)),
      w: Math.max(...projected.map((p) => p.x)) - Math.min(...projected.map((p) => p.x)),
      h: Math.max(...projected.map((p) => p.y)) - Math.min(...projected.map((p) => p.y)),
    };

    renderFrame();
    const gl = renderer.getContext();
    const width = renderer.domElement.width;
    const height = renderer.domElement.height;
    const withTapes = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, withTapes);
    tapes.visible = false;
    tags.visible = false;
    renderFrame();
    const without = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, without);
    tapes.visible = true;
    tags.visible = true;
    renderFrame();

    const differs = (x: number, y: number): boolean => {
      const i = ((height - 1 - y) * width + x) * 4;
      return Math.abs(withTapes[i] - without[i]) + Math.abs(withTapes[i + 1] - without[i + 1]) + Math.abs(withTapes[i + 2] - without[i + 2]) > 60;
    };
    const cx = Math.round(box.x + box.w / 2);
    const cy = Math.round(box.y + box.h / 2);
    const runAt = (horizontal: boolean): number => {
      let best = 0;
      let run = 0;
      const limit = horizontal ? width : height;
      for (let i = 0; i < limit; i += 1) {
        const hit = horizontal ? differs(i, cy) : differs(cx, i);
        run = hit ? run + 1 : 0;
        if (run > best) best = run;
      }
      return best;
    };
    // Cream label paper anywhere in the projected box.
    let creamPx = 0;
    for (let y = Math.max(0, Math.round(box.y)); y < Math.min(height, Math.round(box.y + box.h)); y += 1) {
      for (let x = Math.max(0, Math.round(box.x)); x < Math.min(width, Math.round(box.x + box.w)); x += 1) {
        const i = ((height - 1 - y) * width + x) * 4;
        if (Math.abs(withTapes[i] - 246) <= 6 && Math.abs(withTapes[i + 1] - 236) <= 6 && Math.abs(withTapes[i + 2] - 216) <= 6) creamPx += 1;
      }
    }
    return {
      cameraPosition: camera.position.toArray().map((v) => Number(v.toFixed(3))),
      slot: [Number(tape.x.toFixed(3)), Number(tape.y.toFixed(3)), Number(tape.z.toFixed(3))],
      row: bestRow.index,
      wall: bestRow.wall,
      fov: camera.fov,
      tapeMm: [TAPE_D * 1000, TAPE_W * 1000, TAPE_H * 1000],
      projectedBox: { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.w), h: Math.round(box.h) },
      verticalRunPx: measured.widthPx,
      verticalRunAtCentreColumn: runAt(false),
      horizontalRunAtCentreRow: runAt(true),
      creamPxInBox: creamPx,
      readingRect: measured.rect,
    };
  };

  /** Show the palette card, render one frame, sample each shell's centre. */
  const paletteSample = (): { rect: { x: number; y: number; w: number; h: number }; shell: string; rgb: [number, number, number] }[] => {
    paletteCard.visible = true;
    layoutPaletteCard();
    renderFrame();
    const gl = renderer.getContext();
    const width = renderer.domElement.width;
    const height = renderer.domElement.height;
    const buffer = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    const scale = width / window.innerWidth;
    const result = paletteRects.map((rect) => {
      const cx = Math.round((rect.x + rect.w / 2) * scale);
      const cy = Math.round((rect.y + rect.h / 2) * scale);
      const i = ((height - 1 - cy) * width + cx) * 4;
      return {
        rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h },
        shell: rect.shell,
        rgb: [buffer[i], buffer[i + 1], buffer[i + 2]] as [number, number, number],
      };
    });
    paletteCard.visible = false;
    renderFrame();
    return result;
  };

  /**
   * Printed-art ink: pixels within `tolerance` of #2C1B15 that sit next to
   * cream label paper. Returns the count and a 13x13 sample rectangle around
   * the first hit, so the assertion records where it looked.
   */
  const labelInkFrom = (
    frame: { width: number; height: number; buffer: Uint8Array },
    tolerance: number,
  ): { count: number; rect: { x: number; y: number; w: number; h: number }; sample: [number, number, number] } => {
    const { width, height, buffer } = frame;
    const ink = [44, 27, 21];
    const cream = [246, 236, 216];
    const near = (i: number, target: number[], tol: number): boolean =>
      Math.abs(buffer[i] - target[0]) <= tol &&
      Math.abs(buffer[i + 1] - target[1]) <= tol &&
      Math.abs(buffer[i + 2] - target[2]) <= tol;
    let count = 0;
    let first: [number, number] | null = null;
    // Two passes: collect ink-exact pixels first (few thousand), then check
    // only their neighbourhoods. A full 5x5 scan of every pixel is too slow at
    // 1080p to finish inside a test timeout.
    const hits: number[] = [];
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (near((y * width + x) * 4, ink, tolerance)) hits.push(y * width + x);
      }
    }
    for (const index of hits) {
      const x = index % width;
      const y = (index - x) / width;
      if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) continue;
      let creamNear = false;
      for (let dy = -2; dy <= 2 && !creamNear; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          if (near(((y + dy) * width + (x + dx)) * 4, cream, 6)) { creamNear = true; break; }
        }
      }
      if (!creamNear) continue;
      count += 1;
      if (!first) first = [x, y];
    }
    // `first[1]` is a buffer row (readPixels is bottom-up); every rect this
    // probe reports is top-down, which is what `meanColor`, `bodyInk` and
    // `perimeterInk` consume. Recording the raw buffer row here handed out a
    // rectangle holding no ink at all (found by the independent verifier,
    // 2026-12-05: y=28 where the true top-down row was 759).
    const rect = first
      ? { x: Math.max(0, first[0] - 6), y: Math.max(0, height - 1 - first[1] - 6), w: 13, h: 13 }
      : { x: 0, y: 0, w: 0, h: 0 };
    const at = first ? (first[1] * width + first[0]) * 4 : 0;
    const sample: [number, number, number] = first
      ? [buffer[at], buffer[at + 1], buffer[at + 2]]
      : [0, 0, 0];
    return { count, rect, sample };
  };

  const labelInkStats = (tolerance = 2) =>
    labelInkFrom(readBuffer(), tolerance);

  /** Ink and printed-art ink from one frame: one render, one read, both gates. */
  const frameStats = (tolerance = 2) => {
    const frame = readBuffer();
    return { ink: inkStatsFrom(frame), labelInk: labelInkFrom(frame, tolerance) };
  };

  /** Mean colour and pixel count inside a screen rectangle (top-left origin). */
  const meanColor = (rect: { x: number; y: number; w: number; h: number }): { rgb: [number, number, number]; pixels: number; counts: Record<string, number> } => {
    renderFrame();
    const gl = renderer.getContext();
    const width = renderer.domElement.width;
    const height = renderer.domElement.height;
    const buffer = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    const scale = width / window.innerWidth;
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    const counts: Record<string, number> = {};
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        const sx = Math.round(x * scale);
        const sy = Math.round(y * scale);
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
        const i = ((height - 1 - sy) * width + sx) * 4;
        r += buffer[i]; g += buffer[i + 1]; b += buffer[i + 2];
        n += 1;
        const key = `${buffer[i]},${buffer[i + 1]},${buffer[i + 2]}`;
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    return {
      rgb: [Math.round(r / Math.max(n, 1)), Math.round(g / Math.max(n, 1)), Math.round(b / Math.max(n, 1))],
      pixels: n,
      counts,
    };
  };

  const onResize = (): void => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    ink.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  renderer.setAnimationLoop(() => {
    interaction.update(performance.now());
    renderFrame();
  });

  /**
   * Test hook: shift one tape's instance matrix. `debug.spec.ts` moves a tape
   * and reads its box back through `__TIDY_DEBUG__.tapeBox()`, which can only
   * change if the surface is reading the mesh.
   */
  const moveTapeInstance = (index: number, offset: [number, number, number]): void => {
    const matrix = new THREE.Matrix4();
    tapes.getMatrixAt(index, matrix);
    const position = new THREE.Vector3().setFromMatrixPosition(matrix);
    position.add(new THREE.Vector3(...offset));
    matrix.setPosition(position);
    pools.writeMatrix(index, matrix);
  };

  const tapeCentres = (): Array<[number, number, number]> => {
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const out: Array<[number, number, number]> = [];
    for (let i = 0; i < tapes.count; i += 1) {
      tapes.getMatrixAt(i, matrix);
      position.setFromMatrixPosition(matrix);
      out.push([position.x, position.y, position.z]);
    }
    return out;
  };

  installDebug({
    scene,
    renderer,
    camera,
    tapes,
    boards,
    surfaces: new Map<string, THREE.Object3D>([
      ['floor', floor],
      ['backWall', backWall],
      ['rightWall', rightWall],
      ['desk', desk],
    ]),
    setCamera,
  });

  const handle: ProbeHandle = {
    cameras: DIAGNOSTIC_CAMERAS.map((entry) => entry.name),
    setCamera,
    setInkStrength: (value: number) => ink.setStrength(value),
    setExposure: (value: number) => ink.setExposure(value),
    legibility,
    paletteSample,
    readingDistance,
    readingSurface,
    setVisible: (name: string, visible: boolean) => {
      let found = false;
      scene.traverse((object) => {
        if (object.name === name) {
          object.visible = visible;
          found = true;
        }
      });
      return found;
    },
    pickScene: (x: number, y: number) => {
      camera.updateMatrixWorld(true);
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      return raycaster
        .intersectObjects(scene.children, true)
        .slice(0, 6)
        .map((hit) => ({
          name: hit.object.name || hit.object.type,
          distance: Number(hit.distance.toFixed(3)),
          point: hit.point.toArray().map((v) => Number(v.toFixed(3))),
        }));
    },
    sceneObjects: () => {
      const out: Array<Record<string, unknown>> = [];
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh & { count?: number; material?: THREE.Material & { type?: string; transparent?: boolean; opacity?: number; depthWrite?: boolean; color?: THREE.Color } };
        if (!mesh.name) return;
        out.push({
          name: mesh.name,
          type: mesh.type,
          visible: mesh.visible,
          count: mesh.count ?? null,
          material: mesh.material?.type ?? null,
          transparent: mesh.material?.transparent ?? null,
          opacity: mesh.material?.opacity ?? null,
          depthWrite: mesh.material?.depthWrite ?? null,
          color: mesh.material?.color ? `#${mesh.material.color.getHexString()}` : null,
          position: mesh.position.toArray().map((v) => Number(v.toFixed(3))),
          scale: mesh.scale.toArray().map((v) => Number(v.toFixed(3))),
        });
      });
      return out;
    },
    labelInkStats,
    frameStats,
    hoverAt: (x: number, y: number) => {
      interaction.setPointer(x, y);
      return interaction.hovered();
    },
    hovered: () => interaction.hovered(),
    nudge: () => interaction.stats(),
    beginDrag: (x: number, y: number) => interaction.beginDrag(x, y),
    updateDrag: (x: number, y: number) => interaction.updateDrag(x, y),
    endDrag: () => interaction.endDrag(),
    cancelDrag: () => interaction.cancelDrag(),
    drag: () => interaction.dragState(),
    input: () => input.state(),
    unfiled: () => [...unfiled],
    filed: () => [...filed],
    tray: () => interaction.trayState(),
    trayHint: () => hud.hintText(),
    trayLoad: (id: number) => interaction.trayLoad(id),
    doubleClickAt: (x: number, y: number) => {
      const id = interaction.pickAt(x, y);
      return id === null ? null : { id, outcome: interaction.trayLoad(id) };
    },
    trayDragOut: (slot: number, x: number, y: number) => interaction.trayDragOut(slot, x, y),
    setBlocked: (id: number, value: boolean) => {
      if (value) blocked.add(id);
      else blocked.delete(id);
    },
    freeSlots: (row: number) => {
      const out: Array<{ row: number; slot: number }> = [];
      for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
        if (vacated.has(slotKey(row, slot))) out.push({ row, slot });
      }
      return out;
    },
    dropHeader: (row: number) => {
      const free: number[] = [];
      for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
        if (vacated.has(slotKey(row, slot))) free.push(slot);
      }
      const found = ROWS.find((entry) => entry.index === row);
      if (!found) return null;
      return interaction.trayBatch({
        free: free.length,
        place: (tapeId, order) => {
          const slot = free[order];
          if (slot === undefined) return;
          const world = slotWorld(found, slot);
          pools.writeMatrix(
            tapeId,
            new THREE.Matrix4().compose(
              new THREE.Vector3(world.x, world.y, world.z),
              new THREE.Quaternion(),
              new THREE.Vector3(1, 1, 1),
            ),
          );
        },
      });
    },
    tapeMatrix: (index: number) => {
      const matrix = new THREE.Matrix4();
      tapes.getMatrixAt(index, matrix);
      return matrix.elements.slice();
    },
    rayAt: (x: number, y: number) => {
      camera.updateMatrixWorld(true);
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      return {
        origin: raycaster.ray.origin.toArray() as [number, number, number],
        direction: raycaster.ray.direction.toArray() as [number, number, number],
      };
    },
    project: (x: number, y: number, z: number) => {
      camera.updateMatrixWorld(true);
      const point = new THREE.Vector3(x, y, z);
      // A point behind the camera projects to a mirrored NDC that reads as on
      // screen. Return null instead, so no caller can aim at a projection the
      // camera cannot see (2026-12-06: this cost three failing e2e tests and a
      // wrong diagnosis).
      const view = point.clone().applyMatrix4(camera.matrixWorldInverse);
      if (!(view.z < -camera.near)) return null;
      const ndc = point.project(camera);
      return [ndc.x, ndc.y];
    },
    rows: () => ROWS.map((row) => ({ index: row.index, wall: row.wall, x: row.x, y: row.y, z0: row.z0 })),
    slotPoint: (row: number, slot: number) => {
      const found = ROWS.find((entry) => entry.index === row);
      if (!found) return null;
      const world = slotWorld(found, slot);
      return [world.x, world.y, world.z];
    },
    toNdc: (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      return [
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      ];
    },
    vacateSlot: (row: number, slot: number) => {
      const index = row * SLOTS_PER_ROW + slot;
      const parked = new THREE.Matrix4().compose(
        new THREE.Vector3(0, -10, 0),
        new THREE.Quaternion(),
        new THREE.Vector3(0, 0, 0),
      );
      pools.writeMatrix(index, parked);
      vacated.add(slotKey(row, slot));
      return index;
    },
    meanColor,
    inkStrength: () => ink.strength,
    tapeSample,
    moveTapeInstance,
    tapeCentres,
    perimeterInk,
    bodyInk,
    debugScene,
    readPixels,
    inkStats,
    ready: false,
  };
  (window as unknown as { __probe: ProbeHandle }).__probe = handle;
  // The approved tag atlas replaces the procedural fallback as soon as it
  // loads; nothing measures or screenshots until it has.
  const atlas = loadAtlas()
    .then((texture) => {
      (tags.material as THREE.ShaderMaterial).uniforms.uAtlas.value = texture;
    })
    .catch(() => undefined);
  // The window backdrop: the approved sunset photo, swapped in over the drawn
  // fallback. `ready` waits for it so no measurement is taken on a half-built
  // window (LESSONS 6).
  const sky = new Promise<void>((resolve) => {
    new THREE.TextureLoader().load(
      '/room/window_sunset.jpg',
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        const material = skyMesh.material as THREE.MeshBasicMaterial;
        material.map = texture;
        material.needsUpdate = true;
        resolve();
      },
      undefined,
      () => resolve(),
    );
  });
  const poster = loadPosterArt(room.group);
  Promise.all([atlas, sky, poster]).then(() => {
    handle.ready = true;
  });
  return handle;
}
