/**
 * Step 2, phase 1: the Vintage Tape Archive Shop, built beside the old room.
 *
 * `?shop=1` boots this instead of `buildRoomScene`. Nothing in the old room is
 * deleted or edited: phase 1 adds the shop, and phase 2 moves the board onto it.
 *
 * The shell is a re-arrangement, not a second copy of `room.ts`: the same texture
 * generators and the same toon material helper draw it. What is new is the
 * footprint (8.40 x 11.00 x 3.50), three window bays on +X, the door on +Z, and
 * five cabinets whose geometry comes from `cabinets.ts` and nowhere else.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { formatOf } from './formats';
import {
  CABINETS,
  DEFAULT_SHOP_FORMATS,
  SHOP_ROOM,
  cabinetColliders,
  shopWalls,
  type Cabinet,
} from './cabinets';
import { Rng } from '../game/rng';
import { floorBoardTexture, plasterTexture, sunsetTexture, texturedToon, woodGrainTexture } from './room';
import type { Collider } from './player';
import type { RoomBuild, RoomOptions } from './room';

/** The texture generators type their base colour as a literal, so widen it here. */
const colour = <T,>(hex: string): T => hex as unknown as T;

export interface ShopBuild extends RoomBuild {
  /** The walk colliders the shop's furniture contributes. */
  colliders: Collider[];
  /** The dust cloud, so the page can drift it. */
  motes: THREE.Points;
}

const WALL_THICKNESS = 0.1;

/**
 * The acrylic contract, as constants so a test can assert it rather than read a
 * table in a document: two meshes a shelf (panel and rim), a lip at 19% of the
 * tape's height, and the two opacities the look depends on.
 */
export const ACRYLIC = {
  lipFraction: 0.19,
  meshesPerShelf: 2,
  panelOpacity: 0.22,
  rimOpacity: 0.85,
} as const;

/** The lip's top edge, in metres above the shelf the tape stands on. */
export function acrylicLipTop(tapeHeightM: number): number {
  return tapeHeightM * ACRYLIC.lipFraction;
}

/** The printed strip's bottom edge: 20% up the face, so the lip must stay below. */
export function stripBottomM(tapeHeightM: number): number {
  return tapeHeightM * 0.2;
}

/** Where the shop puts the player, and what the first frame looks down. */
export const SHOP_SPAWN = {
  x: 0.8,
  z: 4.3,
  lookAt: { x: -1.6, y: 1.4, z: -2.0 },
} as const;

interface Interval {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

/** A box from world intervals, so a wall piece reads as the space it fills. */
function box(part: Interval, material: THREE.Material, name: string): THREE.Mesh {
  const geometry = new THREE.BoxGeometry(
    part.max.x - part.min.x,
    part.max.y - part.min.y,
    part.max.z - part.min.z,
  );
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(
    (part.min.x + part.max.x) / 2,
    (part.min.y + part.max.y) / 2,
    (part.min.z + part.max.z) / 2,
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function merged(parts: Interval[], material: THREE.Material, name: string): THREE.Mesh {
  const geometries = parts.map((part) => {
    const geometry = new THREE.BoxGeometry(
      part.max.x - part.min.x,
      part.max.y - part.min.y,
      part.max.z - part.min.z,
    );
    geometry.translate(
      (part.min.x + part.max.x) / 2,
      (part.min.y + part.max.y) / 2,
      (part.min.z + part.max.z) / 2,
    );
    return geometry;
  });
  const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  for (const geometry of geometries) geometry.dispose();
  return mesh;
}

/** The three window bays on +X, and the piers and bands between them. */
const WINDOW_BAYS = [-2.8, 0, 2.8] as const;
const WINDOW_WIDTH = 1.8;
const SILL = 0.95;
const HEAD = 2.7;
const CLERESTORY = { bottom: 2.85, top: 3.3 } as const;

function buildShell(
  floorMaterial: THREE.Material,
  wallMaterial: THREE.Material,
  ceilingMaterial: THREE.Material,
  glassMaterial: THREE.Material,
  trimMaterial: THREE.Material,
  backdropMaterial: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'shop-shell';
  const hx = SHOP_ROOM.halfX;
  const hz = SHOP_ROOM.halfZ;
  const h = SHOP_ROOM.height;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2, hz * 2), floorMaterial);
  floor.name = 'shop-floor';
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // The ceiling is a flat warm cream with no light response: a lit plane that
  // large takes a hotspot from the pendants and smears it across a third of the
  // frame.
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2, hz * 2), ceilingMaterial);
  ceiling.name = 'shop-ceiling';
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = h;
  group.add(ceiling);

  // The -X wall is solid and carries the two long cabinets.
  group.add(
    box(
      { min: { x: -hx - WALL_THICKNESS, y: 0, z: -hz }, max: { x: -hx, y: h, z: hz } },
      wallMaterial,
      'shop-wall-left',
    ),
  );
  // The -Z wall carries the micro cabinet and the bench.
  group.add(
    box(
      { min: { x: -hx, y: 0, z: -hz - WALL_THICKNESS }, max: { x: hx, y: h, z: -hz } },
      wallMaterial,
      'shop-wall-back',
    ),
  );

  // The +X wall: piers between three bays, a sill band and a head band, and the
  // clerestory band this wall alone carries.
  const piers: Interval[] = [];
  const edges = [-hz, ...WINDOW_BAYS.flatMap((centre) => [centre - WINDOW_WIDTH / 2, centre + WINDOW_WIDTH / 2]), hz];
  for (let i = 0; i < edges.length; i += 2) {
    const from = edges[i];
    const to = edges[i + 1];
    if (to - from > 1e-6) {
      piers.push({ min: { x: hx, y: 0, z: from }, max: { x: hx + WALL_THICKNESS, y: h, z: to } });
    }
  }
  group.add(merged(piers, wallMaterial, 'shop-wall-right-piers'));

  const bands: Interval[] = [
    { min: { x: hx, y: 0, z: -hz }, max: { x: hx + WALL_THICKNESS, y: SILL, z: hz } },
    { min: { x: hx, y: HEAD, z: -hz }, max: { x: hx + WALL_THICKNESS, y: CLERESTORY.bottom, z: hz } },
    { min: { x: hx, y: CLERESTORY.top, z: -hz }, max: { x: hx + WALL_THICKNESS, y: h, z: hz } },
  ];
  group.add(merged(bands, wallMaterial, 'shop-wall-right-bands'));

  const glass: Interval[] = [];
  const mullions: Interval[] = [];
  for (const centre of WINDOW_BAYS) {
    glass.push({
      min: { x: hx + 0.02, y: SILL, z: centre - WINDOW_WIDTH / 2 },
      max: { x: hx + 0.04, y: HEAD, z: centre + WINDOW_WIDTH / 2 },
    });
    // One vertical mullion and one horizontal transom per bay.
    mullions.push({
      min: { x: hx + 0.03, y: SILL, z: centre - 0.03 },
      max: { x: hx + 0.06, y: HEAD, z: centre + 0.03 },
    });
    mullions.push({
      min: { x: hx + 0.03, y: 1.75, z: centre - WINDOW_WIDTH / 2 },
      max: { x: hx + 0.06, y: 1.81, z: centre + WINDOW_WIDTH / 2 },
    });
  }
  glass.push({
    min: { x: hx + 0.02, y: CLERESTORY.bottom, z: -hz },
    max: { x: hx + 0.04, y: CLERESTORY.top, z: hz },
  });
  const glassMesh = merged(glass, glassMaterial, 'shop-glass');
  glassMesh.castShadow = false;
  glassMesh.receiveShadow = false;
  group.add(glassMesh);
  group.add(merged(mullions, trimMaterial, 'shop-mullions'));

  // The +Z wall with the shop door at X 0: two panels and a lintel.
  group.add(
    merged(
      [
        { min: { x: -hx, y: 0, z: hz }, max: { x: -0.5, y: h, z: hz + WALL_THICKNESS } },
        { min: { x: 0.5, y: 0, z: hz }, max: { x: hx, y: h, z: hz + WALL_THICKNESS } },
        { min: { x: -0.5, y: 2.1, z: hz }, max: { x: 0.5, y: h, z: hz + WALL_THICKNESS } },
      ],
      wallMaterial,
      'shop-wall-front',
    ),
  );
  // The door itself: fixed scenery, no interaction, no animation.
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.1), trimMaterial);
  door.name = 'shop-door';
  door.position.set(0, 1.05, hz + 0.02);
  door.rotation.y = Math.PI;
  group.add(door);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.4), glassMaterial);
  doorGlass.name = 'shop-door-glass';
  doorGlass.position.set(0, 1.3, hz + 0.01);
  doorGlass.rotation.y = Math.PI;
  group.add(doorGlass);

  // The golden hour outside: one unlit backdrop just beyond the window wall, so
  // the panes have something to show rather than flat cream.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(70, 14), backdropMaterial);
  backdrop.name = 'shop-backdrop';
  backdrop.position.set(hx + 4.5, 4.0, 0);
  backdrop.rotation.y = -Math.PI / 2;
  group.add(backdrop);
  // A distant roofline gives the sunset a readable horizon even through a
  // single oblique window, where a stretch of the sky gradient looks flat.
  const roofline = new THREE.Shape();
  roofline.moveTo(-35, -2);
  for (let i = -7; i <= 7; i += 1) {
    roofline.lineTo(i * 5 - 2, 1.05);
    roofline.lineTo(i * 5, 1.05 + (i % 2 === 0 ? 0.88 : 0.48));
    roofline.lineTo(i * 5 + 2, 1.05);
  }
  roofline.lineTo(37, -2);
  roofline.closePath();
  const silhouette = new THREE.Mesh(new THREE.ShapeGeometry(roofline), new THREE.MeshBasicMaterial({ color: '#553448' }));
  silhouette.name = 'shop-sunset-roofline';
  silhouette.rotation.y = -Math.PI / 2;
  silhouette.position.set(hx + 1.8, 0, 0);
  group.add(silhouette);

  return group;
}

/** One cabinet: carcass, base cupboard, shelves, and a blind if it is not active. */
function buildCabinet(
  cabinet: Cabinet,
  active: boolean,
  carcassMaterial: THREE.Material,
  shelfMaterial: THREE.Material,
  blindMaterial: THREE.Material,
  counterMaterial: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `cabinet-${cabinet.format}`;
  const { min, max } = cabinet.box;
  const alongX = cabinet.facing === '+x' || cabinet.facing === '-x';
  const lengthMin = alongX ? min.z : min.x;
  const lengthMax = alongX ? max.z : max.x;
  const depthMin = alongX ? min.x : min.z;
  const depthMax = alongX ? max.x : max.z;

  const at = (fromLength: number, toLength: number, fromY: number, toY: number, fromDepth: number, toDepth: number): Interval =>
    alongX
      ? { min: { x: fromDepth, y: fromY, z: fromLength }, max: { x: toDepth, y: toY, z: toLength } }
      : { min: { x: fromLength, y: fromY, z: fromDepth }, max: { x: toLength, y: toY, z: toDepth } };

  const parts: Interval[] = [];
  // Back panel, two sides, top rail and plinth.
  group.add(merged([at(lengthMin, lengthMax, 0, max.y, depthMin, depthMin + 0.02)], counterMaterial, `cabinet-${cabinet.format}-back`));
  parts.push(at(lengthMin, lengthMin + 0.02, 0, max.y, depthMin, depthMax));
  parts.push(at(lengthMax - 0.02, lengthMax, 0, max.y, depthMin, depthMax));
  parts.push(at(lengthMin, lengthMax, max.y - 0.04, max.y, depthMin, depthMax));
  parts.push(at(lengthMin, lengthMax, 0, 0.06, depthMin, depthMax));
  group.add(merged(parts, carcassMaterial, `cabinet-${cabinet.format}-carcass`));

  // Base cupboard: a closed front with a recessed pull.
  if (cabinet.cupboard > 0) {
    const front = cabinet.facing === '+x' || cabinet.facing === '+z' ? depthMax : depthMin;
    const pull = cabinet.facing === '+x' || cabinet.facing === '+z' ? depthMax - 0.02 : depthMin + 0.02;
    group.add(
      merged(
        [
          at(lengthMin + 0.02, lengthMax - 0.02, 0.06, cabinet.cupboard, front - 0.02, front),
          at(lengthMin + 0.3, lengthMax - 0.3, cabinet.cupboard - 0.09, cabinet.cupboard - 0.07, pull - 0.01, pull + 0.01),
        ],
        counterMaterial,
        `cabinet-${cabinet.format}-cupboard`,
      ),
    );
  }

  // Shelves: one board at every level boundary, from the cupboard up.
  const shelves: Interval[] = [];
  const base = cabinet.cupboard;
  for (let level = 1; level <= cabinet.shelves; level += 1) {
    const y = Math.min(max.y - 0.05, base + cabinet.shelfPitch * level);
    shelves.push(at(lengthMin + 0.02, lengthMax - 0.02, y - 0.009, y + 0.009, depthMin + 0.02, depthMax - 0.02));
  }
  group.add(merged(shelves, shelfMaterial, `cabinet-${cabinet.format}-shelves`));

  // The tray cabinet's acrylic: one panel mesh and one rim mesh per shelf,
  // which is what the user settled (section 7): a merged shelf cannot sort per
  // tray, so the whole acrylic draws before the tapes and the lip loses to a
  // tape where they overlap, at 19% of the face.
  if (cabinet.kind === 'tray') {
    const panels: Interval[] = [];
    const rims: Interval[] = [];
    const format = formatOf(cabinet.format);
    const front = cabinet.facing === '+x' || cabinet.facing === '+z' ? depthMax : depthMin;
    for (let row = 0; row < cabinet.rows; row += 1) {
      const column = row % cabinet.columns;
      const shelf = Math.floor(row / cabinet.columns);
      const centreLength = lengthMin + cabinet.columnPitch * (column + 0.5);
      const half = cabinet.rowLength / 2 + 0.012;
      const y = cabinet.box.min.y + cabinet.cupboard + cabinet.shelfPitch * shelf
        + (shelf > 0 ? 0.009 : 0) + format.widthM / 2;
      const lip = y - format.widthM / 2 + acrylicLipTop(format.widthM);
      const from = centreLength - half;
      const to = centreLength + half;
      // Back, two sides, and the front lip: one box each, merged per shelf.
      panels.push(at(from, to, y - format.widthM / 2, y + format.widthM / 2, front - 0.14, front - 0.137));
      panels.push(at(from, from + 0.003, y - format.widthM / 2, y + format.widthM / 2, front - 0.14, front - 0.003));
      panels.push(at(to - 0.003, to, y - format.widthM / 2, y + format.widthM / 2, front - 0.14, front - 0.003));
      panels.push(at(from, to, y - format.widthM / 2, lip, front - 0.006, front - 0.003));
      rims.push(at(from, to, lip, lip + 0.0025, front - 0.0075, front - 0.003));
    }
    const acrylic = new THREE.MeshToonMaterial({
      color: '#E8F2F4',
      transparent: true,
      opacity: ACRYLIC.panelOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rimMaterial = new THREE.MeshBasicMaterial({
      color: '#F4ECE0',
      transparent: true,
      opacity: ACRYLIC.rimOpacity,
      depthWrite: false,
    });
    const panelMesh = merged(panels, acrylic, `cabinet-${cabinet.format}-acrylic`);
    panelMesh.renderOrder = 0;
    panelMesh.castShadow = false;
    const rimMesh = merged(rims, rimMaterial, `cabinet-${cabinet.format}-rim`);
    rimMesh.renderOrder = 0;
    rimMesh.castShadow = false;
    group.add(panelMesh, rimMesh);
  }

  // An inactive cabinet reads as stock not in yet: a drawn blind at its face.
  if (!active) {
    const front = cabinet.facing === '+x' || cabinet.facing === '+z' ? depthMax + 0.001 : depthMin - 0.001;
    const blind = new THREE.Mesh(
      new THREE.PlaneGeometry(lengthMax - lengthMin - 0.06, max.y - 0.1),
      blindMaterial,
    );
    blind.name = `cabinet-${cabinet.format}-blind`;
    blind.position.set(
      alongX ? front : (lengthMin + lengthMax) / 2,
      0.05 + (max.y - 0.1) / 2,
      alongX ? (lengthMin + lengthMax) / 2 : front,
    );
    blind.rotation.y = cabinet.facing === '+x' ? Math.PI / 2 : cabinet.facing === '-x' ? -Math.PI / 2 : cabinet.facing === '+z' ? 0 : Math.PI;
    group.add(blind);
  }

  return group;
}

/** Tables, bench, stools, plants and posters, as placed in the plan's section 6. */
function buildProps(
  tableMaterial: THREE.Material,
  benchMaterial: THREE.Material,
  plantMaterial: THREE.Material,
  posterMaterial: THREE.Material,
): { group: THREE.Group; surfaces: Map<string, THREE.Box3>; colliders: Collider[] } {
  const group = new THREE.Group();
  group.name = 'shop-props';
  const surfaces = new Map<string, THREE.Box3>();
  const colliders: Collider[] = [];

  const tables = [
    { id: 'table-1', x: [0.6, 2.4], z: [1.1, 1.9] },
    { id: 'table-2', x: [0.6, 2.4], z: [-2.2, -1.4] },
  ] as const;

  for (const table of tables) {
    const top = 0.78;
    group.add(
      merged(
        [
          { min: { x: table.x[0], y: top - 0.04, z: table.z[0] }, max: { x: table.x[1], y: top, z: table.z[1] } },
          { min: { x: table.x[0] + 0.06, y: 0, z: table.z[0] + 0.06 }, max: { x: table.x[0] + 0.12, y: top - 0.04, z: table.z[0] + 0.12 } },
          { min: { x: table.x[1] - 0.12, y: 0, z: table.z[0] + 0.06 }, max: { x: table.x[1] - 0.06, y: top - 0.04, z: table.z[0] + 0.12 } },
          { min: { x: table.x[0] + 0.06, y: 0, z: table.z[1] - 0.12 }, max: { x: table.x[0] + 0.12, y: top - 0.04, z: table.z[1] - 0.06 } },
          { min: { x: table.x[1] - 0.12, y: 0, z: table.z[1] - 0.12 }, max: { x: table.x[1] - 0.06, y: top - 0.04, z: table.z[1] - 0.06 } },
        ],
        tableMaterial,
        table.id,
      ),
    );
    surfaces.set(table.id, new THREE.Box3(new THREE.Vector3(table.x[0], 0, table.z[0]), new THREE.Vector3(table.x[1], top, table.z[1])));
    colliders.push({ name: table.id, min: { x: table.x[0], z: table.z[0] }, max: { x: table.x[1], z: table.z[1] }, top, landable: true });
  }

  // The bench, against the back wall east of the micro cabinet.
  group.add(
    merged(
      [
        { min: { x: 0.2, y: 0.83, z: -5.5 }, max: { x: 2.0, y: 0.87, z: -5.0 } },
        { min: { x: 0.26, y: 0, z: -5.46 }, max: { x: 0.32, y: 0.83, z: -5.04 } },
        { min: { x: 1.88, y: 0, z: -5.46 }, max: { x: 1.94, y: 0.83, z: -5.04 } },
      ],
      benchMaterial,
      'shop-bench',
    ),
  );
  surfaces.set('shop-bench', new THREE.Box3(new THREE.Vector3(0.2, 0, -5.5), new THREE.Vector3(2.0, 0.87, -5.0)));
  colliders.push({ name: 'shop-bench', min: { x: 0.2, z: -5.5 }, max: { x: 2.0, z: -5.0 }, top: 0.87, landable: true });

  // Two step stools.
  for (const [index, spot] of [{ x: -3.3, z: 4.0 }, { x: 2.9, z: -0.4 }].entries()) {
    group.add(
      merged(
        [
          { min: { x: spot.x - 0.22, y: 0.4, z: spot.z - 0.18 }, max: { x: spot.x + 0.22, y: 0.44, z: spot.z + 0.18 } },
          { min: { x: spot.x - 0.2, y: 0, z: spot.z - 0.16 }, max: { x: spot.x + 0.2, y: 0.4, z: spot.z + 0.16 } },
        ],
        benchMaterial,
        `shop-stool-${index}`,
      ),
    );
    colliders.push({ name: `shop-stool-${index}`, min: { x: spot.x - 0.22, z: spot.z - 0.18 }, max: { x: spot.x + 0.22, z: spot.z + 0.18 } });
  }

  // Three plants: a pot and a rough canopy, one merged mesh each.
  for (const [index, spot] of [{ x: -3.9, z: 4.6 }, { x: 3.9, z: -4.8 }, { x: -0.2, z: -4.55 }].entries()) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.34, 12), plantMaterial);
    pot.name = `shop-plant-pot-${index}`;
    pot.position.set(spot.x, 0.17, spot.z);
    pot.castShadow = true;
    // The canopy sits on the pot's rim with no gap, on a short stem, and reads
    // as a bush rather than a lump floating over a bucket.
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.22, 8), plantMaterial);
    stem.name = `shop-plant-stem-${index}`;
    stem.position.set(spot.x, 0.42, spot.z);
    const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 1), plantMaterial);
    canopy.name = `shop-plant-canopy-${index}`;
    canopy.position.set(spot.x, 0.62, spot.z);
    canopy.castShadow = true;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), plantMaterial);
    leaf.name = `shop-plant-leaf-${index}`;
    leaf.position.set(spot.x + 0.12, 0.5, spot.z + 0.06);
    leaf.scale.set(1.5, 0.5, 1.0);
    group.add(pot, stem, canopy, leaf);
    colliders.push({ name: `shop-plant-${index}`, min: { x: spot.x - 0.25, z: spot.z - 0.25 }, max: { x: spot.x + 0.25, z: spot.z + 0.25 } });
  }

  // The two pendants and the terracotta lamp, as bodies: without them the
  // practicals are lights with nothing casting a shape.
  for (const spot of [
    { x: -1.2, z: 1.2 },
    { x: -1.2, z: -2.2 },
  ]) {
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 16, 1, true), benchMaterial);
    shade.name = 'shop-pendant-shade';
    shade.position.set(spot.x, 2.78, spot.z);
    shade.rotation.x = Math.PI;
    shade.castShadow = true;
    const flex = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.72, 6), benchMaterial);
    flex.name = 'shop-pendant-flex';
    flex.position.set(spot.x, 3.2, spot.z);
    group.add(shade, flex);
  }
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.05, 12), plantMaterial);
  lampBase.name = 'shop-terracotta-base';
  lampBase.position.set(1.5, 0.805, 1.5);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), plantMaterial);
  lampStem.name = 'shop-terracotta-stem';
  lampStem.position.set(1.5, 0.93, 1.5);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 14, 1, true), plantMaterial);
  lampShade.name = 'shop-terracotta-shade';
  lampShade.position.set(1.5, 1.05, 1.5);
  lampShade.castShadow = true;
  group.add(lampBase, lampStem, lampShade);

  // Three framed posters, on the two walls that have room for them.
  for (const [index, poster] of [
    { x: -4.185, y: 2.95, z: -4.2, ry: Math.PI / 2 },
    { x: -4.185, y: 2.95, z: 4.2, ry: Math.PI / 2 },
    { x: -2.6, y: 1.9, z: 5.485, ry: 0 },
  ].entries()) {
    // A framed poster: a dark frame, a cream mount and a printed plate, so it
    // reads as art on a wall rather than a pale rectangle with two dark dots.
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 1.03), new THREE.MeshToonMaterial({ color: '#4A3220' }));
    frame.name = `shop-poster-frame-${index}`;
    frame.position.set(poster.x, poster.y, poster.z);
    frame.rotation.y = poster.ry;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.89), posterMaterial);
    plate.name = `shop-poster-${index}`;
    plate.position.set(poster.x + (poster.ry === 0 ? 0 : 0.004), poster.y, poster.z + (poster.ry === 0 ? 0.004 : 0));
    plate.rotation.y = poster.ry;
    group.add(frame, plate);
  }

  return { group, surfaces, colliders };
}

/**
 * Dust in the sun: one `Points` cloud over the room, 400 motes, 1 mm, drifting.
 * The drift is a slow rotation of the whole cloud, which is cheap and reads the
 * same as per-mote motion at this density.
 */
export function buildMotes(): THREE.Points {
  const count = 400;
  const positions = new Float32Array(count * 3);
  const rng = new Rng(673);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (rng.next() * 2 - 1) * (SHOP_ROOM.halfX - 0.2);
    positions[i * 3 + 1] = 0.3 + rng.next() * 2.5;
    positions[i * 3 + 2] = (rng.next() * 2 - 1) * (SHOP_ROOM.halfZ - 0.2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const motes = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: '#FFE9C9',
      size: 0.0016,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
  );
  motes.name = 'shop-motes';
  return motes;
}

/** The shop, in the shape `game/shell.ts` already knows how to consume. */
export function buildShopScene(
  options: RoomOptions & { atlas?: THREE.Texture; bare?: boolean } = {},
): ShopBuild {
  const bare = options.bare === true;
  const group = new THREE.Group();
  group.name = 'shop';

  const honey =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('wood') === 'honey';
  const floorMaterial = texturedToon(floorBoardTexture(colour('#C98E4B')), '#ffffff');
  const wallMaterial = texturedToon(plasterTexture(colour('#D9B47E')), '#ffffff');
  // Flat and unlit: no hotspot, no gradient across a third of the frame.
  const ceilingMaterial = new THREE.MeshBasicMaterial({ color: '#F6EEDD' });
  const backdropMaterial = new THREE.MeshBasicMaterial({ map: sunsetTexture() });

  const carcassMaterial = honey
    ? texturedToon(woodGrainTexture(colour('#965F2D'), colour('#5F3C1E')), '#ffffff')
    : texturedToon(woodGrainTexture(colour('#8A5A3B'), colour('#6E442B')), '#ffffff');
  const shelfMaterial = honey
    ? texturedToon(woodGrainTexture(colour('#A9713A'), colour('#96602D')), '#ffffff')
    : texturedToon(woodGrainTexture(colour('#A9764C'), colour('#8A5A3B')), '#ffffff');
  const trimMaterial = new THREE.MeshToonMaterial({ color: '#F4ECE0' });
  const glassMaterial = new THREE.MeshToonMaterial({ color: '#FFE9C9', transparent: true, opacity: 0.1, depthWrite: false });
  const blindMaterial = new THREE.MeshBasicMaterial({ color: '#554331' });
  const tableMaterial = texturedToon(woodGrainTexture(colour('#B07A4A'), colour('#8A5A3B')), '#ffffff');
  // The cupboard front is a big flat plane, so it takes whatever the rig throws
  // at it as a smear. Unlit wood reads as wood and leaves the light to the room.
  const counterMaterial = new THREE.MeshBasicMaterial({
    map: woodGrainTexture(colour(honey ? '#8C5626' : '#7E5233'), colour(honey ? '#5F3C1E' : '#5C3A22')),
  });
  const benchMaterial = texturedToon(woodGrainTexture(colour('#8A5A3B'), colour('#6E442B')), '#ffffff');
  const plantMaterial = new THREE.MeshToonMaterial({ color: '#5F7A4A' });
  const posterMaterial = new THREE.MeshBasicMaterial({ map: sunsetTexture() });

  if (!bare) {
    const shell = buildShell(floorMaterial, wallMaterial, ceilingMaterial, glassMaterial, trimMaterial, backdropMaterial);
    group.add(shell);
  }

  const cabinetGroup = new THREE.Group();
  cabinetGroup.name = 'shop-cabinets';
  for (const cabinet of CABINETS) {
    const active = DEFAULT_SHOP_FORMATS.includes(cabinet.format);
    cabinetGroup.add(buildCabinet(cabinet, active, carcassMaterial, shelfMaterial, blindMaterial, counterMaterial));
  }
  group.add(cabinetGroup);

  const props = bare
    ? { group: new THREE.Group(), surfaces: new Map<string, THREE.Box3>(), colliders: [] as Collider[] }
    : buildProps(tableMaterial, benchMaterial, plantMaterial, posterMaterial);
  group.add(props.group);

  const motes = bare ? new THREE.Points() : buildMotes();
  if (!bare) group.add(motes);

  const surfaces = new Map<string, THREE.Box3>(props.surfaces);
  surfaces.set(
    'floor',
    new THREE.Box3(
      new THREE.Vector3(-SHOP_ROOM.halfX, 0, -SHOP_ROOM.halfZ),
      new THREE.Vector3(SHOP_ROOM.halfX, 0, SHOP_ROOM.halfZ),
    ),
  );

  const colliders: Collider[] = [...shopWalls(), ...cabinetColliders(), ...props.colliders];

  return {
    group,
    props: [],
    surfaces,
    labels: null,
    colliders,
    motes,
    dispose: () => {
      group.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      for (const material of [
        floorMaterial,
        wallMaterial,
        ceilingMaterial,
        backdropMaterial,
        counterMaterial,
        carcassMaterial,
        shelfMaterial,
        trimMaterial,
        glassMaterial,
        blindMaterial,
        tableMaterial,
        benchMaterial,
        plantMaterial,
        posterMaterial,
      ]) {
        material.dispose();
      }
    },
  };
}
