import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LIGHTING, applyToneMapping, createLightingRig } from '../../src/three/lighting';

/**
 * T-LIGHT: the rig is a set of constants, and the constants are the approved
 * build's. These are unit assertions on the rig object rather than on rendered
 * pixels, so a drift in a light's energy or in the exposure fails here before
 * anyone looks at a frame. The rendered checks (ink colour, palette
 * separation, tape width at 0.9 m) live in `tests/visual/probe.spec.ts`.
 */
describe('T-LIGHT rig', () => {
  const scene = new THREE.Scene();
  const rig = createLightingRig(scene);

  it('casts shadow from the sun and the desk lamp, and from nothing else', () => {
    // Two casters since 2026-12-06: the sun, and the desk lamp as a real spot
    // light so its pool is computed rather than painted. Every other light is
    // fill and must stay cheap.
    const casters = scene.children.filter((child) => (child as THREE.Light).isLight && (child as THREE.Light).castShadow);
    expect(casters.map((light) => light.name).sort()).toEqual(['lamp', 'sun']);
    expect(rig.lamp.castShadow).toBe(true);
    expect(rig.lamp.color.getHexString()).toBe('ffd9a0');
    expect(rig.lamp.intensity).toBeCloseTo(0.6, 5);
    expect(rig.lamp.angle).toBeCloseTo(0.55, 5);
    // The shadow camera has to be tight: at near 0.05 the map returned shadow
    // everywhere and the lamp contributed nothing to the frame, and at near
    // 0.15 the pool appears.
    expect(rig.lamp.shadow.camera.near).toBeCloseTo(0.15, 5);
    expect(rig.lamp.shadow.camera.far).toBeCloseTo(1.2, 5);
    // `distance` must stay 0, and this assertion is the one that makes the far
    // claim above true: `SpotLightShadow.updateMatrices` sets
    // `camera.far = light.distance || camera.far`, so any non-zero distance
    // replaces the far plane at render time and the line above would certify a
    // number the renderer throws away.
    expect(rig.lamp.distance).toBe(0);
  });

  it('locks the sun to the approved constants', () => {
    expect(rig.sun.color.getHexString()).toBe('ffeecb');
    expect(rig.sun.intensity).toBeCloseTo(1.75, 5);
    expect(rig.sun.shadow.mapSize.x).toBe(2048);
    // Every surface the sun can reach, in the shadow camera's own axes: 5.05 m
    // to the right wall, 4.71 m to the top-front corner, so 5.5 with margin.
    // A smaller extent is a hard edge where shadowing stops, not where the
    // light does.
    expect(rig.sun.shadow.camera.left).toBe(-5.5);
    expect(rig.sun.shadow.camera.right).toBe(5.5);
    expect(rig.sun.shadow.camera.far).toBe(30);
    // The sun's axis passes through the window's centre, so the light goes
    // through the opening rather than past it.
    expect(rig.sun.target.position.toArray()).toEqual([-1.05, 1.8, -3.5]);
    expect(rig.sun.shadow.bias).toBeCloseTo(-0.0004, 6);
    expect(rig.sun.shadow.normalBias).toBeCloseTo(0.02, 6);
  });

  it('carries the fills the approved rig has, at the values that balance it', () => {
    expect(rig.sky.color.getHexString()).toBe('dfd4c4');
    expect(rig.sky.intensity).toBeCloseTo(1.15, 5);
    expect(rig.cool.color.getHexString()).toBe('a8bcd6');
    expect(rig.cool.intensity).toBeCloseTo(0.85, 5);
    expect(rig.bounce.color.getHexString()).toBe('ffc79a');
    expect(rig.shelfFill.distance).toBeCloseTo(3.6, 5);
    expect(rig.shelfFillRight.distance).toBeCloseTo(3.2, 5);
    expect(rig.ambient.color.getHexString()).toBe('e8d6b4');
  });

  it('has no SSAO pass', () => {
    expect(LIGHTING.ssao).toBe(false);
  });

  it('applies ACES at exposure 0.80 in one place', () => {
    // A stub, because constructing a WebGLRenderer needs a live GL context and
    // these are the four properties the pipeline owns.
    const stub = {
      outputColorSpace: '',
      toneMapping: -1,
      toneMappingExposure: -1,
      shadowMap: { enabled: false, type: -1 },
    } as unknown as THREE.WebGLRenderer;
    applyToneMapping(stub);
    expect(stub.outputColorSpace).toBe(THREE.SRGBColorSpace);
    expect(stub.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(stub.toneMappingExposure).toBeCloseTo(0.8, 5);
    expect(stub.shadowMap.enabled).toBe(true);
    expect(stub.shadowMap.type).toBe(THREE.PCFSoftShadowMap);
  });
});
