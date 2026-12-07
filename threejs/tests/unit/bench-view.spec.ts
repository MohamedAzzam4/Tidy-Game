import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildRepairStation } from '../../src/three/bench-view';
import { GAME_COLORS, shellForColorId } from '../../src/three/materials';

/**
 * T10.2 — the bench station, asserted on the scene graph it builds.
 *
 * What can be proven here is structural: the station stands on the bench top,
 * stays inside it, does not rise into the close-up camera, the crank is a thing
 * he can turn (its knob is off the axis), and the marker rack holds exactly one
 * marker per tape colour, in the tape's own colours. What it looks like is his
 * to judge.
 */

/** A bench top the size of the real one, so the fractions mean something. */
const top = (shift = { x: 0, z: 0 }): THREE.Box3 =>
  new THREE.Box3(
    new THREE.Vector3(-0.6 + shift.x, 0.87, -0.35 + shift.z),
    new THREE.Vector3(0.6 + shift.x, 0.9, 0.35 + shift.z),
  );

const box = (object: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(object);

describe('the station on the bench top', () => {
  it('is built, and named so the shell can find its parts', () => {
    const station = buildRepairStation(top());
    expect(station.group.name).toBe('repair-station');
    for (const name of ['repair-collar', 'repair-spindle', 'repair-crank', 'repair-stickers']) {
      expect(station.group.getObjectByName(name), name).toBeTruthy();
    }
    expect(station.spindle.name).toBe('repair-spindle');
    expect(station.crank.name).toBe('repair-crank');
  });

  it('stands on the top and never sinks into it', () => {
    const surface = top();
    const station = buildRepairStation(surface);
    const bounds = box(station.group);
    expect(bounds.min.y).toBeGreaterThanOrEqual(surface.max.y - 0.001);
  });

  it('stays below the close-up camera and inside the top', () => {
    const surface = top();
    const station = buildRepairStation(surface);
    const bounds = box(station.group);
    // A hand's width above the top, well under the eye at 1.62 m.
    expect(bounds.max.y - surface.max.y).toBeLessThan(0.12);
    expect(bounds.min.x).toBeGreaterThan(surface.min.x);
    expect(bounds.max.x).toBeLessThan(surface.max.x);
    expect(bounds.min.z).toBeGreaterThan(surface.min.z);
    expect(bounds.max.z).toBeLessThan(surface.max.z);
  });

  it('moves with the bench, so the two cannot drift apart', () => {
    const here = buildRepairStation(top());
    const there = buildRepairStation(top({ x: 2, z: -1 }));
    const a = here.spindle.position;
    const b = there.spindle.position;
    expect(b.x - a.x).toBeCloseTo(2);
    expect(b.z - a.z).toBeCloseTo(-1);
  });

  it('has a crank whose knob is off the winding axis, so a turn is visible', () => {
    const station = buildRepairStation(top());
    const knob = station.crank.getObjectByName('repair-crank-knob')!;
    expect(Math.hypot(knob.position.x, knob.position.z)).toBeGreaterThan(0.02);
  });

  it('puts the spindle above the top and the crank above the spindle', () => {
    const surface = top();
    const station = buildRepairStation(surface);
    expect(station.spindle.position.y).toBeGreaterThan(surface.max.y);
    expect(station.crank.position.y).toBeGreaterThan(station.spindle.position.y);
  });
});

describe('the marker rack', () => {
  it('holds one marker per tape colour, named by colour id', () => {
    const station = buildRepairStation(top());
    expect(station.markers).toHaveLength(GAME_COLORS.length);
    GAME_COLORS.forEach((_shell, colorId) => {
      expect(station.group.getObjectByName(`repair-marker-${colorId}`), String(colorId)).toBeTruthy();
    });
  });

  it('paints each barrel the colour the tape with that id is made of', () => {
    const station = buildRepairStation(top());
    GAME_COLORS.forEach((_shell, colorId) => {
      const barrel = station.group.getObjectByName(`repair-marker-${colorId}-barrel`) as THREE.Mesh;
      const material = barrel.material as THREE.MeshBasicMaterial;
      const expected = shellForColorId(colorId);
      expect(material.color.getHex(), String(colorId)).toBe(expected.getHex());
    });
  });

  it('stands the markers up in a row, none of them overlapping', () => {
    const station = buildRepairStation(top());
    const xs = station.markers.map((marker) => marker.position.x);
    for (let i = 1; i < xs.length; i += 1) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
  });
});
