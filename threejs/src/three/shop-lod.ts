import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Format } from './formats';

export const SHOP_LOD_DISTANCE = 3.5;
export const SHOP_LOD_INTERVAL_MS = 250;

/** Close and far lists are packed separately; absent instances cost no triangles. */
export function partitionShopLod<T extends { at: THREE.Vector3 }>(
  tapes: readonly T[], eye: THREE.Vector3,
): { near: T[]; far: T[] } {
  const near: T[] = [];
  const far: T[] = [];
  for (const tape of tapes) {
    (tape.at.distanceToSquared(eye) <= SHOP_LOD_DISTANCE ** 2 ? near : far).push(tape);
  }
  return { near, far };
}

/** 12 triangles for the body plus two 25-triangle reel silhouettes. */
export function makeShopProxy(format: Format): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(format.depthM, format.widthM, format.thicknessM);
  const parts: THREE.BufferGeometry[] = [box];
  for (const [offset, radius] of [[-0.20, 0.29], [0.21, 0.19]]) {
    const reel = new THREE.CircleGeometry(format.depthM * radius, 25);
    reel.translate(0, offset * format.widthM, format.thicknessM / 2 + 0.0005);
    parts.push(reel);
  }
  for (const [i, part] of parts.entries()) {
    const shade = i === 0 ? 1 : 0.28;
    part.setAttribute('color', new THREE.Float32BufferAttribute(
      new Float32Array(part.getAttribute('position').count * 3).fill(shade), 3,
    ));
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}
