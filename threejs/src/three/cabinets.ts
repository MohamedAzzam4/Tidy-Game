import { SHOP_LAYOUT } from './shop-layout';
/**
 * The editor and 3D shop share the cabinet dimensions and slot packing.
 */

import * as THREE from 'three';
import { FORMATS, type Format, type FormatId } from './formats';
import type { Collider } from './player';

/** Air above a seated tape, inside its own shelf band. */
export const SHELF_CLEARANCE = 0.075;

/** The shortest closed base used in the shop. */
export const MIN_CABINET_BASE_HEIGHT = 0.35;

/** How far a tape's face sits behind the carcass face, so it reads as shelved. */
export const TAPE_RECESS = 0.02;
export const CABINET_PANEL = 0.02;
export const CABINET_TOP = 0.04;
export const CABINET_SHELF = 0.018;
const BAY_CLEARANCE = 0.008;
export const CABINET_TRAY_PANEL = 0.003;
const SHELF_HEADROOM = 0.03;

/** The shop, 8.40 x 11.00 x 3.50 m. Phase 1 builds it beside the old room. */
export const SHOP_ROOM = { halfX: SHOP_LAYOUT.room.width / 2, halfZ: SHOP_LAYOUT.room.depth / 2, height: SHOP_LAYOUT.room.height };

/** `?shop=1` boots the shop beside the old room; nothing is deleted in phase 1. */
export const SHOP_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('shop') === '1';

export type CabinetKind = 'cubby' | 'bay' | 'tray' | 'bin' | 'pigeonhole';
export type Facing = '+x' | '-x' | '+z' | '-z';

export interface CabinetSpec {
  /** Existing plans use the format as their cabinet ID. */
  id?: string;
  format: FormatId;
  /** Carcass AABB, world metres. */
  box: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } };
  /** The side the player opens. */
  facing: Facing;
  /** Height of the closed cupboard at the base. */
  cupboard: number;
  kind: CabinetKind;
  compartments?: number;
  /** Clear height from the top of a shelf to the board above it. */
  shelfHeight?: number;
}

export interface Cabinet extends CabinetSpec {
  /** Carcass length along the run, and the usable height above the cupboard. */
  length: number;
  usableHeight: number;
  columns: number;
  shelves: number;
  columnPitch: number;
  bayWidth: number;
  shelfPitch: number;
  rowLength: number;
  slotPitch: number;
  /** One row of tape slots per compartment and shelf level. */
  rows: number;
  slotsPerRow: number;
  /**
   * P02a: the format's own numbers at the size this cabinet was derived at, so
   * everything downstream (slot positions, channels, physics, picking) reads the
   * cabinet instead of the module-level catalogue the page happens to hold.
   */
  formatMetrics: { widthM: number; depthM: number; thicknessM: number; slotPitch: number };
}

export const CABINET_SPECS: readonly CabinetSpec[] = SHOP_LAYOUT.cabinets;

const DIVISORS = [32, 16, 8, 4, 2, 1] as const;

const cabinetLength = (spec: CabinetSpec): number => spec.facing.endsWith('x')
  ? spec.box.max.z - spec.box.min.z
  : spec.box.max.x - spec.box.min.x;

export const cabinetId = (spec: CabinetSpec): string => spec.id ?? spec.format;

/** The format `id` in a catalogue, or the page's own when none was given. */
export const formatIn = (catalogue: readonly Format[], id: FormatId): Format => {
  const found = catalogue.find((format) => format.id === id);
  if (!found) throw new Error(`no format ${id} in this catalogue`);
  return found;
};

export function minimumShelfSectionHeight(spec: CabinetSpec, catalogue: readonly Format[] = FORMATS): number {
  return Math.max(spec.shelfHeight ?? 0, formatIn(catalogue, spec.format).widthM + SHELF_HEADROOM) + CABINET_TOP;
}

export function minimumCabinetFootprint(spec: CabinetSpec, catalogue: readonly Format[] = FORMATS) {
  const format = formatIn(catalogue, spec.format);
  const compartments = Math.max(1, spec.compartments ?? 1);
  const width = CABINET_PANEL * (compartments + 1) + compartments * (format.thicknessM + BAY_CLEARANCE);
  const backClearance = spec.kind === 'tray' ? CABINET_TRAY_PANEL + 0.001 : 0;
  const depth = format.depthM + TAPE_RECESS + CABINET_PANEL + backClearance;
  return { width, depth };
}

export function maximumCompartments(spec: CabinetSpec, catalogue: readonly Format[] = FORMATS): number {
  const pitch = formatIn(catalogue, spec.format).thicknessM + BAY_CLEARANCE + CABINET_PANEL;
  return Math.floor((cabinetLength(spec) - CABINET_PANEL + 1e-9) / pitch);
}

export function deriveCabinet(spec: CabinetSpec, catalogue: readonly Format[] = FORMATS): Cabinet {
  const format = formatIn(catalogue, spec.format);
  const usableHeight = spec.box.max.y - spec.box.min.y - spec.cupboard - CABINET_TOP;
  const minimum = minimumCabinetFootprint(spec, catalogue);
  const length = cabinetLength(spec);
  const depth = spec.facing.endsWith('x') ? spec.box.max.x - spec.box.min.x : spec.box.max.z - spec.box.min.z;
  if (length + 1e-9 < minimum.width || depth + 1e-9 < minimum.depth) throw new Error('Tape does not fit the cabinet footprint.');
  const minimumClear = format.widthM + SHELF_HEADROOM;
  const clear = Math.max(minimumClear, spec.shelfHeight ?? minimumClear);
  const legacyShelves = DIVISORS.find(count =>
    count * (format.widthM + SHELF_CLEARANCE) <= usableHeight + CABINET_TOP + 1e-9) ?? 1;
  const levelsThatFit = Math.floor((usableHeight + CABINET_SHELF + 1e-9) / (clear + CABINET_SHELF));
  const shelves = spec.shelfHeight === undefined ? Math.min(legacyShelves, levelsThatFit) : levelsThatFit;
  if (shelves < 1) throw new Error('Tape does not fit the shelf height.');
  const maxColumns = maximumCompartments(spec, catalogue);
  const columns = spec.compartments ?? Math.min(32 / legacyShelves, maxColumns);
  const bayWidth = (length - CABINET_PANEL * (columns + 1)) / columns;
  const slotsPerRow = Math.floor((bayWidth - BAY_CLEARANCE + format.slotPitch - format.thicknessM + 1e-9) / format.slotPitch);
  const shelfPitch = spec.shelfHeight === undefined ? (usableHeight + CABINET_SHELF) / shelves : clear + CABINET_SHELF;

  return {
    ...spec,
    length,
    usableHeight,
    columns,
    shelves,
    columnPitch: bayWidth + CABINET_PANEL,
    bayWidth,
    shelfPitch,
    rowLength: format.thicknessM + (slotsPerRow - 1) * format.slotPitch,
    slotPitch: format.slotPitch,
    rows: shelves * columns,
    slotsPerRow,
    formatMetrics: {
      widthM: format.widthM,
      depthM: format.depthM,
      thicknessM: format.thicknessM,
      slotPitch: format.slotPitch,
    },
  };
}

/** All cabinets in the saved plan. */
export const CABINETS: readonly Cabinet[] = CABINET_SPECS.map((spec) => deriveCabinet(spec));

export function cabinetOf(format: FormatId): Cabinet {
  const cabinet = CABINETS.find(cabinet => cabinet.format === format);
  if (!cabinet) throw new Error(`no cabinet for ${format}`);
  return cabinet;
}

export const shelfSurfaceY = (cabinet: Cabinet, level: number): number =>
  cabinet.box.min.y + cabinet.cupboard + cabinet.shelfPitch * level;

export const bayCentre = (cabinet: Cabinet, column: number): number =>
  CABINET_PANEL + cabinet.bayWidth / 2 + column * cabinet.columnPitch;

/** The default set the user chose: standard, transparent, double_wide. */
export const DEFAULT_SHOP_FORMATS: readonly FormatId[] = ['standard', 'transparent', 'double_wide'];

/**
 * Where one slot's tape stands. Row order is fixed: rows run along a shelf
 * first, then up the shelves, so row 0 is the leftmost bay of the bottom shelf.
 */
export function slotWorld(cabinet: Cabinet, row: number, slot: number): THREE.Vector3 {
  const format = cabinet.formatMetrics;
  const column = row % cabinet.columns;
  const shelf = Math.floor(row / cabinet.columns);
  const along = bayCentre(cabinet, column);
  const slotOffset = (slot - (cabinet.slotsPerRow - 1) / 2) * cabinet.slotPitch;
  const y = shelfSurfaceY(cabinet, shelf) + format.widthM / 2;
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

/** One bay's grab volume: the box around its tape slots. */
export function rowChannel(cabinet: Cabinet, row: number): THREE.Box3 {
  const format = cabinet.formatMetrics;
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
export function cabinetColliders(cabinets: readonly Cabinet[] = CABINETS): Collider[] {
  return cabinets.map((cabinet) => ({
    name: `cabinet-${cabinetId(cabinet)}`,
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
