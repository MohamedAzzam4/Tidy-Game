/**
 * The format factory stage: all five formats, all eight colours, all four
 * symbols, drawn through the real pools, the real ink pass and the real
 * lighting rig, on the real game page (`?factory=1`).
 *
 * Why it lives on the game page and not on the probe: the user's rule from
 * 5 Dec is that visual review happens on the game page, because a probe page
 * can look right while the game does not. This page boots the same renderer
 * pipeline (`applyToneMapping`, `InkPass`, `createLightingRig`) and the same
 * `CassettePools` the room uses; only the stage under the tapes is different.
 *
 * Three views, all from one pool set:
 *   sheet  every (format, group) pair, 160 tapes, spines and faces turned to
 *          the camera: the reference-chart frame.
 *   flat   one tape per format lying face up at reading distance: the card
 *          and the window art.
 *   macro  one tape per format standing at 0.9 m: the silhouette and the spine.
 *
 * `window.__FACTORY__` is the measurement surface: silhouette masks and their
 * pairwise IoU, per-format face statistics, atlas pixel counts, draw calls.
 * The numbers the tests assert come from here, not from a screenshot.
 */

import * as THREE from 'three';
import { InkPass } from './ink';
import { applyToneMapping, createLightingRig } from './lighting';
import { CassettePools } from './cassettes';
import { buildDecalAtlas, type DecalAtlas } from './decals';
import { FORMATS, formatOf, type Format, type FormatId } from './formats';
import { INK, tapeShellColor, toonMaterial } from './materials';
import { SLOTS_PER_ROW } from './layout';

export type FactoryView = 'sheet' | 'sheetb' | 'flat' | 'macro';

export interface FaceStat {
  format: FormatId;
  /** Share of sampled pixels that are not within 8/255 of the shell colour. */
  nonShell: number;
  /** Distinct quantised colours in the face sample. */
  distinct: number;
  /** Share of sampled pixels darker than 0.35 luminance: the reels, drawn or real. */
  dark: number;
  /** How many pixels the sample covered. */
  pixels: number;
}

export interface SilhouettePair {
  a: FormatId;
  b: FormatId;
  iou: number;
}

const STAGE_BACKDROP = '#e8d6b4';
const TABLE_TOP = 0.94;
/** How far a sheet tape turns its face toward the camera, radians. */
const SHEET_TILT = 0.45;
const VIEWS: readonly FactoryView[] = ['sheet', 'sheetb', 'flat', 'macro'];

export interface FactoryHandle {
  ready(): boolean;
  setView(view: FactoryView): void;
  view(): FactoryView;
  setCamera(name: string): void;
  cameraName(): string;
  drawCalls(): number;
  triangles(): number;
  silhouettes(): { format: FormatId; mask: number[] }[];
  iou(): SilhouettePair[];
  faceStats(): FaceStat[];
  atlasStats(): { format: FormatId; cells: number; ink: number; cream: number; cellsWithInk: number }[];
  atlasPixels(): { format: FormatId; width: number; height: number; data: number[] }[];
  formats(): { id: FormatId; widthM: number; depthM: number; thicknessM: number; slotPitch: number }[];
  dispose(): void;
}

export function bootFactory(container: HTMLElement): FactoryHandle {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  applyToneMapping(renderer);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STAGE_BACKDROP);
  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.02, 40);
  createLightingRig(scene);

  // The stage floor and the backdrop card, so tapes are seen against the
  // room's own colours and cast the same shadows.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    toonMaterial({ color: '#c48646' }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  floor.name = 'factory-floor';
  scene.add(floor);
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 12),
    toonMaterial({ color: '#d9b47e' }),
  );
  backdrop.position.set(0, 6, -6);
  backdrop.receiveShadow = true;
  backdrop.name = 'factory-backdrop';
  scene.add(backdrop);

  // 160 tapes: every (format, group) pair, in format order.
  const tapeFormats: FormatId[] = [];
  const groups: number[] = [];
  for (const format of FORMATS) {
    for (let group = 0; group < 32; group += 1) {
      tapeFormats.push(format.id);
      groups.push(group);
    }
  }
  const capacity = tapeFormats.length;
  const pools = new CassettePools({ capacity, formats: FORMATS, tapeFormats, decals: true });
  pools.shells.forEach((shell) => {
    shell.castShadow = true;
    shell.receiveShadow = true;
  });
  pools.decals.forEach((decal) => {
    decal.receiveShadow = true;
  });
  scene.add(pools.group);

  // The reels and hubs of the transparent format: opaque, so they cast and
  // receive, and the reels are their own dark material rather than a vertex
  // colour, which is what makes them read as reels through the glass.
  const internalsMeshes: THREE.InstancedMesh[] = [];
  for (const format of FORMATS) {
    if (format.shell !== 'translucent') continue;
    const art = pools.artOf(format.id);
    const parts: [THREE.BufferGeometry | null, string][] = [
      [art.reels, '#3a2a20'],
      [art.hubs, '#f4ecd8'],
    ];
    for (const [geometry, colour] of parts) {
      if (!geometry) continue;
      const mesh = new THREE.InstancedMesh(geometry, toonMaterial({ color: colour }), 32);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `factory-internals-${format.id}`;
      scene.add(mesh);
      internalsMeshes.push(mesh);
    }
  }

  for (let id = 0; id < capacity; id += 1) {
    pools.writeColor(id, tapeShellColor(tapeFormats[id], groups[id]));
    pools.writeLabelIndex(id, groups[id]);
  }

  // The ink pass masks tapes out of the line pass, so the stage needs its own
  // white clones. One per format, kept in step by a buffer copy.
  const tapeScene = new THREE.Scene();
  const maskMeshes = pools.shells.map((shell) => {
    const clone = shell.clone();
    (clone as THREE.Mesh).material = new THREE.MeshBasicMaterial({ color: 0xffffff });
    clone.instanceColor = null;
    tapeScene.add(clone);
    return clone;
  });

  const ink = new InkPass(renderer, window.innerWidth, window.innerHeight, { background: STAGE_BACKDROP });

  const syncMasks = (): void => {
    pools.shells.forEach((shell, index) => {
      const mask = maskMeshes[index];
      (mask.instanceMatrix.array as Float32Array).set(shell.instanceMatrix.array as Float32Array);
      mask.instanceMatrix.needsUpdate = true;
    });
    // Internals ride the transparent tapes, so the mask can stay shell-only:
    // the shell covers them in silhouette.
    const transparent = pools.formats.findIndex((format) => format.id === 'transparent');
    if (transparent >= 0) {
      const shell = pools.shells[transparent];
      for (const mesh of internalsMeshes) {
        (mesh.instanceMatrix.array as Float32Array).set(shell.instanceMatrix.array as Float32Array);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.count = shell.count;
      }
    }
  };

  const matrix = new THREE.Matrix4();
  const park = (id: number): void => {
    pools.writeMatrix(id, new THREE.Matrix4().makeScale(0, 0, 0));
  };

  /** How wide a sheet tape is once it is turned toward the camera. */
  const sheetWidth = (format: Format): number =>
    format.depthM * Math.sin(SHEET_TILT) + format.thicknessM * Math.cos(SHEET_TILT);

  const rowY = (index: number): number => 1.2 + (4 - index) * 0.24;

  /**
   * Sixteen groups a row, five format rows, so the sheet reads at a size where
   * a symbol and a number are legible. `from` picks which half of the 32 groups
   * is on the stage; the two halves together are the whole 5 x 32 matrix.
   */
  const layoutSheet = (from: 0 | 16): { centre: THREE.Vector3; height: number; width: number } => {
    const tilt = SHEET_TILT;
    let bottom = Infinity;
    let top = -Infinity;
    let widest = 0;
    FORMATS.forEach((format, row) => {
      const spacing = sheetWidth(format) + 0.012;
      const gap = spacing * 0.9;
      const rowWidth = 16 * spacing + gap;
      let x = -rowWidth / 2;
      const y = rowY(row) + format.widthM / 2;
      bottom = Math.min(bottom, y - format.widthM / 2);
      top = Math.max(top, y + format.widthM / 2);
      widest = Math.max(widest, rowWidth);
      for (let i = 0; i < 32; i += 1) {
        const id = row * 32 + i;
        if (i < from || i >= from + 16) {
          park(id);
          continue;
        }
        pools.setTapeState(id, 'seated', { x: x + spacing / 2, y, z: 0 }, Math.PI / 2 - tilt);
        x += spacing;
        if ((i - from + 1) % SLOTS_PER_ROW === 0 && i - from < 15) x += gap;
      }
    });
    return {
      centre: new THREE.Vector3(0, (top + bottom) / 2, 0),
      height: top - bottom,
      width: widest,
    };
  };

  const layoutFlat = (): { centre: THREE.Vector3; height: number; width: number } => {
    let x = 0;
    const picks = [0, 1, 2, 3, 4].map((row) => row * 32 + 4);
    for (let id = 0; id < capacity; id += 1) {
      if (!picks.includes(id)) park(id);
    }
    let widest = 0;
    picks.forEach((id, index) => {
      const format = formatOf(tapeFormats[id]);
      const gap = 0.03;
      // No yaw: the card is authored landscape with its u axis along the long
      // side, which the loose pose already lays along world x, and its v axis
      // pointing away from the camera. So a flat tape reads upright as it lies.
      const span = format.widthM;
      x += span / 2 + (index === 0 ? 0 : gap);
      pools.setTapeState(id, 'loose', { x, y: TABLE_TOP + format.thicknessM / 2, z: 0 }, 0);
      x += span / 2;
      widest = x;
    });
    return { centre: new THREE.Vector3(widest / 2 - 0.1, TABLE_TOP, 0), height: 0.1, width: widest };
  };

  /**
   * The review pair: each format twice, one standing so the spine shows and one
   * lying flat so the face shows, close enough to judge by eye. The user asked
   * for exactly this on 2026-12-12.
   */
  const layoutMacro = (): { centre: THREE.Vector3; height: number; width: number } => {
    const picks = [0, 1, 2, 3, 4].map((row) => row * 32 + 4);
    const partner = new Set(picks.map((id) => id + 1));
    for (let id = 0; id < capacity; id += 1) {
      if (!picks.includes(id) && !partner.has(id)) park(id);
    }
    let x = 0;
    picks.forEach((id, index) => {
      const format = formatOf(tapeFormats[id]);
      const span = Math.max(sheetWidth(format), format.depthM) + 0.07;
      x += span / 2 + (index === 0 ? 0 : 0.01);
      // Standing on the table, spine toward the camera: grounded, not floating.
      pools.setTapeState(id, 'seated', { x, y: TABLE_TOP + format.widthM / 2, z: -0.05 }, Math.PI / 2 - 0.3);
      // The same format lying flat in front of it, face up and reading upright.
      pools.setTapeState(id + 1, 'loose', { x, y: TABLE_TOP + format.thicknessM / 2, z: 0.3 }, 0);
      x += span / 2;
    });
    return { centre: new THREE.Vector3(x / 2 - 0.02, TABLE_TOP + 0.09, 0.12), height: 0.3, width: x };
  };

  const table = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.04, 0.9),
    toonMaterial({ color: '#c98e4b' }),
  );
  table.position.set(0, TABLE_TOP - 0.02, 0);
  table.receiveShadow = true;
  table.castShadow = true;
  table.name = 'factory-table';
  scene.add(table);

  let current: FactoryView = 'sheet';
  let currentCamera = 'factory.sheet';

  const frame = (centre: THREE.Vector3, height: number, width: number, fov: number, from: THREE.Vector3): void => {
    camera.fov = fov;
    camera.updateProjectionMatrix();
    const vertical = Math.max(height, width / camera.aspect) / 2;
    const distance = vertical / Math.tan((fov * Math.PI) / 360);
    camera.position.set(centre.x + from.x, centre.y + from.y, centre.z + distance);
    camera.lookAt(centre);
  };

  const applyView = (view: FactoryView): void => {
    current = view;
    table.visible = view === 'flat' || view === 'macro';
    if (view === 'sheet' || view === 'sheetb') {
      const { centre, height, width } = layoutSheet(view === 'sheet' ? 0 : 16);
      frame(centre, height * 1.38, width * 1.08, 34, new THREE.Vector3(0, 0, 0));
      currentCamera = `factory.${view}`;
    } else if (view === 'flat') {
      const { centre, height, width } = layoutFlat();
      frame(centre, height, width, 30, new THREE.Vector3(0, 0.62, 0));
      camera.position.z = centre.z + 0.9;
      camera.position.y = centre.y + 0.86;
      camera.lookAt(centre);
      currentCamera = 'factory.flat';
    } else {
      const { centre } = layoutMacro();
      // Close: the pair fills the frame, so a symbol, a number and a reel can be
      // judged at the size the player reads them.
      camera.fov = 40;
      camera.updateProjectionMatrix();
      camera.position.set(centre.x, TABLE_TOP + 0.62, centre.z + 1.02);
      camera.lookAt(centre);
      currentCamera = 'factory.macro';
    }
    syncMasks();
  };

  // --- The measurement surfaces -------------------------------------------

  const silhouetteSize = 192;
  const silhouetteScene = new THREE.Scene();
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  // Looking along +x, at the spine: that is the face a player sees on a shelf,
  // and it is the axis the double album doubles on. Every format is framed at
  // one common px/m, so a smaller tape reads as a smaller shape rather than
  // being normalised up to the same box.
  const silhouetteCamera = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
  silhouetteCamera.position.set(1, 0, 0);
  silhouetteCamera.lookAt(0, 0, 0);
  const silhouetteTarget = new THREE.WebGLRenderTarget(silhouetteSize, silhouetteSize, { depthBuffer: true });

  const silhouetteMasks = new Map<FormatId, number[]>();

  const measureSilhouettes = (): { format: FormatId; mask: number[] }[] => {
    silhouetteMasks.clear();
    const previousTarget = renderer.getRenderTarget();
    const previousClear = new THREE.Color();
    renderer.getClearColor(previousClear);
    const previousAlpha = renderer.getClearAlpha();
    const out: { format: FormatId; mask: number[] }[] = [];
    for (const format of FORMATS) {
      const art = pools.artOf(format.id);
      const mesh = new THREE.InstancedMesh(art.shell, white, 1);
      mesh.setMatrixAt(0, new THREE.Matrix4());
      mesh.instanceMatrix.needsUpdate = true;
      silhouetteScene.add(mesh);
      // One fixed framing for all five, sized by the largest width in play.
      const span = 0.17;
      const distance = span / 2 / Math.tan((30 * Math.PI) / 360);
      silhouetteCamera.position.set(distance, 0, 0);
      silhouetteCamera.lookAt(0, 0, 0);
      renderer.setRenderTarget(silhouetteTarget);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(silhouetteScene, silhouetteCamera);
      const pixels = new Uint8Array(silhouetteSize * silhouetteSize * 4);
      renderer.readRenderTargetPixels(silhouetteTarget, 0, 0, silhouetteSize, silhouetteSize, pixels);
      silhouetteScene.remove(mesh);
      mesh.dispose();
      const mask = thresholdMask(pixels, silhouetteSize, 64);
      silhouetteMasks.set(format.id, mask);
      out.push({ format: format.id, mask });
    }
    renderer.setRenderTarget(previousTarget);
    renderer.setClearColor(previousClear, previousAlpha);
    return out;
  };

  const iou = (): SilhouettePair[] => {
    if (silhouetteMasks.size !== FORMATS.length) measureSilhouettes();
    const pairs: SilhouettePair[] = [];
    for (let i = 0; i < FORMATS.length; i += 1) {
      for (let j = i + 1; j < FORMATS.length; j += 1) {
        const a = silhouetteMasks.get(FORMATS[i].id) ?? [];
        const b = silhouetteMasks.get(FORMATS[j].id) ?? [];
        let both = 0;
        let either = 0;
        for (let k = 0; k < a.length; k += 1) {
          const one = a[k] > 0;
          const two = b[k] > 0;
          if (one && two) both += 1;
          if (one || two) either += 1;
        }
        pairs.push({ a: FORMATS[i].id, b: FORMATS[j].id, iou: either === 0 ? 1 : both / either });
      }
    }
    return pairs;
  };

  const readFrame = (): { width: number; height: number; pixels: Uint8Array } => {
    const width = Math.max(1, Math.floor(renderer.domElement.width));
    const height = Math.max(1, Math.floor(renderer.domElement.height));
    const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true });
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    ink.render(scene, camera, tapeScene);
    const pixels = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    renderer.setRenderTarget(previous);
    target.dispose();
    return { width, height, pixels };
  };

  /**
   * Face statistics for the flat view: how much of a tape's face is not plain
   * shell colour, and how dark the darkest parts are (the reels, drawn for the
   * opaque formats and real geometry for the transparent one).
   */
  const faceStats = (): FaceStat[] => {
    const previous = current;
    if (previous !== 'flat') applyView('flat');
    const frame = readFrame();
    const stats: FaceStat[] = [];
    const picks = [0, 1, 2, 3, 4].map((row) => row * 32 + 4);
    const projected = new THREE.Vector3();
    for (const id of picks) {
      const format = formatOf(tapeFormats[id]);
      const shell = tapeShellColor(format.id, groups[id]);
      const shellRgb: [number, number, number] = [shell.r * 255, shell.g * 255, shell.b * 255];
      const local = new THREE.Vector3();
      pools.shells[pools.formats.findIndex((entry) => entry.id === format.id)].getMatrixAt(
        pools.instanceOf(id),
        matrix,
      );
      const box = sampleRect(matrix, format, camera, frame.width, frame.height, local, projected);
      let nonShell = 0;
      let dark = 0;
      let pixels = 0;
      const seen = new Set<number>();
      for (let y = box.y0; y < box.y1; y += 1) {
        for (let x = box.x0; x < box.x1; x += 1) {
          const at = (y * frame.width + x) * 4;
          const r = frame.pixels[at];
          const g = frame.pixels[at + 1];
          const b = frame.pixels[at + 2];
          pixels += 1;
          const distance = Math.max(
            Math.abs(r - shellRgb[0]),
            Math.abs(g - shellRgb[1]),
            Math.abs(b - shellRgb[2]),
          );
          if (distance > 8) nonShell += 1;
          const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          if (luminance < 0.35) dark += 1;
          seen.add((r >> 3) << 10 | (g >> 3) << 5 | (b >> 3));
        }
      }
      stats.push({
        format: format.id,
        nonShell: pixels === 0 ? 0 : nonShell / pixels,
        distinct: seen.size,
        dark: pixels === 0 ? 0 : dark / pixels,
        pixels,
      });
    }
    if (previous !== 'flat') applyView(previous);
    return stats;
  };

  const atlases = new Map<FormatId, DecalAtlas>();
  const atlasStats = (): { format: FormatId; cells: number; ink: number; cream: number; cellsWithInk: number }[] => {
    return FORMATS.map((format) => {
      let atlas = atlases.get(format.id);
      if (!atlas) {
        atlas = buildDecalAtlas(format);
        atlases.set(format.id, atlas);
      }
      const canvas = atlas.texture.image as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2d context unavailable');
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let ink = 0;
      let cream = 0;
      const blocks = [atlas.layout.face, atlas.layout.spine];
      const cellsWithInk = new Set<string>();
      for (let y = 0; y < canvas.height; y += 1) {
        for (let x = 0; x < canvas.width; x += 1) {
          const at = (y * canvas.width + x) * 4;
          const r = data[at];
          const g = data[at + 1];
          const b = data[at + 2];
          const isInk = r === 0x2c && g === 0x1b && b === 0x15;
          const isCream = r === 0xf6 && g === 0xec && b === 0xd8;
          if (isInk) {
            ink += 1;
            for (let block = 0; block < blocks.length; block += 1) {
              const rect = blocks[block];
              const col = Math.floor(x / rect.cellW);
              const row = Math.floor((y - rect.top) / rect.cellH);
              if (row >= 0 && row < rect.rows && col >= 0 && col < rect.cols) {
                cellsWithInk.add(`${block}:${row * rect.cols + col}`);
              }
            }
          }
          if (isCream) cream += 1;
        }
      }
      return { format: format.id, cells: 64, ink, cream, cellsWithInk: cellsWithInk.size };
    });
  };

  const atlasPixels = (): { format: FormatId; width: number; height: number; data: number[] }[] =>
    FORMATS.map((format) => {
      let atlas = atlases.get(format.id);
      if (!atlas) {
        atlas = buildDecalAtlas(format);
        atlases.set(format.id, atlas);
      }
      const canvas = atlas.texture.image as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2d context unavailable');
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      return { format: format.id, width: canvas.width, height: canvas.height, data: Array.from(data) };
    });

  // --- The loop ------------------------------------------------------------

  applyView('sheet');
  const timer = new THREE.Timer();
  let frames = 0;
  let ready = false;
  renderer.setAnimationLoop(() => {
    timer.update();
    void Math.min(timer.getDelta(), 0.05);
    ink.render(scene, camera, tapeScene);
    if (++frames === 2) ready = true;
  });

  const onResize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    ink.setSize(window.innerWidth, window.innerHeight);
    applyView(current);
  };
  window.addEventListener('resize', onResize);

  const legend = document.createElement('div');
  legend.id = 'factory-legend';
  legend.style.cssText = [
    'position:fixed', 'left:16px', 'bottom:16px', 'padding:10px 14px',
    `background:${INK.label}`, 'color:#2c1b15', 'font:600 13px/1.5 system-ui,sans-serif',
    'border-radius:6px', 'box-shadow:0 2px 8px rgba(0,0,0,0.18)', 'pointer-events:none',
  ].join(';');
  legend.innerHTML = [
    '<div style="font-size:15px;margin-bottom:6px">CASSETTE FORMATS</div>',
    ...FORMATS.map((format) => `<div>${format.title} &middot; ${Math.round(format.widthM * 1000)} x ${Math.round(format.depthM * 1000)} x ${Math.round(format.thicknessM * 1000)} mm</div>`),
  ].join('');
  container.appendChild(legend);

  const handle: FactoryHandle = {
    ready: () => ready,
    setView: (view) => {
      if (!VIEWS.includes(view)) throw new Error(`no factory view ${view}`);
      applyView(view);
    },
    view: () => current,
    setCamera: (name) => {
      const view = VIEWS.find((entry) => `factory.${entry}` === name);
      if (view) applyView(view);
    },
    cameraName: () => currentCamera,
    drawCalls: () => pools.drawCalls,
    triangles: () =>
      FORMATS.reduce((total, format) => total + pools.artOf(format.id).triangles * 32, 0),
    silhouettes: () => measureSilhouettes(),
    iou,
    faceStats,
    atlasStats,
    atlasPixels,
    formats: () =>
      FORMATS.map((format) => ({
        id: format.id,
        widthM: format.widthM,
        depthM: format.depthM,
        thicknessM: format.thicknessM,
        slotPitch: format.slotPitch,
      })),
    dispose: () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', onResize);
      ink.dispose();
      pools.dispose();
      silhouetteTarget.dispose();
      renderer.dispose();
    },
  };

  (window as unknown as { __FACTORY__: FactoryHandle }).__FACTORY__ = handle;
  (window as unknown as { __booted: boolean }).__booted = true;
  return handle;
}

/**
 * Threshold a lit mask onto a fixed `out` x `out` grid, with no cropping and no
 * rescaling: two formats are compared at one common px/m, so a tape that is
 * half the size is half the mask. Cropping to the bounding box would normalise
 * that away and make every rectangle look like every other rectangle.
 */
function thresholdMask(pixels: Uint8Array, size: number, out: number): number[] {
  const mask = new Array(out * out).fill(0);
  const step = size / out;
  for (let oy = 0; oy < out; oy += 1) {
    for (let ox = 0; ox < out; ox += 1) {
      const sx = Math.min(size - 1, Math.floor((ox + 0.5) * step));
      const sy = Math.min(size - 1, Math.floor((oy + 0.5) * step));
      mask[oy * out + ox] = pixels[(sy * size + sx) * 4] > 127 ? 1 : 0;
    }
  }
  return mask;
}

/**
 * The screen rect a tape's face covers, from its instance matrix: the face is
 * the local x/y extent at the +z face, so four corners is enough.
 */
function sampleRect(
  matrix: THREE.Matrix4,
  format: Format,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  local: THREE.Vector3,
  projected: THREE.Vector3,
): { x0: number; y0: number; x1: number; y1: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const sx of [-0.42, 0.42]) {
    for (const sy of [-0.38, 0.38]) {
      local.set(format.depthM * sx, format.widthM * sy, format.thicknessM / 2);
      projected.copy(local).applyMatrix4(matrix).project(camera);
      const px = (projected.x * 0.5 + 0.5) * width;
      const py = (1 - (projected.y * 0.5 + 0.5)) * height;
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
    }
  }
  const x0 = Math.max(0, Math.floor(minX));
  const y0 = Math.max(0, Math.floor(minY));
  return {
    x0,
    y0,
    x1: Math.min(width, Math.ceil(maxX)),
    y1: Math.min(height, Math.ceil(maxY)),
  };
}
