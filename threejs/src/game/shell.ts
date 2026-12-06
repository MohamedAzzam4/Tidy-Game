import * as THREE from 'three';
import type { createTapePhysics } from '../three/tape-physics';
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
import { applyPreset, createCameraMode } from '../three/cameras';
import { installDebug, instanceBox } from '../three/debug';
import { createWalker, roomColliders, type Collider } from '../three/player';
import { reachFor } from '../three/drag';
import {
  BENCH_REACH_M,
  PLAYER_FOV,
  PLAYER_SPAWN,
  ROWS,
  SLOTS_PER_ROW,
  STATIONS,
  ROOM,
  TAPE_D,
  TAPE_H,
  TAPE_W,
  slotWorld,
  type Box,
} from '../three/layout';
import { BENCH_FOV, MAX_STEP_MS, REACH_HYSTERESIS_M, ZOOM_MS } from './constants';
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
  playerCamera?: boolean;
}

export interface Shell {
  model: Model;
  ready: boolean;
  setCamera(name: string): void;
  /** T3.1b: where the player is, who owns the camera, and the bench mode. */
  player(): {
    x: number;
    z: number;
    yaw: number;
    pitch: number;
    camera: 'player' | 'preset';
    mode: 'walk' | 'bench';
    colliders: number;
    fov: number;
  };
  setPlayerCamera(): void;
  look(dx: number, dy: number): void;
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
  project(x: number, y: number, z: number): [number, number] | null;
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

  const loosePoses = new Map<number, THREE.Matrix4>();
  let tapePhysics: Awaited<ReturnType<typeof createTapePhysics>> | null = null;
  let gameDisposed = false;
  const recordLoosePose = (id: number, matrix: THREE.Matrix4, supportId: number | null): void => {
    const tape = board.tapes[id];
    tape.x = matrix.elements[12];
    tape.y = matrix.elements[13];
    tape.z = matrix.elements[14];
    tape.supportId = supportId;
    const savedPose = loosePoses.get(id);
    if (savedPose) savedPose.copy(matrix);
    else loosePoses.set(id, matrix.clone());
  };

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
      pools.writeMatrix(id, loosePoses.get(id) ?? poseFor('loose', { x: loose.x, y: loose.y, z: loose.z }, loose.yaw));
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
  const canvas = renderer.domElement;
  const playerControls = options.playerCamera === true;
  const aimDot = document.createElement('span');
  aimDot.id = 'tape-aim-dot';
  aimDot.hidden = true;
  aimDot.setAttribute('aria-hidden', 'true');
  const slotMarker = document.createElement('span');
  slotMarker.id = 'tape-slot-preview';
  slotMarker.hidden = true;
  slotMarker.setAttribute('aria-hidden', 'true');
  if (playerControls) options.container.append(aimDot, slotMarker);
  const projectedSlot = new THREE.Vector3();
  const projectedTop = new THREE.Vector3();
  const projectedBottom = new THREE.Vector3();
  const sfx = createSfx();
  canvas.addEventListener('pointerdown', sfx.unlock, { once: true });

  /**
   * T3.1b. The camera has an owner: `'preset'` is a diagnostic camera (it frames
   * a shot, it is not a body, and the page boots into it so the approved frames
   * are unaffected), and `'player'` is the walker's eye. `setCamera` is what
   * makes it a preset again.
   */
  const cameraMode = createCameraMode('preset');
  let aimEnabled = false;
  const centerAim = (): boolean => aimEnabled && cameraMode.mode() === 'player';
  const setCenterAim = (enabled: boolean): void => {
    aimEnabled = enabled;
    aimDot.hidden = !centerAim();
    if (centerAim()) interaction.setPointer(0, 0);
  };

  /**
   * The collider set, built once from the room group by name (`plan-m3.md`
   * §3.2.2). Furniture, structure and shelving block; decoration, trim and any
   * surface thinner than 10 mm do not - a return-spot chevron must not stop a
   * player, and a blanket traversal over the room would make it.
   */
  const physicsBoxes: Box[] = [];
  const colliders: Collider[] = (() => {
    const out: Collider[] = roomColliders();
    for (const wall of playerControls ? out : []) {
      physicsBoxes.push({
        min: { ...wall.min, y: -0.2 },
        max: { ...wall.max, y: ROOM.height + 0.2 },
      });
    }
    const box = new THREE.Box3();
    const blocks = (name: string): boolean =>
      name === 'desk-top' ||
      name.startsWith('desk-apron-') ||
      name.startsWith('desk-leg-') ||
      name === 'side-left-top' ||
      name === 'side-right-top' ||
      name.startsWith('side-left-leg-') ||
      name.startsWith('side-right-leg-') ||
      name === 'bench-top' ||
      name === 'bench-apron' ||
      name.startsWith('bench-leg-') ||
      (name.startsWith('shelf-') &&
        (name.endsWith('-back') ||
          name.includes('-side-') ||
          name.includes('-divider-') ||
          name.endsWith('-top') ||
          name.endsWith('-plinth')));
    room.group.traverse((object) => {
      const blocksWalking = blocks(object.name);
      if (!blocksWalking && object.name !== 'room-floor') return;
      box.setFromObject(object);
      if (playerControls) physicsBoxes.push(box.clone());
      if (blocksWalking) {
        out.push({ name: object.name, min: { x: box.min.x, z: box.min.z }, max: { x: box.max.x, z: box.max.z } });
      }
    });
    // The shelf boards are one instanced mesh: one box per instance, or a single
    // box would sit at the origin in local space and block the middle of the room.
    const shelves = room.group.getObjectByName('shelf-boards') as THREE.InstancedMesh | undefined;
    if (shelves) {
      for (let i = 0; i < shelves.count; i += 1) {
        const instance = instanceBox(shelves, i);
        if (instance) {
          if (playerControls) physicsBoxes.push(instance);
          out.push({
            name: `shelf-board-${i}`,
            min: { x: instance.min.x, z: instance.min.z },
            max: { x: instance.max.x, z: instance.max.z },
          });
        }
      }
    }
    return out;
  })();

  // The spawn is the home station's x and z, and the yaw that station looks
  // along: `shelves` is the wrong station for a spawn.
  const homeLook = STATIONS.home.lookAt;
  const walker = createWalker({
    spawn: PLAYER_SPAWN,
    yaw: Math.atan2(-(homeLook[0] - STATIONS.home.position[0]), -(homeLook[2] - STATIONS.home.position[2])),
    colliders,
  });

  /**
   * "In reach" has a number (`plan-m3.md` §3.2.1): 1.2 m from the mat centre,
   * and back to walk only past 1.3 m, so standing on the threshold cannot
   * flicker the close-up. The mat centre is the bench's own (x 2.75, z 1.75).
   */
  const MAT = { x: 2.75, z: 1.75 } as const;
  let atBench = false;
  // Set when Esc puts the bench down, cleared when he leaves its reach: a
  // keypress must not be undone by standing still.
  let benchSuppressed = false;
  let fov = PLAYER_FOV;
  let fovFrom = PLAYER_FOV;
  let fovT0 = 0;

  const setCamera = (name: string): void => {
    applyPreset(camera, name);
    cameraMode.set('preset');
    setCenterAim(false);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  };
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
  const seatedIn = (rows: readonly number[], skip: number | null): number[] => {
    const ids: number[] = [];
    for (const index of rows) {
      const view = model.board().rows[index];
      if (!view) continue;
      for (const id of view.slots) if (id !== null && id !== undefined && id !== skip) ids.push(id);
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

  const writeVisibleTapePose = (id: number, matrix: THREE.Matrix4): void => {
    pools.writeMatrix(id, matrix);
    maskTapes.setMatrixAt(id, matrix);
    maskTapes.instanceMatrix.needsUpdate = true;
  };
  const registerShelvedTape = (id: number): void => {
    if (!tapePhysics) return;
    const matrix = new THREE.Matrix4();
    tapes.getMatrixAt(id, matrix);
    tapePhysics.put(id, matrix, true);
  };

  const interaction = installInteraction({
    camera,
    dom: renderer.domElement,
    tapes,
    writePose: playerControls ? writeVisibleTapePose : undefined,
    centerAim: playerControls ? centerAim : undefined,
    onLooseRest: (id, matrix, supportId) => {
      recordLoosePose(id, matrix, supportId);
      tapePhysics?.put(id, matrix);
    },
    releaseLoose: (id, matrix) => {
      if (!tapePhysics) return false;
      tapePhysics.put(id, matrix);
      return true;
    },
    restoreLoose: (id, matrix) => { tapePhysics?.put(id, matrix); },
    isMoving: (id) => tapePhysics?.moving(id) ?? false,
    onHover: (id) => aimDot.classList.toggle('can-pick', id !== null),
    onSeat: playerControls ? (id, row) => {
      const matching = model.tape(id)?.group === ROWS[row]?.group;
      sfx.play('tape-seat', matching ? 0.88 : 0.46);
    } : undefined,
    shelfSlot: (id) => {
      const tape = model.tape(id);
      return tape?.state === 'shelved' && tape.row !== null && tape.slot !== null
        ? { row: tape.row, slot: tape.slot }
        : null;
    },
    // A tape with another resting on it is not pickable: the click lands on the
    // stack. The board's stacks are the model's, read through the board.
    isLoaded: (id) => !tapePhysics && board.tapes.some((other) => other.supportId === id),
    sfx,
    desk: { centre: { x: -1.7, y: 0.82, z: -1.5 }, half: { x: 1.35, z: 0.6 } },
    isSlotFree: slotFree,
    canFile,
    // Arm's length for a body, the diagnostic allowance for a preset camera.
    reachM: () => reachFor(cameraMode.mode()),
    onUnfile: (id) => {
      // Spine-pull: the tape is loose the moment it is in the air, so the row
      // it came from can be refilled while it is held.
      model.unfile(id);
    },
    onRestore: (id, row, slot) => {
      const ok = model.restore(id, row, slot);
      if (ok) {
        syncInstance(id);
        registerShelvedTape(id);
      }
      return ok;
    },
    onFile: (id, row, slot) => {
      const outcome = model.file(id, row, slot);
      if (outcome.ok) {
        loosePoses.delete(id);
        syncInstance(id);
        registerShelvedTape(id);
      }
      // T2.6: the model decides that a milestone happened; the page only says
      // so. Each kind has its own sound and its own banner class, and the model
      // records each one once (model.ts `recordMilestones`), so a row cannot
      // chime twice however often it is broken and rebuilt.
      const skip = playerControls ? id : null;
      for (const kind of outcome.milestones) {
        hud.milestone(kind);
        sfx.play(kind === 'row' ? 'chime' : kind === 'combo' ? 'arpeggio' : 'cabinet');
        if (reducedMotion() || kind === 'job') continue;
        // The row sweeps its own slots, the combo its group's rows, the cabinet
        // its block's bays. All three are the same curve at a different scale.
        const startMs = performance.now();
        if (kind === 'row') {
          ripple = { ids: seatedIn([row], skip), startMs, spec: ROW_RIPPLE, kind, row };
        } else if (kind === 'combo') {
          const group = ROWS[row]?.group;
          const rows = ROWS.filter((entry) => entry.group === group).map((entry) => entry.index);
          ripple = { ids: seatedIn(rows, skip), startMs, spec: COMBO_RIPPLE, kind, row };
        } else {
          const block = CABINET_BLOCKS.find((entry) => entry.rows.includes(row));
          ripple = { ids: seatedIn(block?.rows ?? [row], skip), startMs, spec: CABINET_RIPPLE, kind, row };
        }
      }
      return outcome.ok;
    },
    onTrayChange: (state) => hud.tray(state, (id) => String(id)),
    onTrayEnter: (id) => {
      tapePhysics?.take(id);
      model.unfile(id);
      board.tapes[id].supportId = null;
    },
    onTrayHint: (text) => hud.hint(text),
    trayCanFile: canFile,
    trayCanEnter: (id) => model.tape(id) !== null,
    onDragStart: (id) => {
      tapePhysics?.take(id);
      if (playerControls) sfx.play('tape-pickup', 0.75);
      input.send({ type: 'click', onTape: true });
    },
    onDragEnd: () => input.send({ type: 'release', target: 'none' }),
  });

  const requestLookLock = (): void => {
    try {
      void canvas.requestPointerLock?.()?.catch(() => {});
    } catch {
      // Embedded browsers can refuse pointer lock. Right-drag still looks around.
    }
  };
  const input = installInput({
    dom: canvas,
    requestLock: () => {
      if (playerControls && cameraMode.mode() === 'player') setCenterAim(true);
      requestLookLock();
    },
    onEvent: (_event, transition) => {
      if (transition.effects.includes('cancelDrag')) interaction.cancelDrag();
      if (transition.effects.includes('exitBench')) {
        benchSuppressed = true;
        atBench = false;
        fovFrom = fov;
        fovT0 = performance.now();
      }
    },
  });

  // Look and walk are the walker's, and only while the camera is the player's:
  // a preset camera cannot be turned by the mouse, which is what keeps the
  // approved frames reproducible.
  const keys = new Set<string>();
  const onKeyDown = (event: KeyboardEvent): void => {
    if (playerControls && event.key === 'Escape') {
      interaction.cancelHeldTape();
      setCenterAim(false);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
    if (cameraMode.mode() === 'player') keys.add(event.code);
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    keys.delete(event.code);
  };
  const onMouseMove = (event: MouseEvent): void => {
    if (cameraMode.mode() !== 'player') return;
    const locked = document.pointerLockElement === canvas;
    const draggingToLook = centerAim() && (event.buttons & 2) !== 0;
    if (!locked && !draggingToLook) return;
    walker.look(event.movementX, event.movementY);
  };
  const onRightClick = (event: PointerEvent): void => {
    if (event.button !== 2 || cameraMode.mode() !== 'player') return;
    setCenterAim(true);
    if (document.pointerLockElement === canvas) return;
    canvas.style.cursor = 'none';
    requestLookLock();
  };
  const restoreCursor = (): void => { canvas.style.cursor = ''; };
  const onPointerLockChange = (): void => {
    setCenterAim(document.pointerLockElement === canvas);
    restoreCursor();
  };
  const onBlur = (): void => {
    keys.clear();
    restoreCursor();
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('blur', onBlur);
  if (playerControls) {
    canvas.addEventListener('pointerdown', onRightClick);
    window.addEventListener('pointerup', restoreCursor);
    document.addEventListener('pointerlockchange', onPointerLockChange);
  }

  const onResize = (): void => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    ink.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const physicsReady = playerControls ? import('../three/tape-physics')
    .then(({ createTapePhysics }) => createTapePhysics(physicsBoxes, { x: TAPE_D, y: TAPE_W, z: TAPE_H }))
    .then((physics) => {
      if (gameDisposed) {
        physics.dispose();
        return;
      }
      tapePhysics = physics;
      const held = interaction.dragState().tape;
      const trayTapes = new Set(interaction.trayState().slots);
      const matrix = new THREE.Matrix4();
      for (const tape of board.tapes) {
        if ((tape.id === held && tape.state === 'loose') || trayTapes.has(tape.id)) continue;
        tapes.getMatrixAt(tape.id, matrix);
        physics.put(tape.id, matrix, tape.state === 'shelved', true);
      }
    })
    .catch((error: unknown) => console.warn('Could not start tape physics.', error)) : Promise.resolve();

  const onPhysicsPose = (id: number, matrix: THREE.Matrix4): void => {
    recordLoosePose(id, matrix, null);
    writeVisibleTapePose(id, matrix);
    interaction.refreshTapePosition(id);
  };
  const onPhysicsImpact = (
    sound: 'tape-clack' | 'tape-impact', force: number, at: { x: number; y: number; z: number },
  ): void => {
    const distanceSquared = (at.x - camera.position.x) ** 2 +
      (at.y - camera.position.y) ** 2 + (at.z - camera.position.z) ** 2;
    const strength = Math.min(1, 0.22 + 0.68 * Math.sqrt(force / 0.30));
    sfx.play(sound, strength / (1 + 0.12 * distanceSquared), strength);
  };
  const timer = new THREE.Timer();
  timer.connect(document);
  renderer.setAnimationLoop((frameTime) => {
    timer.update(frameTime);
    const now = performance.now();
    const dt = Math.min(timer.getDelta() * 1000, MAX_STEP_MS);
    tapePhysics?.step(dt, onPhysicsPose, onPhysicsImpact);
    if (cameraMode.mode() === 'player') {
      const forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
      const strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      walker.step({ forward, strafe }, dt);
      // The bench answers when he stands there: the lens eases to the close-up
      // and back, and the camera's position never leaves his eye.
      const here = walker.position();
      const distance = Math.hypot(here.x - MAT.x, here.z - MAT.z);
      if (benchSuppressed && distance > BENCH_REACH_M + REACH_HYSTERESIS_M) benchSuppressed = false;
      const wasAtBench = atBench;
      atBench = benchSuppressed
        ? false
        : atBench
          ? distance <= BENCH_REACH_M + REACH_HYSTERESIS_M
          : distance <= BENCH_REACH_M;
      if (atBench !== wasAtBench) {
        fovFrom = fov;
        fovT0 = now;
        // The input machine records the place too, so `__shell.input()` and
        // `__TIDY_DEBUG__.state()` agree about where he is standing.
        input.send({ type: atBench ? 'benchEnter' : 'benchExit' });
      }
      const wanted = atBench ? BENCH_FOV : PLAYER_FOV;
      const t = Math.min(1, (now - fovT0) / ZOOM_MS);
      fov = fovFrom + (wanted - fovFrom) * t;
      walker.applyTo(camera, fov);
    }
    if (centerAim()) interaction.updateCenteredAim(now);
    interaction.update(now);
    const preview = interaction.slotPreview();
    slotMarker.hidden = preview === null;
    if (preview) {
      const [x, y, z] = preview.point;
      const front = x - Math.sign(x - camera.position.x) * TAPE_D / 2;
      projectedSlot.set(front, y, z).project(camera);
      projectedTop.set(front, y + TAPE_W / 2, z).project(camera);
      projectedBottom.set(front, y - TAPE_W / 2, z).project(camera);
      const height = Math.max(14, Math.abs(projectedTop.y - projectedBottom.y) * window.innerHeight / 2);
      slotMarker.style.left = 50 * (1 + projectedSlot.x) + '%';
      slotMarker.style.top = 50 * (1 - projectedSlot.y) + '%';
      slotMarker.style.height = height + 'px';
      slotMarker.style.width = Math.max(7, height * TAPE_H / TAPE_W) + 'px';
      slotMarker.dataset.row = String(preview.row);
      slotMarker.dataset.slot = String(preview.slot);
      slotMarker.dataset.matching = String(model.tape(preview.tape)?.group === ROWS[preview.row]?.group);
    }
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
    player: () => ({
      x: walker.position().x,
      z: walker.position().z,
      yaw: walker.yaw(),
      pitch: walker.pitch(),
      camera: cameraMode.mode(),
      mode: atBench ? 'bench' : 'walk',
      colliders: walker.colliders().length,
      fov: camera.fov,
    }),
    // The switch applies on the switch, not on the next frame: a player who
    // commits to walking must not see the preset's 62 deg for a frame. The
    // bench ease starts from here, so a walker who spawns at the bench still
    // gets its close-up.
    setPlayerCamera: () => {
      cameraMode.set('player');
      fov = PLAYER_FOV;
      fovFrom = PLAYER_FOV;
      fovT0 = performance.now();
      walker.applyTo(camera, fov);
    },
    look: (dx, dy) => walker.look(dx, dy),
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
      const point = new THREE.Vector3(x, y, z);
      // A point behind the camera projects to a mirrored NDC that reads as on
      // screen. Return null instead, so no caller can aim at a projection the
      // camera cannot see (2026-12-06: this cost three failing e2e tests and a
      // wrong diagnosis).
      const view = point.clone().applyMatrix4(camera.matrixWorldInverse);
      if (!(view.z < -camera.near)) return null;
      const ndc = point.project(camera);
      return [ndc.x, ndc.y];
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
      gameDisposed = true;
      tapePhysics?.dispose();
      tapePhysics = null;
      renderer.setAnimationLoop(null);
      timer.dispose();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerup', restoreCursor);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvas.removeEventListener('pointerdown', onRightClick);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      interaction.dispose();
      aimDot.remove();
      slotMarker.remove();
      input.dispose();
      hud.dispose();
      renderer.domElement.removeEventListener('pointerdown', sfx.unlock);
      sfx.dispose();
    },
  };

  if (playerControls) {
    handle.setPlayerCamera();
    setCenterAim(true);
  }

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
    colliders: () => walker.colliders().length,
    game: {
      fileTape: (id, row, slot) => model.file(id, row, slot).ok,
      unfileTape: (id) => model.unfile(id).ok,
      loadTray: (ids) => ids.every((id) => interaction.trayLoad(id) !== 'refused'),
      state: () => ({
        mode: atBench ? 'bench' : 'walk',
        repair: { phase: 'idle', tapeId: null, progress: 0 },
      }),
    },
  });

  (window as unknown as { __shell: Shell }).__shell = handle;
  (window as unknown as { __booted: boolean }).__booted = true;
  // Ready once the window is the real one, so no capture or measurement lands
  // on a half-built window (LESSONS 6).
  void Promise.all([sky, poster, clock, labelArt, physicsReady]).then(() => {
    handle.ready = true;
  });
  return handle;
}
