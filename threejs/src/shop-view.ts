/**
 * Step 2, phase 1: the shop as a page of its own, `?shop=1`.
 *
 * This is the shop beside the old room, not instead of it. The game page still
 * boots the old room and the old board; this page boots the new shell, the five
 * cabinets and the props, and lets the reviewer stand in them and photograph
 * them. Phase 2 moves the board onto the cabinets and retires the old room.
 *
 * It is deliberately thin: no ink pass yet (phase 3 replaces the rig and adds
 * it), no board, no tapes. What it proves is that the geometry, the derivation
 * and the walk colliders hold together on the real page at the real size.
 */

import * as THREE from 'three';
import { CABINETS, DEFAULT_SHOP_FORMATS, SHOP_ENABLED, SHOP_ROOM, cabinetOf, slotWorld, type Cabinet } from './three/cabinets';
import { checkOneToOne, planSlots, tapesFromSlots } from './three/board';
import { CassettePools } from './three/cassettes';
import { formatOf } from './three/formats';
import { shellColor } from './three/materials';
import { buildShopScene, SHOP_SPAWN } from './three/shop-room';
import { createShopRig, SHOP_LIGHTING } from './three/shop-lighting';
import { InkPass } from './three/ink';
import { createWalker } from './three/player';
import { PLAYER_FOV } from './three/layout';

// Pull the tape bottoms onto the boards and expose the depth seams. These
// display transforms do not change logical slot coordinates or tape ids.
function shopTapePosition(cabinet: Cabinet, row: number, slot: number): THREE.Vector3 {
  const at = slotWorld(cabinet, row, slot);
  const format = formatOf(cabinet.format);
  at.y = cabinet.cupboard + cabinet.shelfPitch * Math.floor(row / cabinet.columns)
    + (row >= cabinet.columns ? 0.009 : 0) + format.widthM / 2;
  return at;
}

export interface ShopCamera {
  name: string;
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

/**
 * The six cameras the plan proposes (section 14.2). He names them; these are the
 * positions and the framing, and every one stands on the facing side of what it
 * frames.
 */
export const SHOP_CAMERAS: readonly ShopCamera[] = [
  { name: '01_entry', position: [0.8, 1.62, 4.3], lookAt: [-1.6, 1.4, -2.0], fov: 62 },
  { name: '02_bank', position: [-1.0, 1.55, 0.6], lookAt: [-4.0, 1.45, 0.6], fov: 70 },
  { name: '03_islands', position: [1.6, 1.55, 2.2], lookAt: [-1.8, 1.3, -0.2], fov: 68 },
  { name: '04_trays', position: [-0.65, 1.4, -1.2], lookAt: [-1.55, 1.2, -1.2], fov: 46 },
  { name: '05_bench', position: [1.1, 1.45, -3.6], lookAt: [1.1, 0.95, -5.2], fov: 62 },
  { name: '06_overview', position: [3.6, 2.9, 4.6], lookAt: [-2.2, 1.1, -1.6], fov: 74 },
  // Capture-only: close enough to read one row of tapes and its placard. The
  // plan's six are above; this is the frame that proves the board is on the
  // cabinets rather than a seventh approved camera.
  { name: '07_row', position: [-2.15, 1.72, -3.10], lookAt: [-3.65, 1.72, -3.10], fov: 60 },
];

export interface ShopHandle {
  ready(): boolean;
  cameras(): readonly ShopCamera[];
  setCamera(name: string): boolean;
  /** Where the player stands on the first frame, and what they look at. */
  spawn(): { x: number; z: number; yaw: number };
  drawCalls(): number;
  stats(): { calls: number; triangles: number; meanMs: number };
  board(): {
    tapes: number;
    slots: number;
    placards: number;
    problems: string[];
    sample: {
      tapeY: number;
      tapeTop: number;
      placardY: number;
      placardBottom: number;
      meshMinY: number;
      meshMaxY: number;
    };
  };
  triangles(): number;
  cabinets(): {
    format: string;
    facing: string;
    cupboard: number;
    columns: number;
    shelves: number;
    columnPitch: number;
    shelfPitch: number;
    rows: number;
    slots: number;
    active: boolean;
  }[];
  /** The first slot of each cabinet, so a test can check the world positions. */
  firstSlots(): { format: string; x: number; y: number; z: number }[];
  room(): { halfX: number; halfZ: number; height: number };
}

export function bootShop(container: HTMLElement): ShopHandle {
  // The capture page renders in software in the test sandbox, so the pixel
  // count and the antialias are kept cheap: one frame has to land in seconds,
  // not minutes. The look gate's final frames are shot after phase 3's rig.
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const query = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const exposureParam = Number(query?.get('exposure'));
  const sunParam = Number(query?.get('sun'));
  renderer.toneMappingExposure = Number.isFinite(exposureParam) && exposureParam > 0 ? exposureParam : 0.8;
  renderer.shadowMap.enabled = true;
  // The ink pass renders the scene several times; without this the counters are
  // reset by the last composite and report a full-screen quad.
  renderer.info.autoReset = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F2D5B1');
  scene.fog = new THREE.FogExp2(SHOP_LIGHTING.fog.colour, SHOP_LIGHTING.fog.density);

  const camera = new THREE.PerspectiveCamera(PLAYER_FOV, window.innerWidth / window.innerHeight, 0.02, 80);

  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const capture = params?.get('capture') === '1';
  // `rig=1` keeps every light and the shadow pass: the look check, not the
  // placement check.
  const keepRig = params?.get('rig') === '1';
  const bare =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('bare') === '1';
  const lighting = createShopRig(scene);
  const ink = new InkPass(renderer, window.innerWidth, window.innerHeight, { background: '#F2D5B1' });
  // The shop's floor is 65% larger than the old room's, so the sun's shadow
  // camera is widened to the plan's 7.0 m half-extent.
  const sun = lighting.sun;
  if (Number.isFinite(sunParam) && sunParam > 0) sun.intensity = sunParam;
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
    // check: the look gate's frames are shot after phase 3's rig replaces this.
    for (const node of [lighting.cool, lighting.floorBounce, lighting.shelfFill, lighting.shelfFillRight, lighting.tableFill, lighting.pendantA, lighting.pendantB, lighting.terracotta]) {
      scene.remove(node);
      if ('target' in node && node.target) scene.remove(node.target as THREE.Object3D);
    }
    renderer.shadowMap.enabled = false;
    sun.castShadow = false;
    scene.fog = null;
  }

  const shop = buildShopScene({ bare });

  // Step 2, phase 2: the board, seated on the cabinets. One tape per slot of
  // every active cabinet, at the position `slotWorld` derives, and one placard
  // per group above its bay.
  const formatsParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('formats') : null;
  const active = formatsParam
    ? (formatsParam.split(',').filter(Boolean) as typeof DEFAULT_SHOP_FORMATS[number][])
    : [...DEFAULT_SHOP_FORMATS];
  const plan = planSlots(active);
  const pools = new CassettePools({
    capacity: plan.slots.length,
    decals: true,
    formats: active.map((format) => formatOf(format)),
    tapeFormats: plan.slots.map((slot) => slot.format),
  });
  scene.add(pools.group);
  const matrix = new THREE.Matrix4();
  let seated = 0;
  const facingYaw: Record<string, number> = { '+x': Math.PI / 2, '-x': -Math.PI / 2, '+z': 0, '-z': Math.PI };
  // Diagnostics: `tapes=N` keeps only the bottom N shelves populated, and
  // `placard=magenta` paints the placards so they cannot be mistaken for a tape
  // part. Both exist for one frame, not for the build.
  const tapesParam = Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tapes') : NaN);
  const magenta =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('placard') === 'magenta';
  for (const slot of plan.slots) {
    const cabinet = cabinetOf(slot.format);
    if (Number.isFinite(tapesParam) && tapesParam > 0 && slot.group >= tapesParam * cabinet.columns) continue;
    const at = shopTapePosition(cabinet, slot.group, slot.slot);
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, facingYaw[cabinet.facing], 0));
    matrix.compose(at, quaternion, new THREE.Vector3(1, 1, 0.85));
    const id = slot.index;
    pools.writeMatrix(id, matrix);
    // Without these two the decal's atlas cell is whatever the attribute was
    // born with, which draws stripes on the face instead of a label.
    pools.writeColor(id, shellColor(slot.group));
    pools.writeLabelIndex(id, slot.group);
    seated += 1;
  }

  // What the first tape actually occupies, so the placard's height is measured
  // against the mesh rather than assumed from the slot pitch.
  const meshBox = new THREE.Box3();
  {
    const first = pools.group.children.find((child) => (child as THREE.InstancedMesh).isInstancedMesh) as
      | THREE.InstancedMesh
      | undefined;
    if (first) {
      first.getMatrixAt(0, matrix);
      const geometryBox = first.geometry.boundingBox ?? new THREE.Box3().setFromBufferAttribute(
        first.geometry.getAttribute('position') as THREE.BufferAttribute,
      );
      meshBox.copy(geometryBox).applyMatrix4(matrix);
    }
  }

  // The transparent format's distance LOD (plan section 11): 586 triangles a
  // tape within 3.5 m, a 12-triangle box proxy beyond it, one extra draw call
  // for the proxy pool and a distance check four times a second rather than
  // every frame. The detailed pool keeps its instance and is scaled to nothing
  // when the proxy stands in, so the swap never changes the instance count.
  const LOD_DISTANCE = 3.5;
  const transparentSlots = plan.slots.filter((slot) => slot.format === 'transparent');
  const proxy = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.138, 0.138, 0.0236),
    new THREE.MeshToonMaterial({ color: '#F4ECE0' }),
    Math.max(1, transparentSlots.length),
  );
  proxy.name = 'shop-transparent-proxy';
  proxy.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < transparentSlots.length; i += 1) proxy.setMatrixAt(i, hidden);
  proxy.instanceMatrix.needsUpdate = true;
  scene.add(proxy);

  const proxyYaw = Math.PI / 2;
  const proxyQuaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, proxyYaw, 0));
  const proxyScale = new THREE.Vector3(1, 1, 1);
  let lodAt = 0;
  const updateLod = (now: number): void => {
    if (transparentSlots.length === 0 || now - lodAt < 250) return;
    lodAt = now;
    const eye = camera.position;
    transparentSlots.forEach((slot, index) => {
      const cabinet = cabinetOf(slot.format);
      const at = shopTapePosition(cabinet, slot.group, slot.slot);
      const near = at.distanceTo(eye) <= LOD_DISTANCE;
      const id = slot.index;
      if (near) {
        matrix.compose(at, proxyQuaternion, new THREE.Vector3(1, 1, 0.85));
        pools.writeMatrix(id, matrix);
        proxy.setMatrixAt(index, hidden);
      } else {
        pools.writeMatrix(id, hidden);
        matrix.compose(at, proxyQuaternion, proxyScale);
        proxy.setMatrixAt(index, matrix);
      }
    });
    proxy.instanceMatrix.needsUpdate = true;
  };

  // Placards: one per group per cabinet, above its bay, as one instanced mesh.
  const placardCount = active.length * 32;
  const placards = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.07, 0.022, 0.01),
    new THREE.MeshToonMaterial({ color: magenta ? '#FF00AA' : '#2C1B15' }),
    placardCount,
  );
  placards.name = 'shop-placards';
  let placard = 0;
  for (const format of active) {
    const cabinet = cabinetOf(format);
    for (let row = 0; row < cabinet.rows; row += 1) {
      if (Number.isFinite(tapesParam) && tapesParam > 0 && row >= tapesParam * cabinet.columns) continue;
      const bay = slotWorld(cabinet, row, (cabinet.slotsPerRow - 1) / 2);
      const format3 = formatOf(format);
      const lift = format3.widthM / 2 + 0.03;
      const at =
        cabinet.facing === '+x'
          ? new THREE.Vector3(cabinet.box.max.x - 0.03, bay.y + lift, bay.z)
          : new THREE.Vector3(bay.x, bay.y + lift, cabinet.box.max.z - 0.03);
      const quaternion = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, cabinet.facing === '+x' ? Math.PI / 2 : 0, 0),
      );
      matrix.compose(at, quaternion, new THREE.Vector3(1, 1, 1));
      placards.setMatrixAt(placard, matrix);
      placard += 1;
    }
  }
  placards.instanceMatrix.needsUpdate = true;
  scene.add(placards);
  scene.add(shop.group);

  const yaw = Math.atan2(-(SHOP_SPAWN.lookAt.x - SHOP_SPAWN.x), -(SHOP_SPAWN.lookAt.z - SHOP_SPAWN.z));
  const walker = createWalker({
    spawn: { x: SHOP_SPAWN.x, z: SHOP_SPAWN.z },
    yaw,
    pitch: -0.05,
    colliders: shop.colliders,
  });

  let preset: ShopCamera | null = null;
  let ready = false;
  let frames = 0;
  const frameMs: number[] = [];
  let lastMoteAt = performance.now();
  let lastFrameAt = performance.now();
  let statsAt = performance.now();
  let lastStats = { calls: 0, triangles: 0, meanMs: 0 };

  const hud = document.createElement('div');
  hud.id = 'shop-stats';
  hud.style.cssText =
    'position:fixed;left:12px;top:12px;z-index:10;font:12px/1.4 ui-monospace,monospace;' +
    'color:#2C1B15;background:rgba(244,236,224,0.86);padding:8px 10px;border-radius:6px;' +
    'pointer-events:none;white-space:pre';
  document.body.appendChild(hud);

  const applyPreset = (view: ShopCamera): void => {
    camera.position.set(...view.position);
    camera.lookAt(new THREE.Vector3(...view.lookAt));
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
  };

  const applyWalker = (): void => {
    const eye = walker.eye();
    camera.position.set(eye.x, eye.y, eye.z);
    walker.applyTo(camera, PLAYER_FOV);
  };

  const wanted = params?.get('camera');
  if (wanted) {
    const found = SHOP_CAMERAS.find((view) => view.name === wanted || view.name.startsWith(wanted));
    if (found) preset = found;
  }
  window.addEventListener('keydown', (event) => {
    const index = Number(event.key) - 1;
    if (Number.isInteger(index) && index >= 0 && index < SHOP_CAMERAS.length) preset = SHOP_CAMERAS[index];
    if (event.key === '0') preset = null;
  });

  applyWalker();

  const onResize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    ink.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const loop = (): void => {
    if (preset) applyPreset(preset);
    else applyWalker();
    updateLod(performance.now());
    if (!params?.has('woodCompare')) shop.motes.rotation.y += 0.00008 * Math.min(50, performance.now() - lastMoteAt);
    lastMoteAt = performance.now();
    renderer.info.reset();
    ink.render(scene, camera);
    const now = performance.now();
    frameMs.push(now - lastFrameAt);
    lastFrameAt = now;
    if (frameMs.length > 60) frameMs.shift();
    if (now - statsAt > 1000) {
      statsAt = now;
      const mean = frameMs.reduce((a, b) => a + b, 0) / Math.max(1, frameMs.length);
      lastStats = {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        meanMs: Math.round(mean * 10) / 10,
      };
      hud.textContent =
        `shop  formats=${active.join(',')}\n` +
        `draw calls ${lastStats.calls}  triangles ${lastStats.triangles}\n` +
        `frame ${lastStats.meanMs} ms  ${Math.round(1000 / Math.max(0.001, lastStats.meanMs))} fps`;
      // One line for the console, so a run can be read out of the log.
      console.log(
        `[shop] formats=${active.join(',')} calls=${lastStats.calls} triangles=${lastStats.triangles} meanMs=${lastStats.meanMs}`,
      );
    }
    frames += 1;
    if (frames >= 2) ready = true;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  const handle: ShopHandle = {
    ready: () => ready,
    cameras: () => SHOP_CAMERAS,
    setCamera: (name) => {
      const found = SHOP_CAMERAS.find((view) => view.name === name);
      if (!found) return false;
      preset = found;
      return true;
    },
    spawn: () => ({ x: SHOP_SPAWN.x, z: SHOP_SPAWN.z, yaw }),
    drawCalls: () => lastStats.calls,
    stats: () => ({ ...lastStats }),
    board: () => {
      const first = cabinetOf(active[0]);
      const at = shopTapePosition(first, 0, 0);
      const format3 = formatOf(active[0]);
      return {
        tapes: seated,
        slots: plan.slots.length,
        placards: placard,
        problems: checkOneToOne(plan, tapesFromSlots(plan)),
        sample: {
          tapeY: at.y,
          tapeTop: at.y + format3.widthM / 2,
          placardY: at.y + format3.widthM / 2 + 0.03,
          placardBottom: at.y + format3.widthM / 2 + 0.03 - 0.011,
          meshMinY: meshBox.min.y,
          meshMaxY: meshBox.max.y,
        },
      };
    },
    triangles: () => renderer.info.render.triangles,
    cabinets: () =>
      CABINETS.map((cabinet) => ({
        format: cabinet.format,
        facing: cabinet.facing,
        cupboard: cabinet.cupboard,
        columns: cabinet.columns,
        shelves: cabinet.shelves,
        columnPitch: Number(cabinet.columnPitch.toFixed(4)),
        shelfPitch: Number(cabinet.shelfPitch.toFixed(4)),
        rows: cabinet.rows,
        slots: cabinet.rows * cabinet.slotsPerRow,
        active: cabinet.format === 'standard' || cabinet.format === 'transparent' || cabinet.format === 'double_wide',
      })),
    firstSlots: () =>
      CABINETS.map((cabinet) => {
        const point = slotWorld(cabinet, 0, 0);
        return {
          format: cabinet.format,
          x: Number(point.x.toFixed(4)),
          y: Number(point.y.toFixed(4)),
          z: Number(point.z.toFixed(4)),
        };
      }),
    room: () => ({ halfX: SHOP_ROOM.halfX, halfZ: SHOP_ROOM.halfZ, height: SHOP_ROOM.height }),
  };

  (window as unknown as { __SHOP__: ShopHandle }).__SHOP__ = handle;
  (window as unknown as { __booted: boolean }).__booted = true;
  return handle;
}

/** True when the page asked for the shop. Exported so `main.ts` stays one line. */
export const shopRequested = (): boolean => SHOP_ENABLED;
