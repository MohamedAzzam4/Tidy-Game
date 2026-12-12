import * as THREE from 'three';
import { disposeAll, registerDisposable } from './three/dispose';
import { randomSeed } from './game/rng';
import { bootProbe } from './three/probe';
import { bootFactory } from './three/factory-view';
import { bootShop } from './shop-view';
import { CassettePools } from './three/cassettes';
import { applyPreset } from './three/cameras';
import { installDebug } from './three/debug';
import { bootGame } from './game/shell';
import { bootOptionsFrom, loadFrom } from './game/save';
import { TAPE_SIZE } from './three/layout';

/**
 * Boot the app: one renderer, one scene, one requestAnimationFrame loop.
 * Phase 2 scaffolding (T0.2). The room, layout and ink pass arrive in T1.x.
 */
export function boot(): void {
  const renderer = registerDisposable(
    new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }),
  );
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8d6b4');

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.02, 60);
  camera.position.set(0, 1.62, 1.4);
  camera.lookAt(0, 1.2, 0);

  const sun = new THREE.DirectionalLight('#ffd9a0', 2.4);
  sun.position.set(2.5, 3.2, 2.0);
  scene.add(sun);
  scene.add(new THREE.AmbientLight('#c08a3e', 0.8));

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshToonMaterial({ color: '#c08a3e' }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.6;
  scene.add(floor);

  // Scaffolding cassettes, drawn through the same pools the game will use, so
  // `__TIDY_DEBUG__` exists on the game page and not only on /?probe=1.
  const shells = ['#b25449', '#e0a93f', '#8fa173', '#4f8a86'];
  const pools = new CassettePools({ capacity: shells.length });
  scene.add(pools.group);
  const matrix = new THREE.Matrix4();
  shells.forEach((color, index) => {
    matrix.compose(
      new THREE.Vector3((index - 1.5) * 0.11, 1.1, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, 0.6 + index * 0.3, 0.15)),
      new THREE.Vector3(1, 1, 1),
    );
    pools.writeMatrix(index, matrix);
    pools.writeColor(index, new THREE.Color(color));
  });

  // The debug surface is installed on both boots. The game scene has no boards
  // yet (T1.6), so `boxes()` reports the tapes and props it has.
  installDebug({
    scene,
    renderer,
    camera,
    tapes: pools.shell,
    surfaces: new Map(),
    setCamera: (name) => applyPreset(camera, name),
  });

  const timer = new THREE.Timer();
  let frames = 0;

  const onResize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const onLost = (event: Event): void => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
  };
  const onRestored = (): void => {
    disposeAll();
    boot();
  };
  renderer.domElement.addEventListener('webglcontextlost', onLost);
  renderer.domElement.addEventListener('webglcontextrestored', onRestored);

  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    pools.group.rotation.y += dt * 0.4;
    renderer.render(scene, camera);
    if (++frames === 1) {
      (window as unknown as { __booted: boolean }).__booted = true;
    }
  });
}

const params = new URLSearchParams(window.location.search);
if (params.has('factory')) {
  // Step 1: the five-format factory sheet, on the real game page.
  bootFactory(document.body);
} else if (params.has('shop')) {
  // Step 2, phase 1: the shop beside the old room, on the real page.
  bootShop(document.body);
} else if (params.has('probe')) {
  bootProbe(document.body);
} else {
  // T2.7: the game page is the game now, not the T0.2 scaffold: the room, the
  // pools and the model boot together and a drop files into the model.
  const playerCamera = params.get('camera') !== 'preset';
  // T4.1b/R13: the save is read *before* boot. The board is generated from its
  // seed, the second generator argument comes from it, and the HUD is built
  // from a capacity derived from its unlock list — none of which can be applied
  // after `bootGame` has run. A rejected file has already been copied aside and
  // removed by `loadFrom`; the notice is the page's job.
  const outcome = loadFrom(window.localStorage, { tapeSizePercent: TAPE_SIZE.percent });
  const save = outcome.status === 'loaded' ? outcome.save : null;
  const fromSave = save ? bootOptionsFrom(save) : null;
  const seed = fromSave?.seed ?? (playerCamera ? randomSeed() : 1);
  bootGame({
    container: document.body,
    seed,
    playerCamera,
    startOnFloor: fromSave?.startOnFloor ?? playerCamera,
    trayCapacity: fromSave?.trayCapacity,
    save,
    saveRejected: outcome.status === 'rejected' ? outcome.problems : null,
    storage: window.localStorage,
    // T4.2a: the mixer sliders the pre-save build kept here are read once, on
    // this boot, and removed once the save that carries them has been written.
    legacySession: window.sessionStorage,
  });
}
