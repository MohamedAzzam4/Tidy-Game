/**
 * Step 2, phase 3: the shop's lighting rig, exactly as revision 4 section 8
 * specifies it. Twelve named nodes, one hemisphere, one shadow-casting key and
 * one shadow-casting lamp, `roomFill` gone.
 */

import * as THREE from 'three';

export interface ShopRig {
  sun: THREE.DirectionalLight;
  skyBounce: THREE.HemisphereLight;
  cool: THREE.DirectionalLight;
  floorBounce: THREE.DirectionalLight;
  shelfFill: THREE.PointLight;
  shelfFillRight: THREE.PointLight;
  tableFill: THREE.PointLight;
  pendantA: THREE.PointLight;
  pendantB: THREE.PointLight;
  terracotta: THREE.PointLight;
  lamp: THREE.SpotLight;
  ambient: THREE.AmbientLight;
  setSize(width: number, height: number): void;
  dispose(): void;
}

export const SHOP_LIGHTING = {
  exposure: 0.8,
  sun: {
    colour: '#FFBC75',
    energy: 2.1,
    position: [9.0, 7.5, 2.0] as const,
    target: [0.0, 1.2, 0.0] as const,
    mapSize: 2048,
    frustum: 7.0,
    near: 0.5,
    far: 40,
    bias: -0.0004,
    normalBias: 0.02,
  },
  skyBounce: { sky: '#FFF2DC', ground: '#A86E42', energy: 0.65 },
  cool: { colour: '#A8BCD6', energy: 0.55, position: [-4.0, 2.5, 3.0] as const },
  floorBounce: { colour: '#FFC79A', energy: 0.3, position: [0.5, -3.0, 1.5] as const },
  shelfFill: { colour: '#FFD9B0', energy: 1.6, position: [-3.2, 1.6, -1.9] as const, distance: 4.2 },
  shelfFillRight: { colour: '#FFD9B0', energy: 1.3, position: [-1.2, 1.6, 1.4] as const, distance: 4.0 },
  tableFill: { colour: '#FFE3BD', energy: 0.55, position: [1.5, 1.75, -1.8] as const, distance: 3.2 },
  pendantA: { colour: '#FFE9C9', energy: 0.9, position: [-1.2, 2.75, 1.2] as const, distance: 5.0 },
  pendantB: { colour: '#FFE9C9', energy: 0.9, position: [-1.2, 2.75, -2.2] as const, distance: 5.0 },
  terracotta: { colour: '#FFD9A8', energy: 0.5, position: [1.5, 1.05, 1.5] as const, distance: 2.4 },
  lamp: {
    colour: '#FFE0B0',
    energy: 0.85,
    position: [0.6, 1.62, -5.3] as const,
    target: [1.1, 0.86, -5.2] as const,
    angle: 0.6,
    penumbra: 0.35,
    distance: 1.6,
    mapSize: 1024,
    near: 0.1,
    far: 1.6,
  },
  ambient: { colour: '#E8D6B4', energy: 0.22 },
  fog: { colour: '#F2D5B1', density: 0.006 },
} as const;

export function createShopRig(scene: THREE.Scene): ShopRig {
  const sun = new THREE.DirectionalLight(SHOP_LIGHTING.sun.colour, SHOP_LIGHTING.sun.energy);
  sun.name = 'shop-sun';
  sun.position.set(...SHOP_LIGHTING.sun.position);
  sun.target.position.set(...SHOP_LIGHTING.sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHOP_LIGHTING.sun.mapSize, SHOP_LIGHTING.sun.mapSize);
  sun.shadow.camera.left = -SHOP_LIGHTING.sun.frustum;
  sun.shadow.camera.right = SHOP_LIGHTING.sun.frustum;
  sun.shadow.camera.top = SHOP_LIGHTING.sun.frustum;
  sun.shadow.camera.bottom = -SHOP_LIGHTING.sun.frustum;
  sun.shadow.camera.near = SHOP_LIGHTING.sun.near;
  sun.shadow.camera.far = SHOP_LIGHTING.sun.far;
  sun.shadow.bias = SHOP_LIGHTING.sun.bias;
  sun.shadow.normalBias = SHOP_LIGHTING.sun.normalBias;

  const skyBounce = new THREE.HemisphereLight(
    SHOP_LIGHTING.skyBounce.sky,
    SHOP_LIGHTING.skyBounce.ground,
    SHOP_LIGHTING.skyBounce.energy,
  );
  skyBounce.name = 'shop-sky-bounce';

  const cool = new THREE.DirectionalLight(SHOP_LIGHTING.cool.colour, SHOP_LIGHTING.cool.energy);
  cool.name = 'shop-cool';
  cool.position.set(...SHOP_LIGHTING.cool.position);

  const floorBounce = new THREE.DirectionalLight(SHOP_LIGHTING.floorBounce.colour, SHOP_LIGHTING.floorBounce.energy);
  floorBounce.name = 'shop-floor-bounce';
  floorBounce.position.set(...SHOP_LIGHTING.floorBounce.position);

  const point = (
    name: string,
    spec: { colour: string; energy: number; position: readonly [number, number, number]; distance: number },
  ): THREE.PointLight => {
    const light = new THREE.PointLight(spec.colour, spec.energy, spec.distance);
    light.name = name;
    light.position.set(...spec.position);
    return light;
  };

  const shelfFill = point('shop-shelf-fill', SHOP_LIGHTING.shelfFill);
  const shelfFillRight = point('shop-shelf-fill-right', SHOP_LIGHTING.shelfFillRight);
  const tableFill = point('shop-table-fill', SHOP_LIGHTING.tableFill);
  const pendantA = point('shop-pendant-a', SHOP_LIGHTING.pendantA);
  const pendantB = point('shop-pendant-b', SHOP_LIGHTING.pendantB);
  const terracotta = point('shop-terracotta', SHOP_LIGHTING.terracotta);

  const lamp = new THREE.SpotLight(
    SHOP_LIGHTING.lamp.colour,
    SHOP_LIGHTING.lamp.energy,
    SHOP_LIGHTING.lamp.distance,
    SHOP_LIGHTING.lamp.angle,
    SHOP_LIGHTING.lamp.penumbra,
  );
  lamp.name = 'shop-lamp';
  lamp.position.set(...SHOP_LIGHTING.lamp.position);
  lamp.target.position.set(...SHOP_LIGHTING.lamp.target);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(SHOP_LIGHTING.lamp.mapSize, SHOP_LIGHTING.lamp.mapSize);
  lamp.shadow.camera.near = SHOP_LIGHTING.lamp.near;
  lamp.shadow.camera.far = SHOP_LIGHTING.lamp.far;

  const ambient = new THREE.AmbientLight(SHOP_LIGHTING.ambient.colour, SHOP_LIGHTING.ambient.energy);
  ambient.name = 'shop-ambient';

  scene.add(
    sun,
    sun.target,
    skyBounce,
    cool,
    floorBounce,
    shelfFill,
    shelfFillRight,
    tableFill,
    pendantA,
    pendantB,
    terracotta,
    lamp,
    lamp.target,
    ambient,
  );

  return {
    sun,
    skyBounce,
    cool,
    floorBounce,
    shelfFill,
    shelfFillRight,
    tableFill,
    pendantA,
    pendantB,
    terracotta,
    lamp,
    ambient,
    setSize: () => undefined,
    dispose: () => {
      for (const node of [sun, skyBounce, cool, floorBounce, shelfFill, shelfFillRight, tableFill, pendantA, pendantB, terracotta, lamp, ambient]) {
        scene.remove(node);
      }
      sun.dispose();
      lamp.dispose();
    },
  };
}
