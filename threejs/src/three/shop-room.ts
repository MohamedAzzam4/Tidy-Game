import { SHOP_LAYOUT } from './shop-layout';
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
import { formatOf, type FormatId } from './formats';
import {
  CABINETS,
  DEFAULT_SHOP_FORMATS,
  SHOP_ROOM,
  cabinetColliders,
  shopWalls,
  type Cabinet,
} from './cabinets';
import { floorBoardTexture, plasterTexture, sunsetTexture, texturedToon, woodGrainTexture } from './room';
import type { Collider } from './player';
import type { RoomBuild, RoomOptions } from './room';

/** The texture generators type their base colour as a literal, so widen it here. */
const colour = <T,>(hex: string): T => hex as unknown as T;

export interface ShopBuild extends RoomBuild {
  /** The walk colliders the shop's furniture contributes. */
  colliders: Collider[];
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
  x: SHOP_LAYOUT.stations.home.position[0],
  z: SHOP_LAYOUT.stations.home.position[2],
  lookAt: { x: SHOP_LAYOUT.stations.home.lookAt[0], y: SHOP_LAYOUT.stations.home.lookAt[1], z: SHOP_LAYOUT.stations.home.lookAt[2] },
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
const { windows, sill: SILL, head: HEAD, door: doorLayout } = SHOP_LAYOUT.room;
const CLERESTORY = { bottom: SHOP_LAYOUT.room.clerestory[0], top: SHOP_LAYOUT.room.clerestory[1] };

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
  const edges = [-hz, ...[...windows].sort((a,b) => a.centre - b.centre).flatMap(({centre, width}) => [centre - width / 2, centre + width / 2]), hz];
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
  for (const { centre, width } of windows) {
    glass.push({
      min: { x: hx + 0.02, y: SILL, z: centre - width / 2 },
      max: { x: hx + 0.04, y: HEAD, z: centre + width / 2 },
    });
    // One vertical mullion and one horizontal transom per bay.
    mullions.push({
      min: { x: hx + 0.03, y: SILL, z: centre - 0.03 },
      max: { x: hx + 0.06, y: HEAD, z: centre + 0.03 },
    });
    mullions.push({
      min: { x: hx + 0.03, y: 1.75, z: centre - width / 2 },
      max: { x: hx + 0.06, y: 1.81, z: centre + width / 2 },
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

  const doorLeft = doorLayout.centre - doorLayout.width / 2;
  const doorRight = doorLayout.centre + doorLayout.width / 2;
  // The +Z wall with the shop door at X 0: two panels and a lintel.
  group.add(
    merged(
      [
        { min: { x: -hx, y: 0, z: hz }, max: { x: doorLeft, y: h, z: hz + WALL_THICKNESS } },
        { min: { x: doorRight, y: 0, z: hz }, max: { x: hx, y: h, z: hz + WALL_THICKNESS } },
        { min: { x: doorLeft, y: doorLayout.height, z: hz }, max: { x: doorRight, y: h, z: hz + WALL_THICKNESS } },
      ],
      wallMaterial,
      'shop-wall-front',
    ),
  );
  // The door itself: fixed scenery, no interaction, no animation.
  const door = new THREE.Mesh(new THREE.PlaneGeometry(doorLayout.width, doorLayout.height), trimMaterial);
  door.name = 'shop-door';
  door.position.set(doorLayout.centre, doorLayout.height / 2, hz + 0.02);
  door.rotation.y = Math.PI;
  group.add(door);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(doorLayout.width * 0.8, doorLayout.height * 2 / 3), glassMaterial);
  doorGlass.name = 'shop-door-glass';
  doorGlass.position.set(doorLayout.centre, doorLayout.height * 1.3 / 2.1, hz + 0.01);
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

  const positive = cabinet.facing.startsWith('+');
  const depthInterval = (near: number, far: number): [number,number] =>
    positive ? [depthMax-far,depthMax-near] : [depthMin+near,depthMin+far];
  const cabinetDepth = depthMax-depthMin;
  const parts: Interval[] = [];
  group.add(merged([at(lengthMin,lengthMax,min.y,max.y,...depthInterval(cabinetDepth-.02,cabinetDepth))],counterMaterial,`cabinet-${cabinet.format}-back`));
  parts.push(at(lengthMin,lengthMin+.02,min.y,max.y,depthMin,depthMax));
  parts.push(at(lengthMax-.02,lengthMax,min.y,max.y,depthMin,depthMax));
  parts.push(at(lengthMin,lengthMax,max.y-.04,max.y,depthMin,depthMax));
  parts.push(at(lengthMin,lengthMax,min.y,min.y+.06,depthMin,depthMax));
  group.add(merged(parts,carcassMaterial,`cabinet-${cabinet.format}-carcass`));

  if (cabinet.cupboard > .06) {
    const top=min.y+cabinet.cupboard;
    const panels=[at(lengthMin+.02,lengthMax-.02,min.y+.06,top,...depthInterval(0,.02))];
    if (cabinet.length>.60 && cabinet.cupboard>.15) panels.push(at(lengthMin+.3,lengthMax-.3,top-.09,top-.07,...depthInterval(.01,.03)));
    group.add(merged(panels,counterMaterial,`cabinet-${cabinet.format}-cupboard`));
  }

  // Shelves: one board at every level boundary, from the cupboard up.
  const shelves: Interval[] = [];
  const base = min.y+cabinet.cupboard;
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
      panels.push(at(from, to, y - format.widthM / 2, y + format.widthM / 2, ...depthInterval(.137,.14)));
      panels.push(at(from, from + 0.003, y - format.widthM / 2, y + format.widthM / 2, ...depthInterval(.003,.14)));
      panels.push(at(to - 0.003, to, y - format.widthM / 2, y + format.widthM / 2, ...depthInterval(.003,.14)));
      panels.push(at(from, to, y - format.widthM / 2, lip, ...depthInterval(.003,.006)));
      rims.push(at(from, to, lip, lip + 0.0025, ...depthInterval(.003,.0075)));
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
      new THREE.PlaneGeometry(lengthMax - lengthMin - 0.06, max.y - min.y - 0.1),
      blindMaterial,
    );
    blind.name = `cabinet-${cabinet.format}-blind`;
    blind.position.set(
      alongX ? front : (lengthMin + lengthMax) / 2,
      min.y + 0.05 + (max.y - min.y - 0.1) / 2,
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

  for (const prop of SHOP_LAYOUT.props) {
    if (prop.planned || prop.kind === 'poster') continue;
    const [w, h, d] = prop.size;
    const [x, y, z] = prop.position;
    const model = new THREE.Group();
    model.name = prop.id;
    const part = (w: number, h: number, d: number, x: number, y: number, z: number): Interval => ({
      min: { x: x - w / 2, y: y - h / 2, z: z - d / 2 }, max: { x: x + w / 2, y: y + h / 2, z: z + d / 2 },
    });
    if (prop.kind === 'table' || prop.kind === 'bench') {
      const parts = [part(w, .04, d, 0, h - .02, 0)];
      for (const side of [-1, 1]) {
        const xx = side * (w / 2 - .09);
        if (prop.kind === 'bench') parts.push(part(.06, h - .04, d - .08, xx, (h - .04) / 2, 0));
        else for (const end of [-1, 1]) parts.push(part(.06, h - .04, .06, xx, (h - .04) / 2, end * (d / 2 - .09)));
      }
      model.add(merged(parts, prop.kind === 'table' ? tableMaterial : benchMaterial, `${prop.id}-body`));
    } else if (prop.kind === 'stool') {
      model.add(merged([part(w,.04,d,0,h-.02,0),part(w-.04,h-.04,d-.04,0,(h-.04)/2,0)],benchMaterial,`${prop.id}-body`));
    } else if (prop.kind === 'plant') {
      for (const [geometry, px, py, pz] of [
        [new THREE.CylinderGeometry(.18,.14,.34,12),0,.17,0], [new THREE.CylinderGeometry(.02,.025,.22,8),0,.42,0],
        [new THREE.IcosahedronGeometry(.27,1),0,.62,0], [new THREE.SphereGeometry(.16,10,8),.12,.5,.06],
      ] as const) {
        const mesh = new THREE.Mesh(geometry, plantMaterial);
        mesh.position.set(px,py,pz);
        mesh.castShadow = py === .17 || py === .62;
        if (px) mesh.scale.set(1.5,.5,1);
        model.add(mesh);
      }
      model.scale.set(w / .50, h / .89, d / .50);
    }
    model.position.set(x,y,z);
    model.rotation.y = THREE.MathUtils.degToRad(prop.rotation);
    group.add(model);
    const c = Math.abs(Math.cos(model.rotation.y)), sn = Math.abs(Math.sin(model.rotation.y));
    const dx = (c*w + sn*d)/2, dz = (sn*w + c*d)/2;
    const min = { x: x-dx, z: z-dz }, max = { x:x+dx, z:z+dz };
    const landable = prop.kind === 'table' || prop.kind === 'bench';
    colliders.push({name:prop.id,min,max,...(landable ? {top:y+h,landable:true} : {})});
    if (landable) surfaces.set(prop.id,new THREE.Box3(new THREE.Vector3(min.x,y,min.z),new THREE.Vector3(max.x,y+h,max.z)));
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

  for (const prop of SHOP_LAYOUT.props.filter((item) => item.kind === 'poster' && !item.planned)) {
    const [x,y,z] = prop.position;
    const [w,h] = prop.size;
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshToonMaterial({ color: '#4A3220' }));
    frame.name = `${prop.id}-frame`;
    frame.position.set(x,y,z);
    frame.rotation.y = THREE.MathUtils.degToRad(prop.rotation);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(w - .14,h - .14), posterMaterial);
    plate.name = prop.id;
    plate.position.set(x+(prop.rotation===0 ? 0:.004),y,z+(prop.rotation===0?.004:0));
    plate.rotation.copy(frame.rotation);
    group.add(frame,plate);
  }

  return { group, surfaces, colliders };
}

/** The shop, in the shape `game/shell.ts` already knows how to consume. */
export function buildShopScene(
  options: RoomOptions & { atlas?: THREE.Texture; bare?: boolean; activeFormats?: readonly FormatId[] } = {},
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
  // Alternating warp/weft and broad folds, so a closed cabinet reads as linen.
  const weave = new Uint8Array(64 * 32 * 4);
  for (let y = 0; y < 32; y += 1) {
    for (let x = 0; x < 64; x += 1) {
      const i = 4 * (y * 64 + x);
      const fold = Math.round(12 * Math.cos(x * Math.PI / 8)) + ((x + y) % 2 ? 6 : -6);
      weave.set([166 + fold, 128 + fold, 89 + fold, 255], i);
    }
  }
  const fabric = new THREE.DataTexture(weave, 64, 32);
  fabric.colorSpace = THREE.SRGBColorSpace;
  fabric.magFilter = THREE.LinearFilter;
  fabric.needsUpdate = true;
  const blindMaterial = new THREE.MeshBasicMaterial({ map: fabric });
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
    const active = (options.activeFormats ?? DEFAULT_SHOP_FORMATS).includes(cabinet.format);
    cabinetGroup.add(buildCabinet(cabinet, active, carcassMaterial, shelfMaterial, blindMaterial, counterMaterial));
  }
  group.add(cabinetGroup);

  const props = bare
    ? { group: new THREE.Group(), surfaces: new Map<string, THREE.Box3>(), colliders: [] as Collider[] }
    : buildProps(tableMaterial, benchMaterial, plantMaterial, posterMaterial);
  group.add(props.group);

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
