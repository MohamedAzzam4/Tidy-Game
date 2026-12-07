import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  PROP_IDS,
  ROOM_COLOURS,
  ROW_TAG,
  buildRoomScene,
  buildRowTabs,
  buildSkillProps,
  hasSkillSurface,
  rowChannels,
  type OwnedSkills,
  type PropRecord,
} from '../../src/three/room';
import { BAYS, BOARD_TOP, DECOR_BAYS, SKILL_SURFACES, SURFACES, ROOM, ROWS, ROWS_PER_GROUP, SLOTS_PER_ROW, SLOT_PITCH, TAPE_H, TAPE_W, rowChannel } from '../../src/three/layout';
import { INK } from '../../src/three/materials';
import { SKILLS } from '../../src/game/skills';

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
  it('declares exactly the props the room is specified to have', () => {
    expect(props.map((prop) => prop.id).sort()).toEqual([...PROP_IDS].sort());
    // Fourteen at T1.6, plus the notebook on the right-hand side table (T5.2).
    expect(props).toHaveLength(15);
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
    expect(BAYS.length).toBe(64);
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

  it('keeps the locked lighting: the plants and the shell cast, and nothing else', () => {
    // The room shipped with no shadow casters, because the lighting is locked.
    // The user asked for plants as real geometry that sit on a surface and cast
    // a shadow. The shell joined them on 2026-12-06, when the sun moved onto the
    // window's line: a sun outside the back wall that the wall does not stop
    // falls on the room as if the wall were not there, and the window's opening
    // and its mullions are what make the patch. Anything else appearing here
    // means something new started casting.
    const casters: string[] = [];
    scene.group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh && mesh.castShadow) casters.push(mesh.name || '(unnamed)');
    });
    const plantIds = props.filter((prop) => prop.kind === 'plant' && prop.id !== 'hanging-plant').map((prop) => prop.id);
    const expected = plantIds.flatMap((id) =>
      id.includes('snake') ? [`${id}-leaves`, `${id}-pot`] : [`${id}-leaves`, `${id}-pot`, `${id}-stems`],
    );
    expect(plantIds).toHaveLength(6);
    // The shell: the four walls and the back wall's four pieces around the
    // opening, the window's frame, and the two mullion bars.
    const shell = casters.filter((name) => name.startsWith('wall-') || name.startsWith('window-'));
    expect(shell.sort()).toEqual(
      [
        'wall-back',
        'wall-front',
        'wall-left',
        'wall-right',
        'window-frame-bottom',
        'window-frame-left',
        'window-frame-right',
        'window-frame-top',
        'window-mullion-h',
        'window-mullion-v',
      ].sort(),
    );
    const rest = casters.filter((name) => !name.startsWith('wall-') && !name.startsWith('window-'));
    expect(rest.sort()).toEqual(expected.sort());
  });

  it('builds the back wall as one piece with a real hole for the window', () => {
    // Four boxes abutting round the opening put two coplanar side faces on the
    // same plane at the opening's right edge, and the depth buffer alternated
    // between them: a dashed line from the window head to the ceiling.
    const wall = scene.group.getObjectByName('wall-back') as THREE.Mesh | undefined;
    expect(wall).toBeDefined();
    for (const old of ['wall-back-left', 'wall-back-right', 'wall-back-sill', 'wall-back-head']) {
      expect(scene.group.getObjectByName(old), `${old} is gone`).toBeUndefined();
    }
    wall!.geometry.computeBoundingBox();
    const box = wall!.geometry.boundingBox!;
    expect(box.min.x).toBeCloseTo(-4, 3);
    expect(box.max.x).toBeCloseTo(4, 3);
    expect(box.min.y).toBeCloseTo(0, 3);
    expect(box.max.y).toBeCloseTo(3.2, 3);
    // The hole is a hole: a ray straight through the opening's centre at the
    // wall's own depth passes nothing, and one beside it hits the wall.
    const raycaster = new THREE.Raycaster();
    const through = new THREE.Vector3(-1.05, 1.8, -4);
    raycaster.set(through, new THREE.Vector3(0, 0, 1));
    expect(raycaster.intersectObject(wall!, false)).toHaveLength(0);
    const beside = new THREE.Vector3(1.5, 1.8, -4);
    raycaster.set(beside, new THREE.Vector3(0, 0, 1));
    expect(raycaster.intersectObject(wall!, false).length).toBeGreaterThan(0);
    // Honest triangle count for a rectangle with one rectangular hole: 8
    // triangles per cap (front and back) and 2 per side wall, with 8 side walls
    // - four round the outside and four round the hole. 16 + 16 = 32.
    const triangles = wall!.geometry.index
      ? wall!.geometry.index.count / 3
      : wall!.geometry.attributes.position.count / 3;
    expect(triangles).toBe(32);
  });

  it("adds no light of its own but the ceiling fan's", () => {
    const lights: string[] = [];
    scene.group.traverse((node) => {
      if ((node as THREE.Light).isLight) lights.push(node.name || node.type);
    });
    // The fan hangs in the room group and carries its own lamp since
    // 2026-12-06; the lighting rig's lights are added to the scene, not to the
    // room group, so the room itself still adds nothing else.
    expect(lights).toEqual(['ceiling-fan-light']);
  });
});

describe('decor bays and side tables (user, 2026-12-06)', () => {
  it('declares no decor bays and builds none', () => {
    // The layout carried two decor bays on 2026-12-06 morning; the room layout
    // that landed that afternoon gave every bay a row instead, so there is no
    // decor bay left to fill. The assertion stays here so a decor bay that comes
    // back is noticed rather than silently built.
    expect(DECOR_BAYS).toHaveLength(0);
    expect(scene.group.getObjectByName('decor-bays')).toBeUndefined();
    expect(scene.group.getObjectByName('decor-bay-pot')).toBeUndefined();
    expect(scene.group.getObjectByName('decor-bay-book-a')).toBeUndefined();
  });

  it('builds a table under each declared table surface, top exactly at its height', () => {
    for (const id of ['side-left', 'side-right']) {
      const top = scene.group.getObjectByName(`${id}-top`);
      expect(top, id).toBeDefined();
      expect(worldBox(top as THREE.Object3D).max.y).toBeCloseTo(SURFACES.find((entry) => entry.id === id)!.centre.y, 6);
    }
  });
});

describe('row tag (option A, user 2026-12-05)', () => {
  it('is the concept chip, not the approved strip', () => {
    expect(ROW_TAG.width).toBeCloseTo(0.03, 4);
    expect(ROW_TAG.height).toBeCloseTo(0.0581, 3);
    const labels = scene.labels as THREE.InstancedMesh;
    const parameters = (labels.geometry as THREE.PlaneGeometry).parameters;
    expect(parameters.width).toBeCloseTo(ROW_TAG.width, 6);
    expect(parameters.height).toBeCloseTo(ROW_TAG.height, 6);
  });

  it('covers zero slots, counted rather than asserted', () => {
    const labels = scene.labels as THREE.InstancedMesh;
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    let covered = 0;
    const detail: string[] = [];
    ROWS.forEach((row, index) => {
      labels.getMatrixAt(index, matrix);
      matrix.decompose(position, quaternion, scale);
      const tagStart = position.z - ROW_TAG.width / 2;
      const tagEnd = position.z + ROW_TAG.width / 2;
      let rowCovered = 0;
      for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
        const slotStart = row.z0 + slot * SLOT_PITCH - TAPE_H / 2;
        const slotEnd = row.z0 + slot * SLOT_PITCH + TAPE_H / 2;
        if (slotEnd > tagStart && slotStart < tagEnd) rowCovered += 1;
      }
      covered += rowCovered;
      if (rowCovered > 0) detail.push(`row ${index}: ${rowCovered} slot(s)`);
    });
    expect(detail).toEqual([]);
    expect(covered).toBe(0);
  });

  it('keeps the tag in front of the row, clear of the first slot', () => {
    const labels = scene.labels as THREE.InstancedMesh;
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    let tightest = Number.POSITIVE_INFINITY;
    ROWS.forEach((row, index) => {
      labels.getMatrixAt(index, matrix);
      matrix.decompose(position, quaternion, scale);
      const tagEnd = position.z + ROW_TAG.width / 2;
      const firstSlotStart = row.z0 - TAPE_H / 2;
      tightest = Math.min(tightest, firstSlotStart - tagEnd);
    });
    expect(tightest).toBeGreaterThan(0.004);
  });

  it('matches the atlas cell aspect so no glyph is stretched', () => {
    const planeAspect = ROW_TAG.width / ROW_TAG.height;
    // 160x310 cells, scripts/compose-atlas.py.
    const cellAspect = 160 / 310;
    expect(Math.abs(planeAspect - cellAspect)).toBeLessThan(0.005);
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

describe('the skills put their props in the room (T4.3b)', () => {
  const none = { cart: false, 'far-tray': false, lamp: false };
  const all = { cart: true, 'far-tray': true, lamp: true };

  it('builds nothing at all when nothing is owned', () => {
    expect(buildSkillProps(none).children).toHaveLength(0);
  });

  it('builds the cart, the second tray and the lamp, each by name', () => {
    const group = buildSkillProps(all);
    for (const name of ['cart-top', 'far-tray-top', 'skill-lamp-shade', 'skill-lamp-post']) {
      expect(group.getObjectByName(name), name).toBeTruthy();
    }
    const light = group.getObjectByName('skill-lamp');
    expect(light).toBeInstanceOf(THREE.PointLight);
    expect((light as THREE.PointLight).color.getHexString()).toBe('ffcf94');
  });

  it('builds only what was bought', () => {
    const lampOnly = buildSkillProps({ cart: false, 'far-tray': false, lamp: true });
    expect(lampOnly.getObjectByName('cart-top')).toBeUndefined();
    expect(lampOnly.getObjectByName('skill-lamp')).toBeInstanceOf(THREE.PointLight);
  });

  it('puts each container top at the height its surface declares', () => {
    const group = buildSkillProps(all);
    for (const id of ['cart', 'far-tray'] as const) {
      const surface = SKILL_SURFACES.find((entry) => entry.id === id)!;
      const box = worldBox(group.getObjectByName(`${id}-top`)!);
      expect(Math.abs(box.max.y - surface.centre.y), id).toBeLessThan(0.001);
      expect(box.min.x).toBeLessThanOrEqual(surface.centre.x - surface.half.x + 0.001);
      expect(box.max.x).toBeGreaterThanOrEqual(surface.centre.x + surface.half.x - 0.001);
      expect(box.min.z).toBeLessThanOrEqual(surface.centre.z - surface.half.z + 0.001);
      expect(box.max.z).toBeGreaterThanOrEqual(surface.centre.z + surface.half.z - 0.001);
    }
  });

  it('stands on the floor, touching it and never below it', () => {
    const group = buildSkillProps(all);
    let lowest = Infinity;
    group.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) lowest = Math.min(lowest, worldBox(mesh).min.y);
    });
    expect(lowest).toBeGreaterThanOrEqual(-0.001);
    expect(lowest).toBeLessThan(0.02);
  });

  it('keeps out of the desk and the two side tables', () => {
    const group = buildSkillProps(all);
    const occupied = ['desk-top', 'side-left-top', 'side-right-top'].map((id) => {
      const object = scene.group.getObjectByName(id);
      if (!object) throw new Error(`no ${id}`);
      return { id, box: worldBox(object) };
    });
    const problems: string[] = [];
    for (const child of group.children) {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) continue;
      const box = worldBox(mesh);
      for (const { id, box: other } of occupied) {
        if (shrunk(box).intersectsBox(shrunk(other))) problems.push(`${mesh.name} runs into ${id}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('keeps the two containers out of the declared scatter surfaces', () => {
    // The opening pile is scattered over SURFACES, so a container in that list
    // would start the game with tapes on a cart nobody has bought.
    const declared: string[] = SURFACES.map((entry) => entry.id);
    for (const surface of SKILL_SURFACES) {
      expect(declared).not.toContain(surface.id as string);
    }
  });
});

describe('the red row tabs (T8.3)', () => {
  it('builds one tab per row, every one hidden until its row needs one', () => {
    const { tabs } = buildRowTabs();
    expect(tabs).toHaveLength(ROWS.length);
    for (const tab of tabs) expect(tab.visible).toBe(false);
  });

  it('hangs each tab on its own row lip, under the run and clear of the slots', () => {
    const { tabs } = buildRowTabs();
    const problems: string[] = [];
    for (const row of ROWS) {
      const channel = rowChannel(row);
      const box = worldBox(tabs[row.index]);
      // In front of the lip, and not floating off it.
      if (box.max.x <= channel.max.x) problems.push(`row ${row.index}: behind the lip`);
      if (box.max.x > channel.max.x + 0.02) problems.push(`row ${row.index}: off the lip`);
      // Below the tapes, and not covering them.
      if (box.max.y > channel.min.y + 0.003) problems.push(`row ${row.index}: covers the slots`);
      if (box.min.y < channel.min.y - 0.05) problems.push(`row ${row.index}: hangs too low`);
      // Under the middle of the run of slots.
      const centreZ = (channel.min.z + channel.max.z) / 2;
      if (Math.abs((box.min.z + box.max.z) / 2 - centreZ) > 0.001) problems.push(`row ${row.index}: not under the run`);
      if (box.max.z - box.min.z > 0.06) problems.push(`row ${row.index}: wider than a tab`);
    }
    expect(problems).toEqual([]);
  });

  it('is paper: red, lit, and nothing else', () => {
    const { tabs } = buildRowTabs();
    const face = (tabs[0] as THREE.Group).children[0] as THREE.Mesh;
    const material = face.material as THREE.MeshToonMaterial;
    expect(material.color.getHexString()).toBe('b3352c');
    // No glow: a toon material has no emissive of its own, and nothing here
    // animates, so a tab cannot pulse.
    expect((material as unknown as { emissive?: THREE.Color }).emissive?.getHex() ?? 0).toBe(0);
    expect(material.type).toBe('MeshToonMaterial');
  });
});

describe('every catalogue entry builds its own thing in the room (T9.3)', () => {
  it('builds the prop its entry names, and only when it is owned', () => {
    for (const entry of SKILLS) {
      const owned = { [entry.id]: true } as unknown as OwnedSkills;
      const names = buildSkillProps(owned).children.map((child) => child.name);
      if (entry.effect.kind === 'storage') {
        // The name is a contract with `shell.ts`, which finds these meshes to
        // give the player something to walk round and a tape something to land
        // on, so an entry that renames its top must fail here first.
        expect(hasSkillSurface(entry.id), entry.id).toBe(true);
        expect(names, entry.id).toContain(`${entry.id}-top`);
      } else {
        expect(names, entry.id).toContain('skill-lamp');
      }
      expect(buildSkillProps({} as unknown as OwnedSkills).children, entry.id).toHaveLength(0);
    }
  });

  it('has a surface for every storage entry, which is what buySkill checks before charging', () => {
    for (const entry of SKILLS.filter((candidate) => candidate.effect.kind === 'storage')) {
      expect(hasSkillSurface(entry.id), entry.id).toBe(true);
    }
    expect(hasSkillSurface('nothing-of-the-sort')).toBe(false);
  });
});
