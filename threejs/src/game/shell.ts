import * as THREE from 'three';
import { CABINET_BLOCKS, createModel, type MilestoneKind, type Model } from './model';
import { generateBoard } from './worldgen';
import { buildRoomScene, loadClockArt, loadPosterArt } from '../three/room';
import { createLightingRig, applyToneMapping } from '../three/lighting';
import { InkPass } from '../three/ink';
import { CassettePools, poseFor } from '../three/cassettes';
import { buildAtlas, shellColor } from '../three/materials';
import { installInteraction, type DragState, type DropResult } from '../three/interaction';
import { installInput, type InputState } from '../three/input';
import { installHud } from '../three/hud';
import { applyPreset } from '../three/cameras';
import { installDebug } from '../three/debug';
import { ROWS, SLOTS_PER_ROW, slotWorld } from '../three/layout';
import { CABINET_RIPPLE, COMBO_RIPPLE, ROW_RIPPLE, rippleDuration, rippleOffset, type RippleSpec } from './ripple';
import { createSfx } from '../audio/sfx';

/**
 * T2.7 — the game shell: the join. The game page boots the room, the pools and
 * the model, and a drop calls `model.file`. That is the whole job.
 *
 * Before this file the model (T2.1) and the drag (T2.3) were both green and had
 * never been run against each other: `progress()` was a number nothing fed, and
 * a seated tape was a matrix nothing counted. Here the model is the truth and
 * the pool is its view: every filing, unfiling and refusal goes through
 * `createModel`, and the instance matrices follow the model's board.
 *
 * This page, not the probe, is the source of truth for what a player sees. The
 * probe stays as a measurement harness.
 */

export interface ShellOptions {
  seed?: number;
  container: HTMLElement;
}

export interface Shell {
  model: Model;
  ready: boolean;
  setCamera(name: string): void;
  /** One instance matrix straight off the mesh. */
  tapeMatrix(id: number): number[];
  /** Where the model says a tape is, for a cross-check against the mesh. */
  tapeWorld(id: number): [number, number, number] | null;
  drag(): DragState;
  beginDrag(x: number, y: number): boolean;
  updateDrag(x: number, y: number): void;
  endDrag(): DropResult | null;
  cancelDrag(): void;
  hoverAt(x: number, y: number): number | null;
  project(x: number, y: number, z: number): [number, number];
  rows(): Array<{ index: number; wall: string; x: number; y: number; z0: number }>;
  slotPoint(row: number, slot: number): [number, number, number] | null;
  freeSlots(row: number): number[];
  /** The tray, as the HUD sees it: tape ids in tray order, null for an empty slot. */
  tray(): { slots: Array<number | null> };
  /** The dblclick handler's own function: send a tape to the tray. */
  trayLoad(id: number): 'loaded' | 'full' | 'already' | 'refused';
  /** Start a drag on a tape sitting in the tray. */
  trayDragOut(slot: number, x: number, y: number): boolean;
  /** The row ripple's state, for a test that must see it start and stop. */
  ripple(): { active: boolean; row: number | null; kind: MilestoneKind | null };
  /**
   * The input layer's state. Exposed because a keyboard path (Escape during a
   * drag) is otherwise invisible to a page test: without it a test can see that
   * the tape did not come back but not whether the input layer was still in
   * drag mode, which is the half that broke.
   */
  /** Redraw every instance from the model, for a state a test set up. */
  resync: () => void;
  input(): InputState;
  dispose(): void;
}

export function bootGame(options: ShellOptions): Shell {
  const seed = options.seed ?? 1;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight);
  applyToneMapping(renderer);
  options.container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = null;
  const tapeScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.02, 60);
  createLightingRig(scene);

  const room = buildRoomScene({ atlas: buildAtlas() });
  scene.add(room.group);

  // The window backdrop: the same approved sunset photo the probe uses,
  // swapped in over the drawn fallback. The game page used to keep the drawn
  // one, which reads near-white through the glass, so the warm light the whole
  // room is graded around was missing on the page the player sees.
  const skyMesh = room.group.getObjectByName('window-sky') as THREE.Mesh | undefined;
  const sky = new Promise<void>((resolve) => {
    new THREE.TextureLoader().load(
      '/room/window_sunset.jpg',
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        const material = skyMesh?.material as THREE.MeshBasicMaterial | undefined;
        if (material) {
          material.map = texture;
          material.needsUpdate = true;
        }
        resolve();
      },
      undefined,
      () => resolve(),
    );
  });

  const poster = loadPosterArt(room.group);
  const clock = loadClockArt(room.group);

  // Sticker B: the label card the user picked, on every tape's face. Loaded here
  // rather than in the pool so the pool stays buildable in node.
  const labelArt = new Promise<void>((resolve) => {
    new THREE.TextureLoader().load(
      '/label_amber_band.png',
      (texture) => {
        pools.setLabelArt(texture);
        resolve();
      },
      undefined,
      () => resolve(),
    );
  });

  // The board: the model's truth, generated once from the seed.
  const board = generateBoard(seed);
  const model = createModel(board);

  const pools = new CassettePools({ capacity: board.totalTapes });
  const tapes = pools.shell;
  scene.add(pools.group);

  // Shadows are computed, not painted (user's decision 3, 2026-12-06). The room
  // receives the sun and the lamp's cone; the tapes both cast and receive, so a
  // stack shades the desk it stands on and the tapes under it.
  room.group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) mesh.receiveShadow = true;
  });
  pools.shell.castShadow = true;
  pools.shell.receiveShadow = true;
  pools.label.receiveShadow = true;

  /** Write every instance from the model's board. The pool is a view. */
  const syncInstance = (id: number): void => {
    const tape = model.tape(id);
    if (!tape) return;
    if (tape.state === 'shelved' && tape.row !== null && tape.slot !== null) {
      const row = ROWS[tape.row];
      const world = slotWorld(row, tape.slot);
      pools.writeMatrix(id, poseFor('seated', { x: world.x, y: world.y, z: world.z }));
    } else {
      const loose = board.tapes[id];
      pools.writeMatrix(id, poseFor('loose', { x: loose.x, y: loose.y, z: loose.z }, loose.yaw));
    }
  };

  for (const tape of board.tapes) {
    pools.writeColor(tape.id, shellColor(tape.group));
    syncInstance(tape.id);
  }
  tapes.count = board.totalTapes;

  const maskTapes = tapes.clone();
  (maskTapes as THREE.Mesh).material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  maskTapes.instanceColor = null;
  tapeScene.add(maskTapes);

  const ink = new InkPass(renderer, window.innerWidth, window.innerHeight, { background: '#e8d6b4' });
  const hud = installHud(options.container);
  const sfx = createSfx();

  const setCamera = (name: string): void => applyPreset(camera, name);
  setCamera('01_room');

  /**
   * T2.6: the row ripple. One at a time, slot order, and only when the player
   * has not asked for reduced motion. The model owns "this row completed"; this
   * is only how the page shows it.
   */
  let ripple: { ids: number[]; startMs: number; spec: RippleSpec; kind: MilestoneKind; row: number } | null =
    null;
  const reducedMotion = (): boolean =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** The tapes seated in these rows, in row then slot order: the ripple's order. */
  const seatedIn = (rows: readonly number[]): number[] => {
    const ids: number[] = [];
    for (const index of rows) {
      const view = model.board().rows[index];
      if (!view) continue;
      for (const id of view.slots) if (id !== null && id !== undefined) ids.push(id);
    }
    return ids;
  };

  /** Where a seated tape sits, read back from the model so the ripple lifts the frame the player sees. */
  const seatOf = (id: number): { x: number; y: number; z: number } | null => {
    const tape = model.tape(id);
    if (!tape || tape.row === null || tape.slot === null) return null;
    const row = ROWS[tape.row];
    return row ? slotWorld(row, tape.slot) : null;
  };

  const advanceRipple = (nowMs: number): void => {
    if (ripple === null) return;
    const elapsed = nowMs - ripple.startMs;
    for (let order = 0; order < ripple.ids.length; order += 1) {
      const id = ripple.ids[order];
      const world = seatOf(id);
      if (world === null) continue;
      const lift = rippleOffset(elapsed, order, ripple.spec);
      pools.writeMatrix(id, poseFor('seated', { x: world.x, y: world.y + lift, z: world.z }));
    }
    if (elapsed >= rippleDuration(ripple.ids.length, ripple.spec)) {
      const done = ripple.ids;
      ripple = null;
      for (const id of done) syncInstance(id);
    }
  };

  const slotFree = (row: number, slot: number, from: { row: number; slot: number } | null): boolean => {
    if (from !== null && from.row === row && from.slot === slot) return true;
    const view = model.board().rows[row];
    return view !== undefined && view.slots[slot] === null;
  };

  const canFile = (id: number): boolean => {
    const tape = model.tape(id);
    // T3.1a (the user's rule, 06:15): a damaged tape files like any other, so
    // the defect test that used to live here is gone. What is left is the
    // tape's own state - only a loose tape files - and the slot half of the
    // rule is `isSlotFree`, which the drop asks separately.
    return tape !== null && tape.state === 'loose';
  };

  const interaction = installInteraction({
    camera,
    dom: renderer.domElement,
    tapes,
    // A tape with another resting on it is not pickable: the click lands on the
    // stack. The board's stacks are the model's, read through the board.
    isLoaded: (id) => board.tapes.some((other) => other.supportId === id),
    sfx,
    desk: { centre: { x: -1.7, y: 0.82, z: -1.5 }, half: { x: 1.35, z: 0.6 } },
    isSlotFree: slotFree,
    canFile,
    onUnfile: (id) => {
      // Spine-pull: the tape is loose the moment it is in the air, so the row
      // it came from can be refilled while it is held.
      model.unfile(id);
    },
    onRestore: (id, row, slot) => {
      const ok = model.restore(id, row, slot);
      if (ok) syncInstance(id);
      return ok;
    },
    onFile: (id, row, slot) => {
      const outcome = model.file(id, row, slot);
      if (outcome.ok) syncInstance(id);
      // T2.6: the model decides that a milestone happened; the page only says
      // so. Each kind has its own sound and its own banner class, and the model
      // records each one once (model.ts `recordMilestones`), so a row cannot
      // chime twice however often it is broken and rebuilt.
      for (const kind of outcome.milestones) {
        hud.milestone(kind);
        sfx.play(kind === 'row' ? 'chime' : kind === 'combo' ? 'arpeggio' : 'cabinet');
        if (reducedMotion() || kind === 'job') continue;
        // The row sweeps its own slots, the combo its group's rows, the cabinet
        // its block's bays. All three are the same curve at a different scale.
        const startMs = performance.now();
        if (kind === 'row') {
          ripple = { ids: seatedIn([row]), startMs, spec: ROW_RIPPLE, kind, row };
        } else if (kind === 'combo') {
          const group = ROWS[row]?.group;
          const rows = ROWS.filter((entry) => entry.group === group).map((entry) => entry.index);
          ripple = { ids: seatedIn(rows), startMs, spec: COMBO_RIPPLE, kind, row };
        } else {
          const block = CABINET_BLOCKS.find((entry) => entry.rows.includes(row));
          ripple = { ids: seatedIn(block?.rows ?? [row]), startMs, spec: CABINET_RIPPLE, kind, row };
        }
      }
      return outcome.ok;
    },
    onTrayChange: (state) => hud.tray(state, (id) => String(id)),
    onTrayEnter: (id) => model.unfile(id),
    onTrayHint: (text) => hud.hint(text),
    trayCanFile: canFile,
    onDragStart: () => input.send({ type: 'click', onTape: true }),
    onDragEnd: () => input.send({ type: 'release', target: 'none' }),
  });

  const input = installInput({
    dom: renderer.domElement,
    requestLock: () => {
      const target = renderer.domElement as HTMLElement & { requestPointerLock?: () => void };
      target.requestPointerLock?.();
    },
    onEvent: (_event, transition) => {
      if (transition.effects.includes('cancelDrag')) interaction.cancelDrag();
    },
  });

  const onResize = (): void => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    ink.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    interaction.update(now);
    advanceRipple(now);
    ink.render(scene, camera, tapeScene);
  });

  const handle: Shell = {
    model,
    ready: false,
    setCamera,
    tapeMatrix: (id) => {
      const matrix = new THREE.Matrix4();
      tapes.getMatrixAt(id, matrix);
      return matrix.elements.slice();
    },
    tapeWorld: (id) => {
      const tape = model.tape(id);
      if (!tape) return null;
      if (tape.state === 'shelved' && tape.row !== null && tape.slot !== null) {
        const world = slotWorld(ROWS[tape.row], tape.slot);
        return [world.x, world.y, world.z];
      }
      const loose = board.tapes[id];
      return [loose.x, loose.y, loose.z];
    },
    drag: () => interaction.dragState(),
    resync: () => {
      for (const tape of board.tapes) syncInstance(tape.id);
    },
    beginDrag: (x, y) => interaction.beginDrag(x, y),
    updateDrag: (x, y) => interaction.updateDrag(x, y),
    endDrag: () => interaction.endDrag(),
    cancelDrag: () => interaction.cancelDrag(),
    hoverAt: (x, y) => {
      interaction.setPointer(x, y);
      return interaction.hovered();
    },
    project: (x, y, z) => {
      camera.updateMatrixWorld(true);
      const point = new THREE.Vector3(x, y, z).project(camera);
      return [point.x, point.y];
    },
    rows: () => ROWS.map((row) => ({ index: row.index, wall: row.wall, x: row.x, y: row.y, z0: row.z0 })),
    slotPoint: (row, slot) => {
      const found = ROWS.find((entry) => entry.index === row);
      if (!found) return null;
      const world = slotWorld(found, slot);
      return [world.x, world.y, world.z];
    },
    tray: () => interaction.trayState(),
    trayLoad: (id) => interaction.trayLoad(id),
    trayDragOut: (slot, x, y) => interaction.trayDragOut(slot, x, y),
    ripple: () => ({ active: ripple !== null, row: ripple?.row ?? null, kind: ripple?.kind ?? null }),
    input: () => input.state(),
    freeSlots: (row) => {
      const view = model.board().rows[row];
      if (!view) return [];
      const out: number[] = [];
      for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) if (view.slots[slot] === null) out.push(slot);
      return out;
    },
    dispose: () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', onResize);
      interaction.dispose();
      input.dispose();
      hud.dispose();
      sfx.dispose();
    },
  };

  // The debug surface reads the rendered mesh, never the layout config, so the
  // game page reports the same boxes the probe does (LESSONS 19).
  const boards = room.group.getObjectByName('shelf-boards') as THREE.InstancedMesh;
  installDebug({
    scene,
    renderer,
    camera,
    tapes,
    boards,
    surfaces: new Map<string, THREE.Object3D>([
      ['floor', room.group.getObjectByName('room-floor') as THREE.Object3D],
      ['desk', room.group.getObjectByName('desk-top') as THREE.Object3D],
    ]),
    setCamera,
  });

  (window as unknown as { __shell: Shell }).__shell = handle;
  (window as unknown as { __booted: boolean }).__booted = true;
  // Ready once the window is the real one, so no capture or measurement lands
  // on a half-built window (LESSONS 6).
  void Promise.all([sky, poster, clock, labelArt]).then(() => {
    handle.ready = true;
  });
  return handle;
}
