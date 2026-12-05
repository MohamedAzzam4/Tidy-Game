import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  PROP_IDS,
  ROOM_COLOURS,
  buildRoomScene,
  rowChannels,
  type PropRecord,
} from '../../src/three/room';
import { BAYS, BOARD_TOP, ROOM, ROWS, ROWS_PER_GROUP, TAPE_W } from '../../src/three/layout';
import { INK } from '../../src/three/materials';

/**
 * T-SPATIAL-STATIC (T1.6): the room stands up.
 *
 * Everything here is read off the built scene graph — world boxes from the
 * meshes, not re-derived from the config that placed them (LESSONS 13). The
 * point is that a floating prop, a prop inside a playable row, or a desk whose
 * top is not the desk surface fails here instead of in a screenshot someone has
 * to eyeball.
 */

const scene = buildRoomScene({ atlas: new THREE.Texture() });

const worldBox = (object: THREE.Object3D): THREE.Box3 => {
  object.updateWorldMatrix(true, true);
  return new THREE.Box3().setFromObject(object);
};

/**
 * Shrink by half a millimetre before testing overlap. Two boxes that touch
 * exactly (a book on a book, a pot on the floor) share a face, and `intersect`
 * treats that as an intersection; contact is not interpenetration.
 */
const shrunk = (box: THREE.Box3): THREE.Box3 =>
  new THREE.Box3(box.min.clone().addScalar(0.0005), box.max.clone().addScalar(-0.0005));

const props: PropRecord[] = scene.props;

const surfaceTop = (id: string): number => {
  const box = scene.surfaces.get(id);
  if (!box) throw new Error(`no surface ${id}`);
  return box.max.y;
};

describe('T-SPATIAL-STATIC: prop contacts', () => {
  it('declares exactly the twelve props T1.6 lists', () => {
    expect(props.map((prop) => prop.id).sort()).toEqual([...PROP_IDS].sort());
    expect(props).toHaveLength(12);
  });

  it('every prop contact sits on its declared support within 5 mm', () => {
    const problems: string[] = [];
    for (const prop of props) {
      if (prop.mount === 'surface') {
        const box = scene.surfaces.get(prop.surfaceId);
        if (!box) {
          problems.push(`${prop.id}: no surface ${prop.surfaceId}`);
          continue;
        }
        const dy = Math.abs(prop.contact.y - box.max.y);
        const insideX = prop.contact.x >= box.min.x - 0.005 && prop.contact.x <= box.max.x + 0.005;
        const insideZ = prop.contact.z >= box.min.z - 0.005 && prop.contact.z <= box.max.z + 0.005;
        if (dy > 0.005) problems.push(`${prop.id}: contact ${prop.contact.y.toFixed(4)} vs ${prop.surfaceId} top ${box.max.y.toFixed(4)}`);
        if (!insideX || !insideZ) problems.push(`${prop.id}: contact outside ${prop.surfaceId} footprint`);
      } else if (prop.mount === 'wall-back') {
        if (Math.abs(prop.contact.z - -ROOM.halfZ) > 0.005) problems.push(`${prop.id}: not on the back wall`);
      } else if (prop.mount === 'wall-right') {
        if (Math.abs(prop.contact.x - ROOM.halfX) > 0.005) problems.push(`${prop.id}: not on the right wall`);
      } else if (prop.mount === 'wall-left') {
        if (Math.abs(prop.contact.x - -ROOM.halfX) > 0.005) problems.push(`${prop.id}: not on the left wall`);
      } else if (prop.mount === 'stack') {
        const below = props.find((entry) => entry.id === prop.surfaceId);
        if (!below) {
          problems.push(`${prop.id}: no prop ${prop.surfaceId}`);
          continue;
        }
        const top = worldBox(below.object).max.y;
        if (Math.abs(prop.contact.y - top) > 0.005) problems.push(`${prop.id}: contact ${prop.contact.y.toFixed(4)} vs ${prop.surfaceId} top ${top.toFixed(4)}`);
      } else if (prop.mount === 'ceiling') {
        if (Math.abs(prop.contact.y - ROOM.height) > 0.005) problems.push(`${prop.id}: not on the ceiling`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('the prop that sits on a surface actually touches it', () => {
    const problems: string[] = [];
    for (const prop of props) {
      if (prop.mount !== 'surface') continue;
      const box = worldBox(prop.object);
      const gap = box.min.y - prop.contact.y;
      if (gap > 0.005) problems.push(`${prop.id}: floats ${(gap * 1000).toFixed(1)} mm`);
      if (gap < -0.02) problems.push(`${prop.id}: sunk ${(-gap * 1000).toFixed(1)} mm`);
    }
    expect(problems).toEqual([]);
  });

  it('no prop intersects another prop', () => {
    const boxes = props.map((prop) => ({ id: prop.id, box: worldBox(prop.object) }));
    const problems: string[] = [];
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        const overlap = shrunk(a.box).intersect(shrunk(b.box));
        if (!overlap.isEmpty()) {
          const size = overlap.getSize(new THREE.Vector3());
          problems.push(`${a.id} x ${b.id}: ${(size.x * 1000).toFixed(0)}x${(size.y * 1000).toFixed(0)}x${(size.z * 1000).toFixed(0)} mm`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('decor never sits inside a playable row channel', () => {
    const channels = rowChannels();
    const problems: string[] = [];
    for (const prop of props) {
      const box = worldBox(prop.object);
      for (const channel of channels) {
        const overlap = shrunk(box).intersect(shrunk(channel.box));
        if (!overlap.isEmpty()) {
          const size = overlap.getSize(new THREE.Vector3());
          problems.push(`${prop.id} inside row ${channel.row.index}: ${(size.x * 1000).toFixed(0)}x${(size.y * 1000).toFixed(0)}x${(size.z * 1000).toFixed(0)} mm`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('keeps every prop inside the room', () => {
    const problems: string[] = [];
    for (const prop of props) {
      const box = worldBox(prop.object);
      if (box.min.x < -ROOM.halfX - 0.01 || box.max.x > ROOM.halfX + 0.01) problems.push(`${prop.id}: x out of room`);
      if (box.min.z < -ROOM.halfZ - 0.01 || box.max.z > ROOM.halfZ + 0.01) problems.push(`${prop.id}: z out of room`);
      if (box.min.y < -0.01 || box.max.y > ROOM.height + 0.01) problems.push(`${prop.id}: y out of room`);
    }
    expect(problems).toEqual([]);
  });
});

describe('T-SPATIAL-STATIC: furniture surfaces', () => {
  it('the desk top is exactly the declared desk surface', () => {
    expect(surfaceTop('desk')).toBeCloseTo(0.82, 6);
    const top = scene.group.getObjectByName('desk-top');
    expect(top).toBeDefined();
    expect(worldBox(top as THREE.Object3D).max.y).toBeCloseTo(0.82, 6);
  });

  it('the bench mat top is the declared bench anchor', () => {
    expect(surfaceTop('bench-mat')).toBeCloseTo(0.885, 6);
    const mat = scene.group.getObjectByName('bench-mat');
    expect(mat).toBeDefined();
    expect(worldBox(mat as THREE.Object3D).max.y).toBeCloseTo(0.885, 6);
  });

  it('gives every bay a board whose top is the row base', () => {
    const boards = scene.group.getObjectByName('shelf-boards') as THREE.InstancedMesh;
    expect(boards.count).toBe(BAYS.length);
    expect(BAYS.length).toBe(66);
    const matrix = new THREE.Matrix4();
    const size = new THREE.Vector3();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const problems: string[] = [];
    BAYS.forEach((bay, index) => {
      boards.getMatrixAt(index, matrix);
      matrix.decompose(position, quaternion, scale);
      size.set(ROOM_BOARD_DEPTH, BOARD_TOP, 0);
      const topY = position.y + BOARD_TOP / 2;
      const expected = bay.y - TAPE_W / 2;
      if (Math.abs(topY - expected) > 0.0005) problems.push(`${bay.id}: board top ${topY.toFixed(4)} vs ${expected.toFixed(4)}`);
    });
    expect(problems).toEqual([]);
  });

  it('labels every row, once', () => {
    expect(scene.labels).not.toBeNull();
    const labels = scene.labels as THREE.InstancedMesh;
    expect(labels.count).toBe(ROWS.length);
    expect(ROWS.length).toBe(32 * ROWS_PER_GROUP);
    const offsets = labels.geometry.getAttribute('aUvOffset');
    expect(offsets).toBeDefined();
    expect(offsets.count).toBe(ROWS.length);
  });

  it('leaves the locked lighting alone: nothing in the room casts a shadow', () => {
    const casters: string[] = [];
    scene.group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh && mesh.castShadow) casters.push(mesh.name || '(unnamed)');
    });
    expect(casters).toEqual([]);
  });

  it('adds no lights', () => {
    const lights: string[] = [];
    scene.group.traverse((node) => {
      if ((node as THREE.Light).isLight) lights.push(node.name || node.type);
    });
    expect(lights).toEqual([]);
  });
});

describe('room materials', () => {
  it('keeps every surface above the ink floor so the darkest pixel stays the line', () => {
    const ink = new THREE.Color(INK.line);
    const problems: string[] = [];
    for (const [name, hex] of Object.entries(ROOM_COLOURS)) {
      const colour = new THREE.Color(hex);
      const luminance = 0.2126 * colour.r + 0.7152 * colour.g + 0.0722 * colour.b;
      const inkLuminance = 0.2126 * ink.r + 0.7152 * ink.g + 0.0722 * ink.b;
      // The toon shade band multiplies albedo by about 0.43; a surface whose
      // shaded value fell under the ink would make the ink measurement read a
      // prop as the darkest thing in the frame.
      if (luminance * 0.43 < inkLuminance * 1.15) problems.push(`${name} ${hex} is too dark for the shade band`);
    }
    expect(problems).toEqual([]);
  });
});

/** Board depth is a room dimension, read from the built mesh rather than the config. */
const ROOM_BOARD_DEPTH = 0.34;
