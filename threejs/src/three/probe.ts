import * as THREE from 'three';
import { InkPass } from './ink';
import { buildAtlas, labelCellOffset, labelMaterial, shellColor, toonMaterial } from './materials';
import {
  BAYS,
  BOARD_TOP,
  DIAGNOSTIC_CAMERAS,
  ROOM,
  ROWS,
  ROW_LEN,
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
}

export interface ProbeHandle {
  cameras: string[];
  setCamera(name: string): void;
  setInkStrength(value: number): void;
  legibility(cameraName: string): Legibility;
  debugScene(): { boards: number; tapes: number; tags: number; tail: number[][]; board0: number[] };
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
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8d6b4');
  const tapeScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.02, 60);

  const sun = new THREE.DirectionalLight('#ffd9a0', 2.6);
  sun.position.set(-2.2, 3.4, 2.4);
  scene.add(sun);
  scene.add(new THREE.AmbientLight('#c08a3e', 0.75));

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.halfX * 2, ROOM.halfZ * 2), toonMaterial({ color: '#c2ae98' }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.halfX * 2, ROOM.height), toonMaterial({ color: '#e8d6b4' }));
  backWall.position.set(0, ROOM.height / 2, -ROOM.halfZ);
  scene.add(backWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.halfZ * 2, ROOM.height), toonMaterial({ color: '#e0cdb2' }));
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(ROOM.halfX, ROOM.height / 2, 0);
  scene.add(rightWall);

  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.06, 1.2), toonMaterial({ color: '#a9683c' }));
  desk.position.set(-1.7, 0.79, -1.5);
  scene.add(desk);

  // Shelf boards, one per bay, every position derived from the layout.
  const boardGeometry = new THREE.BoxGeometry(0.2, BOARD_TOP, ROW_LEN + 0.1);
  const boards = new THREE.InstancedMesh(boardGeometry, toonMaterial({ color: '#7a4a30' }), BAYS.length);
  const boardMatrix = new THREE.Matrix4();
  const boardQuat = new THREE.Quaternion();
  const unitScale = new THREE.Vector3(1, 1, 1);
  BAYS.forEach((bay, i) => {
    const intoRoom = bay.wall === 'right' ? 1 : -1;
    boardMatrix.compose(
      new THREE.Vector3(bay.x + intoRoom * 0.05, bay.y - TAPE_W / 2 - BOARD_TOP / 2, bay.z0 + ((SLOTS_PER_ROW - 1) * SLOT_PITCH) / 2),
      boardQuat,
      unitScale,
    );
    boards.setMatrixAt(i, boardMatrix);
  });
  scene.add(boards);

  // One tape per slot in every hosted row (the full 512), plus a desk stack.
  const stackLayers = 12;
  const standing = 6;
  const count = ROWS.length * SLOTS_PER_ROW + stackLayers + standing;
  const tapeGeometry = new THREE.BoxGeometry(TAPE_D, TAPE_W, TAPE_H);
  const tapes = new THREE.InstancedMesh(tapeGeometry, toonMaterial({ color: '#ffffff' }), count);
  tapes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // Symbols live on the cream row tag at the row start (`tape_manager.gd`
  // `_add_row_tag`), 0.150 x 0.0625 m, not on every spine.
  const tagGeometry = new THREE.PlaneGeometry(0.15, 0.0625);
  const tags = new THREE.InstancedMesh(tagGeometry, labelMaterial(buildAtlas()), ROWS.length);
  const labelOffset = new Float32Array(ROWS.length * 2);

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const faceQuaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  let index = 0;

  for (const row of ROWS) {
      for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
      const world = slotWorld(row, slot);
      matrix.compose(new THREE.Vector3(world.x, world.y, world.z), quaternion, scale);
      tapes.setMatrixAt(index, matrix);
      tapes.setColorAt(index, shellColor(row.group));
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
    tapes.setMatrixAt(index, matrix);
    tapes.setColorAt(index, shellColor((layer + 2) % 8));
    index += 1;
  }
  for (let i = 0; i < standing; i += 1) {
    matrix.compose(
      new THREE.Vector3(-1.85, deskTop + TAPE_W / 2, -1.62 + i * SLOT_PITCH),
      faceQuaternion.setFromEuler(new THREE.Euler(0, 0, 0)),
      scale,
    );
    tapes.setMatrixAt(index, matrix);
    tapes.setColorAt(index, shellColor((i + 5) % 8));
    index += 1;
  }

  ROWS.forEach((row, i) => {
    const intoRoom = row.wall === 'right' ? -1 : 1;
    matrix.compose(
      new THREE.Vector3(row.x + intoRoom * 0.16, row.y - TAPE_W * 0.32, row.z0 - 0.032),
      quaternion.setFromEuler(new THREE.Euler(0, (intoRoom * Math.PI) / 2, 0)),
      scale,
    );
    tags.setMatrixAt(i, matrix);
    labelOffset.set(labelCellOffset(row.group), i * 2);
  });
  tags.geometry.setAttribute('aUvOffset', new THREE.InstancedBufferAttribute(labelOffset, 2));
  tapes.count = index;
  scene.add(tapes, tags);
  tapeScene.add(tapes.clone());

  const ink = new InkPass(renderer, window.innerWidth, window.innerHeight);

  const setCamera = (name: string): void => {
    const preset = DIAGNOSTIC_CAMERAS.find((entry) => entry.name === name) ?? DIAGNOSTIC_CAMERAS[0];
    camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
    camera.fov = preset.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(new THREE.Vector3(preset.lookAt[0], preset.lookAt[1], preset.lookAt[2]));
  };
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
    };
  };

  const debugScene = () => {
    const m = new THREE.Matrix4();
    const pos: number[][] = [];
    for (let i = tapes.count - 4; i < tapes.count; i += 1) {
      tapes.getMatrixAt(i, m);
      const v = new THREE.Vector3().setFromMatrixPosition(m);
      pos.push([Number(v.x.toFixed(3)), Number(v.y.toFixed(3)), Number(v.z.toFixed(3))]);
    }
    return { boards: boards.count, tapes: tapes.count, tags: tags.count, tail: pos, board0: (() => { const v = new THREE.Vector3(); boards.getMatrixAt(0, m); v.setFromMatrixPosition(m); return [v.x, v.y, v.z]; })() };
  };

  const readPixels = (step = 4): { width: number; height: number; data: number[] } => {
    renderFrame();
    const gl = renderer.getContext();
    const width = renderer.domElement.width;
    const height = renderer.domElement.height;
    const buffer = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    const data: number[] = [];
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const i = (y * width + x) * 4;
        data.push(buffer[i], buffer[i + 1], buffer[i + 2]);
      }
    }
    return { width: Math.ceil(width / step), height: Math.ceil(height / step), data };
  };

  const inkStats = () => {
    const { data } = readPixels(2);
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

  renderer.setAnimationLoop(() => renderFrame());

  const handle: ProbeHandle = {
    cameras: DIAGNOSTIC_CAMERAS.map((entry) => entry.name),
    setCamera,
    setInkStrength: (value: number) => ink.setStrength(value),
    legibility,
    debugScene,
    readPixels,
    inkStats,
    ready: true,
  };
  (window as unknown as { __probe: ProbeHandle }).__probe = handle;
  return handle;
}
