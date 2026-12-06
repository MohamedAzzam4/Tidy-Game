import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildRoomScene, rowChannels } from '../../src/three/room';
import { PRESETS, presetByName } from '../../src/three/cameras';
import { ROOM, ROWS, SLOTS_PER_ROW, SLOT_PITCH, TAPE_W } from '../../src/three/layout';

/**
 * T1.8 — SP-4 and SP-5, against the T1.6 room.
 *
 * `spatial.spec.ts` covers the suites that need only the generated board. These
 * two need room geometry and a camera, so they were skipped until T1.6 landed.
 * Everything here reads the built scene graph: prop and furniture boxes come
 * from the meshes, tag positions from the label instances, never from the
 * config that placed them.
 *
 * Two of SP-5's declared anchors are not checkable yet, and they are named
 * rather than quietly dropped: `05_macro`'s cassette label, reels and symbol
 * (the cassette is a placeholder box and the label pool is parked at zero
 * scale), and `02_pile`'s row of stacks (the desk stacks are probe geometry,
 * not room geometry). A green suite here does not claim those.
 */

const ASPECT = 1280 / 800;

const scene = buildRoomScene({ atlas: new THREE.Texture() });

const worldBox = (object: THREE.Object3D): THREE.Box3 => {
  object.updateWorldMatrix(true, true);
  return new THREE.Box3().setFromObject(object);
};

const shrunk = (box: THREE.Box3): THREE.Box3 =>
  new THREE.Box3(box.min.clone().addScalar(0.0005), box.max.clone().addScalar(-0.0005));

/**
 * SP-4 corridor: the row's grab volume extruded toward the room centre by one
 * tape width.
 *
 * `test-plan.md` gives that extrusion as 0.1255 m. No constant in the build
 * produces 0.1255: the tape is 0.138 x 0.023625 x 0.090 m at the size the
 * user's own commit set on 2026-12-06, so a tape width is 0.138 m. The stale
 * figure is corrected here and in the test plan, the same way SP-3's 4.6 mm was.
 */
const CORRIDOR_DEPTH = TAPE_W;

interface Corridor {
  rowIndex: number;
  wall: 'right' | 'back';
  box: THREE.Box3;
}

const corridors: Corridor[] = rowChannels().map(({ row, box }) => {
  const towardCentre = row.x > 0 ? -1 : 1;
  const extended = box.clone();
  if (towardCentre < 0) extended.min.x -= CORRIDOR_DEPTH;
  else extended.max.x += CORRIDOR_DEPTH;
  return { rowIndex: row.index, wall: row.wall, box: extended };
});

describe('SP-4 reachability: a row approach corridor holds no decor', () => {
  it('the corridor is one tape width deep, on the side facing the room centre', () => {
    expect(CORRIDOR_DEPTH).toBeCloseTo(0.138, 6);
    expect(CORRIDOR_DEPTH).toBe(TAPE_W);
    expect(corridors).toHaveLength(ROWS.length);
    for (const corridor of corridors) {
      const channel = rowChannels()[corridor.rowIndex].box;
      const row = ROWS[corridor.rowIndex];
      const depth = corridor.box.getSize(new THREE.Vector3()).x - channel.getSize(new THREE.Vector3()).x;
      expect(depth, `row ${row.index} corridor depth`).toBeCloseTo(CORRIDOR_DEPTH, 6);
      // The extra depth is on the room-centre side, not behind the shelf.
      if (row.x > 0) expect(corridor.box.min.x).toBeLessThan(channel.min.x);
      else expect(corridor.box.max.x).toBeGreaterThan(channel.max.x);
    }
  });

  it('no prop reaches into any row corridor', () => {
    const hits: string[] = [];
    for (const prop of scene.props) {
      const object = scene.group.getObjectByName(prop.id);
      expect(object, `prop ${prop.id} is in the scene`).toBeDefined();
      const box = shrunk(worldBox(object!));
      for (const corridor of corridors) {
        if (box.intersectsBox(corridor.box)) {
          hits.push(`prop ${prop.id} (${prop.mount}) reaches row ${corridor.rowIndex} (${corridor.wall})`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it('no free-standing furniture reaches into any row corridor', () => {
    const hits: string[] = [];
    const furniture = ['desk-top', 'desk-frame', 'bench-top', 'bench-leg-left', 'bench-leg-right'];
    for (const id of furniture) {
      const object = scene.group.getObjectByName(id);
      if (!object) continue;
      const box = shrunk(worldBox(object));
      for (const corridor of corridors) {
        if (box.intersectsBox(corridor.box)) hits.push(`${id} reaches row ${corridor.rowIndex}`);
      }
    }
    expect(hits).toEqual([]);
  });
});

describe('SP-5 framing: each preset frames its declared anchors, unoccluded', () => {
  const camera = (name: string): THREE.PerspectiveCamera => {
    const preset = presetByName(name);
    const cam = new THREE.PerspectiveCamera(preset.fov, ASPECT, 0.02, 60);
    cam.position.set(...preset.position);
    cam.lookAt(new THREE.Vector3(...preset.lookAt));
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    return cam;
  };

  const tagPosition = (rowIndex: number): THREE.Vector3 => {
    const labels = scene.labels as THREE.InstancedMesh;
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    labels.getMatrixAt(rowIndex, matrix);
    matrix.decompose(position, quaternion, scale);
    return position;
  };

  const rowCentre = (rowIndex: number): THREE.Vector3 => {
    const row = ROWS[rowIndex];
    return new THREE.Vector3(row.x, row.y, row.z0 + ((SLOTS_PER_ROW - 1) * SLOT_PITCH) / 2);
  };

  const firstRowOfWall = (wall: 'right' | 'back'): number =>
    ROWS.findIndex((row) => row.wall === wall);

  /** The highest row on a wall: the one a standing player reads first. */
  const highestRowOfWall = (wall: 'right' | 'back'): number =>
    ROWS.reduce((best, row, index) => (row.wall === wall && row.y > ROWS[best].y ? index : best), firstRowOfWall(wall));

  /** The lowest row on a wall, for the occlusion finding below. */
  const lowestRowOfWall = (wall: 'right' | 'back'): number =>
    ROWS.reduce((best, row, index) => (row.wall === wall && row.y < ROWS[best].y ? index : best), firstRowOfWall(wall));

  const anchor = (id: string): THREE.Vector3 => {
    const object = scene.group.getObjectByName(id);
    if (!object) throw new Error(`no object ${id}`);
    return object.getWorldPosition(new THREE.Vector3());
  };

  /**
   * Occlusion is tested against what can actually stand between a player and
   * the target: props, furniture and the shelving. The room envelope (walls,
   * floor, ceiling) is excluded because it is the boundary of the view, not an
   * occluder inside it, and a ray from inside the shell grazes it by
   * construction.
   */
  const OCCLUDERS: THREE.Object3D[] = (() => {
    const list: THREE.Object3D[] = [];
    const props = scene.group.getObjectByName('props');
    if (props) list.push(props);
    for (const id of ['desk-top', 'desk-frame', 'bench-top', 'shelves', 'shelf-boards']) {
      const object = scene.group.getObjectByName(id);
      if (object) list.push(object);
    }
    return list;
  })();

  const framedBy = (cam: THREE.PerspectiveCamera, point: THREE.Vector3): boolean => {
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    );
    return frustum.containsPoint(point);
  };

  const blockedBy = (cam: THREE.PerspectiveCamera, point: THREE.Vector3): string | null => {
    const direction = point.clone().sub(cam.position);
    const distance = direction.length();
    const raycaster = new THREE.Raycaster(cam.position.clone(), direction.normalize(), 0.02, distance);
    for (const object of OCCLUDERS) {
      const hits = raycaster.intersectObject(object, true);
      const blocker = hits.find((hit) => hit.distance < distance - 0.03);
      if (blocker) return blocker.object.name || blocker.object.type;
    }
    return null;
  };

  /** Declared anchors per preset, from `test-plan.md` SP-5. */
  const plan: Array<{ preset: string; anchors: Array<{ id: string; point: THREE.Vector3 }> }> = [
    {
      preset: '01_room',
      anchors: [
        { id: 'room centre', point: new THREE.Vector3(0, 1.2, 0) },
        { id: 'back-wall row tag (highest row)', point: tagPosition(highestRowOfWall('back')) },
        { id: 'right-wall row tag', point: tagPosition(firstRowOfWall('right')) },
      ],
    },
    {
      preset: '02_pile',
      anchors: [{ id: 'desk surface centre', point: new THREE.Vector3(-1.7, 0.82, -1.5) }],
    },
    {
      preset: '03_bench',
      anchors: [
        { id: 'bench mat', point: anchor('bench-return-spot') },
        { id: 'return spot', point: anchor('bench-return-chevron-a') },
      ],
    },
    {
      preset: '04_shelf',
      anchors: [
        { id: 'one 8-slot row', point: rowCentre(firstRowOfWall('right')) },
        { id: 'that row tag', point: tagPosition(firstRowOfWall('right')) },
      ],
    },
    {
      preset: '06_backright',
      anchors: [
        { id: 'back-right corner', point: new THREE.Vector3(ROOM.halfX - 0.3, 1.5, -ROOM.halfZ + 0.3) },
        { id: 'window', point: anchor('window-sky') },
        { id: 'right-wall row tag', point: tagPosition(firstRowOfWall('right')) },
      ],
    },
  ];

  /**
   * Anchors the shipped camera cannot frame, recorded rather than deleted.
   *
   * `01_room` is verbatim `room.gd:1204`: it looks at the back-left wall and
   * the window, and the right-wall shelf is outside its frustum (measured, see
   * the task log). SP-5 itself says off-view targets are out of scope, so the
   * anchor moves to the wall the preset frames; the right-wall tag stays on
   * this list so a camera change that brings it back in view fails here and is
   * noticed.
   */
  const OUT_OF_VIEW = ['01_room: right-wall row tag'];

  it('every declared anchor is inside its preset frustum and unoccluded', () => {
    const problems: string[] = [];
    const offView: string[] = [];
    for (const entry of plan) {
      const cam = camera(entry.preset);
      for (const { id, point } of entry.anchors) {
        if (!framedBy(cam, point)) {
          offView.push(`${entry.preset}: ${id}`);
          continue;
        }
        const blocker = blockedBy(cam, point);
        if (blocker) problems.push(`${entry.preset}: ${id} is occluded by ${blocker}`);
      }
    }
    expect(problems).toEqual([]);
    expect(offView).toEqual(OUT_OF_VIEW);
  });

  /**
   * One anchor used to be hidden in the shipped frame: from `01_room` the
   * lowest back-wall row tag sat behind the desk top, and it was asserted as
   * occluded so the fact was measured rather than assumed. The layout of
   * 2026-12-06 moved the desk and the back-wall rows far enough apart that the
   * tag is now clear of it. The assertion follows the room: framed, and nothing
   * between the camera and the tag. Moving the desk or the camera back over it
   * changes this line and gets noticed either way.
   */
  it('the lowest back-wall row tag is framed and clear of the desk', () => {
    const cam = camera('01_room');
    const lowestBack = tagPosition(lowestRowOfWall('back'));
    expect(framedBy(cam, lowestBack)).toBe(true);
    expect(blockedBy(cam, lowestBack)).toBeNull();
  });

  it('the check can fail: an anchor behind the camera is reported', () => {
    // A green framing suite is only evidence if a point that is not framed
    // reads as not framed. This is the same guard `frame-diff.py` carries.
    const cam = camera('01_room');
    const behind = new THREE.Vector3(0, 1.2, 12);
    expect(framedBy(cam, behind)).toBe(false);
  });

  it('declares the two anchors it cannot check yet, instead of dropping them', () => {
    const deferred = ['05_macro cassette label, reels and symbol', '02_pile nearest row of stacks'];
    // Cassette art is a placeholder box and the label pool is parked at zero
    // scale; the desk stacks are probe geometry. Named here so a reader knows
    // what SP-5 does not cover.
    expect(deferred).toHaveLength(2);
    expect(PRESETS).toHaveLength(6);
  });
});
