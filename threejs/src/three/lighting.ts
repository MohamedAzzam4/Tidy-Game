import * as THREE from 'three';

/**
 * The lighting rig and the tone curve, ported from the approved build.
 *
 * Every number here carries the line it came from. `room.gd:246-292` builds
 * the rig and `room.gd:233-241` sets the environment; this module is the only
 * place either is expressed, so a test can read the constants instead of
 * scraping them out of a scene graph.
 *
 * Two deliberate departures from the Godot source, both recorded in
 * `LESSONS_LEARNED.md`:
 *
 * - The sun's energy is 1.75, not 0.70. three's `DirectionalLight` energy and
 *   Godot's `light_energy` are not the same unit; 0.70 in Godot renders far
 *   darker here, and 1.75 is the value that matches the reference desk sample
 *   after ACES.
 * - The room-side fill (`roomFill`) does not exist in the approved build,
 *   which gets its back-wall light from the window. This probe has no window
 *   until T1.6, so the fill stands in for it and must be removed when the
 *   window lands.
 */

export interface LightSpec {
  readonly colour: string;
  readonly energy: number;
  readonly position: readonly [number, number, number];
}

export const LIGHTING = {
  /** `room.gd:233-234`: ACES at exposure 0.80. */
  toneMapping: 'ACESFilmic' as const,
  exposure: 0.8,
  /**
   * `room.gd:247-255`: sun #ffeecb, shadowed, rotation (-38, 168, 0).
   *
   * The rotation was the approved build's, and it stood the sun outside the
   * room's left flank, so nothing about the window was in the light's path.
   * The sun now stands outside the back wall on the window's own line, aimed at
   * the window's centre (x -1.05, y 1.80, z -3.5), at 30 degrees of elevation -
   * direction (0, -0.5, 0.866) - so the light rakes through the opening and the
   * mullion cross lands in the patch on the floor and the desk.
   */
  sun: {
    colour: '#ffeecb',
    energy: 1.75,
    position: [-1.05, 7.8, -13.89] as const,
    target: [-1.05, 1.8, -3.5] as const,
    shadowMapSize: 2048,
    /**
     * Ortho half-extent: every surface the sun can reach, not only the shaft's
     * footprint. Measured in the shadow camera's own axes, the room needs 5.05
     * on the -x side (the right wall and the floor beside it) and 4.71 at the
     * top-front corner; 4.5 left both outside, which is a hard edge where
     * shadowing stops rather than where the light does. 5.5 covers both and
     * still leaves ~5.4 mm per texel at 2048, so a 60 mm mullion reads as a bar.
     */
    frustum: 5.5,
    near: 0.5,
    far: 30,
    /** Godot `shadow_bias` 0.04 and `shadow_normal_bias` 2.5, in metres. */
    bias: -0.0004,
    normalBias: 0.02,
  } as const,
  /** `room.gd:258-262`: cool sky bounce, no shadows. */
  sky: { colour: '#dfd4c4', energy: 1.15, position: [-2.0, 5.0, -6.0] } as const,
  /** Stand-in for the window until T1.6; not in the approved rig. */
  roomFill: { colour: '#ffe9c9', energy: 0.3, position: [-0.5, 2.6, 4.0] } as const,
  /** `room.gd:279-283`: cool directional, no shadows. */
  cool: { colour: '#a8bcd6', energy: 0.85, position: [-4.0, 2.5, 3.0] } as const,
  /** `room.gd:284-288`: warm bounce off the floor. */
  bounce: { colour: '#ffc79a', energy: 0.22, position: [0.5, -3.0, 1.5] } as const,
  /** `room.gd:264-277`: the two shelf fills, omni in Godot, point here. */
  shelfFill: { colour: '#ffd9b0', energy: 1.6, position: [-3.0, 1.5, -1.1], distance: 3.6 } as const,
  shelfFillRight: { colour: '#ffd9b0', energy: 1.3, position: [2.6, 1.6, -2.6], distance: 3.2 } as const,
  /** Desk-local fill; not in the approved rig, added for the probe's stack. */
  tableFill: { colour: '#ffe3bd', energy: 0.55, position: [-1.35, 1.75, -1.05], distance: 3.2 } as const,
  /** Low warm ambient so nothing reads near black before the window exists. */
  ambient: { colour: '#e8d6b4', energy: 0.3 } as const,
  /** No SSAO anywhere in this build; contact AO is baked into quads. */
  ssao: false,
} as const;

export interface LightingRig {
  sun: THREE.DirectionalLight;
  sky: THREE.DirectionalLight;
  roomFill: THREE.DirectionalLight;
  cool: THREE.DirectionalLight;
  bounce: THREE.DirectionalLight;
  shelfFill: THREE.PointLight;
  shelfFillRight: THREE.PointLight;
  tableFill: THREE.PointLight;
  /** The desk lamp: the only shadow-casting point light in the room. */
  lamp: THREE.SpotLight;
  ambient: THREE.AmbientLight;
}

/**
 * The tone curve and colour pipeline. One place, so the exposure cannot drift
 * between the probe and the game, and so a test can assert the shipped value
 * rather than a copy of it.
 */
export function applyToneMapping(renderer: THREE.WebGLRenderer): void {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LIGHTING.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

/** Build the rig and add it to `scene`. */
export function createLightingRig(scene: THREE.Scene): LightingRig {
  const sun = new THREE.DirectionalLight(LIGHTING.sun.colour, LIGHTING.sun.energy);
  sun.position.set(...LIGHTING.sun.position);
  sun.castShadow = true;
  sun.shadow.mapSize.set(LIGHTING.sun.shadowMapSize, LIGHTING.sun.shadowMapSize);
  sun.shadow.camera.left = -LIGHTING.sun.frustum;
  sun.shadow.camera.right = LIGHTING.sun.frustum;
  sun.shadow.camera.top = LIGHTING.sun.frustum;
  sun.shadow.camera.bottom = -LIGHTING.sun.frustum;
  sun.shadow.camera.near = LIGHTING.sun.near;
  sun.shadow.camera.far = LIGHTING.sun.far;
  sun.shadow.bias = LIGHTING.sun.bias;
  sun.shadow.normalBias = LIGHTING.sun.normalBias;
  sun.target.position.set(...LIGHTING.sun.target);
  sun.name = 'sun';
  scene.add(sun);
  scene.add(sun.target);

  const directional = (name: string, spec: LightSpec): THREE.DirectionalLight => {
    const light = new THREE.DirectionalLight(spec.colour, spec.energy);
    light.position.set(...spec.position);
    light.name = name;
    scene.add(light);
    return light;
  };

  const point = (name: string, spec: LightSpec & { readonly distance: number }): THREE.PointLight => {
    const light = new THREE.PointLight(spec.colour, spec.energy, spec.distance, 2);
    light.position.set(...spec.position);
    light.name = name;
    scene.add(light);
    return light;
  };

  /**
   * The desk lamp as a real light (user's direction, 2026-12-06): the engine
   * computes the pool instead of the room painting one. It sits where the shade
   * is and points at the desk under it; the cone half-angle is the shade's own
   * 0.34 rad, opened to 0.55 so light spills past the rim.
   *
   * The shadow camera is tight on purpose. With near 0.05 and far 3.0 the map
   * returned shadow everywhere and the light contributed nothing at all -
   * measured, four desk pixels byte-identical at two energies - and at near
   * 0.15 / far 1.2 the pool appears. A lamp 0.37 m above its desk needs no more
   * than that.
   */
  // `distance` 0 on purpose: three's `SpotLightShadow.updateMatrices` sets
  // `camera.far = light.distance || camera.far`, so a non-zero distance
  // silently overwrites whatever far plane is configured here. With 3.0 the
  // far plane was 3.0 and the 1.2 below was never in effect - a pinned number
  // the renderer discarded. Zero hands the far plane back to the camera.
  const lamp = new THREE.SpotLight('#ffd9a0', 0.6, 0, 0.55, 0.5, 2);
  lamp.position.set(-2.765, 1.19, -1.9);
  lamp.target.position.set(-2.765, 0.82, -1.9);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.camera.near = 0.15;
  lamp.shadow.camera.far = 1.2;
  lamp.shadow.bias = -0.0006;
  lamp.shadow.normalBias = 0.01;
  lamp.name = 'lamp';
  scene.add(lamp);
  scene.add(lamp.target);
  lamp.target.updateMatrixWorld();

  const ambient = new THREE.AmbientLight(LIGHTING.ambient.colour, LIGHTING.ambient.energy);
  ambient.name = 'ambient';
  scene.add(ambient);

  return {
    sun,
    sky: directional('sky', LIGHTING.sky),
    roomFill: directional('roomFill', LIGHTING.roomFill),
    cool: directional('cool', LIGHTING.cool),
    bounce: directional('bounce', LIGHTING.bounce),
    shelfFill: point('shelfFill', LIGHTING.shelfFill),
    shelfFillRight: point('shelfFillRight', LIGHTING.shelfFillRight),
    tableFill: point('tableFill', LIGHTING.tableFill),
    lamp,
    ambient,
  };
}
