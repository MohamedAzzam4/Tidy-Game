import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SHOP_LIGHTING, createShopRig } from '../../src/three/shop-lighting';

/**
 * Step 2 phase 3: the rig as revision 4 section 8 specifies it. Twelve named
 * nodes, one hemisphere, one shadow-casting key, one shadow-casting lamp, and
 * `roomFill` gone. A renamed or missing node fails here rather than in a frame.
 */
describe('the shop lighting rig', () => {
  const scene = new THREE.Scene();
  const rig = createShopRig(scene);

  it('builds twelve named nodes of the right types', () => {
    expect(rig.sun).toBeInstanceOf(THREE.DirectionalLight);
    expect(rig.skyBounce).toBeInstanceOf(THREE.HemisphereLight);
    expect(rig.cool).toBeInstanceOf(THREE.DirectionalLight);
    expect(rig.floorBounce).toBeInstanceOf(THREE.DirectionalLight);
    for (const light of [rig.shelfFill, rig.shelfFillRight, rig.tableFill, rig.pendantA, rig.pendantB, rig.terracotta]) {
      expect(light).toBeInstanceOf(THREE.PointLight);
    }
    expect(rig.lamp).toBeInstanceOf(THREE.SpotLight);
    expect(rig.ambient).toBeInstanceOf(THREE.AmbientLight);
    const names = [rig.sun, rig.skyBounce, rig.cool, rig.floorBounce, rig.shelfFill, rig.shelfFillRight, rig.tableFill, rig.pendantA, rig.pendantB, rig.terracotta, rig.lamp, rig.ambient].map((light) => light.name);
    expect(new Set(names).size).toBe(12);
    for (const name of names) expect(name.startsWith('shop-')).toBe(true);
  });

  it('carries the energies the plan prints', () => {
    expect(rig.sun.intensity).toBeCloseTo(2.1, 6);
    expect(rig.skyBounce.intensity).toBeCloseTo(0.65, 6);
    expect(rig.cool.intensity).toBeCloseTo(0.55, 6);
    expect(rig.floorBounce.intensity).toBeCloseTo(0.3, 6);
    expect(rig.ambient.intensity).toBeCloseTo(0.22, 6);
    expect(rig.lamp.intensity).toBeCloseTo(0.85, 6);
  });

  it('fits the sun to the shop with the 7.0 m frustum and a 2048 map', () => {
    expect(rig.sun.shadow.camera.left).toBeCloseTo(-7.0, 6);
    expect(rig.sun.shadow.camera.right).toBeCloseTo(7.0, 6);
    expect(rig.sun.shadow.camera.top).toBeCloseTo(7.0, 6);
    expect(rig.sun.shadow.camera.bottom).toBeCloseTo(-7.0, 6);
    expect(rig.sun.shadow.mapSize.x).toBe(SHOP_LIGHTING.sun.mapSize);
    expect(SHOP_LIGHTING.sun.mapSize).toBe(2048);
  });

  it('keeps the bench lamp as a shadow caster with its measured near and far', () => {
    expect(rig.lamp.castShadow).toBe(true);
    expect(rig.lamp.shadow.camera.near).toBeCloseTo(0.1, 6);
    expect(rig.lamp.shadow.camera.far).toBeCloseTo(1.6, 6);
  });

  it('has no roomFill, and exactly one hemisphere', () => {
    const names = scene.children.map((child) => child.name).filter(Boolean);
    expect(names).not.toContain('shop-room-fill');
    const hemispheres = scene.children.filter((child) => child instanceof THREE.HemisphereLight);
    expect(hemispheres).toHaveLength(1);
  });

  it('fogs the room at the density the plan settles', () => {
    expect(SHOP_LIGHTING.fog.density).toBeCloseTo(0.006, 6);
  });
});
