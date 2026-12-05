import * as THREE from 'three';
import { disposeAll, registerDisposable } from './three/dispose';
import { bootProbe } from './three/probe';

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

  const geometry = new THREE.BoxGeometry(0.092, 0.01575, 0.06);
  const shells = ['#b25449', '#e0a93f', '#8fa173', '#4f8a86'];
  const cassettes = shells.map((color, index) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshToonMaterial({ color }));
    mesh.position.set((index - 1.5) * 0.11, 1.1, 0);
    mesh.rotation.set(0.7, 0.6 + index * 0.3, 0.15);
    scene.add(mesh);
    return mesh;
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
    if (new URLSearchParams(window.location.search).has('probe')) {
  bootProbe(document.body);
} else {
  boot();
}
  };
  renderer.domElement.addEventListener('webglcontextlost', onLost);
  renderer.domElement.addEventListener('webglcontextrestored', onRestored);

  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    for (const mesh of cassettes) mesh.rotation.y += dt * 0.4;
    renderer.render(scene, camera);
    if (++frames === 1) {
      (window as unknown as { __booted: boolean }).__booted = true;
    }
  });
}

if (new URLSearchParams(window.location.search).has('probe')) {
  bootProbe(document.body);
} else {
  boot();
}
