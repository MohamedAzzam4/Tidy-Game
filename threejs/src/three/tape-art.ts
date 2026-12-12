/**
 * The five tape bodies, as geometry.
 *
 * One builder per format, all in the **seated frame** the pools already use
 * (`cassettes.ts:22-27`): local x is the depth into the shelf, y is the long
 * edge standing up, z is the thickness along the row. A seated tape therefore
 * costs no rotation, and the same geometry serves the loose, held and tray
 * poses through `poseFor`.
 *
 * Rules kept here:
 *
 *  - **The shell's bounding box is the format's descriptor, exactly.** The
 *    physics collider, the slot pitch and the silhouette test all read the
 *    descriptor, so the mesh may not be a millimetre proud of it. Detail that
 *    would poke out (a raised bridge) is drawn in the decal instead of modelled,
 *    and it is shaded with vertex colour so a coloured tape keeps a darker
 *    shade of its own colour rather than a foreign grey.
 *  - **Two decal quads and a spine on both faces.** A shelved tape shows its
 *    spine to the room, and which side of the row faces the player depends on
 *    the wall, so both ±x faces carry the spine card.
 *  - **Only the transparent format carries internal geometry**, because it is
 *    the only one you can see through: two reels of different diameter, two
 *    hubs, four corner posts. The other four draw their window in the decal.
 *  - **Vertex colours only shade.** `instanceColor` carries the tape's colour
 *    and multiplies these, so every part is a neutral grey multiplier.
 */

import * as THREE from 'three';
import type { Format } from './formats';

export interface TapeArt {
  format: Format;
  /** The instanced body, vertex-coloured, tinted per instance. */
  shell: THREE.BufferGeometry;
  /** Face card plus both spine cards, with a per-vertex `aBlock` flag. */
  decal: THREE.BufferGeometry;
  /** Opaque parts seen through a translucent shell. Null for opaque formats. */
  internals: THREE.BufferGeometry | null;
  /** Back-face hull for the ink edge on the translucent shell. */
  hull: THREE.BufferGeometry | null;
  triangles: number;
}

interface Part {
  geometry: THREE.BufferGeometry;
  /** Multiplier on the instance colour: 1 is the tape's own colour. */
  shade: number;
  /** Decal block: 0 face, 1 spine. Undefined for shell parts. */
  block?: number;
}

function boxPart(
  w: number,
  h: number,
  d: number,
  at: readonly [number, number, number],
  shade: number,
  block?: number,
): Part {
  const geometry = new THREE.BoxGeometry(w, h, d);
  geometry.translate(at[0], at[1], at[2]);
  return { geometry, shade, block };
}

function cylinderPart(
  radius: number,
  height: number,
  at: readonly [number, number, number],
  shade: number,
  segments = 10,
): Part {
  const geometry = new THREE.CylinderGeometry(radius, radius, height, segments, 1);
  // The cylinder's axis is y; lay it along z so the reels face the broad face.
  geometry.rotateX(Math.PI / 2);
  geometry.translate(at[0], at[1], at[2]);
  return { geometry, shade };
}

/** Concatenate parts into one non-indexed geometry with a per-vertex colour. */
function mergeParts(parts: readonly Part[], withBlock: boolean): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colours: number[] = [];
  const uvs: number[] = [];
  const blocks: number[] = [];
  for (const part of parts) {
    const source = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    const position = source.getAttribute('position');
    const normal = source.getAttribute('normal');
    // uv is what puts a decal on its atlas cell: a merged geometry without it
    // samples one texel for the whole card, which is a black face on screen.
    const uv = source.getAttribute('uv');
    for (let i = 0; i < position.count; i += 1) {
      positions.push(position.getX(i), position.getY(i), position.getZ(i));
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      colours.push(part.shade, part.shade, part.shade);
      uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      if (withBlock) blocks.push(part.block ?? 0);
    }
    if (source !== part.geometry) source.dispose();
    part.geometry.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (withBlock) merged.setAttribute('aBlock', new THREE.Float32BufferAttribute(blocks, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/** A plane facing +z, spanning x (width) and y (height), at `z`. */
function faceQuad(w: number, h: number, y: number, z: number): Part {
  const geometry = new THREE.PlaneGeometry(w, h);
  geometry.translate(0, y, z);
  return { geometry, shade: 1, block: 0 };
}

/** A plane facing ±x, spanning z (thickness) and y (width), at `x`. */
function spineQuad(h: number, w: number, x: number, side: 1 | -1): Part {
  const geometry = new THREE.PlaneGeometry(w, h);
  geometry.rotateY((side * Math.PI) / 2);
  geometry.translate(x, 0, 0);
  return { geometry, shade: 1, block: 1 };
}

/** Body plus the bottom bridge every shell format has. */
function shellParts(format: Format): Part[] {
  const d = format.depthM;
  const w = format.widthM;
  const t = format.thicknessM;
  const parts: Part[] = [boxPart(d, w, t, [0, 0, 0], 1)];
  // The tape bridge along the bottom edge: a shade darker, flush in thickness
  // so the shell's box stays exactly the descriptor.
  parts.push(boxPart(d * 0.62, w * 0.11, t, [0, -w * 0.42, 0], 0.84));
  if (format.id === 'slipcase') {
    // The sleeve's open end, recessed: the cassette edge peeks out at the top.
    parts.push(boxPart(d * 0.86, w * 0.9, t * 0.12, [0, w * 0.04, t * 0.42], 0.72));
  }
  if (format.id === 'double_wide') {
    // Two vertical seams on the broad face, at the spine and the opening edge:
    // a chunky case reads as two tapes in one box. Each strip runs the width of
    // the face and stays inside it, so the shell's box is still the descriptor.
    for (const x of [-d * 0.42, d * 0.42]) {
      parts.push(boxPart(d * 0.03, w * 0.92, t, [x, 0, 0], 0.9));
    }
  }
  return parts;
}

function decalParts(format: Format): Part[] {
  const d = format.depthM;
  const w = format.widthM;
  const t = format.thicknessM;
  const parts: Part[] = [];
  const clear = 0.0005;
  if (format.id === 'transparent') {
    // A frosted strip, not a card: the reels must stay visible.
    parts.push(faceQuad(d * 0.86, w * 0.22, w * 0.3, t / 2 + clear));
  } else {
    parts.push(faceQuad(d * 0.86, w * 0.8, w * 0.02, t / 2 + clear));
  }
  parts.push(spineQuad(w * 0.8, t * 0.86, d / 2 + clear, 1));
  parts.push(spineQuad(w * 0.8, t * 0.86, -d / 2 - clear, -1));
  return parts;
}

function internalsParts(format: Format): Part[] {
  const d = format.depthM;
  const w = format.widthM;
  const t = format.thicknessM;
  const parts: Part[] = [];
  // Two reels, deliberately unequal: one fuller than the other.
  parts.push(cylinderPart(w * 0.17, t * 0.44, [-d * 0.17, 0, 0], 0.32));
  parts.push(cylinderPart(w * 0.115, t * 0.44, [d * 0.19, 0, 0], 0.32));
  // Cream hubs, proud of the reels so the teeth read.
  parts.push(cylinderPart(w * 0.058, t * 0.52, [-d * 0.17, 0, 0], 1.0));
  parts.push(cylinderPart(w * 0.05, t * 0.52, [d * 0.19, 0, 0], 1.0));
  // Corner screw posts.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      parts.push(boxPart(0.006, 0.006, t * 0.5, [sx * d * 0.38, sy * w * 0.4, 0], 0.5));
    }
  }
  return parts;
}

export function buildTapeArt(format: Format): TapeArt {
  const shell = mergeParts(shellParts(format), false);
  const decal = mergeParts(decalParts(format), true);
  const internals = format.shell === 'translucent' ? mergeParts(internalsParts(format), false) : null;
  let hull: THREE.BufferGeometry | null = null;
  if (format.shell === 'translucent') {
    // A back-face shell a hair proud: the silhouette edge, drawn in the colour
    // pass as printed ink so it lands at #2C1B15 without the ink pass touching
    // a tape (tapes are masked out of that pass).
    hull = new THREE.BoxGeometry(format.depthM * 1.008, format.widthM * 1.004, format.thicknessM * 1.02);
  }
  const count = (geometry: THREE.BufferGeometry | null): number => {
    if (!geometry) return 0;
    const position = geometry.getAttribute('position');
    return position ? position.count / 3 : 0;
  };
  return {
    format,
    shell,
    decal,
    internals,
    hull,
    triangles: count(shell) + count(decal) + count(internals) + count(hull),
  };
}

export function disposeTapeArt(art: TapeArt): void {
  art.shell.dispose();
  art.decal.dispose();
  art.internals?.dispose();
  art.hull?.dispose();
}

/** Triangle budget per format: the pool gate in AGENTS.md guardrail 4. */
export const TAPE_TRIANGLE_BUDGET = 320;
