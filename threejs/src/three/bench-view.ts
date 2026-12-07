import * as THREE from 'three';
import { GAME_COLORS, INK, shellForColorId, toonMaterial } from './materials';

/**
 * T10.2 — the bench station: the thing the repair rules are worked at.
 *
 * It is furniture on the bench top, not a screen: a **spindle** the tape sits on,
 * a **crank** he turns (the one winding gesture, `game/repair.ts`), a **sticker
 * strip** for a sticker and a **rack of markers**, one per tape colour, for a
 * scuff. Nothing here decides anything: which marker is right is the tape's
 * colour and `repair.ts` says so; this builds the objects and names them so the
 * shell can find them.
 *
 * Built from a `Box3` of the bench top rather than from constants, so moving the
 * bench moves the station and the two cannot drift apart.
 */

/** The station's own footprint, as a fraction of the bench top's short side. */
const STATION_SPAN = 0.34;

export interface RepairStation {
  group: THREE.Group;
  /** The post the tape goes on. Its y axis is the winding axis. */
  spindle: THREE.Object3D;
  /** The handle he turns; the knob is off the axis so a turn is visible. */
  crank: THREE.Object3D;
  /** Where a sticker comes from. */
  stickers: THREE.Object3D;
  /** One marker per gameplay colour, indexed by colour id. */
  markers: THREE.Object3D[];
}

/**
 * Build the station on top of `top`. Everything is placed in the top's own
 * coordinates, and nothing rises more than a hand's width above it, so the
 * station cannot stick up into the bench's close-up camera.
 */
export function buildRepairStation(top: THREE.Box3): RepairStation {
  const group = new THREE.Group();
  group.name = 'repair-station';
  const width = top.max.x - top.min.x;
  const depth = top.max.z - top.min.z;
  const span = Math.min(width, depth) * STATION_SPAN;
  const y = top.max.y;
  // Front-left of the top, which is the corner the player stands at.
  const originX = top.min.x + width * 0.32;
  const originZ = top.min.z + depth * 0.62;

  const metal = toonMaterial({ color: '#7d7f84' });
  const wood = toonMaterial({ color: '#8a6a4a' });
  const paper = toonMaterial({ color: INK.label });

  // The spindle: a low collar and a post the tape's hub drops over.
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(span * 0.34, span * 0.34, 0.012, 24), wood);
  collar.name = 'repair-collar';
  collar.position.set(originX, y + 0.006, originZ);
  group.add(collar);
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.075, 12), metal);
  spindle.name = 'repair-spindle';
  spindle.position.set(originX, y + 0.043, originZ);
  group.add(spindle);

  // The crank: an arm from the spindle's top out to a knob, so turning it is
  // something he can see and grab rather than an invisible slider.
  const crank = new THREE.Group();
  crank.name = 'repair-crank';
  crank.position.set(originX, y + 0.082, originZ);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(span * 0.52, 0.008, 0.012), metal);
  arm.name = 'repair-crank-arm';
  arm.position.set(span * 0.26, 0, 0);
  crank.add(arm);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.03, 12), wood);
  knob.name = 'repair-crank-knob';
  knob.position.set(span * 0.52, 0.015, 0);
  crank.add(knob);
  group.add(crank);

  // The sticker strip: a short pad of labels at the back of the top, which is
  // where a sticker comes from.
  const stickers = new THREE.Mesh(new THREE.BoxGeometry(span * 0.7, 0.004, span * 0.22), paper);
  stickers.name = 'repair-stickers';
  stickers.position.set(originX, y + 0.002, top.min.z + depth * 0.24);
  group.add(stickers);

  // The markers: one per gameplay colour, standing in a rack along the back
  // edge, so the set is visibly a set and the right one is found by looking.
  const markers: THREE.Object3D[] = [];
  const rackZ = top.min.z + depth * 0.12;
  const step = (span * 1.6) / GAME_COLORS.length;
  GAME_COLORS.forEach((_shell, colorId) => {
    const marker = new THREE.Group();
    marker.name = `repair-marker-${colorId}`;
    marker.position.set(originX - span * 0.8 + step * colorId, y, rackZ);
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.07, 10),
      toonMaterial({ color: shellForColorId(colorId) }),
    );
    barrel.name = `repair-marker-${colorId}-barrel`;
    barrel.position.set(0, 0.035, 0);
    marker.add(barrel);
    const nib = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.016, 10), toonMaterial({ color: INK.line }));
    nib.name = `repair-marker-${colorId}-nib`;
    nib.position.set(0, 0.008, 0);
    nib.rotation.x = Math.PI;
    marker.add(nib);
    group.add(marker);
    markers.push(marker);
  });

  return { group, spindle, crank, stickers, markers };
}

/**
 * Point the crank where the session has wound it. The view draws this and
 * decides nothing: how far the gesture has got is `game/bench.ts`'s answer.
 */
export function applyBenchView(station: RepairStation, view: { crankAngle: number }): void {
  station.crank.rotation.y = view.crankAngle;
}
