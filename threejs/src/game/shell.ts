import * as THREE from 'three';
import type { createTapePhysics } from '../three/tape-physics';
import { CABINET_BLOCKS, createModel, type MilestoneKind, type Model } from './model';
import { generateBoard } from './worldgen';
import { buildRoomScene, buildRowTabs, buildSkillProps, hasSkillSurface, loadClockArt, loadPosterArt, type OwnedSkills } from '../three/room';
import { applyBenchView, buildRepairStation } from '../three/bench-view';
import { beginBenchRepair, benchView, crankTurn, fetchAtBench } from './bench';
import type { RepairSession } from './repair';
import { createLightingRig, applyToneMapping } from '../three/lighting';
import { InkPass } from '../three/ink';
import { CassettePools, poseFor } from '../three/cassettes';
import { buildAtlas, INK, shellColor } from '../three/materials';
import { installInteraction, surfaceUnder, type DragState, type DropResult } from '../three/interaction';
import { installInput, type InputState } from '../three/input';
import { installHud } from '../three/hud';
import { applyPreset, createCameraMode } from '../three/cameras';
import { installDebug, instanceBox } from '../three/debug';
import { createWalker, roomColliders, type Collider } from '../three/player';
import { reachFor } from '../three/drag';
import {
  BENCH_REACH_M,
  GROUP_COUNT,
  NOTEBOOK_AT,
  NOTEBOOK_REACH_M,
  PLAYER_FOV,
  PLAYER_SPAWN,
  ROWS,
  SLOTS_PER_ROW,
  STATIONS,
  ROOM,
  SKILL_SURFACES,
  SURFACES,
  TAPE_D,
  TAPE_H,
  TAPE_W,
  slotWorld,
  type Box,
} from '../three/layout';
import { BENCH_FOV, MAX_STEP_MS, REACH_HYSTERESIS_M, TAPES_TOTAL, ZOOM_MS, tapeNeedsRepair } from './constants';
import {
  CABINET_RIPPLE,
  GROUP_FLASH,
  ROW_RIPPLE,
  flashDuration,
  flashLevel,
  rippleDuration,
  rippleOffset,
  type FlashSpec,
  type RippleSpec,
} from './ripple';
import { createAchievementQueue, createSfx, type AchievementTier } from '../audio/sfx';
import { installGameTuning, installLeftHand } from '../three/game-tuning';
import { Rng, randomSeed } from './rng';
import {
  collectAchievements,
  createActLog,
  evaluateAchievements,
  type AchievementEntry,
  type AchievementInput,
} from './achievements';
import { TRAY_SLOTS } from '../three/tray';
import { SKILLS, isUnlocked, payRow, purchaseSkill, skillEntry, skillStates, spoolsBalance, spoolsEarned } from './skills';
import { notebookPages, openingPage, type NotebookInput, type NotebookPageId } from './notebook';
import { installNotebook } from '../three/notebook-view';
import { TAPE_SIZE } from '../three/layout';
import {
  SAVE_KEY,
  SAVE_VERSION,
  defaultSettings,
  emptyActs,
  emptyRecord,
  inspectSave,
  readLegacySettings,
  recordOnly,
  removeLegacySettings,
  writeSaveTo,
  type SaveFile,
  type SaveStorage,
  type SavedPose,
  type SavedSettings,
} from './save';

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
  /**
   * T4.1a/R13: the board's second generator argument. Player mode derives it
   * from the camera parameter today, but a save carries the value its board was
   * built with, so a resume passes it in instead of re-deriving it.
   */
  startOnFloor?: boolean;
  /** The tray's capacity, derived from the save's unlock list (R5). */
  trayCapacity?: number;
  /** A validated save to resume, or null for a fresh run. */
  save?: SaveFile | null;
  /** Why the last save was rejected, if it was: shown once as a notice (R15). */
  saveRejected?: string[] | null;
  /** Where the save is written. Absent means this page does not persist. */
  storage?: SaveStorage;
  /**
   * T4.2a: where the pre-save build kept its five mixer sliders. The sensitivity
   * key lived in `storage` (localStorage) and is read from there. Absent means
   * there is nothing to migrate.
   */
  legacySession?: SaveStorage;
}

export interface Shell {
  model: Model;
  ready: boolean;
  setCamera(name: string): void;
  /** T3.1b: where the player is, who owns the camera, and the bench mode. */
  player(): {
    x: number;
    z: number;
    eyeY: number;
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
  const playerControls = options.playerCamera === true;
  const startOnFloor = options.startOnFloor ?? playerControls;
  const capacity = options.trayCapacity ?? TRAY_SLOTS;
  if (capacity !== TRAY_SLOTS) {
    // Until the capacity work (T4.2) the HUD and the tray rules build exactly
    // `TRAY_SLOTS` slots, so a save that derives a different number would be a
    // tray the player cannot see. Fail loudly instead of half-drawing it.
    throw new Error(`tray capacity ${capacity} does not match the ${TRAY_SLOTS}-slot HUD`);
  }
  const lighting = createLightingRig(scene);
  if (playerControls) scene.remove(lighting.lamp, lighting.lamp.target, lighting.tableFill);

  const matchAtlas = buildAtlas(true);
  const room = buildRoomScene({ atlas: matchAtlas, matchLabels: true, openRoom: playerControls });
  const ceiling = room.group.getObjectByName('room-ceiling');
  if (ceiling) ceiling.castShadow = true;
  scene.add(room.group);
  // T8.3: the red tab a row carries while a tape in it needs the bench. One per
  // row, built once, shown from the model each frame: 64 visibility checks is
  // cheaper than a listener per row and cannot drift from the board.
  const rowTabs = buildRowTabs();
  room.group.add(rowTabs.group);
  const updateRowTabs = (): void => {
    for (const row of ROWS) {
      const tab = rowTabs.tabs[row.index];
      if (tab) tab.visible = model.rowState(row.index).unsound > 0;
    }
  };
  const fanRotor = room.group.getObjectByName('ceiling-fan-rotor');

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

  // The board: the model's truth, generated once from the seed.
  const board = generateBoard(seed, startOnFloor);
  const model = createModel(board);

  /**
   * T4.4: the generated board's stacks, captured before anything moves. A
   * filing clears the filed tape's `supportId` (`model.ts:306`), so the chains
   * cannot be read afterwards; the generator reproduces them from the seed on
   * every load, which is what makes the capture stable across a reload. This is
   * the question One Stack asks: eight tapes that were lying on each other when
   * he started.
   */
  const stackRoots = new Map<number, number>();
  for (const tape of board.tapes) {
    let root = tape.id;
    let cursor = tape;
    const walked = new Set<number>([tape.id]);
    while (cursor.supportId !== null) {
      const next = board.tapes[cursor.supportId];
      if (!next || walked.has(next.id)) break;
      walked.add(next.id);
      root = next.id;
      cursor = next;
    }
    if (root !== tape.id) stackRoots.set(tape.id, root);
  }

  /**
   * T4.1a: resume a saved run before anything reads the board. The model owns
   * the seated tapes; a loose tape's pose is carried on the board's own fields,
   * which is what the physics seeding below reads. A tape saved mid-repair
   * comes back as the loose tape it was: the repair loop is T3's and has no
   * persisted state of its own yet.
   */
  const applySavedRun = (save: SaveFile): void => {
    for (const saved of save.run.tapes) {
      const tape = board.tapes[saved.id];
      if (!tape) continue;
      tape.defect = saved.defect;
      tape.repaired = saved.repaired;
      if (saved.state === 'shelved' && saved.row !== null && saved.slot !== null) {
        model.restore(saved.id, saved.row, saved.slot);
        continue;
      }
      const pose = saved.pose;
      if (pose) {
        tape.x = pose[0];
        tape.y = pose[1];
        tape.z = pose[2];
        // The simulation is built from a yaw, not a quaternion: the layout's
        // stack rule keeps a loose tape within ±6° of flat.
        tape.yaw = 2 * Math.atan2(pose[4], pose[6]);
      }
      tape.supportId = saved.supportId;
      if (saved.surfaceId !== null) tape.surfaceId = saved.surfaceId;
    }
    model.restoreMilestones(save.run.milestones);
  };

  if (options.save) applySavedRun(options.save);

  const pools = new CassettePools({ capacity: board.totalTapes, decals: true });
  const tapes = pools.shell;
  const launchRandom = new Rng(seed).fork('opening-drop');
  const openingQueue = playerControls && !options.save
    ? Array.from({ length: Math.max(...board.stacks.map((stack) => stack.layers.length)) }, (_, layer) =>
      launchRandom.shuffle(board.stacks.flatMap((stack) => stack.layers[layer] ?? []))).flat().map((id) => board.tapes[id])
    : [];
  const recentLaunches: Array<{ id: number; x: number; y: number; z: number }> = [];
  const parkedTape = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(0, -10, 0);
  let nextLaunch = 0;
  let launchClock = -175;
  let openingImpactMuteMs = 0;
  tapes.frustumCulled = !playerControls;
  pools.label.frustumCulled = !playerControls;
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
  /** How many boxes the physics world already holds, so a rebuild adds only the new ones. */
  let physicsBoxCount = 0;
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
    pools.writeLabelIndex(tape.id, tape.group);
    if (playerControls) pools.writeMatrix(tape.id, parkedTape);
    else syncInstance(tape.id);
  }
  tapes.count = board.totalTapes;

  const maskTapes = tapes.clone();
  (maskTapes as THREE.Mesh).material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  maskTapes.instanceColor = null;
  tapeScene.add(maskTapes);

  const ink = new InkPass(renderer, window.innerWidth, window.innerHeight, { background: '#e8d6b4' });
  const hud = installHud(options.container);
  if (options.saveRejected) {
    hud.notice(
      'Your saved run could not be read, so this room is a fresh one. The old file is kept until the next launch.',
    );
  }
  const leftHand = playerControls ? installLeftHand(options.container, hud.root(), TRAY_SLOTS, (id: number) => {
    const group = board.tapes[id].group;
    return { group, color: shellColor(group).getStyle() };
  }) : null;
  const canvas = renderer.domElement;
  if (playerControls) canvas.tabIndex = -1;
  const hoverOutline = new THREE.Mesh(
    new THREE.BoxGeometry(TAPE_D + 0.006, TAPE_W + 0.006, TAPE_H + 0.006),
    new THREE.MeshBasicMaterial({ color: '#64ffdc', side: THREE.BackSide, toneMapped: false, depthWrite: false }),
  );
  hoverOutline.material.allowOverride = false;
  hoverOutline.name = 'cassette-hover-outline';
  hoverOutline.matrixAutoUpdate = false;
  hoverOutline.visible = false;
  hoverOutline.renderOrder = 1;
  if (playerControls) scene.add(hoverOutline);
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
  // --- The save (T4.1b) ------------------------------------------------------
  //
  // A snapshot of the run, written on a debounce (R14), plus the two exits
  // (R16) and the settle trigger. The file's shape and its rules live in
  // `game/save.ts`; this block only decides *when* something is written.
  const SAVE_DEBOUNCE_MS = 400;
  const SETTLE_QUIET_MS = 400;
  let saveSuspended = false;
  let saveTimer: number | null = null;
  let settleTimer: number | null = null;
  let playSeconds = options.save?.run.playSeconds ?? 0;
  const record = options.save?.record ?? emptyRecord();

  // T4.2a: the settings block, and the one-time read of the keys the pre-save
  // build left behind. The values are folded in here, before the panel is built
  // from them, and the old keys are deleted only after a save carrying them has
  // been written (`clearLegacy`), so a failed write costs the player nothing.
  const savedSettings = options.save?.settings ?? defaultSettings();
  const settings: SavedSettings = { ...savedSettings, volumes: { ...savedSettings.volumes } };
  const legacyStorages: { local: SaveStorage; session: SaveStorage } | null =
    options.storage && options.legacySession ? { local: options.storage, session: options.legacySession } : null;
  const legacy = legacyStorages ? readLegacySettings(legacyStorages, settings) : null;
  let legacyCleared = legacy === null || legacy.keys.length === 0;
  const clearLegacy = (): void => {
    if (legacyCleared || !legacyStorages || !legacy) return;
    removeLegacySettings(legacyStorages, legacy.keys);
    legacyCleared = true;
  };

  // --- The achievements (T4.4) ----------------------------------------------
  //
  // R9's triggers are the three seams below and nothing else: every successful
  // filing, every unfile, every tray change. Load is not one of them — a
  // restore re-reads `record.achievements` and evaluates nothing, so a resumed
  // room plays no tier and shows no banner for what he already did. That is
  // what `achievementsLive` is for: the interaction announces an empty tray
  // while it is being installed, and that announcement is not an act.
  const actLog = createActLog(options.save?.run.acts ?? emptyActs(), {
    stackRoot: (id) => stackRoots.get(id) ?? null,
  });

  /**
   * The tapes seated in a row right now. A row's label fixes the group, not the
   * eight tapes — any eight of that group's sixteen can fill it — so which ones
   * he used has to be read at the moment it completes.
   */
  const rowOccupants = (row: number): number[] => {
    const seated: number[] = [];
    for (const tape of board.tapes) {
      const view = model.tape(tape.id);
      if (view && view.state === 'shelved' && view.row === row) seated.push(tape.id);
    }
    return seated;
  };
  let achievementsLive = false;
  /** Where each live drag started, for the hand/tray counters and the carry. */
  const pickedUpAt = new Map<number, { x: number; z: number }>();
  const provenance = new Map<number, 'hand' | 'tray'>();
  /** A tray load is one trip: the counter turns over when an empty tray fills. */
  let trayLoad = 0;
  let trayWasEmpty = true;

  /** The whole input contract, read fresh at each seam (plan §7). */
  const achievementInput = (): AchievementInput => {
    const tray = interaction.trayState();
    let damaged = 0;
    for (const id of tray.slots) {
      if (id === null) continue;
      const tape = board.tapes[id];
      if (tape && tapeNeedsRepair(tape)) damaged += 1;
    }
    let onFloor = 0;
    for (const tape of board.tapes) {
      const view = model.tape(tape.id);
      if (!view || view.state === 'shelved') continue;
      if (tape.surfaceId !== null && tape.surfaceId.startsWith('floor')) onFloor += 1;
    }
    const progress = model.progress();
    return {
      progress: { filed: progress.filed },
      milestones: { jobComplete: model.milestones().jobComplete },
      loose: { onFloor },
      tray: { damaged, capacity },
      acts: actLog.acts(),
    };
  };

  /**
   * Evaluate, record what was earned, and hand the new entries back so the
   * banner can name them. Set membership is the whole dedupe: an entry already
   * in the record is never returned again, however often the act repeats.
   */
  const earnNow = (): AchievementEntry[] => {
    if (!achievementsLive) return [];
    const earned = new Set(record.achievements.map((entry) => entry.id));
    const fired = evaluateAchievements(achievementInput(), earned);
    if (fired.length === 0) return fired;
    record.achievements = collectAchievements(record.achievements, fired, {
      at: Date.now(),
      correct: model.progress().correct,
      playSeconds,
    });
    markDirty();
    return fired;
  };

  // --- The notebook (T5.2) ---------------------------------------------------
  //
  // The pages are `game/notebook.ts`'s; this owns the prop's reach, the overlay
  // and the one thing the overlay can do, which is buy through `buySkill`.
  const notebookInput = (): NotebookInput => {
    const progress = model.progress();
    // The ids, not the counts: `milestones()` counts, and a count cannot say
    // which rows are done (the save stores ids for the same reason).
    const ids = model.milestoneIds();
    return {
      record,
      run: {
        filed: progress.filed,
        correct: progress.correct,
        rows: ids.rowIds.length,
        groups: ids.groupIds.length,
        blocks: ids.blockIds.length,
        jobComplete: ids.jobComplete,
        playSeconds,
        rowsWithTab: board.rows.reduce((total, row) => (model.rowState(row.index).unsound > 0 ? total + 1 : total), 0),
      },
      totals: { tapes: TAPES_TOTAL, rows: ROWS.length, groups: GROUP_COUNT, blocks: CABINET_BLOCKS.length },
    };
  };

  let notebookOpen = false;

  /** Whether the look lock was held when the notebook opened, so it can be given back (T9.4). */
  let lockBeforeNotebook = false;

  const closeNotebook = (): void => {
    if (!notebook) return;
    notebook.close();
    notebookOpen = false;
    // The book is closed, so the pointer goes back to the room and the look
    // lock is taken again if he had it. Without this, closing the book would
    // leave him unable to look around until he clicked the canvas.
    if (lockBeforeNotebook) {
      lockBeforeNotebook = false;
      requestLookLock();
    }
  };

  const notebook = playerControls
    ? installNotebook(options.container, {
      onBuy: (id) => buySkill(id),
      onClose: () => closeNotebook(),
    })
    : null;

  /**
   * Open it, at the page that has something to say. The stamp is written after
   * the pages are built, so the marks he is looking at stay on screen and the
   * next time he opens it there are none (plan 6, 7).
   */
  const openNotebook = (page?: NotebookPageId): boolean => {
    if (!notebook) return false;
    // T9.4: a locked pointer hides the cursor and sends every mouse event to the
    // canvas, so the order book's tabs and Buy buttons could never be clicked.
    // The lock is released here and taken again when the book closes.
    lockBeforeNotebook = document.pointerLockElement === canvas;
    if (lockBeforeNotebook) document.exitPointerLock();
    const pages = notebookPages(notebookInput());
    notebook.open(pages, page ?? openingPage(pages));
    notebookOpen = true;
    record.notebook.lastOpenedAt = Date.now();
    markDirty();
    return true;
  };

  const notebookMesh = room.group.getObjectByName('notebook') ?? null;
  const aimRay = new THREE.Raycaster();
  const aimCentre = new THREE.Vector2(0, 0);

  /** Is he close enough and looking at it? The reach is the ray's own length. */
  const notebookAim = (): boolean => {
    if (!notebookMesh || !centerAim()) return false;
    aimRay.setFromCamera(aimCentre, camera);
    aimRay.far = NOTEBOOK_REACH_M;
    return aimRay.intersectObject(notebookMesh, true).length > 0;
  };

  const snapshot = (): SaveFile => {
    const tapes = board.tapes.map((tape) => {
      const view = model.tape(tape.id);
      const shelved = view !== null && view.state === 'shelved' && view.row !== null && view.slot !== null;
      const matrix = loosePoses.get(tape.id);
      const quaternion = new THREE.Quaternion();
      if (matrix) quaternion.setFromRotationMatrix(matrix);
      else quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), tape.yaw);
      const x = matrix ? matrix.elements[12] : tape.x;
      const y = matrix ? matrix.elements[13] : tape.y;
      const z = matrix ? matrix.elements[14] : tape.z;
      const pose: SavedPose = [x, y, z, quaternion.x, quaternion.y, quaternion.z, quaternion.w];
      return {
        id: tape.id,
        state: shelved ? ('shelved' as const) : ('loose' as const),
        row: shelved ? view.row : null,
        slot: shelved ? view.slot : null,
        defect: view?.defect ?? tape.defect,
        repaired: view?.repaired ?? tape.repaired,
        pose: shelved ? null : pose,
        supportId: shelved ? null : tape.supportId,
        surfaceId: shelved ? null : tape.surfaceId,
      };
    });
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      tapeSizePercent: TAPE_SIZE.percent,
      seed,
      startOnFloor,
      run: {
        playSeconds,
        tapes,
        tray: interaction.trayState().slots.slice(0, capacity),
        acts: actLog.acts(),
        milestones: model.milestoneIds(),
      },
      record,
      settings: tuning?.settings() ?? settings,
    };
  };

  const writeNow = (): void => {
    if (saveSuspended || !options.storage) return;
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (writeSaveTo(options.storage, snapshot())) clearLegacy();
  };

  /**
   * The debounce is not politeness: the file is 60-90 KB of JSON, and writing
   * it synchronously as a pile lands is a hitch at the exact moment the player
   * is watching the tapes settle. Everything inside the window coalesces.
   */
  const markDirty = (): void => {
    if (saveSuspended || !options.storage) return;
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      writeNow();
    }, SAVE_DEBOUNCE_MS);
  };

  /**
   * R14's settle trigger. `tape-physics` has no settle callback, so this polls
   * `moving()` until nothing loose is moving, then hands over to the debounce.
   */
  const armSettleSave = (): void => {
    if (saveSuspended || !tapePhysics) return;
    if (settleTimer !== null) clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      settleTimer = null;
      const physics = tapePhysics;
      if (!physics) return;
      const moving = board.tapes.some((tape) => model.tape(tape.id)?.state !== 'shelved' && physics.moving(tape.id));
      if (moving) {
        armSettleSave();
        return;
      }
      markDirty();
    }, SETTLE_QUIET_MS);
  };

  /**
   * R16: "New game" clears the run half and nothing else. The suspension flag
   * is set *before* the reload, because the reload fires `visibilitychange` and
   * the flush it triggers would otherwise write the run that was just cleared
   * straight back.
   */
  const newGame = (): void => {
    saveSuspended = true;
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (options.storage && writeSaveTo(options.storage, recordOnly(snapshot()))) clearLegacy();
    location.reload();
  };

  /**
   * P01a — an intentional size change is a new run at a new size, and the page
   * may only navigate once that run is on disk and reads back valid.
   *
   * "New game" already knows how to clear the run and keep the record, so this
   * reuses it rather than growing a second one: the record half (purchases,
   * paid rows, achievements, settings) survives, the run is empty, the size is
   * the destination's and the seed is fresh. The old bytes are read first so a
   * failed write or a file that does not read back at the new size leaves the
   * run exactly as it was.
   */
  const prepareSizeChange = async (percent: number): Promise<boolean> => {
    const storage = options.storage;
    if (!storage || !Number.isInteger(percent)) return false;
    // 1. Stop every writer that could land on top of this one: the debounce,
    //    the settle poll, and the page-hide flush that a navigation triggers.
    saveSuspended = true;
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (settleTimer !== null) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }

    let before: string | null = null;
    try {
      before = storage.getItem(SAVE_KEY);
    } catch {
      saveSuspended = false;
      return false;
    }

    const next: SaveFile = {
      ...recordOnly(snapshot()),
      tapeSizePercent: percent,
      seed: randomSeed(),
    };
    const restore = (): void => {
      try {
        if (before === null) storage.removeItem(SAVE_KEY);
        else storage.setItem(SAVE_KEY, before);
      } catch {
        // Nothing more this boot can do; the file it tried to keep is the one
        // the next boot will report on.
      }
      saveSuspended = false;
    };

    if (!writeSaveTo(storage, next)) {
      restore();
      return false;
    }
    // 2. Read it back and validate it *at the destination size*, so a file this
    //    build cannot open never becomes the one the next boot finds.
    const check = inspectSave(storage, { tapeSizePercent: percent });
    if (check.status !== 'valid') {
      restore();
      return false;
    }
    clearLegacy();
    return true;
  };

  const tuning = playerControls
    ? installGameTuning(options.container, {
      settings,
      onChange: () => markDirty(),
      onNewGame: newGame,
      flush: () => writeNow(),
      prepareSizeChange,
    })
    : null;
  const sfx = createSfx(undefined, tuning?.gain);
  canvas.addEventListener('pointerdown', sfx.unlock, { once: true });

  /**
   * The milestone sounds, queued (2026-12-06). One filing can complete a row,
   * its colour group and the whole job at once; played together those figures
   * are noise, so the queue sounds them one after another, each after the
   * previous one has finished plus 0.32 s.
   */
  const achievements = createAchievementQueue({ play: (tier: AchievementTier) => sfx.play(tier) });

  /**
   * The flash's two ends. Warm is `#ffd9a0`, the desk lamp's own colour
   * (`lighting.ts`, the spot named 'lamp'), so a lit tape reads as catching the
   * light rather than being repainted; ink is the room's own line colour
   * (`materials.ts` INK.line), which is where the outline settles as the lift
   * comes down. Between them the colour is a lerp by the flash level, so the
   * tape starts warm and ends as an ordinary edge.
   */
  const OUTLINE_WARM = new THREE.Color('#ffd9a0');
  const OUTLINE_INK = new THREE.Color(INK.line);
  /** One colour, reused every frame: the flash runs at 60 fps and allocates nothing. */
  const outlineColor = new THREE.Color();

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
  const colliders: Collider[] = [];
  /** The bought props' group, built by `applySkills`; declared here because the collider sets read it. */
  let skillProps: THREE.Group | null = null;
  /**
   * The bought props are furniture: the cart's top, shelf and legs, the far
   * tray's top, lip and legs. A tape released over either top has to have a
   * collider under it and the player has to walk round the thing, so both sets
   * name them (T9.2).
   */
  const isSkillFurniture = (name: string): boolean =>
    name === 'cart-top' ||
    name === 'cart-shelf' ||
    name.startsWith('cart-leg-') ||
    name.startsWith('cart-wheel-') ||
    name.startsWith('cart-handle') ||
    name === 'far-tray-top' ||
    name.startsWith('far-tray-lip-') ||
    name.startsWith('far-tray-leg-');
  /** The two tops a tape can rest on, and the only two that are landable. */
  const isSkillTop = (name: string): boolean => name === 'cart-top' || name === 'far-tray-top';
  /**
   * T9.2: fill both sets from the room as it stands. A function rather than an
   * IIFE because the bought props are furniture too: `applySkills` rebuilds
   * them, and the walk and physics sets have to be rebuilt with them.
   */
  const buildColliderSets = (): void => {
    colliders.length = 0;
    physicsBoxes.length = 0;
    const out = colliders;
    out.push(...roomColliders());
    for (const wall of playerControls ? out : []) {
      physicsBoxes.push({
        min: { ...wall.min, y: -0.2 },
        max: { ...wall.max, y: ROOM.height + 0.2 },
      });
    }
    const box = new THREE.Box3();
    const tablePart = (name: string): boolean => /^(desk|bench|side-left|side-right)-/.test(name);
    const blocks = (name: string): boolean =>
      isSkillFurniture(name) ||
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
      if (!blocksWalking && !['room-floor', 'room-ceiling'].includes(object.name)) return;
      box.setFromObject(object);
      if (playerControls) {
        if (object.name === 'room-floor') box.min.y = -0.7;
        if (object.name === 'room-ceiling') box.max.y = ROOM.height + 0.7;
        physicsBoxes.push(box.clone());
      }
      if (blocksWalking) {
        const collider: Collider = {
          name: object.name,
          min: { x: box.min.x, z: box.min.z },
          max: { x: box.max.x, z: box.max.z },
        };
        if (playerControls && tablePart(object.name)) {
          collider.top = box.max.y;
          collider.landable = object.name.endsWith('-top');
        }
        out.push(collider);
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
    // The bought props, last, so the boxes the physics world already holds keep
    // their order across a rebuild and only the new ones have to be added.
    if (skillProps) {
      skillProps.traverse((object) => {
        const name = object.name;
        if (!isSkillFurniture(name)) return;
        box.setFromObject(object);
        if (playerControls) physicsBoxes.push(box.clone());
        const collider: Collider = {
          name,
          min: { x: box.min.x, z: box.min.z },
          max: { x: box.max.x, z: box.max.z },
        };
        if (playerControls && isSkillTop(name)) {
          collider.top = box.max.y;
          collider.landable = true;
        }
        colliders.push(collider);
      });
    }
  };
  buildColliderSets();

  // The spawn is the home station's x and z, and the yaw that station looks
  // along: `shelves` is the wrong station for a spawn.
  const homeLook = STATIONS.home.lookAt;
  const walker = createWalker({
    spawn: playerControls ? { x: PLAYER_SPAWN.x, z: 2.0 } : PLAYER_SPAWN,
    pitch: playerControls ? -0.24 : 0,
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
   *
   * A group's completion carries `flash` as well: the same walk with each
   * tape's outline lit as its turn comes (`ripple.ts` `GROUP_FLASH`). `scale`
   * stretches the whole sequence in time - 1 is real time, and the debug replay
   * runs it slower so a software-rendered frame can land inside it.
   */
  let ripple: {
    ids: number[];
    startMs: number;
    spec: RippleSpec;
    flash: FlashSpec | null;
    kind: MilestoneKind;
    row: number;
    scale: number;
  } | null = null;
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

  /**
   * Start a milestone's celebration. One at a time, in the order the milestone
   * covers: the row sweeps its own slots, the combo its group's rows, the
   * cabinet its block's bays. All three are the same curve at a different
   * scale; only the combo carries the outline flash as well.
   *
   * `skip` is the tape the player is holding, which is not in a slot yet. That
   * is the only thing the model's order and the visible board disagree about,
   * and dropping it keeps every tape's order equal to its slot order.
   */
  const startRipple = (
    kind: MilestoneKind,
    row: number,
    nowMs: number,
    skip: number | null,
    scale = 1,
  ): void => {
    if (kind === 'row') {
      ripple = { ids: seatedIn([row], skip), startMs: nowMs, spec: ROW_RIPPLE, flash: null, kind, row, scale };
    } else if (kind === 'combo') {
      const group = ROWS[row]?.group;
      const rows = ROWS.filter((entry) => entry.group === group).map((entry) => entry.index);
      ripple = {
        ids: seatedIn(rows, skip),
        startMs: nowMs,
        spec: GROUP_FLASH,
        flash: GROUP_FLASH,
        kind,
        row,
        scale,
      };
    } else {
      const block = CABINET_BLOCKS.find((entry) => entry.rows.includes(row));
      ripple = {
        ids: seatedIn(block?.rows ?? [row], skip),
        startMs: nowMs,
        spec: CABINET_RIPPLE,
        flash: null,
        kind,
        row,
        scale,
      };
    }
  };

  const advanceRipple = (nowMs: number): void => {
    if (ripple === null) return;
    const elapsed = (nowMs - ripple.startMs) / ripple.scale;
    for (let order = 0; order < ripple.ids.length; order += 1) {
      const id = ripple.ids[order];
      const world = seatOf(id);
      if (world === null) continue;
      const lift = rippleOffset(elapsed, order, ripple.spec);
      const matrix = poseFor('seated', { x: world.x, y: world.y + lift, z: world.z });
      pools.writeMatrix(id, matrix);
      if (ripple.flash === null) continue;
      // The outline rides the body it outlines, so it cannot drift off its tape.
      const level = flashLevel(elapsed, order, ripple.flash);
      if (level <= 0) {
        pools.writeOutline(id, null);
      } else {
        outlineColor.copy(OUTLINE_WARM).lerp(OUTLINE_INK, level);
        pools.writeOutline(id, matrix, outlineColor);
      }
    }
    // A combo runs until both the lift and the flash are done; the flash is the
    // longer of the two, which is why the group's celebration is 1,140 ms.
    const length = ripple.flash === null
      ? rippleDuration(ripple.ids.length, ripple.spec)
      : Math.max(rippleDuration(ripple.ids.length, ripple.spec), flashDuration(ripple.ids.length, ripple.flash));
    if (elapsed >= length) {
      const done = ripple.ids;
      const flashed = ripple.flash !== null;
      ripple = null;
      for (const id of done) {
        syncInstance(id);
        if (flashed) pools.writeOutline(id, null);
      }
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

  /**
   * T9.4: the surface a tape came to rest on, from where it landed. `surfaceId`
   * is what the achievement input reads, and it was only ever written by the
   * loader — so a tape carried off the floor onto the desk went on counting as
   * on the floor for the rest of the session.
   */
  const restSurfaceId = (matrix: THREE.Matrix4, supportId: number | null): string => {
    if (supportId !== null) return board.tapes[supportId]?.surfaceId ?? 'floor';
    const point = new THREE.Vector3().setFromMatrixPosition(matrix);
    const under = surfaceUnder([...SURFACES, ...ownedSkillSurfaces()], { x: point.x, z: point.z }, point.y);
    return under?.id ?? 'floor';
  };

  const interaction = installInteraction({
    camera,
    dom: renderer.domElement,
    tapes,
    writePose: writeVisibleTapePose,
    // T4.3b: the cart and the second tray are surfaces only while they are
    // owned, read per drop so a purchase mid-session takes effect at once.
    extraSurfaces: () => ownedSkillSurfaces(),
    centerAim: playerControls ? centerAim : undefined,
    onLooseRest: (id, matrix, supportId) => {
      // Where it landed is part of its state, and the pose write is what puts
      // that state in the save, so it is set before the pose is recorded.
      const resting = board.tapes[id];
      if (resting) resting.surfaceId = restSurfaceId(matrix, supportId);
      recordLoosePose(id, matrix, supportId);
      tapePhysics?.put(id, matrix);
    },
    releaseLoose: (id, matrix, direction) => {
      if (!tapePhysics) return false;
      const launch = direction ? {
        velocity: direction.clone().multiplyScalar(4.8).add(new THREE.Vector3(0, 0.55, 0)),
        spin: new THREE.Vector3(-direction.z, 0.35, direction.x).multiplyScalar(4.4),
      } : undefined;
      tapePhysics.put(id, matrix, false, false, launch);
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
    desk: playerControls ? undefined : { centre: { x: -1.7, y: 0.82, z: -1.5 }, half: { x: 1.35, z: 0.6 } },
    isSlotFree: slotFree,
    canFile,
    // Arm's length for a body, the diagnostic allowance for a preset camera.
    reachM: () => reachFor(cameraMode.mode()),
    onUnfile: (id) => {
      // Spine-pull: the tape is loose the moment it is in the air, so the row
      // it came from can be refilled while it is held.
      const before = model.tape(id);
      model.unfile(id);
      // T4.4/R9(b): the unfile seam. Second Thoughts lives here and nowhere
      // else — a tape pulled out of a row whose label did not match is a
      // misfile he noticed.
      actLog.unfile({
        tapeId: id,
        wasMisfiled: before !== null && before.state === 'shelved' && !before.correct,
      });
      for (const entry of earnNow()) hud.achievement(entry);
      markDirty();
    },
    onRestore: (id, row, slot) => {
      const ok = model.restore(id, row, slot);
      if (ok) {
        syncInstance(id);
        registerShelvedTape(id);
        markDirty();
      }
      return ok;
    },
    onFile: (id, row, slot) => {
      const outcome = model.file(id, row, slot);
      let fired: AchievementEntry[] = [];
      if (outcome.ok) {
        loosePoses.delete(id);
        syncInstance(id);
        registerShelvedTape(id);
        // T4.4/R9(a): every successful filing is a trigger, whether or not it
        // completed anything; a milestone is a subset of this path. The carry is
        // measured from where he stood when he picked the tape up to where he
        // stands as it goes in, which is the distance he actually carried it.
        const pickup = pickedUpAt.get(id);
        const from = provenance.get(id) ?? 'hand';
        pickedUpAt.delete(id);
        provenance.delete(id);
        const here = walker.position();
        const rowComplete = model.rowState(row).complete;
        actLog.file({
          tapeId: id,
          row,
          slot,
          correct: !outcome.misfile,
          rowComplete,
          rowTapes: rowComplete ? rowOccupants(row) : undefined,
          from,
          trayLoad: from === 'tray' ? trayLoad : null,
          carryM: pickup ? Math.hypot(here.x - pickup.x, here.z - pickup.z) : 0,
        });
        fired = earnNow();
        markDirty();
      }
      // T2.6: the model decides that a milestone happened; the page only says
      // so. Each kind has its own sound and its own banner class, and the model
      // records each one once (model.ts `recordMilestones`), so a row cannot
      // chime twice however often it is broken and rebuilt.
      const skip = playerControls ? id : null;
      const named = new Set<string>();
      for (const kind of outcome.milestones) {
        // T4.3a: one spool per finished row. T9.1: paying is a set membership
        // test rather than an increment, so this is safe however often it runs
        // and whoever else pays the same row — the debug door's `fileTape` does
        // not come through here, and it does not need to.
        if (kind === 'row') record.paidRows = payRow(record, row).paidRows;
        // R10: an achievement that arrived with this milestone puts its name on
        // the banner's first line and keeps the kind's class.
        const entry = fired.find((candidate) => candidate.kinds?.includes(kind));
        if (entry) named.add(entry.id);
        // T8.1: a row can complete with an unrepaired tape in it. The lenient
        // rule reads as a bug unless the player is told, so the banner says it
        // in words the moment it happens. (A mark that stays on the row itself
        // is still owed; this is the first half of that.)
        const untidy = kind === 'row' && !model.rowState(row).tidy;
        // T9.5: a finished row is what pays, so the banner says so. The earning
        // is the second line, whatever else that line is carrying.
        // The second line is a sentence, not a suffix: when a row pays but has
        // nothing else to say, the line is "+1 spool" rather than a separator
        // with nothing in front of it.
        const earned = kind === 'row' ? '+1 spool' : '';
        const said = entry ? entry.line : untidy ? 'A tape in it still needs the bench' : '';
        const line = [said, earned].filter((part) => part !== '').join(' · ');
        hud.milestone(kind, entry || line
          ? { name: entry ? entry.name : 'Row finished', line }
          : undefined);
        achievements.push(kind === 'row' ? 'chime' : kind === 'combo' ? 'arpeggio' : kind === 'job' ? 'job' : 'cabinet');
        if (reducedMotion() || kind === 'job') continue;
        startRipple(kind, row, performance.now(), skip);
      }
      // R11's other half: an entry with no milestone of its own still gets a
      // banner, with its own class and its own two lines.
      for (const entry of fired) {
        if (named.has(entry.id)) continue;
        hud.achievement(entry);
      }
      return outcome.ok;
    },
    onTrayChange: (state) => {
      if (leftHand) leftHand.update(state);
      else hud.tray(state, (id) => String(id));
      // T4.4/R9(c): the tray is the third trigger, and Three to Fix lives here.
      const filled = state.slots.filter((id) => id !== null).length;
      if (filled > 0 && trayWasEmpty) trayLoad += 1;
      trayWasEmpty = filled === 0;
      for (const entry of earnNow()) hud.achievement(entry);
      markDirty();
    },
    onTrayEnter: (id) => {
      tapePhysics?.take(id);
      model.unfile(id);
      board.tapes[id].supportId = null;
      if (leftHand) sfx.play('tape-pickup', 0.65);
    },
    onTrayHint: (text) => hud.hint(leftHand && text === 'tray full' ? 'Left hand full' : text),
    trayCanFile: canFile,
    trayCanEnter: (id) => model.tape(id) !== null,
    onDragStart: (id, from) => {
      tapePhysics?.take(id);
      if (playerControls) sfx.play('tape-pickup', 0.75);
      input.send({ type: 'click', onTape: true });
      // T4.4: which way this tape came in, and where he was standing when he
      // picked it up. Both are consumed by the filing.
      provenance.set(id, from === 'tray' ? 'tray' : 'hand');
      const at = walker.position();
      pickedUpAt.set(id, { x: at.x, z: at.z });
    },
    onDragEnd: () => input.send({ type: 'release', target: 'none' }),
  });

  const requestLookLock = (): void => {
    if (playerControls) canvas.focus({ preventScroll: true });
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
  let jumpRequested = false;
  const onKeyDown = (event: KeyboardEvent): void => {
    if (tuning?.contains(event.target) && event.key !== 'Escape') return;
    if (notebookOpen) {
      // Plan 6: Esc closes the notebook before it cancels a drag, and nothing
      // typed while it is open collects or files behind the page. Walking is not
      // typing: he can always walk, and walking out of the reach closes it.
      if (event.key === 'Escape') {
        closeNotebook();
        return;
      }
      if (notebook?.contains(event.target)) return;
      // M still mutes: it is not collecting or filing, and a book in the way
      // should not be the reason he cannot silence the room.
      if (event.code !== 'KeyW' && event.code !== 'KeyA' && event.code !== 'KeyS' && event.code !== 'KeyD' && event.code !== 'KeyM') return;
    }
    // R17: M is mute. It writes the flag, never a slider, so the five levels he
    // set are untouched and unmuting returns to exactly what he had.
    if (event.code === 'KeyM' && tuning && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
      tuning.setMuted(!tuning.muted());
      markDirty();
      return;
    }
    if (playerControls && event.key === 'Escape') {
      interaction.cancelHeldTape();
      setCenterAim(false);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
    // R17: M is mute. It writes the flag, never a slider, so the five levels he
    // set are untouched and unmuting returns to exactly what he had.
    if (event.code === 'KeyM' && tuning && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
      tuning.setMuted(!tuning.muted());
      markDirty();
      return;
    }
    if (cameraMode.mode() !== 'player') return;
    if (event.code === 'Space' && playerControls && !event.altKey && !event.ctrlKey && !event.metaKey) {
      if (event.target instanceof Element && event.target.closest('button, input, textarea, select, a, [contenteditable]')) return;
      event.preventDefault();
      if (!event.repeat) jumpRequested = true;
    }
    if (playerControls && centerAim() && event.code === 'KeyQ') {
      if (tapePhysics && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
        interaction.throwHeldTape();
      }
      return;
    }
    if (leftHand && centerAim() && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey &&
        interaction.dragState().phase === 'idle') {
      if (event.code === 'KeyE') {
        // The notebook answers first: it is furniture, and at that table there is
        // no tape behind the crosshair.
        if (notebookAim() && openNotebook()) return;
        const id = interaction.hovered();
        if (id !== null) interaction.trayLoad(id);
        return;
      }
      const slot = event.code.startsWith('Digit') ? Number(event.code.slice(5)) - 1 : -1;
      if (slot >= 0 && slot < TRAY_SLOTS) {
        interaction.trayDragOut(slot, 0, 0);
        return;
      }
    }
    keys.add(event.code);
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    keys.delete(event.code);
  };
  const onMouseMove = (event: MouseEvent): void => {
    if (cameraMode.mode() !== 'player') return;
    const locked = document.pointerLockElement === canvas;
    const draggingToLook = centerAim() && (event.buttons & 2) !== 0;
    if (!locked && !draggingToLook) return;
    const sensitivity = tuning?.sensitivity() ?? 1;
    walker.look(event.movementX * sensitivity, event.movementY * sensitivity);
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
    jumpRequested = false;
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

  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') writeNow();
  };
  document.addEventListener('visibilitychange', onVisibility);

  const onResize = (): void => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    ink.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const physicsReady = (playerControls ? import('../three/tape-physics')
    .then(({ createTapePhysics }) => createTapePhysics(physicsBoxes, { x: TAPE_D, y: TAPE_W, z: TAPE_H }))
    .then((physics) => {
      if (gameDisposed) {
        physics.dispose();
        return;
      }
      tapePhysics = physics;
      physicsBoxCount = physicsBoxes.length;
      // The tray is restored here rather than earlier: a tray tape is taken out
      // of the world, so the bodies have to exist first.
      for (const id of options.save?.run.tray ?? []) {
        if (id !== null) interaction.trayLoad(id);
      }
    })
    .catch((error: unknown) => {
      for (const tape of board.tapes) syncInstance(tape.id);
      console.warn('Could not start tape physics.', error);
    }) : Promise.resolve())
    .then(() => {
      // R9(d): a seam counts as an act only once the room is the room he left.
      // The tray restored above is a restore, not a tray change, so nothing it
      // announced may earn anything.
      achievementsLive = true;
    });

  const onPhysicsPose = (id: number, matrix: THREE.Matrix4): void => {
    recordLoosePose(id, matrix, null);
    writeVisibleTapePose(id, matrix);
    interaction.refreshTapePosition(id);
  };
  const onPhysicsImpact = (
    sound: 'tape-clack' | 'tape-impact', force: number, at: { x: number; y: number; z: number },
  ): void => {
    if (openingImpactMuteMs > 0) {
      openingImpactMuteMs = Math.max(openingImpactMuteMs, 350);
      return;
    }
    const distanceSquared = (at.x - camera.position.x) ** 2 +
      (at.y - camera.position.y) ** 2 + (at.z - camera.position.z) ** 2;
    const strength = Math.min(1, 0.84 * (force / 0.24) ** 0.62);
    sfx.play(sound, strength / (1 + 0.12 * distanceSquared), strength);
    armSettleSave();
  };
  const timer = new THREE.Timer();
  timer.connect(document);
  renderer.setAnimationLoop((frameTime) => {
    playSeconds += Math.min(frameTime, MAX_STEP_MS) / 1000;
    timer.update(frameTime);
    const now = performance.now();
    const dt = Math.min(timer.getDelta() * 1000, MAX_STEP_MS);
    const opening = nextLaunch < openingQueue.length || openingImpactMuteMs > 0;
    // Advance both the release schedule and physics on the same intro clock.
    const physicsDt = opening ? Math.min(dt, 1_000 / 60) : dt;
    if (tapePhysics && handle.ready && nextLaunch < openingQueue.length) {
      launchClock += physicsDt;
      if (launchClock >= 55) {
        launchClock %= 55;
        const batch = openingQueue.slice(nextLaunch, nextLaunch + 9);
        for (const tape of batch) {
          const x = tape.x + launchRandom.jitter(0.012);
          const y = ROOM.height - 0.34 - launchRandom.range(0, 0.15);
          const z = tape.z + launchRandom.jitter(0.012);
          const blocked = recentLaunches.some((entry) => {
            const other = loosePoses.get(entry.id)?.elements;
            return Math.hypot(x - (other?.[12] ?? entry.x), y - (other?.[13] ?? entry.y), z - (other?.[14] ?? entry.z)) < 0.19;
          });
          if (blocked) {
            openingQueue.push(tape);
            continue;
          }
          recentLaunches.push({ id: tape.id, x, y, z });
          if (recentLaunches.length > 100) recentLaunches.shift();
          const pose = poseFor('loose', { x, y, z }, launchRandom.jitter(Math.PI));
          pose.multiply(new THREE.Matrix4().makeRotationX(launchRandom.jitter(0.7)));
          writeVisibleTapePose(tape.id, pose);
          tapePhysics.put(tape.id, pose, false, false, {
            velocity: { x: launchRandom.jitter(0.36), y: -0.25, z: launchRandom.jitter(0.36) },
            spin: { x: launchRandom.jitter(3.4), y: launchRandom.jitter(3.4), z: launchRandom.jitter(3.4) },
          });
        }
        nextLaunch += batch.length;
        // The final wave still has to fall before the room can go quiet.
        if (nextLaunch === openingQueue.length) openingImpactMuteMs = 1_250;
      }
    }
    tapePhysics?.step(physicsDt, onPhysicsPose, nextLaunch < openingQueue.length ? undefined : onPhysicsImpact, opening);
    openingImpactMuteMs = Math.max(0, openingImpactMuteMs - physicsDt);
    if (fanRotor) fanRotor.rotation.y = (fanRotor.rotation.y + dt * 0.0036) % (Math.PI * 2);
    if (cameraMode.mode() === 'player') {
      const forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
      const strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      walker.step({ forward, strafe, crouch: playerControls && keys.has('KeyC'), jump: jumpRequested }, dt);
      if (dt > 0) jumpRequested = false;
      // The bench answers when he stands there: the lens eases to the close-up
      // and back, and the camera's position never leaves his eye.
      const here = walker.position();
      const distance = Math.hypot(here.x - MAT.x, here.z - MAT.z);
      if (benchSuppressed && distance > BENCH_REACH_M + REACH_HYSTERESIS_M) benchSuppressed = false;
      const wasAtBench = atBench;
      atBench = benchSuppressed || here.y > 0.55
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
      syncBench();
      if (notebookOpen && Math.hypot(here.x - NOTEBOOK_AT.x, here.z - NOTEBOOK_AT.z) > NOTEBOOK_REACH_M + REACH_HYSTERESIS_M) {
        closeNotebook();
      }
      const wanted = atBench ? BENCH_FOV : PLAYER_FOV;
      const t = Math.min(1, (now - fovT0) / ZOOM_MS);
      fov = fovFrom + (wanted - fovFrom) * t;
      walker.applyTo(camera, fov);
    }
    updateRowTabs();
    if (centerAim()) interaction.updateCenteredAim(now);
    interaction.update(now);
    const hoverId = centerAim() ? interaction.hovered() : null;
    hoverOutline.visible = hoverId !== null;
    if (hoverId !== null) {
      tapes.getMatrixAt(hoverId, hoverOutline.matrix);
      hoverOutline.matrixWorldNeedsUpdate = true;
    }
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
    achievements.tick(now);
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
      eyeY: walker.eye().y,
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
      document.removeEventListener('visibilitychange', onVisibility);
      if (saveTimer !== null) clearTimeout(saveTimer);
      if (settleTimer !== null) clearTimeout(settleTimer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerup', restoreCursor);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvas.removeEventListener('pointerdown', onBenchDown);
      canvas.removeEventListener('pointermove', onBenchMove);
      canvas.removeEventListener('pointerup', onBenchUp);
      canvas.removeEventListener('pointerdown', onRightClick);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      interaction.dispose();
      hoverOutline.geometry.dispose();
      hoverOutline.material.dispose();
      matchAtlas.dispose();
      aimDot.remove();
      slotMarker.remove();
      input.dispose();
      notebook?.dispose();
      leftHand?.dispose();
      hud.dispose();
      renderer.domElement.removeEventListener('pointerdown', sfx.unlock);
      tuning?.dispose();
      sfx.dispose();
    },
  };

  if (playerControls) {
    handle.setPlayerCamera();
    setCenterAim(true);
  }

  // --- The skills (T4.3a/b) -------------------------------------------------
  //
  // What he owns, the surfaces that exist because of it, and the one way a
  // purchase happens. The ledger's arithmetic lives in `skills.ts`; this owns
  // the live record and the room's reaction to it.
  const ownedSkills = (): OwnedSkills => ({
    cart: isUnlocked(record, 'cart'),
    'far-tray': isUnlocked(record, 'far-tray'),
    lamp: isUnlocked(record, 'lamp'),
  });

  const ownedSkillSurfaces = () => SKILL_SURFACES.filter((surface) => record.unlocked[surface.id] === true);

  /** Rebuild the bought props. Called once at boot and after every purchase. */
  const applySkills = (): void => {
    if (skillProps) {
      room.group.remove(skillProps);
      skillProps.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material.dispose();
      });
      skillProps = null;
    }
    skillProps = buildSkillProps(ownedSkills());
    // The room's own traversal ran before this group existed, so it takes the
    // same rule itself: everything in the room receives the sun's shadow.
    skillProps.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) mesh.receiveShadow = true;
    });
    room.group.add(skillProps);
    // The props are in the room now, so the walker and the physics world take
    // them: the player cannot walk through the cart, and a tape let go over its
    // top lands on it instead of falling through (T9.2).
    buildColliderSets();
    walker.setColliders(colliders);
    if (tapePhysics && physicsBoxes.length > physicsBoxCount) {
      tapePhysics.addBoxes(physicsBoxes.slice(physicsBoxCount));
      physicsBoxCount = physicsBoxes.length;
    }
  };

  /**
   * Buy one skill. The only door: the debug surface and (from step 5) the
   * notebook's order book both come through here, so a price can never be
   * argued with in one place and honoured in another.
   */
  const buySkill = (id: string): boolean => {
    const wanted = skillEntry(id);
    // A storage entry with no surface in the room cannot be built, and the flag
    // must not be set first: a purchase that charges and builds nothing is a
    // state he cannot undo. This is a build error, not a player state, so it
    // says so on the console rather than in a hint (T9.3).
    if (wanted && wanted.effect.kind === 'storage' && !hasSkillSurface(wanted.id)) {
      console.warn(`Skill ${wanted.id} has no surface in the room; it is not for sale.`);
      return false;
    }
    const result = purchaseSkill(record, id);
    if (result.outcome !== 'bought') {
      if (result.outcome === 'short') {
        const entry = skillEntry(id);
        const short = `${result.missing} more spool${result.missing === 1 ? '' : 's'}`;
        hud.hint(entry ? `${short} for the ${entry.name.toLowerCase()}` : short);
      }
      return false;
    }
    record.unlocked = result.record.unlocked;
    applySkills();

    const entry = skillEntry(id);
    if (entry) hud.hint(`Bought: ${entry.name}`);
    // T9.5: a purchase is a thing arriving in the room, so it lands with the
    // sound of one rather than only a line of text.
    sfx.play('tape-seat', 0.9);
    // The page he bought from re-renders where he stands, so the row goes from
    // "Buy" to "Owned" without him closing and reopening the book.
    if (notebookOpen && notebook) notebook.show(notebookPages(notebookInput()));
    markDirty();
    return true;
  };

  /**
   * A probe's door: every skill, paid for properly. The income is granted as
   * paid rows rather than as invented flags, because a probe that set `unlocked`
   * by hand would be testing a state the game cannot reach — every row on the
   * board paid is a run that finished, which is reachable.
   */
  const unlockAllSkills = (): void => {
    record.paidRows = ROWS.map((_, index) => index);
    for (const entry of SKILLS) buySkill(entry.id);
    markDirty();
  };

  applySkills();

  // ------------------------------------------------------------ the bench station
  /**
   * T10.4 - the bench, wired. The station is furniture on the bench top and is
   * shown only while a tape is on it. The tape it takes is the first damaged one
   * in the tray, so nothing new has to be carried or stored and the tray stays
   * the hand (D3). What has to be fetched first is a click: the strip for a
   * sticker, the matching marker for a scuff; a rewind's fetch is the tape's own
   * end, which he is already holding, so the session takes it at once rather
   * than asking for a click that would mean nothing.
   */
  const benchTopMesh = room.group.getObjectByName('bench-top');
  const station = benchTopMesh ? buildRepairStation(new THREE.Box3().setFromObject(benchTopMesh)) : null;
  if (station) {
    station.group.visible = false;
    room.group.add(station.group);
  }
  let benchRepair: RepairSession | null = null;
  let benchDrag: { last: number } | null = null;

  /** Does this tape still need the bench? Read from the model, which owns the flags. */
  const needsBench = (id: number): boolean => {
    const view = model.tape(id);
    if (!view) return false;
    return tapeNeedsRepair({ defect: view.defect, repaired: view.repaired });
  };

  /** Where an object is on screen, in normalized device coordinates, for hit tests. */
  const screenPoint = (object: THREE.Object3D): THREE.Vector2 => {
    const world = new THREE.Vector3();
    object.getWorldPosition(world);
    world.project(camera);
    return new THREE.Vector2(world.x, world.y);
  };
  const ndcOf = (event: PointerEvent): THREE.Vector2 => {
    const rect = canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
  };

  /** Take the tape off the spindle. A mended tape is marked repaired here, once. */
  const endBenchRepair = (mended: boolean): void => {
    const session = benchRepair;
    benchRepair = null;
    benchDrag = null;
    if (station) station.group.visible = false;
    if (!mended || !session) return;
    if (model.markRepaired(session.tapeId)) {
      // The cassette carries its own flag: the save writes it and the damaged
      // count reads it, so it is set here too. One tape, one state, two views.
      const cassette = board.tapes[session.tapeId];
      if (cassette) cassette.repaired = true;
      sfx.play('tape-seat', 0.9);
      hud.hint('Mended');
      markDirty();
    }
  };

  /** Keep the station in step with where he is standing and what is in the tray. */
  const syncBench = (): void => {
    if (!station) return;
    if (!atBench) {
      if (benchRepair) endBenchRepair(false);
      return;
    }
    if (benchRepair) {
      applyBenchView(station, benchView(benchRepair));
      return;
    }
    // Only tapes in his hand can go on the spindle: the tray is the hand (D3),
    // so a damaged tape on a shelf or the floor is not a candidate however
    // squarely it is aimed at. Among the hand's tapes, the one under the
    // crosshair wins, so two damaged tapes is a choice rather than a coin toss;
    // with none aimed at it falls back to the tray's own order.
    const inHand = interaction.trayState().slots.filter((id): id is number => id !== null && needsBench(id));
    if (inHand.length === 0) return;
    if (centerAim()) interaction.setPointer(0, 0);
    const aimed = centerAim() ? interaction.hovered() : null;
    const slot = aimed !== null && inHand.includes(aimed) ? aimed : inHand[0];
    const tape = board.tapes[slot];
    const view = model.tape(slot);
    if (!tape || !view) return;
    const started = beginBenchRepair(
      { id: slot, defect: view.defect, repaired: view.repaired, colourId: tape.colorId },
      atBench,
    );
    if (!started) return;
    benchRepair = started.needs === 'loose-end' ? fetchAtBench(started, { kind: 'loose-end' }).session : started;
    station.group.visible = true;
    applyBenchView(station, benchView(benchRepair));
  };

  const onBenchDown = (event: PointerEvent): void => {
    if (!benchRepair || !station) return;
    const at = ndcOf(event);
    const spindle = screenPoint(station.spindle);
    for (let index = 0; index < station.markers.length; index += 1) {
      if (at.distanceTo(screenPoint(station.markers[index])) < 0.07) {
        const offered = fetchAtBench(benchRepair, { kind: 'marker', colourId: index });
        benchRepair = offered.session;
        if (offered.outcome === 'wrong-colour') hud.hint('That marker does not match');
        applyBenchView(station, benchView(benchRepair));
        return;
      }
    }
    if (at.distanceTo(screenPoint(station.stickers)) < 0.09) {
      benchRepair = fetchAtBench(benchRepair, { kind: 'sticker' }).session;
      applyBenchView(station, benchView(benchRepair));
      return;
    }
    const knob = station.crank.getObjectByName('repair-crank-knob') ?? station.crank;
    if (benchView(benchRepair).crankLive && at.distanceTo(screenPoint(knob)) < 0.12) {
      benchDrag = { last: Math.atan2(at.y - spindle.y, at.x - spindle.x) };
      canvas.setPointerCapture?.(event.pointerId);
    }
  };

  const onBenchMove = (event: PointerEvent): void => {
    if (!benchRepair || !station || !benchDrag) return;
    const at = ndcOf(event);
    const spindle = screenPoint(station.spindle);
    const knob = station.crank.getObjectByName('repair-crank-knob') ?? station.crank;
    const radius = screenPoint(knob).distanceTo(spindle);
    const angle = Math.atan2(at.y - spindle.y, at.x - spindle.x);
    let delta = angle - benchDrag.last;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    benchDrag.last = angle;
    if (!(radius > 0) || delta === 0) return;
    // The knob's own circumference is the turn: the arc he swept, in pixels.
    benchRepair = crankTurn(benchRepair, Math.abs(delta) * radius, radius);
    applyBenchView(station, benchView(benchRepair));
    if (benchView(benchRepair).done) endBenchRepair(true);
  };

  const onBenchUp = (event: PointerEvent): void => {
    benchDrag = null;
    if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  };
  canvas.addEventListener('pointerdown', onBenchDown);
  canvas.addEventListener('pointermove', onBenchMove);
  canvas.addEventListener('pointerup', onBenchUp);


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
      ...(!playerControls ? [['desk', room.group.getObjectByName('desk-top') as THREE.Object3D] as const] : []),
    ]),
    setCamera,
    colliders: () => walker.colliders().length,
    save: {
      loaded: () => Boolean(options.save),
      rejected: () => options.saveRejected ?? null,
    },
    game: {
      fileTape: (id, row, slot) => model.file(id, row, slot).ok,
      unfileTape: (id) => model.unfile(id).ok,
      loadTray: (ids) => ids.every((id) => interaction.trayLoad(id) !== 'refused'),
      state: () => ({
        mode: atBench ? 'bench' : 'walk',
        repair: { phase: 'idle', tapeId: null, progress: 0 },
        skills: Object.fromEntries(
          skillStates(record).map((state) => [
            state.entry.id,
            { unlocked: state.unlocked, cost: state.entry.cost, affordable: state.affordable },
          ]),
        ),
        spools: { earned: spoolsEarned(record), balance: spoolsBalance(record) },
      }),
      // The celebration at a slower speed, so a frame can be taken inside it:
      // the sandbox renders this room in software at well under one frame a
      // second, and a 1,140 ms sequence starts and finishes between two frames.
      // Same curves, same colours, same lift - only the clock is stretched.
      buySkill,
      unlockAllSkills,
      openNotebook: (page) => openNotebook(page as NotebookPageId | undefined),
      replayCelebration: (row, speed = 1) => {
        if (!ROWS[row]) return false;
        startRipple('combo', row, performance.now(), null, Math.max(1, speed));
        return true;
      },
    },
  });

  (window as unknown as { __shell: Shell }).__shell = handle;
  (window as unknown as { __booted: boolean }).__booted = true;
  // Ready once the window is the real one, so no capture or measurement lands
  // on a half-built window (LESSONS 6).
  void Promise.all([sky, poster, clock, physicsReady]).then(() => {
    handle.ready = true;
  });
  return handle;
}
