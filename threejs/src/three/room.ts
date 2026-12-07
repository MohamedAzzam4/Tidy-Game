import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BAYS,
  BOARD_TOP,
  ROOM,
  ROWS,
  ROW_LEN,
  SLOTS_PER_ROW,
  SLOT_PITCH,
  SKILL_SURFACES,
  SURFACES,
  TAPE_W,
  rowChannel,
  type Bay,
  type Row,
  DECOR_BAYS,
  NOTEBOOK_AT,
  type SkillSurfaceId,
} from './layout';
import { labelCellOffset, labelMaterial, toonMaterial } from './materials';
import { Rng } from '../game/rng';

/**
 * The room: shell, window, furniture and the twelve props of T1.6.
 *
 * Every position derives from `layout.ts` — the room extents, the bay list, the
 * rows and the declared `SURFACES` — never from a hand-typed world coordinate
 * (AGENTS.md guardrail 5, LESSONS 1). The one thing this module owns that the
 * layout does not is furniture construction: a desk top whose surface is the
 * desk surface, a carcass around the bays, a bench whose mat top is the bench
 * surface.
 *
 * Two rules that are not obvious from the code:
 *
 * - **Nothing here casts a shadow.** The lighting rig was locked at G1 and the
 *   sun's shadow map is part of the approved frame. A wall that cast a shadow
 *   would turn the sun into a light shaft through the window and move every
 *   measured pixel. The shell is drawn, not simulated; a sun shaft is a
 *   lighting change and belongs to whoever is allowed to change lighting.
 * - **No new lights.** The window is art, not an emitter. `lighting.ts` keeps
 *   its stand-in fill for the window until a lighting task retires it.
 */

/** Surface colours. Every one sits well above the ink in luminance. */
export const ROOM_COLOURS = {
  /** `room.gd:82` wall albedo `#f7e7c6`, pulled a step warmer for the toon path. */
  wall: '#efdcba',
  ceiling: '#f4e7cc',
  /** `room.gd:79` floor albedo. */
  floor: '#b08a62',
  /**
   * Desk and bench. The user asked for "normal wood, a natural mid-tone, not
   * dark and not glossy" on 2026-12-05. The approved build's desk is white
   * albedo times `wood_furniture_grain.png`, whose mean is `#724022` (dark), so
   * this is deliberately lighter than the approved texture: it is his call, not
   * a drift.
   */
  wood: '#a07c56',
  woodGrain: '#7c5a39',
  woodLight: '#b18f68',
  /** `room.gd:89-91` shelf woods. */
  shelf: '#c39a6e',
  shelfBack: '#8a6244',
  frame: '#e7d8bb',
  baseboard: '#dbc9a9',
  metal: '#b9b3a2',
  cream: '#f6ecd8',
  card: '#d8c4a8',
  leaf: '#6f9a58',
  leafDeep: '#5d8549',
  terracotta: '#bb7852',
  /** Cutting mat: Godot's dark green lightened so the shade band stays off black. */
  mat: '#7f9070',
  /** Lamp metal and clock hands: `#3a2620` in Godot, lightened for the same reason. */
  dark: '#6d4c38',
  rug: '#c9a98b',
} as const;

export const ROOM_DIMS = {
  /** `room.gd:294`: the floor slab is 0.12 thick with its top at y = 0. */
  floorThickness: 0.12,
  ceilingThickness: 0.12,
  /** `room.gd:302-305`: 0.2 m walls, inner faces on the room extents. */
  wallThickness: 0.2,
  baseboardHeight: 0.14,
  baseboardDepth: 0.05,
  /**
   * Window opening, `room.gd:305-315`: 1.9 x 1.5 m with its sill at 1.05 m,
   * centred at x = -1.05, in the back wall.
   */
  window: {
    centreX: -1.05,
    width: 1.9,
    sillY: 1.05,
    height: 1.5,
    frame: 0.09,
    mullion: 0.06,
  },
  /** Furniture section sizes, from the approved build's `_box` calls. */
  deskTopThickness: 0.08,
  deskLeg: 0.1,
  deskApron: 0.09,
  benchTopThickness: 0.09,
  matThickness: 0.012,
  boardDepth: 0.34,
  shelfPanel: 0.05,
  shelfBack: 0.04,
  dividerThickness: 0.04,
  /** Dividers stop this far short of the board's front edge so they cannot hide a row tag. */
  dividerSetback: 0.1,
} as const;

type SurfaceId = (typeof SURFACES)[number]['id'];

const SURFACE_BY_ID = new Map<string, (typeof SURFACES)[number]>(SURFACES.map((entry) => [entry.id, entry]));

function surface(id: SurfaceId) {
  const found = SURFACE_BY_ID.get(id);
  if (!found) throw new Error(`unknown surface ${id}`);
  return found;
}

// --------------------------------------------------------------- textures

/**
 * A deterministic data texture. Drawn in code rather than shipped as a bitmap:
 * the grain is a few dozen wobbly strokes, which reads drawn instead of
 * photographic, and it is identical in the browser and in a unit test.
 */
function dataTexture(size: number, pixel: (x: number, y: number) => [number, number, number]): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const [r, g, b] = pixel(x, y);
      const i = (y * size + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

const clamp255 = (value: number): number => Math.max(0, Math.min(255, Math.round(value)));

/** Furniture grain: long wavy streaks along V, a few knots, no gloss. */
export function woodGrainTexture(base = ROOM_COLOURS.wood, dark = ROOM_COLOURS.woodGrain, seed = 7): THREE.DataTexture {
  const size = 256;
  const rng = new Rng(seed);
  const [br, bg, bb] = hexToRgb(base);
  const [dr, dg, db] = hexToRgb(dark);
  const streaks = Array.from({ length: 90 }, () => ({
    x: rng.range(0, size),
    width: rng.range(0.6, 3.4),
    depth: rng.range(0.05, 0.2),
    phase: rng.range(0, Math.PI * 2),
    wobble: rng.range(1.2, 4.5),
  }));
  const knots = Array.from({ length: 5 }, () => ({ x: rng.range(0, size), y: rng.range(0, size), r: rng.range(3, 7) }));
  return dataTexture(size, (x, y) => {
    let k = 0;
    for (const streak of streaks) {
      const centre = streak.x + Math.sin((y / size) * Math.PI * 2 * streak.wobble + streak.phase) * 5;
      const distance = Math.abs(((x - centre + size * 1.5) % size) - size * 0.5);
      if (distance < streak.width) {
        const falloff = 1 - distance / streak.width;
        k = Math.max(k, streak.depth * falloff);
      }
    }
    for (const knot of knots) {
      const d = Math.hypot(x - knot.x, y - knot.y);
      if (d < knot.r) k = Math.max(k, 0.45 * (1 - d / knot.r));
    }
    return [clamp255(br + (dr - br) * k), clamp255(bg + (dg - bg) * k), clamp255(bb + (db - bb) * k)];
  });
}

/**
 * Floor boards.
 *
 * The first pass drew evenly spaced seams across a flat fill, which reads as
 * pale tile, not wood (raised by main on 2026-12-05, and he has asked for wood
 * twice). This draws boards instead: four lanes with their own tone, seams down
 * the lane edges, a break inside each lane at a different height so the joints
 * do not line up across the floor, and lengthwise grain streaks that follow the
 * board direction.
 */
export function floorBoardTexture(base = ROOM_COLOURS.floor, seed = 11): THREE.DataTexture {
  const size = 256;
  const lanes = 4;
  const laneWidth = size / lanes;
  const rng = new Rng(seed);
  const tone = Array.from({ length: lanes }, () => rng.range(-0.06, 0.06));
  // Staggered breaks: each lane breaks at its own height, and the break is
  // wrapped so the texture still tiles.
  const breaks = Array.from({ length: lanes }, () => Math.floor(rng.range(0, size)));
  const [br, bg, bb] = hexToRgb(base);
  const grainPhase = Array.from({ length: lanes }, () => rng.range(0, Math.PI * 2));
  return dataTexture(size, (x, y) => {
    const lane = Math.min(lanes - 1, Math.floor(x / laneWidth));
    const laneOffset = x - lane * laneWidth;
    // Seam between boards: 1.5 px of darker wood, not a black rule.
    if (laneOffset < 1.5) {
      return [clamp255(br * 0.66), clamp255(bg * 0.66), clamp255(bb * 0.66)];
    }
    // Board end, staggered per lane.
    const breakDistance = Math.abs(((y - breaks[lane] + size * 1.5) % size) - size * 0.5);
    const nearBreak = size * 0.5 - breakDistance;
    if (nearBreak < 1.5) {
      return [clamp255(br * 0.7), clamp255(bg * 0.7), clamp255(bb * 0.7)];
    }
    // Grain along the board, with a slow wave so it is not a ruled pattern.
    const wave = Math.sin((x * 0.9 + grainPhase[lane]) + Math.sin(y * 0.035) * 2.2);
    const fine = Math.sin(y * 0.55 + lane * 2.7) * 0.5 + Math.sin(y * 1.9 + lane) * 0.25;
    const grain = 1 + wave * 0.035 + fine * 0.02;
    const k = (1 + tone[lane]) * grain;
    return [clamp255(br * k), clamp255(bg * k), clamp255(bb * k)];
  });
}

/** Plaster: very low-amplitude mottling so a big wall is not a flat fill. */
export function plasterTexture(base = ROOM_COLOURS.wall, seed = 23): THREE.DataTexture {
  const size = 128;
  const rng = new Rng(seed);
  const blobs = Array.from({ length: 40 }, () => ({ x: rng.range(0, size), y: rng.range(0, size), r: rng.range(6, 22), t: rng.range(-0.035, 0.035) }));
  const [br, bg, bb] = hexToRgb(base);
  return dataTexture(size, (x, y) => {
    let k = 1;
    for (const blob of blobs) {
      const d = Math.hypot(x - blob.x, y - blob.y);
      if (d < blob.r) k += blob.t * (1 - d / blob.r);
    }
    return [clamp255(br * k), clamp255(bg * k), clamp255(bb * k)];
  });
}

/**
 * A drawn sunset for the window, used when the photo is not loaded yet.
 *
 * It has to read as a sunset, not as a blank pane: the first version sat at
 * cream and, through the glass at shipped settings, came out white, which made
 * a missing photo look like a look decision. Three bands (dusk, amber, orange
 * at the horizon), a low sun with its glow, and two cloud streaks.
 */
export function sunsetTexture(): THREE.DataTexture {
  const size = 128;
  const dusk = hexToRgb('#c08a5e');
  const amber = hexToRgb('#e2a05c');
  const horizon = hexToRgb('#cf6f2c');
  const sun = hexToRgb('#ffe3a4');
  const cloud = hexToRgb('#9c6236');
  const at = (a: number, b: number, k: number) => a + (b - a) * k;
  return dataTexture(size, (x, y) => {
    const v = y / size;
    // Dusk at the top of the frame, orange along the sill.
    const lower = Math.min(1, Math.max(0, (v - 0.15) / 0.5));
    const upper = Math.max(0, (v - 0.65) / 0.35);
    let r = at(at(dusk[0], amber[0], lower), horizon[0], upper);
    let g = at(at(dusk[1], amber[1], lower), horizon[1], upper);
    let b = at(at(dusk[2], amber[2], lower), horizon[2], upper);
    const d = Math.hypot((x - size * 0.62) / size, (y - size * 0.42) / size);
    const glow = Math.max(0, 1 - d * 1.8);
    const disc = Math.max(0, 1 - d / 0.13);
    r = r * (1 - glow * 0.45) + sun[0] * glow * 0.45 + disc * 70;
    g = g * (1 - glow * 0.45) + sun[1] * glow * 0.45 + disc * 60;
    b = b * (1 - glow * 0.45) + sun[2] * glow * 0.45 + disc * 30;
    const streak = Math.sin(v * 26 + x * 0.035) > 0.86 ? 0.3 : 0;
    r = r * (1 - streak) + cloud[0] * streak;
    g = g * (1 - streak) + cloud[1] * streak;
    b = b * (1 - streak) + cloud[2] * streak;
    return [clamp255(r), clamp255(g), clamp255(b)];
  });
}

/** Toon material with a texture. Same alpha-0 lit-surface marker as `toonMaterial`. */
export function texturedToon(map: THREE.Texture, color = '#ffffff'): THREE.MeshToonMaterial {
  const material = toonMaterial({ color });
  material.map = map;
  return material;
}

/**
 * Unlit surface that still walks the tone curve: alpha 0 puts it in the lit
 * path, so the window reads as part of the frame rather than pasted on top.
 */
function unlitMaterial(map: THREE.Texture, color = '#ffffff'): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ map, color });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      '#include <opaque_fragment>\n\tgl_FragColor.a = 0.0;',
    );
  };
  return material;
}

// --------------------------------------------------------------- helpers

interface Built {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/** Track what we create so a rebuild can dispose it (AGENTS.md guardrail 3). */
class Builder {
  readonly group = new THREE.Group();
  readonly built: Built[] = [];
  readonly textures: THREE.Texture[] = [];

  box(
    name: string,
    size: readonly [number, number, number],
    position: readonly [number, number, number],
    material: THREE.Material,
    rotation: readonly [number, number, number] = [0, 0, 0],
    parent: THREE.Object3D = this.group,
  ): THREE.Mesh {
    const geometry = new THREE.BoxGeometry(size[0], size[1], size[2]);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(position[0], position[1], position[2]);
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    this.built.push({ mesh, geometry, material });
    return mesh;
  }

  plane(
    name: string,
    size: readonly [number, number],
    position: readonly [number, number, number],
    material: THREE.Material,
    rotation: readonly [number, number, number] = [0, 0, 0],
    parent: THREE.Object3D = this.group,
  ): THREE.Mesh {
    const geometry = new THREE.PlaneGeometry(size[0], size[1]);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(position[0], position[1], position[2]);
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    parent.add(mesh);
    this.built.push({ mesh, geometry, material });
    return mesh;
  }

  /** A round decal: the art's inscribed circle maps onto the disc exactly. */
  disc(
    name: string,
    radius: number,
    position: readonly [number, number, number],
    material: THREE.Material,
    rotation: readonly [number, number, number] = [0, 0, 0],
    parent: THREE.Object3D = this.group,
    segments = 64,
  ): THREE.Mesh {
    const geometry = new THREE.CircleGeometry(radius, segments);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(position[0], position[1], position[2]);
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    parent.add(mesh);
    this.built.push({ mesh, geometry, material });
    return mesh;
  }

  cylinder(
    name: string,
    radius: number,
    height: number,
    position: readonly [number, number, number],
    material: THREE.Material,
    rotation: readonly [number, number, number] = [0, 0, 0],
    parent: THREE.Object3D = this.group,
    radialSegments = 20,
  ): THREE.Mesh {
    const geometry = new THREE.CylinderGeometry(radius, radius, height, radialSegments);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(position[0], position[1], position[2]);
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    parent.add(mesh);
    this.built.push({ mesh, geometry, material });
    return mesh;
  }

  torus(
    name: string,
    radius: number,
    tube: number,
    position: readonly [number, number, number],
    material: THREE.Material,
    rotation: readonly [number, number, number] = [0, 0, 0],
    parent: THREE.Object3D = this.group,
  ): THREE.Mesh {
    const geometry = new THREE.TorusGeometry(radius, tube, 8, 32);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(position[0], position[1], position[2]);
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    parent.add(mesh);
    this.built.push({ mesh, geometry, material });
    return mesh;
  }

  cone(
    name: string,
    radiusTop: number,
    radiusBottom: number,
    height: number,
    position: readonly [number, number, number],
    material: THREE.Material,
    rotation: readonly [number, number, number] = [0, 0, 0],
    parent: THREE.Object3D = this.group,
  ): THREE.Mesh {
    const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 20, 1, true);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(position[0], position[1], position[2]);
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    parent.add(mesh);
    this.built.push({ mesh, geometry, material });
    return mesh;
  }

  dispose(): void {
    for (const item of this.built) {
      item.geometry.dispose();
      item.material.dispose();
    }
    for (const texture of this.textures) texture.dispose();
  }
}

// --------------------------------------------------------------- props

export type PropMount = 'surface' | 'stack' | 'wall-back' | 'wall-left' | 'wall-right' | 'ceiling';

export interface PropRecord {
  /** Stable id, used by the report and the tests. */
  id: string;
  kind: string;
  mount: PropMount;
  /** Declared support: a `SURFACES` id for a surface mount, or the wall's plane. */
  surfaceId: string;
  /** The object the prop is drawn as, for a bounding-box read. */
  object: THREE.Object3D;
  /** World point that has to sit on the support, within 5 mm. */
  contact: THREE.Vector3;
  /** What the prop is made of, in one line, for the checkpoint report. */
  note: string;
}

/** The props of T1.6 plus the user's later plant and poster steering. */
export const PROP_IDS = [
  'desk-lamp',
  'plant-left',
  'plant-right',
  'plant-fiddle-back',
  'plant-snake-corner',
  'plant-fiddle-bench',
  'plant-snake-wall',
  'ceiling-fan',
  'boombox',
  'wall-clock',
  'poster-cassette',
  'book-lower',
  'book-upper',
  'mug',
  'notebook',
] as const;

// --------------------------------------------------------------- room shell

export interface RoomOptions {
  /** Window backdrop. Falls back to a drawn sunset when absent. */
  sky?: THREE.Texture;
  matchLabels?: boolean;
  openRoom?: boolean;
}

export interface RoomBuild {
  group: THREE.Group;
  props: PropRecord[];
  /** Furniture surfaces the props sit on, as world boxes (max.y is the top). */
  surfaces: Map<string, THREE.Box3>;
  /** Row labels, one instance per row. */
  labels: THREE.InstancedMesh | null;
  dispose: () => void;
}

/** Floor, ceiling, four walls with the window opening, and the baseboards. */
export function buildRoom(options: RoomOptions = {}): THREE.Group {
  const b = new Builder();
  const { halfX, halfZ, height } = ROOM;
  const { floorThickness, ceilingThickness, wallThickness, baseboardHeight, baseboardDepth } = ROOM_DIMS;

  const floorMap = floorBoardTexture();
  floorMap.repeat.set(halfX, halfZ);
  // Planks run front to back, not across the frame: the seams read as a floor
  // rather than as stripes painted on it.
  floorMap.rotation = Math.PI / 2;
  floorMap.center.set(0.5, 0.5);
  b.textures.push(floorMap);
  const wallMap = plasterTexture();
  wallMap.repeat.set(halfX, height * 0.5);
  b.textures.push(wallMap);

  const floorMaterial = texturedToon(floorMap, '#ffffff');
  const wallMaterial = texturedToon(wallMap, ROOM_COLOURS.wall);
  const ceilingMaterial = toonMaterial({ color: ROOM_COLOURS.ceiling });
  const frameMaterial = toonMaterial({ color: ROOM_COLOURS.frame });

  // Floor slab: top exactly at y = 0, so every floor contact is y = 0.
  // The floor receives shadows because the plants cast them: the sun is the one
  // shadowed light, and a plant standing on a floor that cannot receive a shadow
  // reads as pasted on. Nothing else casts, so the only shadow in the room is a
  // plant's.
  const floor = b.box('room-floor', [halfX * 2, floorThickness, halfZ * 2], [0, -floorThickness / 2, 0], floorMaterial);
  floor.receiveShadow = true;
  b.box('room-ceiling', [halfX * 2, ceilingThickness, halfZ * 2], [0, height + ceilingThickness / 2, 0], ceilingMaterial);

  // Walls sit outside the room extents, so their inner faces are on ±halfX, ±halfZ.
  const t = wallThickness;
  b.box('wall-left', [t, height, halfZ * 2], [-halfX - t / 2, height / 2, 0], wallMaterial);
  b.box('wall-right', [t, height, halfZ * 2], [halfX + t / 2, height / 2, 0], wallMaterial);
  b.box('wall-front', [halfX * 2, height, t], [0, height / 2, halfZ + t / 2], wallMaterial);

  // Back wall around the window opening (`room.gd:305-310`).
  const w = ROOM_DIMS.window;
  const leftEdge = w.centreX - w.width / 2;
  const rightEdge = w.centreX + w.width / 2;
  const leftWidth = leftEdge + halfX;
  const rightWidth = halfX - rightEdge;
  // One piece, not four. Four boxes abutting round the opening put two
  // coplanar side faces on the same plane at the opening's right edge; the
  // faces take almost no light (their normals point along the wall) and the
  // depth buffer alternated between them, which drew as a dashed line from the
  // window head to the ceiling. A single shape with a real hole has one front
  // face and no abutting faces anywhere.
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-halfX, 0);
  wallShape.lineTo(halfX, 0);
  wallShape.lineTo(halfX, height);
  wallShape.lineTo(-halfX, height);
  wallShape.closePath();
  const opening = new THREE.Path();
  opening.moveTo(leftEdge, w.sillY);
  opening.lineTo(leftEdge, w.sillY + w.height);
  opening.lineTo(rightEdge, w.sillY + w.height);
  opening.lineTo(rightEdge, w.sillY);
  opening.closePath();
  wallShape.holes.push(opening);
  const wallGeometry = new THREE.ExtrudeGeometry(wallShape, { depth: t, bevelEnabled: false, curveSegments: 1 });
  {
    // The plaster has to tile at the density the old pieces gave it: 0.5 m
    // across and 2 m up, which is what a 2 m piece with a 4x repeat looked
    // like. The map's own repeat multiplies whatever is written here, so the
    // horizontal term carries that 4.
    const position = wallGeometry.attributes.position;
    const uv = wallGeometry.attributes.uv;
    for (let i = 0; i < position.count; i += 1) {
      uv.setXY(i, ((position.getX(i) + halfX) / (2 * halfX)) * 4, position.getY(i) / height);
    }
    uv.needsUpdate = true;
  }
  const backWall = new THREE.Mesh(wallGeometry, wallMaterial);
  backWall.name = 'wall-back';
  // ExtrudeGeometry runs from z 0 to depth, and the shell's back wall spans
  // -halfZ - t to -halfZ.
  backWall.position.z = -halfZ - t;
  b.group.add(backWall);
  b.built.push({ mesh: backWall, geometry: wallGeometry, material: wallMaterial });

  // Baseboards along every wall, skipping the window bay.
  const baseY = baseboardHeight / 2;
  const baseboard = (name: string, size: readonly [number, number, number], at: readonly [number, number, number]): void => {
    b.box(name, size, at, frameMaterial);
  };
  baseboard('baseboard-front', [halfX * 2, baseboardHeight, baseboardDepth], [0, baseY, halfZ - baseboardDepth / 2]);
  baseboard('baseboard-left', [baseboardDepth, baseboardHeight, halfZ * 2], [-halfX + baseboardDepth / 2, baseY, 0]);
  baseboard('baseboard-right', [baseboardDepth, baseboardHeight, halfZ * 2], [halfX - baseboardDepth / 2, baseY, 0]);
  baseboard('baseboard-back-left', [leftWidth, baseboardHeight, baseboardDepth], [-halfX + leftWidth / 2, baseY, -halfZ + baseboardDepth / 2]);
  if (options.openRoom) {
    const x = 2.3;
    const z = -halfZ;
    const doorHeight = 2.14;
    const halfDoor = 0.49;
    const door = toonMaterial({ color: '#6d8172' });
    const inset = toonMaterial({ color: '#586e60' });
    const brass = toonMaterial({ color: '#bd9655' });
    b.box('room-door', [0.9, doorHeight, 0.055], [x, doorHeight / 2 + 0.014, z + 0.035], door);
    b.box('door-panel-upper', [0.63, 0.91, 0.015], [x, 1.55, z + 0.064], inset);
    b.box('door-panel-lower', [0.63, 0.64, 0.015], [x, 0.49, z + 0.064], inset);
    for (const sign of [-1, 1]) {
      b.box('door-jamb-' + sign, [0.08, 2.24, 0.088], [x + sign * halfDoor, 1.12, z + 0.044], frameMaterial);
    }
    b.box('door-lintel', [1.06, 0.09, 0.088], [x, 2.195, z + 0.044], frameMaterial);
    b.box('door-handle-plate', [0.045, 0.125, 0.019], [x + 0.34, 1.02, z + 0.072], brass);
    b.box('door-handle', [0.11, 0.025, 0.055], [x + 0.30, 1.04, z + 0.105], brass);
    for (const [start, end] of [[rightEdge, x - 0.53], [x + 0.53, halfX]]) {
      baseboard('baseboard-door-' + start, [end - start, baseboardHeight, baseboardDepth],
        [(start + end) / 2, baseY, z + baseboardDepth / 2]);
    }
  } else {
    baseboard('baseboard-back-right', [rightWidth, baseboardHeight, baseboardDepth], [rightEdge + rightWidth / 2, baseY, -halfZ + baseboardDepth / 2]);
  }

  // Window: backdrop, frame, mullions, sill.
  const skyMap = options.sky ?? sunsetTexture();
  if (!options.sky) b.textures.push(skyMap as THREE.DataTexture);
  const glass = unlitMaterial(skyMap, '#fff6e6');
  b.plane('window-sky', [w.width - 0.02, w.height - 0.02], [w.centreX, w.sillY + w.height / 2, -halfZ + 0.015], glass);
  const frameDepth = 0.1;
  const frameZ = -halfZ + 0.05;
  const f = w.frame;
  b.box('window-frame-top', [w.width + 0.16, f, frameDepth], [w.centreX, w.sillY + w.height + f / 2, frameZ], frameMaterial);
  b.box('window-frame-bottom', [w.width + 0.16, f, frameDepth], [w.centreX, w.sillY - f / 2, frameZ], frameMaterial);
  b.box('window-frame-left', [f, w.height + f * 2, frameDepth], [w.centreX - w.width / 2 - f / 2, w.sillY + w.height / 2, frameZ], frameMaterial);
  b.box('window-frame-right', [f, w.height + f * 2, frameDepth], [w.centreX + w.width / 2 + f / 2, w.sillY + w.height / 2, frameZ], frameMaterial);
  b.box('window-mullion-v', [w.mullion, w.height, frameDepth * 0.6], [w.centreX, w.sillY + w.height / 2, frameZ], frameMaterial);
  b.box('window-mullion-h', [w.width, w.mullion, frameDepth * 0.6], [w.centreX, w.sillY + w.height / 2, frameZ], frameMaterial);
  b.box('window-sill', [w.width + 0.26, 0.07, 0.22], [w.centreX, w.sillY - f, -halfZ + 0.11], frameMaterial);

  // The sun stands outside the back wall now, so the shell has to stop it: the
  // wall pieces and the window frame are what turn the sun into a patch with a
  // mullion cross in it. Without this the light falls on the room from behind
  // the wall as if the wall were not there.
  for (const built of b.built) {
    if (built.mesh.name.startsWith('wall-') || built.mesh.name.startsWith('window-frame')) {
      built.mesh.castShadow = true;
    }
    if (built.mesh.name.startsWith('window-mullion')) built.mesh.castShadow = true;
  }

  b.group.name = 'room-shell';
  return b.group;
}

// --------------------------------------------------------------- decor bays

/**
 * The two declared decor bays (66 bays, 64 rows) used to stand empty and read as
 * unfinished. They hold light, non-interactive decor, never tapes (tapes equal
 * slots, so a decor tape would break the count): a small succulent in a pot, and
 * two small books, one leaning. Nothing here casts a shadow or enters a row.
 */
export function buildDecorBays(): THREE.Group {
  const b = new Builder();
  const pot = toonMaterial({ color: ROOM_COLOURS.terracotta });
  const green = toonMaterial({ color: ROOM_COLOURS.leaf });
  const bookA = toonMaterial({ color: '#4f8a86' });
  const bookB = toonMaterial({ color: '#b25449' });
  const bookC = toonMaterial({ color: '#d9a441' });
  const [first, second] = DECOR_BAYS;
  if (first) {
    const top = first.level + BOARD_TOP;
    const cx = RIGHT_DECOR_X;
    const cz = first.z0 + 0.07;
    b.cylinder('decor-bay-pot', 0.036, 0.05, [cx, top + 0.025, cz], pot, [0, 0, 0], b.group, 16);
    b.cylinder('decor-bay-pot-rim', 0.041, 0.012, [cx, top + 0.054, cz], pot, [0, 0, 0], b.group, 16);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      b.cone('decor-bay-leaf-' + i, 0.002, 0.016, 0.075, [cx + Math.cos(a) * 0.022, top + 0.1, cz + Math.sin(a) * 0.022], green, [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], b.group);
    }
    b.cone('decor-bay-leaf-mid', 0.002, 0.016, 0.085, [cx, top + 0.105, cz], green, [0, 0, 0], b.group);
  }
  if (second) {
    const top = second.level + BOARD_TOP;
    const cx = RIGHT_DECOR_X;
    const z = second.z0;
    b.box('decor-bay-book-a', [0.085, 0.13, 0.026], [cx, top + 0.065, z + 0.03], bookA, [0, 0, 0], b.group);
    b.box('decor-bay-book-b', [0.085, 0.115, 0.022], [cx, top + 0.0575, z + 0.058], bookB, [0, 0, 0], b.group);
    b.box('decor-bay-book-c', [0.08, 0.11, 0.02], [cx, top + 0.058, z + 0.105], bookC, [0, 0.0, -0.32], b.group);
  }
  return b.group;
}

/** Slot centre x on the right wall; decor sits on the same line as the tapes. */
const RIGHT_DECOR_X = 3.66;

// --------------------------------------------------------------- side tables

/**
 * The two declared `table` scatter surfaces. Layout and worldgen have always
 * put loose stacks on them at 0.74 m, but nothing built a table there, so those
 * tapes (39 at seed 1) hung in the air. Same wood and build as the desk, smaller.
 */
export function buildSideTables(): THREE.Group {
  const b = new Builder();
  const grain = woodGrainTexture();
  grain.repeat.set(1.2, 1.0);
  b.textures.push(grain);
  const wood = texturedToon(grain, '#ffffff');
  const thickness = 0.05;
  const leg = 0.05;
  for (const id of ['side-left', 'side-right'] as const) {
    const table = surface(id);
    const top = table.centre.y;
    b.box(`${id}-top`, [table.half.x * 2, thickness, table.half.z * 2], [table.centre.x, top - thickness / 2, table.centre.z], wood);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.box(
          `${id}-leg-${sx > 0 ? 'r' : 'l'}${sz > 0 ? 'f' : 'b'}`,
          [leg, top - thickness, leg],
          [table.centre.x + sx * (table.half.x - leg), (top - thickness) / 2, table.centre.z + sz * (table.half.z - leg)],
          wood,
        );
      }
    }
  }
  return b.group;
}

// --------------------------------------------------------------- the row tabs

/**
 * T8.3 — the red paper tab a row carries while it holds a tape that needs the
 * bench. One tab per row, clipped over the shelf lip under that row's run of
 * slots, hidden until the row needs one.
 *
 * Three constraints are the user's, and they are why this is a flat lit tab and
 * not a glow, a tint or a pulse: it is paper on the shelf furniture, it does not
 * move, and it does not touch the tapes, because the tapes are what he looks at
 * and tinting them would fight the art direction. It means *not tidy*, never
 * *not finished*, so a row that is complete and untidy keeps it until it is
 * repaired.
 *
 * The tab hangs on the channel's front face, which is the only geometry a row
 * declares: `rowChannel` is the box the row's tapes occupy, so the lip is its
 * front edge and the run is its length.
 */
export function buildRowTabs(): { group: THREE.Group; tabs: THREE.Object3D[] } {
  const group = new THREE.Group();
  group.name = 'row-tabs';
  // Lit, not unlit: paper in a sunlit room, and the ink pass grades lit surfaces.
  const paper = toonMaterial({ color: '#b3352c' });
  const tabs: THREE.Object3D[] = [];
  for (const row of ROWS) {
    const channel = rowChannel(row);
    const centreZ = (channel.min.z + channel.max.z) / 2;
    const tab = new THREE.Group();
    tab.name = `row-tab-${row.index}`;
    // The face of the tab, a few millimetres proud of the lip so it cannot
    // z-fight with the shelf, and the fold that goes over the lip.
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.03, 0.05), paper);
    face.position.set(channel.max.x + 0.004, channel.min.y - 0.017, centreZ);
    const fold = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.004, 0.05), paper);
    fold.position.set(channel.max.x + 0.001, channel.min.y - 0.001, centreZ);
    tab.add(face, fold);
    tab.visible = false;
    group.add(tab);
    tabs[row.index] = tab;
  }
  return { group, tabs };
}

// --------------------------------------------------------- the skills' props

/** What the player has bought, as the room needs to know it (T4.3b). */
export interface OwnedSkills {
  cart: boolean;
  'far-tray': boolean;
  lamp: boolean;
}

/**
 * Whether a catalogue entry has somewhere to stand. `buySkill` asks this before
 * it charges: an entry with no surface in the room would set the flag, throw
 * while building, and leave him owning nothing (T9.3).
 */
export const hasSkillSurface = (id: string): boolean =>
  SKILL_SURFACES.some((surface) => surface.id === id);

const skillSurface = (id: SkillSurfaceId) => {
  const entry = SKILL_SURFACES.find((surface) => surface.id === id);
  if (!entry) throw new Error(`no skill surface ${id}`);
  return entry;
};

/**
 * The three things a skill puts in the room, built from what is owned. A room
 * with nothing bought gets an empty group, so the caller can add the result
 * unconditionally and rebuild it when a purchase lands.
 *
 * None of this is load-bearing. The cart and the second tray are declared
 * support surfaces (`SKILL_SURFACES` in `layout.ts`), so a tape dropped on one
 * lands on it through the interaction's ordinary drop test and needs no new
 * rule; the lamp is a light with nothing attached to it, and that is on purpose:
 * the defect marks are unlit (`cassettes.ts`), so no lighting constant can make
 * them easier to read, and the lamp is not sold as a reading aid (plan 5.4).
 */
export function buildSkillProps(owned: OwnedSkills): THREE.Group {
  const b = new Builder();
  const grain = woodGrainTexture();
  const wood = texturedToon(grain, '#ffffff');
  const metal = toonMaterial({ color: '#7d7f84' });
  b.textures.push(grain);

  if (owned.cart) {
    const cart = skillSurface('cart');
    const { x, y, z } = cart.centre;
    const hx = cart.half.x;
    const hz = cart.half.z;
    const thick = 0.04;
    b.box('cart-top', [hx * 2, thick, hz * 2], [x, y - thick / 2, z], wood);
    b.box('cart-shelf', [hx * 2 - 0.1, 0.028, hz * 2 - 0.1], [x, 0.24, z], wood);
    const legH = y - thick;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = `${sx > 0 ? 'r' : 'l'}${sz > 0 ? 'b' : 'f'}`;
        b.box(`cart-leg-${corner}`, [0.045, legH, 0.045], [x + sx * (hx - 0.05), legH / 2, z + sz * (hz - 0.05)], metal);
        // A wheel read from the side: a disc turned to face along the cart's
        // short axis, which is the direction it would roll.
        b.disc(`cart-wheel-${corner}`, 0.05, [x + sx * (hx - 0.05), 0.05, z + sz * (hz - 0.05)], metal, [0, Math.PI / 2, 0], b.group, 16);
      }
    }
    // The handle, at the -x end, where he would stand to push it.
    for (const sz of [-1, 1]) {
      b.box(`cart-handle-${sz > 0 ? 'b' : 'f'}`, [0.03, 0.32, 0.03], [x - hx + 0.04, y + 0.14, z + sz * (hz - 0.06)], metal);
    }
    b.box('cart-handle-bar', [0.03, 0.03, hz * 2 - 0.1], [x - hx + 0.04, y + 0.29, z], metal);
  }

  if (owned['far-tray']) {
    const tray = skillSurface('far-tray');
    const { x, y, z } = tray.centre;
    const hx = tray.half.x;
    const hz = tray.half.z;
    const thick = 0.035;
    b.box('far-tray-top', [hx * 2, thick, hz * 2], [x, y - thick / 2, z], wood);
    // A low lip on four sides, short enough that a tape lying inside it is not
    // hidden behind it.
    const lip = 0.022;
    b.box('far-tray-lip-front', [hx * 2, lip, 0.016], [x, y + lip / 2, z + hz - 0.008], wood);
    b.box('far-tray-lip-back', [hx * 2, lip, 0.016], [x, y + lip / 2, z - hz + 0.008], wood);
    b.box('far-tray-lip-left', [0.016, lip, hz * 2 - 0.032], [x - hx + 0.008, y + lip / 2, z], wood);
    b.box('far-tray-lip-right', [0.016, lip, hz * 2 - 0.032], [x + hx - 0.008, y + lip / 2, z], wood);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.box(
          `far-tray-leg-${sx > 0 ? 'r' : 'l'}${sz > 0 ? 'b' : 'f'}`,
          [0.035, y - thick, 0.035],
          [x + sx * (hx - 0.04), (y - thick) / 2, z + sz * (hz - 0.04)],
          metal,
        );
      }
    }
  }

  if (owned.lamp) {
    // Behind the bench, arm reaching over its back edge. The bench top is at
    // 0.87 and its back edge at z 2.175, so the post at 2.4 stands clear of it.
    const postX = 3.3;
    const postZ = 2.4;
    const shadeZ = 1.98;
    b.disc('skill-lamp-base', 0.15, [postX, 0.012, postZ], metal, [-Math.PI / 2, 0, 0], b.group, 24);
    b.box('skill-lamp-post', [0.032, 1.5, 0.032], [postX, 0.76, postZ], metal);
    b.box('skill-lamp-arm', [0.028, 0.028, postZ - shadeZ + 0.08], [postX, 1.52, (postZ + shadeZ) / 2], metal);
    b.box('skill-lamp-shade', [0.2, 0.1, 0.2], [postX, 1.46, shadeZ], toonMaterial({ color: '#3f4b56' }));
    b.disc('skill-lamp-bulb', 0.072, [postX, 1.4, shadeZ], toonMaterial({ color: '#ffe2b0' }), [Math.PI / 2, 0, 0], b.group, 20);
    const light = new THREE.PointLight('#ffcf94', 1.2, 2.6, 2);
    light.name = 'skill-lamp';
    light.position.set(postX, 1.36, shadeZ);
    b.group.add(light);
  }

  b.group.name = 'skill-props';
  return b.group;
}

// --------------------------------------------------------------- desk

/**
 * The sorting desk. Its top surface is the declared `desk` surface: the tapes
 * and stacks in the probe sit at 0.82 m and must keep sitting there.
 */
export function buildDesk(): THREE.Group {
  const b = new Builder();
  const desk = surface('desk');
  const top = desk.centre.y;
  const thickness = ROOM_DIMS.deskTopThickness;
  const half = desk.half;
  const grain = woodGrainTexture();
  grain.repeat.set(3.2, 1.8);
  b.textures.push(grain);
  const wood = texturedToon(grain, '#ffffff');

  b.box('desk-top', [half.x * 2, thickness, half.z * 2], [desk.centre.x, top - thickness / 2, desk.centre.z], wood);

  const leg = ROOM_DIMS.deskLeg;
  const legInsetX = half.x - leg * 1.2;
  const legInsetZ = half.z - leg * 0.9;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(
        `desk-leg-${sx > 0 ? 'r' : 'l'}${sz > 0 ? 'f' : 'b'}`,
        [leg, top - thickness, leg],
        [desk.centre.x + sx * legInsetX, (top - thickness) / 2, desk.centre.z + sz * legInsetZ],
        wood,
      );
    }
  }
  const apron = ROOM_DIMS.deskApron;
  const apronY = top - thickness - apron / 2;
  b.box('desk-apron-front', [half.x * 2 - leg * 2, apron, 0.05], [desk.centre.x, apronY, desk.centre.z + half.z - 0.06], wood);
  b.box('desk-apron-back', [half.x * 2 - leg * 2, apron, 0.05], [desk.centre.x, apronY, desk.centre.z - half.z + 0.06], wood);
  b.box('desk-apron-left', [0.05, apron, half.z * 2 - 0.16], [desk.centre.x - half.x + 0.07, apronY, desk.centre.z], wood);

  b.group.name = 'desk';
  return b.group;
}

// --------------------------------------------------------------- shelves

interface UnitExtent {
  /** Inner face of the back panel, i.e. where the boards end. */
  backX: number;
  /** Front edge of the boards. */
  frontX: number;
  z0: number;
  z1: number;
  levels: number[];
  top: number;
  bays: readonly Bay[];
  /** +1 when the unit faces -X (right wall), -1 when it faces +X (left wall). */
  facing: 1 | -1;
}

function unitExtent(wall: 'right' | 'back'): UnitExtent {
  const bays = BAYS.filter((bay) => bay.wall === wall);
  const levels = [...new Set(bays.map((bay) => bay.level))].sort((a, b) => a - b);
  const zStarts = bays.map((bay) => bay.z0);
  const z0 = Math.min(...zStarts) - 0.13;
  const z1 = Math.max(...zStarts) + ROW_LEN + 0.11;
  const depth = ROOM_DIMS.boardDepth;
  // Boards sit 0.02 m off the slot centre, toward the wall (`probe.ts` board
  // placement), so the carcass is derived from the same offset.
  const boardCentre = bays[0].x + (wall === 'right' ? -0.02 : 0.02);
  const backX = wall === 'right' ? boardCentre + depth / 2 : boardCentre - depth / 2;
  const frontX = wall === 'right' ? boardCentre - depth / 2 : boardCentre + depth / 2;
  const topLevel = levels[levels.length - 1];
  return {
    backX,
    frontX,
    z0,
    z1,
    levels,
    top: topLevel + BOARD_TOP + 0.32,
    bays,
    facing: wall === 'right' ? 1 : -1,
  };
}

/** The 66 bay boards, one instance per bay, exactly where the rows expect them. */
export function buildShelfBoards(): THREE.InstancedMesh {
  const geometry = new THREE.BoxGeometry(ROOM_DIMS.boardDepth, BOARD_TOP, ROW_LEN + 0.1);
  const boards = new THREE.InstancedMesh(geometry, toonMaterial({ color: ROOM_COLOURS.shelf }), BAYS.length);
  boards.name = 'shelf-boards';
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  BAYS.forEach((bay, index) => {
    const intoRoom = bay.wall === 'right' ? 1 : -1;
    matrix.compose(
      new THREE.Vector3(
        bay.x - intoRoom * 0.02,
        bay.y - TAPE_W / 2 - BOARD_TOP / 2,
        bay.z0 + ((SLOTS_PER_ROW - 1) * SLOT_PITCH) / 2,
      ),
      quaternion,
      scale,
    );
    boards.setMatrixAt(index, matrix);
  });
  boards.instanceMatrix.needsUpdate = true;
  return boards;
}

/** The carcass around the boards: back panel, sides, dividers, top rail, plinth. */
export function buildShelves(): { group: THREE.Group; surfaces: Map<string, THREE.Box3> } {
  const b = new Builder();
  const surfaces = new Map<string, THREE.Box3>();
  const wood = toonMaterial({ color: ROOM_COLOURS.shelf });
  const back = toonMaterial({ color: ROOM_COLOURS.shelfBack });
  const { shelfPanel, shelfBack, dividerThickness, dividerSetback } = ROOM_DIMS;

  for (const wall of ['right', 'back'] as const) {
    const unit = unitExtent(wall);
    const length = unit.z1 - unit.z0;
    const centreZ = (unit.z0 + unit.z1) / 2;
    const depth = Math.abs(unit.frontX - unit.backX);
    const centreX = (unit.frontX + unit.backX) / 2;
    const tag = wall === 'right' ? 'right' : 'left';

    // Back panel: on the wall side of the boards.
    const backCentreX = unit.backX + (wall === 'right' ? shelfBack / 2 : -shelfBack / 2);
    b.box(`shelf-${tag}-back`, [shelfBack, unit.top, length], [backCentreX, unit.top / 2, centreZ], back);

    // Side panels at both ends.
    for (const [label, z] of [['near', unit.z0], ['far', unit.z1]] as const) {
      b.box(`shelf-${tag}-side-${label}`, [depth, unit.top, shelfPanel], [centreX, unit.top / 2, z], wood);
    }

    // Dividers between windows, set back from the board's front edge so a row
    // tag at the start of a row cannot be hidden behind one.
    const windows = [...new Set(unit.bays.map((bay) => bay.window))].sort((a, b) => a - b);
    for (let i = 0; i < windows.length - 1; i += 1) {
      const gapStart = windows[i] + ROW_LEN;
      const gapEnd = windows[i + 1];
      if (gapEnd - gapStart < dividerThickness * 2) continue;
      const z = (gapStart + gapEnd) / 2;
      const dividerDepth = depth - dividerSetback;
      const dividerX = unit.backX + (wall === 'right' ? -dividerDepth / 2 : dividerDepth / 2);
      b.box(`shelf-${tag}-divider-${i}`, [dividerDepth, unit.top, dividerThickness], [dividerX, unit.top / 2, z], wood);
    }

    // Top rail and plinth.
    b.box(`shelf-${tag}-top`, [depth + 0.04, 0.07, length + 0.06], [centreX, unit.top + 0.035, centreZ], wood);
    const baseHeight = unit.levels[0];
    b.box(`shelf-${tag}-plinth`, [depth, baseHeight, length], [centreX, baseHeight / 2, centreZ], back);
    const intoRoom = -unit.facing;
    windows.forEach((window, i) => {
      const bayWidth = (windows[i + 1] ?? window + windows[1] - windows[0]) - window;
      const z = window + ((SLOTS_PER_ROW - 1) * SLOT_PITCH) / 2;
      b.box(`shelf-${tag}-cabinet-door-${i}`, [0.023, baseHeight - 0.085, bayWidth - 0.019],
        [unit.frontX + intoRoom * 0.0115, baseHeight / 2, z], wood);
      b.box(`shelf-${tag}-cabinet-pull-${i}`, [0.025, 0.026, 0.078],
        [unit.frontX + intoRoom * 0.035, baseHeight - 0.14, z], back);
    });

    surfaces.set(
      `shelf-${tag}-top`,
      new THREE.Box3(
        new THREE.Vector3(centreX - depth / 2, unit.top + 0.07, centreZ - length / 2),
        new THREE.Vector3(centreX + depth / 2, unit.top + 0.07, centreZ + length / 2),
      ),
    );
  }

  b.group.name = 'shelves';
  return { group: b.group, surfaces };
}

/**
 * The row tag, option A (user, 2026-12-05): the concept's chip, 0.030 m wide by
 * 0.058 m tall, sitting 0.016 m before the first slot so it covers no slot at
 * all. The height follows the atlas cell's aspect (160x310) so the glyph is not
 * stretched: 0.030 x 310/160 = 0.0581.
 */
export const ROW_TAG = { width: 0.03, height: 0.058125, gapBeforeRow: 0.016 } as const;

/** Row labels: cream chip with the group's colour and printed symbol, one per row. */
export function buildRowLabels(atlas: THREE.Texture, matchLabels = false): THREE.InstancedMesh {
  const width = matchLabels ? 0.24 : ROW_TAG.width;
  const height = matchLabels ? width / 2 : ROW_TAG.height;
  const backing = { right: unitExtent('right').backX, back: unitExtent('back').backX };
  const geometry = new THREE.PlaneGeometry(width, height);
  const labels = new THREE.InstancedMesh(geometry, labelMaterial(atlas, matchLabels), ROWS.length);
  labels.name = 'row-labels';
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  const offsets = new Float32Array(ROWS.length * 2);
  ROWS.forEach((row: Row, index: number) => {
    const intoRoom = row.wall === 'right' ? -1 : 1;
    matrix.compose(
      matchLabels
        ? new THREE.Vector3(
            backing[row.wall] + intoRoom * 0.003,
            row.y + (TAPE_W + height) / 2 + 0.022,
            row.z0 + (SLOTS_PER_ROW - 1) * SLOT_PITCH / 2,
          )
        : new THREE.Vector3(row.x, row.y, row.z0 - ROW_TAG.gapBeforeRow - ROW_TAG.width / 2),
      quaternion.setFromEuler(new THREE.Euler(0, (intoRoom * Math.PI) / 2, 0)),
      scale,
    );
    labels.setMatrixAt(index, matrix);
    offsets.set(labelCellOffset(row.group), index * 2);
  });
  labels.geometry.setAttribute('aUvOffset', new THREE.InstancedBufferAttribute(offsets, 2));
  labels.instanceMatrix.needsUpdate = true;
  return labels;
}

// --------------------------------------------------------------- bench

/** Repair bench: top, legs, apron, cutting mat and the return spot. */
export function buildBench(): { group: THREE.Group; surfaces: Map<string, THREE.Box3> } {
  const b = new Builder();
  const surfaces = new Map<string, THREE.Box3>();
  const { matThickness, benchTopThickness, deskLeg } = ROOM_DIMS;

  // The mat's top is the declared bench anchor (`interaction.gd:16-17`).
  const matTop = 0.885;
  const matCentre: [number, number, number] = [2.75, matTop - matThickness / 2, 1.75];
  const benchTop = matTop - matThickness;
  const benchCentreX = matCentre[0];
  const benchCentreZ = matCentre[2];
  const benchHalfX = 0.95;
  const benchHalfZ = 0.425;

  const grain = woodGrainTexture(ROOM_COLOURS.wood, ROOM_COLOURS.woodGrain, 19);
  grain.repeat.set(2.4, 1.2);
  b.textures.push(grain);
  const wood = texturedToon(grain, '#ffffff');

  b.box('bench-top', [benchHalfX * 2, benchTopThickness, benchHalfZ * 2], [benchCentreX, benchTop - benchTopThickness / 2, benchCentreZ], wood);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(
        `bench-leg-${sx > 0 ? 'r' : 'l'}${sz > 0 ? 'f' : 'b'}`,
        [deskLeg, benchTop - benchTopThickness, deskLeg],
        [benchCentreX + sx * (benchHalfX - 0.09), (benchTop - benchTopThickness) / 2, benchCentreZ + sz * (benchHalfZ - 0.09)],
        wood,
      );
    }
  }
  b.box('bench-apron', [benchHalfX * 2 - 0.2, 0.06, 0.05], [benchCentreX, benchTop - benchTopThickness - 0.03, benchCentreZ - benchHalfZ + 0.05], wood);

  const matMaterial = toonMaterial({ color: ROOM_COLOURS.mat });
  b.box('bench-mat', [0.36, matThickness, 0.28], matCentre, matMaterial);

  // Return spot: a cream pad with a drawn chevron, where a repaired tape goes
  // back to its row. Flat, 2 mm proud of the mat, no ink of its own.
  const returnSpot: [number, number, number] = [matCentre[0] + 0.22, matTop + 0.002, matCentre[2] + 0.1];
  const padMaterial = toonMaterial({ color: ROOM_COLOURS.cream });
  b.box('bench-return-spot', [0.1, 0.004, 0.072], [returnSpot[0], matTop + 0.002, returnSpot[2]], padMaterial);
  const chevron = toonMaterial({ color: ROOM_COLOURS.dark });
  b.box('bench-return-chevron-a', [0.04, 0.001, 0.006], [returnSpot[0] - 0.008, matTop + 0.0045, returnSpot[2] + 0.008], chevron, [0, Math.PI / 4, 0]);
  b.box('bench-return-chevron-b', [0.04, 0.001, 0.006], [returnSpot[0] + 0.008, matTop + 0.0045, returnSpot[2] + 0.008], chevron, [0, -Math.PI / 4, 0]);

  surfaces.set(
    'bench-mat',
    new THREE.Box3(
      new THREE.Vector3(matCentre[0] - 0.18, 0, matCentre[2] - 0.14),
      new THREE.Vector3(matCentre[0] + 0.18, matTop, matCentre[2] + 0.14),
    ),
  );

  b.group.name = 'bench';
  return { group: b.group, surfaces };
}

// --------------------------------------------------------------- props

// --------------------------------------------------------------- plants

/**
 * Half-width of a leaf at `u` along the midrib, as a fraction of the widest
 * point, for one side of the blade. Swappable by design: the monstera's splits
 * are notches cut into this function, and a fiddle-leaf or a snake plant is the
 * same generator with a different outline.
 */
export type LeafOutline = (u: number, side: -1 | 1) => number;

/**
 * Monstera, from the approved drawing: heart-shaped blade, three splits a side,
 * cut from the edge inward and not mirrored, which is what stops it reading as
 * a fern.
 */
export const MONSTERA_LEAF: LeafOutline = (u, side) => {
  const t = Math.min(1, Math.max(0, u));
  const blade = Math.sin(Math.PI * Math.pow(t, 0.62));
  const notches = side < 0 ? [0.34, 0.56, 0.78] : [0.44, 0.66, 0.87];
  let cut = 1;
  for (const at of notches) {
    const d = Math.abs(t - at);
    if (d < 0.05) cut = Math.min(cut, 0.16 + (d / 0.05) * 0.84);
  }
  return blade * cut;
};

export interface LeafShape {
  /** Along the midrib, metres. */
  length: number;
  /** Half-width at the widest point, metres. */
  width: number;
  /** How far the blade curls back along its length. */
  droop: number;
  /** How much the blade folds up either side of the midrib. */
  fold: number;
  uSteps?: number;
  vSteps?: number;
  /** Optional vertex colour by position on the blade (u along, v across, -1..1). */
  tint?: (u: number, v: number) => THREE.ColorRepresentation;
}

/**
 * One leaf as a curved surface, not a card: the midrib runs along +y, the blade
 * across x, and the fold and droop give it a crease and a curve. The normals
 * come from the surface, so the ink pass draws a line along the midrib and
 * around the blade like it does for every other prop.
 */
export function leafGeometry(outline: LeafOutline, shape: LeafShape): THREE.BufferGeometry {
  const uSteps = shape.uSteps ?? 8;
  const vSteps = shape.vSteps ?? 10;
  const positions: number[] = [];
  const colours: number[] = [];
  const colour = new THREE.Color();
  const indices: number[] = [];
  for (let iu = 0; iu <= uSteps; iu += 1) {
    const u = iu / uSteps;
    for (let iv = 0; iv <= vSteps; iv += 1) {
      const v = -1 + (2 * iv) / vSteps;
      const side: -1 | 1 = v < 0 ? -1 : 1;
      const half = outline(u, side) * shape.width;
      // Local space: x across the blade, z along the midrib, y the normal. The
      // blade lies in the x-z plane and faces up, which is how a monstera holds
      // its leaves; the droop curls the tip down and the fold creases it either
      // side of the midrib.
      positions.push(
        v * half,
        shape.fold * Math.abs(v) * half - shape.droop * u * u,
        shape.length * u,
      );
      if (shape.tint) {
        colour.set(shape.tint(u, v));
        colours.push(colour.r, colour.g, colour.b);
      }
    }
  }
  const stride = vSteps + 1;
  for (let iu = 0; iu < uSteps; iu += 1) {
    for (let iv = 0; iv < vSteps; iv += 1) {
      const a = iu * stride + iv;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (shape.tint) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A tapered pot with a rim and a soil disc, as in the drawing. */
function potGeometry(): THREE.BufferGeometry[] {
  return [
    new THREE.CylinderGeometry(0.115, 0.088, 0.19, 20).translate(0, 0.095, 0),
    new THREE.CylinderGeometry(0.125, 0.122, 0.036, 20).translate(0, 0.205, 0),
    new THREE.CylinderGeometry(0.118, 0.112, 0.016, 20).translate(0, 0.168, 0),
    new THREE.CylinderGeometry(0.104, 0.104, 0.012, 18).translate(0, 0.222, 0),
  ];
}

/**
 * Fiddle-leaf fig, from the approved drawing: a broad violin-shaped blade, widest
 * past the middle, a slight waist near the base and a wavy edge.
 */
export const FIDDLE_LEAF: LeafOutline = (u, side) => {
  const t = Math.min(1, Math.max(0, u));
  const blade = Math.sin(Math.PI * Math.pow(t, 1.25));
  const waist = 1 - 0.14 * Math.exp(-(((t - 0.3) / 0.1) ** 2));
  const wave = 1 + 0.05 * Math.sin(t * 17 + (side < 0 ? 0 : 2));
  return blade * waist * wave;
};

/**
 * Snake plant, from the approved drawing: a long blade that is narrow at the
 * base, widest low, and comes to a point.
 */
export const SNAKE_LEAF: LeafOutline = (u, side) => {
  const t = Math.min(1, Math.max(0, u));
  const lean = side < 0 ? 1 : 0.94;
  return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55)), 0.85) * lean;
};

/** Pot, group and the shared bookkeeping for the plants that are not the monstera. */
function plantGroup(b: Builder, id: string, at: readonly [number, number, number]): THREE.Group {
  const group = new THREE.Group();
  group.name = id;
  group.position.set(at[0], at[1], at[2]);
  b.group.add(group);
  return group;
}

function addMerged(
  b: Builder,
  group: THREE.Group,
  name: string,
  parts: THREE.BufferGeometry[],
  material: THREE.Material,
  shadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  mesh.name = name;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  b.built.push({ mesh, geometry: mesh.geometry, material });
  return mesh;
}

/**
 * Fiddle-leaf fig: a terracotta pot, one brown trunk with a slight lean, and
 * nine big leaves alternating up it, the lowest the largest. Same leaf
 * generator as the monstera, with its own outline.
 */
function fiddlePlant(
  b: Builder,
  id: string,
  at: readonly [number, number, number],
  seed: number,
  outline: LeafOutline,
): THREE.Group {
  const group = plantGroup(b, id, at);
  const terracotta = toonMaterial({ color: ROOM_COLOURS.terracotta });
  const soil = toonMaterial({ color: '#4a3413' });
  const leafMaterial = toonMaterial({ color: '#5f8a4c' });
  const trunkMaterial = toonMaterial({ color: '#8a5a3a' });

  const potParts = potGeometry();
  addMerged(b, group, `${id}-pot`, [potParts[0], potParts[1], potParts[2]], terracotta);
  const soilDisc = new THREE.Mesh(potParts[3], soil);
  soilDisc.name = `${id}-soil`;
  group.add(soilDisc);
  b.built.push({ mesh: soilDisc, geometry: soilDisc.geometry, material: soil });

  const rng = new Rng(seed);
  const lean = rng.range(-0.05, 0.05);
  const top = 1.0;
  const trunkAt = (y: number): THREE.Vector3 => {
    const k = (y - 0.2) / (top - 0.2);
    return new THREE.Vector3(lean * k * k, y, -lean * 0.5 * k);
  };
  const trunk = new THREE.CatmullRomCurve3([trunkAt(0.2), trunkAt(0.5), trunkAt(0.78), trunkAt(top)]);
  const trunkGeometry = new THREE.TubeGeometry(trunk, 14, 0.0135, 6, false);

  const leafParts: THREE.BufferGeometry[] = [];
  const count = 9;
  for (let i = 0; i < count; i += 1) {
    const k = i / (count - 1);
    const y = 0.34 + k * 0.62;
    const yaw = i * 2.5 + rng.range(-0.2, 0.2);
    const size = 1.1 - k * 0.4;
    const leaf = leafGeometry(outline, {
      length: 0.42 * size * rng.range(0.92, 1.08),
      width: 0.16 * size * rng.range(0.92, 1.08),
      droop: rng.range(0.03, 0.07) * size,
      fold: rng.range(0.1, 0.18),
      uSteps: 10,
      vSteps: 10,
    });
    const tilt = i === count - 1 ? 1.3 : rng.range(0.4, 0.85);
    const base = trunkAt(y);
    base.x += Math.sin(yaw) * 0.018;
    base.z += Math.cos(yaw) * 0.018;
    const matrix = new THREE.Matrix4().makeRotationY(yaw);
    matrix.multiply(new THREE.Matrix4().makeRotationX(-tilt));
    matrix.setPosition(base);
    leafParts.push(leaf.applyMatrix4(matrix));
  }
  addMerged(b, group, `${id}-leaves`, leafParts, leafMaterial);
  addMerged(b, group, `${id}-stems`, [trunkGeometry], trunkMaterial);
  return group;
}

/**
 * Snake plant: a woven basket pot and seven upright blades, dark green with
 * paler bands and a light edge, leaning a little away from each other.
 */
function snakePlant(
  b: Builder,
  id: string,
  at: readonly [number, number, number],
  seed: number,
  outline: LeafOutline,
): THREE.Group {
  const group = plantGroup(b, id, at);
  const basket = toonMaterial({ color: '#c28a48' });
  const soil = toonMaterial({ color: '#4a3413' });
  const leafMaterial = toonMaterial({ color: '#ffffff' });
  leafMaterial.vertexColors = true;

  const potParts: THREE.BufferGeometry[] = [
    new THREE.CylinderGeometry(0.13, 0.105, 0.25, 20).translate(0, 0.125, 0),
    new THREE.TorusGeometry(0.13, 0.013, 6, 20).rotateX(Math.PI / 2).translate(0, 0.25, 0),
    new THREE.TorusGeometry(0.121, 0.009, 6, 20).rotateX(Math.PI / 2).translate(0, 0.14, 0),
    new THREE.TorusGeometry(0.114, 0.009, 6, 20).rotateX(Math.PI / 2).translate(0, 0.05, 0),
  ];
  addMerged(b, group, `${id}-pot`, potParts, basket);
  const soilDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.01, 18).translate(0, 0.244, 0), soil);
  soilDisc.name = `${id}-soil`;
  group.add(soilDisc);
  b.built.push({ mesh: soilDisc, geometry: soilDisc.geometry, material: soil });

  const rng = new Rng(seed);
  const blades: THREE.BufferGeometry[] = [];
  const count = 7;
  for (let i = 0; i < count; i += 1) {
    const yaw = i * 2.39996 + rng.range(-0.15, 0.15);
    const centre = i === 0;
    const reach = centre ? 0.0 : rng.range(0.035, 0.06);
    const leanAngle = centre ? 0.04 : rng.range(0.16, 0.42);
    const length = (centre ? 0.58 : rng.range(0.34, 0.52));
    const blade = leafGeometry(outline, {
      length,
      width: rng.range(0.042, 0.056),
      droop: rng.range(0.0, 0.025),
      fold: 0.45,
      uSteps: 12,
      vSteps: 6,
      tint: (u, v) => {
        const edge = Math.abs(v) > 0.8;
        const band = Math.sin(u * 30 + v * 2.5) > 0.35;
        if (edge) return '#93a24c';
        return band ? '#5f7f3d' : '#3b6338';
      },
    });
    const matrix = new THREE.Matrix4().makeRotationY(yaw);
    matrix.multiply(new THREE.Matrix4().makeRotationX(-(Math.PI / 2 - leanAngle)));
    matrix.setPosition(Math.sin(yaw) * reach, 0.235, Math.cos(yaw) * reach);
    blades.push(blade.applyMatrix4(matrix));
  }
  addMerged(b, group, `${id}-leaves`, blades, leafMaterial);
  return group;
}

/**
 * A potted plant as objects: a pot, stems along curves, and seven leaves built
 * from the outline it is given. Merged per material, so a plant is three draw
 * calls rather than twenty.
 */
function pottedPlant(
  b: Builder,
  id: string,
  at: readonly [number, number, number],
  seed: number,
  outline: LeafOutline,
): THREE.Group {
  const group = new THREE.Group();
  group.name = id;
  group.position.set(at[0], at[1], at[2]);
  b.group.add(group);

  const terracotta = toonMaterial({ color: ROOM_COLOURS.terracotta });
  const soil = toonMaterial({ color: '#4a3413' });
  const leafMaterial = toonMaterial({ color: ROOM_COLOURS.leaf });
  const stemMaterial = toonMaterial({ color: ROOM_COLOURS.leafDeep });

  const potParts = potGeometry();
  const pot = new THREE.Mesh(mergeGeometries([potParts[0], potParts[1], potParts[2]]), terracotta);
  pot.name = `${id}-pot`;
  pot.castShadow = true;
  pot.receiveShadow = true;
  group.add(pot);
  b.built.push({ mesh: pot, geometry: pot.geometry, material: terracotta });

  const soilDisc = new THREE.Mesh(potParts[3], soil);
  soilDisc.name = `${id}-soil`;
  group.add(soilDisc);
  b.built.push({ mesh: soilDisc, geometry: soilDisc.geometry, material: soil });

  const rng = new Rng(seed);
  const leafParts: THREE.BufferGeometry[] = [];
  const stemParts: THREE.BufferGeometry[] = [];
  const count = 7;
  for (let i = 0; i < count; i += 1) {
    // Golden angle around the pot, so the leaves never line up.
    const yaw = i * 2.39996 + rng.range(-0.18, 0.18);
    const baseY = 0.26 + (i / (count - 1)) * 0.36 + rng.range(-0.02, 0.02);
    const reach = rng.range(0.03, 0.1);
    const tilt = rng.range(0.85, 1.2);
    const base = new THREE.Vector3(Math.cos(yaw) * reach, baseY, Math.sin(yaw) * reach);

    const leaf = leafGeometry(outline, {
      length: rng.range(0.3, 0.42),
      width: rng.range(0.12, 0.17),
      droop: rng.range(0.06, 0.12),
      fold: rng.range(0.2, 0.3),
    });
    // Point the midrib up and outward, then turn the leaf around the pot. The
    // tilt is measured from horizontal: a leaf held out at 50 to 70 degrees
    // shows its face to the room instead of its edge.
    const matrix = new THREE.Matrix4().makeRotationY(yaw);
    matrix.multiply(new THREE.Matrix4().makeRotationX(-tilt));
    matrix.setPosition(base.x, base.y, base.z);
    leafParts.push(leaf.applyMatrix4(matrix));

    // A stem from the soil to the leaf base, bowing outward on the way.
    const start = new THREE.Vector3(Math.cos(yaw) * 0.035, 0.2, Math.sin(yaw) * 0.035);
    const control = new THREE.Vector3(
      (start.x + base.x) / 2 + Math.cos(yaw) * 0.02,
      0.2 + (base.y - 0.2) * 0.62,
      (start.z + base.z) / 2 + Math.sin(yaw) * 0.02,
    );
    const curve = new THREE.QuadraticBezierCurve3(start, control, base);
    stemParts.push(new THREE.TubeGeometry(curve, 8, 0.0085, 5, false));
  }

  const leaves = new THREE.Mesh(mergeGeometries(leafParts), leafMaterial);
  leaves.name = `${id}-leaves`;
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  group.add(leaves);
  b.built.push({ mesh: leaves, geometry: leaves.geometry, material: leafMaterial });

  const stems = new THREE.Mesh(mergeGeometries(stemParts), stemMaterial);
  stems.name = `${id}-stems`;
  stems.castShadow = true;
  group.add(stems);
  b.built.push({ mesh: stems, geometry: stems.geometry, material: stemMaterial });

  return group;
}

/** The twelve props. Every one declares the surface it stands on or mounts to. */
export function buildProps(surfaces: Map<string, THREE.Box3>, includeDesk = true): { group: THREE.Group; props: PropRecord[] } {
  const b = new Builder();
  const props: PropRecord[] = [];
  const record = (
    id: string,
    kind: string,
    mount: PropMount,
    surfaceId: string,
    object: THREE.Object3D,
    contact: THREE.Vector3,
    note: string,
  ): void => {
    props.push({ id, kind, mount, surfaceId, object, contact, note });
  };

  const desk = surface('desk');
  const deskTop = desk.centre.y;
  const woodMaterial = toonMaterial({ color: ROOM_COLOURS.wood });
  const metal = toonMaterial({ color: ROOM_COLOURS.metal });
  // Lamp A is a lamp that is on, so its three emissive parts skip the tone map:
  // a mapped curve darkens them into the wall instead of reading as light.
  const lampShade = new THREE.MeshBasicMaterial({ color: '#b25449', toneMapped: false });
  const lampGlow = new THREE.MeshBasicMaterial({ color: '#f6e2ae', toneMapped: false });
  const dark = toonMaterial({ color: ROOM_COLOURS.dark });
  const cream = toonMaterial({ color: ROOM_COLOURS.cream });

  // 1. Desk lamp, back-left corner of the desk.
  if (includeDesk) {
    const group = new THREE.Group();
    group.name = 'desk-lamp';
    const x = desk.centre.x - desk.half.x + 0.24;
    const z = desk.centre.z - desk.half.z + 0.2;
    group.position.set(x, deskTop, z);
    b.group.add(group);
    b.cylinder('desk-lamp-base', 0.085, 0.022, [0, 0.011, 0], dark, [0, 0, 0], group);
    b.cylinder('desk-lamp-stem', 0.012, 0.34, [0, 0.19, 0], dark, [0, 0, 0], group, 12);
    // The shade is lit, not shaded (user's pick, lamp A, 2026-12-06): a flat
    // terracotta that takes no toon banding reads as a lamp that is on, from
    // every preset, where a wrapped front-drawn shade would change its line
    // weight with the viewing angle. The light itself is drawn as a pool on the
    // desk below, which is the part of the art the pick was made for.
    b.cone('desk-lamp-shade', 0.055, 0.13, 0.11, [0.045, 0.37, 0], lampShade, [0, 0, -0.35], group);
    b.plane('desk-lamp-bulb', [0.09, 0.09], [0.045, 0.335, 0], lampGlow, [-Math.PI / 2, 0, 0], group);
    // No drawn pool: `lighting.ts` puts a real spot light in the shade and the
    // desk receives the computed pool, so a painted one underneath would be a
    // second, contradictory light.

    record('desk-lamp', 'lamp', 'surface', 'desk', group, new THREE.Vector3(x, deskTop, z), 'metal shade, dark stem, 0.37 m tall');
  }

  // 2-3 and more. Potted plants on the floor, three kinds, spread round the room.
  {
    const floorPlants: {
      id: string;
      kind: 'monstera' | 'fiddle' | 'snake';
      at: [number, number, number];
      seed: number;
      note: string;
    }[] = [
      { id: 'plant-left', kind: 'monstera', at: [-ROOM.halfX + 0.42, 0, ROOM.halfZ - 0.95], seed: 31, note: 'terracotta pot, seven monstera leaves on curved stems' },
      { id: 'plant-right', kind: 'monstera', at: [ROOM.halfX - 0.45, 0, -ROOM.halfZ + 0.55], seed: 37, note: 'terracotta pot, seven monstera leaves on curved stems' },
      { id: 'plant-fiddle-back', kind: 'fiddle', at: [0.2, 0, -3.14], seed: 41, note: 'terracotta pot, one trunk, nine fiddle-leaf leaves' },
      { id: 'plant-snake-corner', kind: 'snake', at: [-3.45, 0, -3.1], seed: 43, note: 'woven basket, seven banded snake-plant blades' },
      { id: 'plant-fiddle-bench', kind: 'fiddle', at: [1.9, 0, 3.05], seed: 47, note: 'terracotta pot, one trunk, nine fiddle-leaf leaves' },
      { id: 'plant-snake-wall', kind: 'snake', at: [1.0, 0, -3.0], seed: 53, note: 'woven basket, seven banded snake-plant blades' },
    ];
    for (const entry of floorPlants) {
      const build = entry.kind === 'fiddle' ? fiddlePlant : entry.kind === 'snake' ? snakePlant : pottedPlant;
      const outline = entry.kind === 'fiddle' ? FIDDLE_LEAF : entry.kind === 'snake' ? SNAKE_LEAF : MONSTERA_LEAF;
      const group = build(b, entry.id, entry.at, entry.seed, outline);
      record(entry.id, 'plant', 'surface', 'floor', group, new THREE.Vector3(entry.at[0], 0, entry.at[2]), entry.note);
    }
  }

  // 4. Ceiling fan with a frosted light below the rotor.
  {
    const group = new THREE.Group();
    group.name = 'ceiling-fan';
    const x = 0.55;
    const z = -0.35;
    group.position.set(x, ROOM.height, z);
    b.group.add(group);

    const bronze = toonMaterial({ color: '#684835' });
    const walnut = toonMaterial({ color: '#9b694b' });
    const glass = new THREE.MeshBasicMaterial({ color: '#ffe9bf', toneMapped: false });
    b.cylinder('fan-canopy', 0.11, 0.06, [0, -0.03, 0], bronze, [0, 0, 0], group);
    b.cylinder('fan-stem', 0.026, 0.16, [0, -0.12, 0], bronze, [0, 0, 0], group);
    b.cylinder('fan-housing', 0.14, 0.13, [0, -0.23, 0], bronze, [0, 0, 0], group);
    b.cone('fan-lamp-glass', 0.125, 0.091, 0.062, [0, -0.326, 0], glass, [0, 0, 0], group);

    const rotor = new THREE.Group();
    rotor.name = 'ceiling-fan-rotor';
    rotor.position.y = -0.23;
    group.add(rotor);
    for (let i = 0; i < 4; i += 1) {
      const angle = i * Math.PI / 2;
      b.box(`fan-blade-${i}`, [0.64, 0.027, 0.15],
        [Math.cos(angle) * 0.44, 0, -Math.sin(angle) * 0.44],
        walnut, [0, angle, 0.025], rotor);
    }

    const lamp = new THREE.SpotLight('#ffedd3', 8.5, 7.0, 1.42, 0.5, 2);
    lamp.name = 'ceiling-fan-light';
    lamp.position.y = -0.39;
    lamp.target.position.y = -1.39;
    group.add(lamp, lamp.target);
    record('ceiling-fan', 'fan', 'ceiling', 'ceiling', group, new THREE.Vector3(x, ROOM.height, z), 'four walnut blades and a warm lamp');
  }

  // 5. Boombox on the right shelf unit's top.
  {
    const shelfTop = surfaces.get('shelf-right-top');
    if (!shelfTop) throw new Error('shelf-right-top surface missing');
    const y = shelfTop.max.y;
    const x = (shelfTop.min.x + shelfTop.max.x) / 2;
    const z = 0.4;
    const group = new THREE.Group();
    group.name = 'boombox';
    group.position.set(x, y, z);
    b.group.add(group);
    const shell = toonMaterial({ color: '#8f8a7e' });
    b.box('boombox-body', [0.24, 0.11, 0.34], [0, 0.055, 0], shell, [0, 0, 0], group);
    b.cylinder('boombox-speaker-left', 0.05, 0.012, [-0.06, 0.055, -0.171], dark, [Math.PI / 2, 0, 0], group);
    b.cylinder('boombox-speaker-right', 0.05, 0.012, [-0.06, 0.055, 0.171], dark, [Math.PI / 2, 0, 0], group);
    b.box('boombox-deck', [0.1, 0.05, 0.12], [0.05, 0.055, 0], cream, [0, 0, 0], group);
    b.cylinder('boombox-handle', 0.008, 0.2, [0.0, 0.13, 0], metal, [0, 0, Math.PI / 2], group, 8);
    record('boombox', 'boombox', 'surface', 'shelf-right-top', group, new THREE.Vector3(x, y, z), 'grey shell, two drivers, cream deck');
  }

  // 6. Wall clock on the back wall, right of the window.
  {
    const x = 0.95;
    const y = 2.58;
    const z = -ROOM.halfZ + 0.03;
    const group = new THREE.Group();
    group.name = 'wall-clock';
    group.position.set(x, y, z);
    b.group.add(group);
    b.cylinder('wall-clock-body', 0.17, 0.05, [0, 0, 0], woodMaterial, [Math.PI / 2, 0, 0], group);
    // The dial is drawn art (user's pick, clock B, 2026-12-06): cream face,
    // 12/3/6/9 and the hands are all in the picture, so the build draws no hands
    // of its own. The plane is the art's full square with transparent corners,
    // which is what keeps the round dial on the round body.
    b.cylinder('wall-clock-face', 0.145, 0.006, [0, 0, 0.026], cream.clone(), [Math.PI / 2, 0, 0], group);
    // The dial is a round decal, not a square plane with transparent corners:
    // a square's corners drew an ink box around the clock, and the art's circle
    // is inscribed in the square anyway, so a disc with CircleGeometry's UVs
    // samples the whole dial and nothing else. Its own material, because the
    // shared cream one is also the mug, the boombox deck and the clock face.
    b.disc('wall-clock-dial', 0.17, [0, 0, 0.032], cream.clone(), [0, 0, 0], group);
    record('wall-clock', 'clock', 'wall-back', 'wall-back', group, new THREE.Vector3(x, y, -ROOM.halfZ), '0.34 m dial, drawn numerals');
  }

  // 7. One poster: the cassette art on the back wall, left of the window. The two
  // inherited Godot posters (planet, colour bars) and the sunset-disc one over the
  // shelves are gone, on the user's say-so. The paper is cream until the art loads.
  {
    const size: [number, number] = [0.6, 0.8];
    const at: [number, number, number] = [-2.85, 1.95, -ROOM.halfZ + 0.012];
    const group = new THREE.Group();
    group.name = 'poster-cassette';
    group.position.set(at[0], at[1], at[2]);
    b.group.add(group);
    b.plane('poster-cassette-paper', size, [0, 0, 0], toonMaterial({ color: ROOM_COLOURS.cream }), [0, 0, 0], group);
    // A thin wooden frame, 0.022 m wide and 0.018 m deep, so the pale cream of
    // the art does not melt into the wall. Four boxes, same wood as the shelves.
    const frameWood = toonMaterial({ color: ROOM_COLOURS.shelfBack });
    const fw = 0.022;
    const [pw, ph] = size;
    b.box('poster-cassette-frame-top', [pw + fw * 2, fw, 0.018], [0, ph / 2 + fw / 2, 0.006], frameWood, [0, 0, 0], group);
    b.box('poster-cassette-frame-bottom', [pw + fw * 2, fw, 0.018], [0, -ph / 2 - fw / 2, 0.006], frameWood, [0, 0, 0], group);
    b.box('poster-cassette-frame-left', [fw, ph, 0.018], [-pw / 2 - fw / 2, 0, 0.006], frameWood, [0, 0, 0], group);
    b.box('poster-cassette-frame-right', [fw, ph, 0.018], [pw / 2 + fw / 2, 0, 0.006], frameWood, [0, 0, 0], group);
    record('poster-cassette', 'poster', 'wall-back', 'wall-back', group, new THREE.Vector3(at[0], at[1], -ROOM.halfZ), 'cassette art on a plane, 0.6 x 0.8 m');
  }

  // 10-11. Two stacked books on the desk.
  if (includeDesk) {
    const baseX = desk.centre.x + desk.half.x - 0.42;
    const baseZ = desk.centre.z - desk.half.z + 0.26;
    const bookColours = ['#8a6244', '#4f8a86'];
    let y = deskTop;
    for (let i = 0; i < 2; i += 1) {
      const thickness = i === 0 ? 0.045 : 0.038;
      const id = i === 0 ? 'book-lower' : 'book-upper';
      const group = new THREE.Group();
      group.name = id;
      group.position.set(baseX, y, baseZ);
      group.rotation.y = i === 0 ? 0.12 : -0.08;
      b.group.add(group);
      const cover = toonMaterial({ color: bookColours[i] });
      const pages = toonMaterial({ color: ROOM_COLOURS.cream });
      // Cover, then the page block inset from it on three sides, so the book has
      // a board and a text block instead of being one coloured slab.
      b.box(`${id}-cover`, [0.195, thickness, 0.14], [0, thickness / 2, 0], cover, [0, 0, 0], group);
      b.box(`${id}-pages`, [0.183, thickness * 0.74, 0.128], [0.006, thickness / 2, 0], pages, [0, 0, 0], group);
      b.box(`${id}-spine`, [0.012, thickness * 1.02, 0.142], [-0.098, thickness / 2, 0], cover, [0, 0, 0], group);
      record(
        id,
        'book',
        i === 0 ? 'surface' : 'stack',
        i === 0 ? 'desk' : 'book-lower',
        group,
        new THREE.Vector3(baseX, y, baseZ),
        i === 0 ? 'bottom of a two-book stack' : 'rests on the lower book',
      );
      y += thickness;
    }
  }

  // 12. Mug on the desk.
  if (includeDesk) {
    const x = desk.centre.x - desk.half.x + 0.45;
    const z = desk.centre.z + desk.half.z - 0.22;
    const group = new THREE.Group();
    group.name = 'mug';
    group.position.set(x, deskTop, z);
    b.group.add(group);
    b.cylinder('mug-body', 0.042, 0.095, [0, 0.0475, 0], cream, [0, 0, 0], group);
    b.cylinder('mug-handle', 0.03, 0.012, [0.045, 0.055, 0], cream, [0, 0, Math.PI / 2], group, 12);
    record('mug', 'mug', 'surface', 'desk', group, new THREE.Vector3(x, deskTop, z), 'cream ceramic, 0.095 m tall');
  }

  // The notebook, on the right-hand side table (T5.2). Built in both modes: it
  // is the one surface an unlock is read at (plan 6), so the probe sees it where
  // the player does. Nothing is scattered onto the side tables in the player's
  // build, so the top is clear when he walks up.
  {
    const table = surface('side-right');
    const x = NOTEBOOK_AT.x;
    const z = NOTEBOOK_AT.z;
    const group = new THREE.Group();
    group.name = 'notebook';
    group.position.set(x, table.centre.y, z);
    group.rotation.y = 0.14;
    const cloth = toonMaterial({ color: '#5c6b4e' });
    const ribbon = toonMaterial({ color: '#a34a3c' });
    b.box('notebook-cover', [0.21, 0.012, 0.27], [0, 0.006, 0], cloth, [0, 0, 0], group);
    b.box('notebook-pages', [0.196, 0.008, 0.256], [0.004, 0.016, 0], cream, [0, 0, 0], group);
    b.box('notebook-band', [0.03, 0.0015, 0.27], [-0.075, 0.021, 0], dark, [0, 0, 0], group);
    b.box('notebook-ribbon', [0.014, 0.001, 0.062], [0.04, 0.021, 0.152], ribbon, [0, 0, 0], group);
    // A trigger box he can aim at. It draws nothing (the material is invisible,
    // which the raycaster does not care about) and it is what makes pressing E
    // at a flat book on a table reliable rather than a test of aim.
    const trigger = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.3, 0.34),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    trigger.name = 'notebook-trigger';
    trigger.position.set(0, 0.16, 0);
    group.add(trigger);
    b.built.push({ mesh: trigger, geometry: trigger.geometry, material: trigger.material as THREE.Material });
    b.group.add(group);
    record(
      'notebook',
      'notebook',
      'surface',
      'side-right',
      group,
      new THREE.Vector3(x, table.centre.y, z),
      'cloth-bound, 0.27 m, lying open at the ribbon',
    );
  }

  b.group.name = 'props';
  return { group: b.group, props };
}

// --------------------------------------------------------------- assembly

/**
 * Build the whole room and return it with the props and surfaces the tests and
 * the debug surface read. The caller adds `group` to its scene.
 */
export function buildRoomScene(options: RoomOptions & { atlas?: THREE.Texture } = {}): RoomBuild {
  const group = new THREE.Group();
  group.name = 'room';

  const shell = buildRoom(options);
  const desk = options.openRoom ? new THREE.Group() : buildDesk();
  const shelves = buildShelves();
  const bench = buildBench();
  const sideTables = buildSideTables();
  const decorBays = buildDecorBays();

  group.add(shell, desk, shelves.group, bench.group, sideTables, decorBays);

  const surfaces = new Map<string, THREE.Box3>(shelves.surfaces);
  // The floor slab's top is a surface in its own right: props stand on it.
  surfaces.set(
    'floor',
    new THREE.Box3(new THREE.Vector3(-ROOM.halfX, 0, -ROOM.halfZ), new THREE.Vector3(ROOM.halfX, 0, ROOM.halfZ)),
  );
  for (const [id, box] of bench.surfaces) surfaces.set(id, box);
  // The desk's own surface box, derived from the layout, for prop contacts.
  const deskSurface = surface('desk');
  surfaces.set(
    'desk',
    new THREE.Box3(
      new THREE.Vector3(deskSurface.centre.x - deskSurface.half.x, 0, deskSurface.centre.z - deskSurface.half.z),
      new THREE.Vector3(deskSurface.centre.x + deskSurface.half.x, deskSurface.centre.y, deskSurface.centre.z + deskSurface.half.z),
    ),
  );

  // The two side tables, so a prop can declare one as its support: the notebook
  // stands on the right-hand one (T5.2).
  for (const id of ['side-left', 'side-right'] as const) {
    const table = surface(id);
    surfaces.set(
      id,
      new THREE.Box3(
        new THREE.Vector3(table.centre.x - table.half.x, 0, table.centre.z - table.half.z),
        new THREE.Vector3(table.centre.x + table.half.x, table.centre.y, table.centre.z + table.half.z),
      ),
    );
  }

  if (options.openRoom) surfaces.delete('desk');
  const propsBuilt = buildProps(surfaces, !options.openRoom);
  const props = propsBuilt.props;
  const propGroup = propsBuilt.group;
  group.add(propGroup);

  const boards = buildShelfBoards();
  group.add(boards);

  const labels = options.atlas ? buildRowLabels(options.atlas, options.matchLabels) : null;
  if (labels) group.add(labels);

  const disposables = [shell, desk, shelves.group, bench.group, propGroup];

  return {
    group,
    props,
    surfaces,
    labels,
    dispose: () => {
      for (const root of disposables) {
        root.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          const material = mesh.material;
          if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
          else if (material) material.dispose();
        });
      }
      boards.geometry.dispose();
      (boards.material as THREE.Material).dispose();
      labels?.geometry.dispose();
      if (labels) (labels.material as THREE.Material).dispose();
    },
  };
}

/** Rows whose channel a prop must never enter (decor never blocks play). */
export function rowChannels(): { row: Row; box: THREE.Box3 }[] {
  return ROWS.map((row) => {
    const channel = rowChannel(row);
    return {
      row,
      box: new THREE.Box3(
        new THREE.Vector3(channel.min.x, channel.min.y, channel.min.z),
        new THREE.Vector3(channel.max.x, channel.max.y, channel.max.z),
      ),
    };
  });
}

/**
 * The lamp's pool of light, drawn once: a warm radial falloff, strongest under
 * the shade and gone by the rim. Procedural rather than a file so the pool can
 * be resized with one constant and never ships as a second copy of the art.
 */

/** Put the clock's drawn dial on the clock plane. */
export function loadClockArt(root: THREE.Object3D, url = '/room/clock_numerals.png'): Promise<void> {
  const dial = root.getObjectByName('wall-clock-dial') as THREE.Mesh | undefined;
  return new Promise<void>((resolve) => {
    new THREE.TextureLoader().load(
      url,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        const material = dial?.material as THREE.MeshToonMaterial | undefined;
        if (material) {
          material.map = texture;
          material.transparent = false;
          material.alphaTest = 0.5;
          material.color.set('#ffffff');
          material.needsUpdate = true;
        }
        resolve();
      },
      undefined,
      () => resolve(),
    );
  });
}

/**
 * Put the poster art on the poster plane. The room builds with cream paper so it
 * stays usable without a browser; the shell and the probe call this and wait
 * on it before they report ready.
 */
export function loadPosterArt(root: THREE.Object3D, url = '/room/poster_cassette.jpg'): Promise<void> {
  const paper = root.getObjectByName('poster-cassette-paper') as THREE.Mesh | undefined;
  return new Promise<void>((resolve) => {
    new THREE.TextureLoader().load(
      url,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        const material = paper?.material as THREE.MeshToonMaterial | undefined;
        if (material) {
          material.map = texture;
          material.color.set('#ffffff');
          material.needsUpdate = true;
        }
        resolve();
      },
      undefined,
      () => resolve(),
    );
  });
}
