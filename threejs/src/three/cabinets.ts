/**
 * Step 2, phase 1: the five cabinets as data.
 *
 * One table declares the furniture; the rows, slots and pitches are derived from
 * it and from `formats.ts`, never typed. The rule the plan settled (revision 4,
 * section 4) is:
 *
 *   usableHeight   = carcass height - base cupboard
 *   shelfPitchMin  = the format's own height (widthM) + SHELF_CLEARANCE
 *   shelves        = the largest divisor of 32 that fits the usable height
 *   columns        = 32 / shelves
 *   columnPitch    = carcass length / columns
 *   shelfPitch     = usableHeight / shelves
 *
 * Shelves are maximised before columns because air above a shelf is what makes a
 * cabinet read half empty; the surplus goes horizontally, between groups, where
 * it reads as display spacing and gives each group's placard its own place.
 *
 * The user settled the last three constants on 2026-12-12: SHELF_CLEARANCE
 * 0.075 m (decision 9), cabinet 3's cupboard at 0.45 m rather than 0.60 m so it
 * takes eight shelves like the others, and tape ids numeric.
 */

import * as THREE from 'three';
import { formatOf, type FormatId } from './formats';
import { SLOTS_PER_ROW } from './layout';
import type { Collider } from './player';

/** Air above a seated tape, inside its own shelf band. */
export const SHELF_CLEARANCE = 0.075;

/** How far a tape's face sits behind the carcass face, so it reads as shelved. */
export const TAPE_RECESS = 0.02;

/** The shop, 8.40 x 11.00 x 3.50 m. Phase 1 builds it beside the old room. */
export const SHOP_ROOM = { halfX: 4.2, halfZ: 5.5, height: 3.5 } as const;

/** `?shop=1` boots the shop beside the old room; nothing is deleted in phase 1. */
export const SHOP_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('shop') === '1';

export type CabinetKind = 'cubby' | 'bay' | 'tray' | 'bin' | 'pigeonhole';
export type Facing = '+x' | '-x' | '+z' | '-z';

export interface CabinetSpec {
  format: FormatId;
  /** Carcass AABB, world metres. */
  box: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } };
  /** The side the player opens. */
  facing: Facing;
  /** Height of the closed cupboard at the base. */
  cupboard: number;
  kind: CabinetKind;
}

export interface Cabinet extends CabinetSpec {
  /** Carcass length along the run, and the usable height above the cupboard. */
  length: number;
  usableHeight: number;
  columns: number;
  shelves: number;
  columnPitch: number;
  shelfPitch: number;
  rowLength: number;
  slotPitch: number;
  /** 32 rows, 8 slots each. */
  rows: number;
  slotsPerRow: number;
}

export const CABINET_SPECS: readonly CabinetSpec[] = [
  {
    format: 'standard',
    box: { min: { x: -4.2, y: 0, z: -3.5 }, max: { x: -3.65, y: 2.5, z: -0.3 } },
    facing: '+x',
    cupboard: 0.72,
    kind: 'cubby',
  },
  {
    format: 'double_wide',
    box: { min: { x: -4.2, y: 0, z: 0.5 }, max: { x: -3.65, y: 2.5, z: 3.6 } },
    facing: '+x',
    cupboard: 0.72,
    kind: 'bay',
  },
  {
    format: 'transparent',
    box: { min: { x: -2.15, y: 0, z: -3.5 }, max: { x: -1.45, y: 2.2, z: -0.6 } },
    facing: '+x',
    cupboard: 0.45,
    kind: 'tray',
  },
  {
    format: 'slipcase',
    box: { min: { x: -2.15, y: 0, z: 0.6 }, max: { x: -1.45, y: 1.35, z: 3.3 } },
    facing: '+x',
    cupboard: 0.35,
    kind: 'bin',
  },
  {
    format: 'micro',
    box: { min: { x: -3.5, y: 0, z: -5.5 }, max: { x: -1.1, y: 2.4, z: -5.05 } },
    facing: '+z',
    cupboard: 0.72,
    kind: 'pigeonhole',
  },
];

const DIVISORS = [32, 16, 8, 4, 2, 1] as const;

function derive(spec: CabinetSpec): Cabinet {
  const format = formatOf(spec.format);
  const usableHeight = spec.box.max.y - spec.box.min.y - spec.cupboard;
  const shelfPitchMin = format.widthM + SHELF_CLEARANCE;
  const length =
    spec.facing === '+x' || spec.facing === '-x'
      ? spec.box.max.z - spec.box.min.z
      : spec.box.max.x - spec.box.min.x;

  const shelves = DIVISORS.find((count) => count * shelfPitchMin <= usableHeight + 1e-9);
  if (!shelves) {
    throw new Error(`${spec.format}: a ${usableHeight.toFixed(3)} m carcass cannot hold one shelf`);
  }
  const columns = 32 / shelves;
  if (columns * format.rowLength > length + 1e-9) {
    throw new Error(
      `${spec.format}: ${columns} columns of ${format.rowLength.toFixed(3)} m do not fit ${length.toFixed(3)} m`,
    );
  }

  return {
    ...spec,
    length,
    usableHeight,
    columns,
    shelves,
    columnPitch: length / columns,
    shelfPitch: usableHeight / shelves,
    rowLength: format.rowLength,
    slotPitch: format.slotPitch,
    rows: 32,
    slotsPerRow: SLOTS_PER_ROW,
  };
}

/** The five cabinets, derived. Every one holds 32 rows and 256 slots. */
export const CABINETS: readonly Cabinet[] = CABINET_SPECS.map(derive);

const BY_FORMAT = new Map<FormatId, Cabinet>(CABINETS.map((cabinet) => [cabinet.format, cabinet]));

export function cabinetOf(format: FormatId): Cabinet {
  const cabinet = BY_FORMAT.get(format);
  if (!cabinet) throw new Error(`no cabinet for ${format}`);
  return cabinet;
}

/** The default set the user chose: standard, transparent, double_wide. */
export const DEFAULT_SHOP_FORMATS: readonly FormatId[] = ['standard', 'transparent', 'double_wide'];

/**
 * Where one slot's tape stands. Row order is fixed: rows run along a shelf
 * first, then up the shelves, so row 0 is the leftmost bay of the bottom shelf.
 */
export function slotWorld(cabinet: Cabinet, row: number, slot: number): THREE.Vector3 {
  const format = formatOf(cabinet.format);
  const column = row % cabinet.columns;
  const shelf = Math.floor(row / cabinet.columns);
  const along = cabinet.columnPitch * (column + 0.5);
  const slotOffset = (slot - (cabinet.slotsPerRow - 1) / 2) * cabinet.slotPitch;
  const y = cabinet.box.min.y + cabinet.cupboard + cabinet.shelfPitch * (shelf + 0.5);
  const inset = format.depthM / 2 + TAPE_RECESS;

  if (cabinet.facing === '+x') {
    return new THREE.Vector3(cabinet.box.max.x - inset, y, cabinet.box.min.z + along + slotOffset);
  }
  if (cabinet.facing === '-x') {
    return new THREE.Vector3(cabinet.box.min.x + inset, y, cabinet.box.min.z + along + slotOffset);
  }
  if (cabinet.facing === '+z') {
    return new THREE.Vector3(cabinet.box.min.x + along + slotOffset, y, cabinet.box.max.z - inset);
  }
  return new THREE.Vector3(cabinet.box.min.x + along + slotOffset, y, cabinet.box.min.z + inset);
}

/** One row's grab volume: the box around its eight slots. */
export function rowChannel(cabinet: Cabinet, row: number): THREE.Box3 {
  const format = formatOf(cabinet.format);
  const centre = slotWorld(cabinet, row, (cabinet.slotsPerRow - 1) / 2);
  const halfAlong = cabinet.rowLength / 2 + format.thicknessM / 2;
  const halfUp = format.widthM / 2 + format.widthM / 2;
  const halfDeep = format.depthM / 2 + format.depthM / 2;
  if (cabinet.facing === '+x' || cabinet.facing === '-x') {
    return new THREE.Box3(
      new THREE.Vector3(centre.x - halfDeep, centre.y - halfUp, centre.z - halfAlong),
      new THREE.Vector3(centre.x + halfDeep, centre.y + halfUp, centre.z + halfAlong),
    );
  }
  return new THREE.Box3(
    new THREE.Vector3(centre.x - halfAlong, centre.y - halfUp, centre.z - halfDeep),
    new THREE.Vector3(centre.x + halfAlong, centre.y + halfUp, centre.z + halfDeep),
  );
}

export function rowChannels(cabinet: Cabinet): THREE.Box3[] {
  return Array.from({ length: cabinet.rows }, (_, row) => rowChannel(cabinet, row));
}

/** The carcass footprints, as walk colliders. The cupboard is part of the box. */
export function cabinetColliders(): Collider[] {
  return CABINETS.map((cabinet) => ({
    name: `cabinet-${cabinet.format}`,
    min: { x: cabinet.box.min.x, z: cabinet.box.min.z },
    max: { x: cabinet.box.max.x, z: cabinet.box.max.z },
  }));
}

/** The room's own walls, for the shop's frame. */
export function shopWalls(): Collider[] {
  const t = 0.5;
  return [
    { name: 'shop-wall-left', min: { x: -SHOP_ROOM.halfX - t, z: -SHOP_ROOM.halfZ - t }, max: { x: -SHOP_ROOM.halfX, z: SHOP_ROOM.halfZ + t } },
    { name: 'shop-wall-right', min: { x: SHOP_ROOM.halfX, z: -SHOP_ROOM.halfZ - t }, max: { x: SHOP_ROOM.halfX + t, z: SHOP_ROOM.halfZ + t } },
    { name: 'shop-wall-back', min: { x: -SHOP_ROOM.halfX - t, z: -SHOP_ROOM.halfZ - t }, max: { x: SHOP_ROOM.halfX + t, z: -SHOP_ROOM.halfZ } },
    { name: 'shop-wall-front', min: { x: -SHOP_ROOM.halfX - t, z: SHOP_ROOM.halfZ }, max: { x: SHOP_ROOM.halfX + t, z: SHOP_ROOM.halfZ + t } },
  ];
}
