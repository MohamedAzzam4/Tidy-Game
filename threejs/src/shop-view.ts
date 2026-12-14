import { SHOP_LAYOUT } from './three/shop-layout';
/**
 * Step 2, phase 1: the shop as a page of its own, `?shop=1`.
 *
 * This is the shop beside the old room, not instead of it. The game page still
 * boots the old room and the old board; this page boots the new shell, the five
 * cabinets and the props, and lets the reviewer stand in them and photograph
 * them. Phase 2 moves the board onto the cabinets and retires the old room.
 *
 * It is deliberately thin: no ink pass yet (phase 3 replaces the rig and adds
 * it), no board, no tapes. What it proves is that the geometry, the derivation
 * and the walk colliders hold together on the real page at the real size.
 */

import * as THREE from 'three';
import { CABINETS, DEFAULT_SHOP_FORMATS, SHOP_ENABLED, SHOP_ROOM, cabinetId, slotWorld, type Cabinet } from './three/cabinets';
import { checkOneToOne, planCabinetSlots, tapesFromSlots, type BoardPlan, type PlannedRow, type PlannedSlot } from './three/board';
import type { ShopJob } from './game/shop-job';
import { CassettePools } from './three/cassettes';
import { formatOf } from './three/formats';
import { buildAtlas, labelCellOffset, labelMaterial, shellColor } from './three/materials';
import { SHOP_SPAWN } from './three/shop-room';
import { createShopScene, createTapeIndex } from './three/shop-scene';
import { createModel } from './game/model';
import { shopBoard, shopModelOptions } from './game/shop-worldgen';
import { arrive, drop as dropTape, emptyInventory, locationOf, pickUp, seat as seatTape, seatsOf, takeFromCarry, unseat } from './game/shop-inventory';
import { beginBenchRepair, crankTurn, fetchAtBench } from './game/bench';
import { isRepaired } from './game/repair';
import { commitDelivery, initialDeliveryState, jobProgress, planDelivery, rowComplete, type DeliveryState } from './game/shop-job';
import { outstandingIn, seatedIn } from './game/shop-inventory';
import { installNotebook } from './three/notebook-view';
import { notebookPages, openingPage, type NotebookPage } from './game/notebook';
import { buySkill, ledgerOf, noteOpenCabinets, payCompletedRows, sessionNotebook, type SessionBoard } from './game/shop-session';
import type { ShopRecord, ShopRun } from './game/shop-save';
import { createWalker } from './three/player';
import { makeShopProxy, partitionShopLod, SHOP_LOD_INTERVAL_MS } from './three/shop-lod';
import { PLAYER_FOV } from './three/layout';

function meshTriangles(mesh: THREE.Mesh): number {
  return (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
}

export interface ShopCamera {
  name: string;
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

/**
 * The six cameras the plan proposes (section 14.2). He names them; these are the
 * positions and the framing, and every one stands on the facing side of what it
 * frames.
 */
/**
 * P03b: one way to name a camera, so an address, a key and the handle all find
 * the same frame. The layout names its six `01_entry` .. `06_overview`, and a
 * person types `?camera=entry`; the capture-only `07_row` is asked for as
 * `row`. So a match is the full name, the name without its ordinal, or a
 * prefix of either.
 */
export const findShopCamera = (wanted: string): ShopCamera | null => {
  const bare = (name: string): string => name.replace(/^\d+_/, '');
  const match = (name: string): boolean =>
    name === wanted || bare(name) === wanted || name.startsWith(wanted) || bare(name).startsWith(wanted);
  return SHOP_CAMERAS.find((view) => match(view.name)) ?? null;
};

export const SHOP_CAMERAS: readonly ShopCamera[] = [
  ...SHOP_LAYOUT.cameras,
  // Capture-only: close enough to read one row of tapes and its placard. The
  // plan's six are above; this is the frame that proves the board is on the
  // cabinets rather than a seventh approved camera.
  { name: '07_row', position: [-2.15, 1.72, -3.10], lookAt: [-3.65, 1.72, -3.10], fov: 60 },
];

export interface ShopHandle {
  ready(): boolean;
  /** P03c: the game's own state, in the play route only. */
  game?: {
    progress(): { correct: number; total: number; misfiles: number; filed: number };
    milestones(): { rows: number; combos: number; cabinets: number; jobComplete: boolean };
    /** Lift a seated tape into the hand. */
    pick(homeKey: string): boolean;
    /** File the held tape into a slot. */
    place(homeKey: string, destinationKey: string): boolean;
    /** Where a tape is: seated, held, or absent. */
    where(homeKey: string): string | null;
    /** Bring the next delivery, if the shop owes one. Answers what arrived. */
    deliver(): readonly string[];
    /** How many cabinets are open and what has been issued. */
    delivery(): { openCount: number; issued: number[] };
    /** The tapes waiting on the intake table, in delivery order. */
    pending(): string[];
    /** Put the held tape down on the floor at the player's feet. */
    drop?(homeKey: string): boolean;
    /** Put the held tape back where it came from. */
    release?(): boolean;
    /** Where the pointer is aiming, for the evidence run. */
    aim?(): string | null;
    /** Is the player within the bench's own reach of the bench? */
    atBench?(): boolean;
    /** Mend the tape in hand at the bench. */
    repair?(homeKey: string): { ok: boolean; reason?: string };
    /** The tape the pointer is over, for the evidence run. */
    underPointer?(): string | null;
    /** P03c: pay what is finished and note what is open. Safe to call any time. */
    settle?(): void;
    /** P03c: the label group a tape belongs to, for an evidence run that files it. */
    groupOf?(homeKey: string): number | null;
    /** P03c: whether a tape still needs the bench, so a run can find one without lifting every tape. */
    needsRepair?(homeKey: string): boolean;
    /** P03c: where every tape in the world is, as the record stores it. */
    seats?(): { homeKey: string; destinationKey: string }[];
    /** P03c: the delivery view's own answers, so a refusal can be read rather than guessed. */
    deliveryDebug?(): {
      openCount: number;
      cabinet: string;
      outstanding: number;
      seated: number;
      rowsMatch: boolean;
      rows: { rowKey: string; group: number; complete: boolean; filled: number; correct: number; unsound: number }[];
    };
    /** P03c: the notebook, the ledger and the unlocks, from the same record. */
    notebook?: {
      atNotebook(): boolean;
      open(): boolean;
      close(): void;
      isOpen(): boolean;
      page(): string | null;
      pages(): NotebookPage[];
      buy(id: string): string;
      ledger(): { rows: number; ceiling: number; spent: number; available: number };
      openCount(): number;
      paid(): string[];
      owned(): string[];
    };
  };
  /** P03b: the frame instrumentation the evidence run reads. */
  instrument?: {
    /** Move a tape to a world point and answer the matrix the pool now holds. */
    move(homeKey: string, x: number, y: number, z: number): boolean;
    /** The box the pool reports for a tape's instance, from its own matrix. */
    boxOf(homeKey: string): { min: [number, number, number]; max: [number, number, number] } | null;
    /** How many canvases this page has. One, always. */
    canvases(): number;
    /** How many of this page's own listeners are still attached. */
    listeners(): number;
    /** Where a tape appears on screen, so an evidence run can click it. */
    screenPointOf(homeKey: string): { x: number; y: number } | null;
    /** Stand the player somewhere, for framing a shot. */
    standAt(x: number, z: number): void;
    /** Where a slot is in the room, so a run can frame one. */
    slotPointOf(homeKey: string): { x: number; y: number; z: number } | null;
    /** Where a slot appears on screen, so a run can click it. */
    slotScreenPointOf(homeKey: string): { x: number; y: number } | null;
    /** Where a tape is in the room. */
    worldPointOf(homeKey: string): { x: number; y: number; z: number } | null;
    /**
     * Point the diagnostic camera at a tape, the same way a preset does. It is a
     * camera move for evidence, not an input bypass: the click that follows is a
     * real pointer event through the real raycast.
     */
    lookAtPoint(x: number, y: number, z: number): void;
    /**
     * Frame one row at its own height, level with it, from `distance` in front.
     * The walker's eye is 1.62 m, which looks down into a low cabinet and hides a
     * half-filled row behind its lip; this is the capture camera for that.
     */
    frameRow(homeKey: string, distance?: number): boolean;
  };
  /** P03b: the home key to instance mapping, in the game only. */
  tapeIndex?: {
    placed(): number;
    instanceOf(homeKey: string): { formatId: string; instance: number } | null;
    tapeAt(formatId: string, instance: number): string | null;
    handleOf(homeKey: string): number | null;
  };
  cameras(): readonly ShopCamera[];
  setCamera(name: string): boolean;
  /** Where the player stands on the first frame, and what they look at. */
  spawn(): { x: number; z: number; yaw: number };
  /** The camera's live position, so a test can tell walking from a still frame. */
  eye(): { x: number; y: number; z: number };
  drawCalls(): number;
  stats(): { calls: number; triangles: number; meanMs: number };
  board(): {
    tapes: number;
    slots: number;
    placards: number;
    problems: string[];
    sample: {
      tapeY: number;
      tapeTop: number;
      placardY: number;
      placardBottom: number;
      meshMinY: number;
      meshMaxY: number;
    };
  };
  triangles(): number;
  lod(): { near: number; far: number; detailedTrianglesPerTape: number; proxyTrianglesPerTape: number };
  cabinets(): {
    id: string;
    format: string;
    facing: string;
    cupboard: number;
    columns: number;
    shelves: number;
    columnPitch: number;
    shelfPitch: number;
    rows: number;
    slots: number;
    active: boolean;
  }[];
  /** The first slot of each cabinet, so a test can check the world positions. */
  firstSlots(): { format: string; x: number; y: number; z: number }[];
  room(): { halfX: number; halfZ: number; height: number };
}

/**
 * P03b: the same plan shape, derived from the job instead of the catalogue.
 *
 * The preview stocks every slot of every cabinet it shows; the game stocks the
 * job it was given, which is why its rows, their lengths and their groups come
 * from `ShopJob` and not from the cabinets' own geometry. The shape is
 * `BoardPlan` so the stocking loop below is one loop for both routes.
 */
export const planFromJob = (job: ShopJob, cabinets: readonly Cabinet[] = CABINETS): BoardPlan => {
  const rows: BoardPlan['rows'] = [];
  const slots: BoardPlan['slots'] = [];
  job.rows.forEach((row, index) => {
    const cabinetIndex = cabinets.findIndex((cabinet) => cabinetId(cabinet) === row.cabinetId);
    rows.push({
      index,
      format: row.format as PlannedRow['format'],
      group: row.group,
      colorId: row.colorId,
      symbolId: row.symbolId,
      slotStart: slots.length,
      cabinet: { index: cabinetIndex, row: row.bayIndex },
      cabinetId: row.cabinetId,
      bayIndex: row.bayIndex,
      slotCount: row.slotCount,
      rowKey: row.rowKey,
    });
    for (let slot = 0; slot < row.slotCount; slot += 1) {
      slots.push({
        index: slots.length,
        row: index,
        slot,
        format: row.format as PlannedSlot['format'],
        group: row.group,
        homeKey: `${row.rowKey}/${slot}`,
      });
    }
  });
  const perFormat: Record<string, number> = {};
  for (const row of job.rows) perFormat[row.format] = (perFormat[row.format] ?? 0) + row.slotCount;
  return { active: [...new Set(job.rows.map((row) => row.format))] as BoardPlan['active'], rows, slots, perFormat };
};

export interface BootShopOptions {
  /**
   * P03b: the game's route rather than the preview. Walking is on, the preview's
   * stocking controls and layout note are not, and the handle is published as
   * `__SHOP_PLAY__` so the evidence harness can read the same numbers without
   * being able to grant progress through `__SHOP__`.
   */
  play?: boolean;
  /** One line shown in the HUD, from the storage boundary. */
  note?: string;
  /** The job the shop is stocking. Absent in the preview, which shows the catalogue. */
  job?: ShopJob;
  /**
   * P03c: the cabinets this room has. Absent in every shipping route, which get
   * the catalogue's own; the shop-mini fixture passes its two so a whole run
   * fits in one test without the room's other four cabinets existing.
   */
  cabinets?: readonly Cabinet[];
  /**
   * P03c: the live record. Absent in the preview, which has no save; present in
   * the play route, where the notebook, the unlocks and the purchases all read
   * and write this one object.
   */
  record?: ShopRecord;
  /** Called when the session changed the record, so the writer can schedule a flush. */
  onRecordChange?: (record: ShopRecord) => void;
}

export function bootShop(container: HTMLElement, options: BootShopOptions = {}): ShopHandle {
  const play = options.play === true;
  const bootedAt = performance.now();
  /**
   * The job row a slot key belongs to.
   *
   * By equality on the key's own row part, never by prefix: `standard/3/0`
   * starts with `standard/3`, and it also starts with `standard/3` of a row
   * called `standard/31` if you ask the wrong way round. A prefix match put
   * tapes in the wrong row and stopped twelve finished rows from paying.
   */
  const rowOfKey = (key: string): ShopJob['rows'][number] | undefined => {
    const cut = key.lastIndexOf('/');
    if (cut <= 0) return undefined;
    const rowKey = key.slice(0, cut);
    return options.job?.rows.find((row) => row.rowKey === rowKey);
  };
  const rowIndexOfKey = (key: string): number => {
    const row = rowOfKey(key);
    return row === undefined ? -1 : options.job!.rows.indexOf(row);
  };
  // Counted so the evidence run can prove a route that is rebuilt ten times does
  // not leave ten sets of listeners behind.
  let listenerCount = 0;
  const walking = play || Boolean(import.meta.env.DEV && new URLSearchParams(window.location.search).has('layoutPreview'));
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const capture = params?.get('capture') === '1';
  // `rig=1` keeps every light and the shadow pass: the look check, not the
  // placement check.
  const keepRig = params?.get('rig') === '1';
  const bare = params?.get('bare') === '1';
  const query = params;
  const exposureParam = Number(query?.get('exposure'));
  const sunParam = Number(query?.get('sun'));

  // P03b: the room, the rig, the ink pass and the loop come from `shop-scene`,
  // so the preview and the game cannot drift into two renderers or two loops.
  const sceneKit = createShopScene({
    cabinets: options.cabinets,
    container,
    capture,
    keepRig,
    bare,
    exposure: exposureParam,
    sunIntensity: sunParam,
  });
  const { renderer, scene, camera } = sceneKit;

  // Step 2, phase 2: the board, seated on the cabinets. One tape per slot of
  // every active cabinet, at the position `slotWorld` derives, and one placard
  // per group above its bay.
  const cabinetList = options.cabinets ?? CABINETS;
  const formatsParam = params?.get('formats');
  const requested = formatsParam?.split(',');
  const stocked = cabinetList.filter(c => formatsParam === 'all' ||
    (requested ? requested.includes(c.format) : Boolean(c.id) || DEFAULT_SHOP_FORMATS.includes(c.format)));
  // The game stocks the job, and the job's rows carry an index into the whole
  // catalogue, so the whole catalogue is what the loop must index.
  const activeCabinets = options.job ? cabinetList : stocked.length ? stocked : cabinetList;
  const plan = options.job ? planFromJob(options.job, cabinetList) : planCabinetSlots(activeCabinets);
  const active = plan.active;
  const shop = sceneKit.room;
  const pools = new CassettePools({
    capacity: plan.slots.length,
    decals: true,
    formats: active.map((format) => formatOf(format)),
    tapeFormats: plan.slots.map((slot) => slot.format),
  });
  scene.add(pools.group);
  const matrix = new THREE.Matrix4();
  // P03b: in the game every tape is reachable by its home key, both ways, so a
  // pick or a move never has to search the scene for an instance.
  const index = options.job ? createTapeIndex(pools) : null;

  // P03c: the game's own state. The board, the model and the inventory come from
  // the job, so a pick and a placement are counted by the same rules the tests
  // have held since P02 - the render follows the model rather than being a
  // picture of it.
  //
  // The room starts empty. The first batch arrives from the first cabinet's
  // queue and everything else stays queued until the player has filed it, which
  // is the delivery flow the plan asks for rather than a room stocked up front.
  /** Where a lifted tape came from, so Esc can put it back exactly. */
  const origins = new Map<string, string>();
  const game = (() => {
    if (!options.job) return null;
    const built = shopBoard(options.job);
    const model = createModel(built.board, shopModelOptions(options.job));
    const inventory = emptyInventory();
    let delivery: DeliveryState = initialDeliveryState(options.job);
    const groupOf = (key: string): number | undefined =>
      rowOfKey(key)?.group;
    const view = {
      seated: (cabinetId: string) => seatedIn(inventory, cabinetId),
      outstanding: (cabinetId: string) => outstandingIn(inventory, cabinetId),
      rowsMatch: (cabinetId: string) => {
        const cabinet = options.job!.cabinets.find((candidate) => candidate.id === cabinetId);
        if (!cabinet) return false;
        const seats = seatsOf(inventory, groupOf);
        return cabinet.rows.every((row) => rowComplete(row, seats));
      },
      settled: () => true,
    };
    const deliver = (): readonly string[] => {
      const proposal = planDelivery(options.job!, delivery, view);
      if (proposal.kind === 'none') return [];
      const cells = new Map(proposal.keys.map((key, index) => [key, index]));
      if (!arrive(inventory, cells)) return [];
      delivery = commitDelivery(options.job!, delivery, proposal);
      return proposal.keys;
    };
    /**
     * P03c: what the run has on the board, as the record stores it. The model
     * owns which tape is where; this only says so in the record's own shape, so a
     * reload can put the room back rather than starting it over.
     */
    const snapshot = (): Pick<ShopRun, 'openCount' | 'issued' | 'seated'> => ({
      openCount: delivery.openCount,
      issued: Object.fromEntries(options.job!.cabinets.map((cabinet, index) => [cabinet.id, delivery.issued[index] ?? 0])),
      seated: [...inventory.places]
        .filter(([, place]) => place.kind === 'seated')
        .map(([key, place]) => ({ homeKey: key, destinationKey: (place as { homeKey: string }).homeKey })),
    });
    /**
     * Put the room back from a record. Defensive on purpose: a seat the job no
     * longer has is skipped rather than throwing, because a shop that refuses to
     * boot is worse than one that forgets a tape.
     */
    const restore = (record: ShopRecord): void => {
      const issued = options.job!.cabinets.map((cabinet) => record.run.issued[cabinet.id] ?? 0);
      delivery = {
        openCount: Math.min(Math.max(1, record.run.openCount), options.job!.cabinets.length),
        issued,
        pending: null,
      };
      const seatedKeys = new Set<string>();
      for (const pair of record.run.seated) {
        const id = built.idOfKey.get(pair.homeKey);
        if (id === undefined) continue;
        const rowIndex = rowIndexOfKey(pair.destinationKey);
        if (rowIndex < 0) continue;
        const slot = Number(pair.destinationKey.split('/').pop());
        if (!Number.isInteger(slot)) continue;
        const result = model.file(id, rowIndex, slot);
        if (!result.ok) continue;
        inventory.places.set(pair.homeKey, { kind: 'seated', homeKey: pair.destinationKey });
        seatedKeys.add(pair.homeKey);
      }
      // Everything issued and not seated is back on the intake table, in the
      // same order it arrived.
      const cells = new Map<string, number>();
      let cell = 0;
      options.job!.cabinets.forEach((cabinet, index) => {
        for (const key of cabinet.issueOrder.slice(0, issued[index] ?? 0)) {
          if (seatedKeys.has(key) || inventory.places.has(key)) continue;
          cells.set(key, cell);
          cell += 1;
        }
      });
      if (cells.size > 0) arrive(inventory, cells);
    };
    if (options.record) restore(options.record);
    return { built, model, inventory, deliver, delivery: () => delivery, view, snapshot, restore };
  })();
  let seated = 0;
  const transparentTapes: { at: THREE.Vector3; matrix: THREE.Matrix4; group: number }[] = [];
  const transparentPoolIds = plan.slots.filter(slot => slot.format === 'transparent').map(slot => slot.index);
  const facingYaw: Record<string, number> = { '+x': Math.PI / 2, '-x': -Math.PI / 2, '+z': 0, '-z': Math.PI };
  // Diagnostics: `tapes=N` keeps only the bottom N shelves populated, and
  // `placard=magenta` paints the placards so they cannot be mistaken for a tape
  // part. Both exist for one frame, not for the build.
  const tapesParam = Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tapes') : NaN);
  const magenta =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('placard') === 'magenta';
  for (const slot of plan.slots) {
    const home = plan.rows[slot.row].cabinet!;
    const cabinet = activeCabinets[home.index];
    if (Number.isFinite(tapesParam) && tapesParam > 0 && home.row >= tapesParam * cabinet.columns) continue;
    const at = slotWorld(cabinet, home.row, slot.slot);
    // Tape depth is local X; placards face local Z.
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, facingYaw[cabinet.facing] - Math.PI / 2, 0));
    matrix.compose(at, quaternion, new THREE.Vector3(1, 1, 1));
    const id = slot.index;
    // Every stocked key is in the index whether or not it has arrived, so a pick
    // can find a tape sitting on the intake table as well as one in a row.
    if (index && slot.homeKey) index.place(slot.homeKey, id);
    const seatedNow = game && slot.homeKey ? locationOf(game.inventory, slot.homeKey)?.kind === 'seated' : true;
    if (!seatedNow) {
      // Not in the room yet: the instance keeps its identity and loses its size,
      // which is how a queued tape stays out of the way without a second pool.
      const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
      pools.writeMatrix(id, hidden);
      continue;
    }
    pools.writeMatrix(id, matrix);
    // Without these two the decal's atlas cell is whatever the attribute was
    // born with, which draws stripes on the face instead of a label.
    pools.writeColor(id, shellColor(slot.group));
    pools.writeLabelIndex(id, slot.group);
    if (slot.format === 'transparent') transparentTapes.push({ at, matrix: matrix.clone(), group: slot.group });
    seated += 1;
  }

  // P03c: the first delivery, then the pending tapes laid out on the intake
  // table so there is something to pick up.
  const syncIntake = (): void => {
    if (!game) return;
    const surface = shop.surfaces.get('table-1');
    if (!surface) return;
    const margin = 0.01;
    const startX = surface.min.x + 0.08;
    const startZ = surface.min.z + 0.08;
    const width = surface.max.x - surface.min.x - 0.12;
    let cursorX = startX;
    let cursorZ = startZ;
    let lineDepth = 0;
    for (const [key, place] of game.inventory.places) {
      if (place.kind !== 'pending') continue;
      const id = game.built.idOfKey.get(key);
      if (id === undefined) continue;
      const format = pools.formatOfTape(id);
      const stepX = format.widthM + margin;
      const stepZ = format.depthM + margin;
      if (cursorX + stepX > startX + width) {
        cursorX = startX;
        cursorZ += lineDepth + margin;
        lineDepth = 0;
      }
      const at = new THREE.Vector3(cursorX + format.widthM / 2, surface.max.y + format.thicknessM / 2, cursorZ + format.depthM / 2);
      pools.writeMatrix(id, new THREE.Matrix4().makeTranslation(at.x, at.y, at.z));
      const row = rowOfKey(key);
      pools.writeColor(id, shellColor(row?.group ?? 0));
      cursorX += stepX;
      lineDepth = Math.max(lineDepth, stepZ);
    }
  };
  if (game) {
    game.deliver();
    syncIntake();
  }

  // What the first tape actually occupies, so the placard's height is measured
  // against the mesh rather than assumed from the slot pitch.
  const meshBox = new THREE.Box3();
  {
    const first = pools.group.children.find((child) => (child as THREE.InstancedMesh).isInstancedMesh) as
      | THREE.InstancedMesh
      | undefined;
    if (first) {
      first.getMatrixAt(0, matrix);
      const geometryBox = first.geometry.boundingBox ?? new THREE.Box3().setFromBufferAttribute(
        first.geometry.getAttribute('position') as THREE.BufferAttribute,
      );
      meshBox.copy(geometryBox).applyMatrix4(matrix);
    }
  }

  // The shop is a static display. Pack close tapes into the front of the
  // detail pool and reduce each mesh's draw count. Far tapes have their own
  // compact pool, so neither partition submits the other's triangles.
  const transparentIndex = active.indexOf('transparent');
  const detailMeshes = transparentIndex < 0 ? [] : [
    pools.shells[transparentIndex], pools.decals[transparentIndex], ...pools.hulls,
  ];
  const internalMeshes: THREE.InstancedMesh[] = [];
  if (transparentIndex >= 0) {
    const art = pools.artOf('transparent');
    for (const [name, geometry, color] of [
      ['reels', art.reels, '#573835'], ['hubs', art.hubs, '#F1DFBA'],
    ] as const) {
      if (!geometry) continue;
      const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshToonMaterial({ color }), transparentTapes.length);
      mesh.name = `shop-transparent-${name}`;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      internalMeshes.push(mesh);
      detailMeshes.push(mesh);
      scene.add(mesh);
    }
  }
  const proxy = transparentTapes.length === 0 ? null : new THREE.InstancedMesh(
    makeShopProxy(formatOf('transparent')),
    new THREE.MeshToonMaterial({ color: '#F1DFBA', vertexColors: true }),
    transparentTapes.length,
  );
  if (proxy) {
    proxy.name = 'shop-transparent-proxy';
    proxy.count = 0;
    proxy.frustumCulled = false;
    proxy.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(proxy);
  }
  for (const mesh of detailMeshes) mesh.frustumCulled = false;
  // The static shop never uses interaction flashes or defect badges.
  for (const mesh of [...pools.flashes, ...pools.defectPools]) mesh.count = 0;
  let lodAt = -Infinity;
  const updateLod = (now: number): void => {
    if (!proxy || now - lodAt < SHOP_LOD_INTERVAL_MS) return;
    lodAt = now;
    const { near, far } = partitionShopLod(transparentTapes, camera.position);
    near.forEach((tape, i) => {
      const id = transparentPoolIds[i]; // dense render slot, not a persistent tape id
      pools.writeMatrix(id, tape.matrix);
      pools.writeColor(id, shellColor(tape.group));
      pools.writeLabelIndex(id, tape.group);
      for (const mesh of internalMeshes) mesh.setMatrixAt(i, tape.matrix);
    });
    for (const mesh of detailMeshes) {
      mesh.count = near.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
    far.forEach((tape, i) => proxy.setMatrixAt(i, tape.matrix));
    proxy.count = far.length;
    proxy.instanceMatrix.needsUpdate = true;
  };

  // Placards: one per group per cabinet, above its bay, as one instanced mesh.
  const placardCount = plan.rows.length;
  const placards = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.048, 0.024),
    magenta ? new THREE.MeshToonMaterial({ color: '#FF00AA' }) : labelMaterial(buildAtlas(true), true),
    placardCount,
  );
  placards.name = 'shop-placards';
  const offsets = new Float32Array(placardCount * 2);
  let placard = 0;
  for (const row of plan.rows) {
    const home = row.cabinet!;
    const cabinet = activeCabinets[home.index];
    if (Number.isFinite(tapesParam) && tapesParam > 0 && home.row >= tapesParam * cabinet.columns) continue;
    const at = slotWorld(cabinet, home.row, (cabinet.slotsPerRow - 1) / 2);
    at.y += formatOf(row.format).widthM / 2 + 0.015;
    if (cabinet.facing === '+x') at.x = cabinet.box.max.x - 0.03;
    if (cabinet.facing === '-x') at.x = cabinet.box.min.x + 0.03;
    if (cabinet.facing === '+z') at.z = cabinet.box.max.z - 0.03;
    if (cabinet.facing === '-z') at.z = cabinet.box.min.z + 0.03;
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, facingYaw[cabinet.facing], 0));
    const scale = Math.min(1, (cabinet.bayWidth - 0.004) / 0.048);
    matrix.compose(at, quaternion, new THREE.Vector3(scale, 1, 1));
    placards.setMatrixAt(placard, matrix);
    offsets.set(labelCellOffset(row.group), placard * 2);
    placard += 1;
  }
  placards.geometry.setAttribute('aUvOffset', new THREE.InstancedBufferAttribute(offsets, 2));
  placards.count = placard;
  placards.instanceMatrix.needsUpdate = true;
  scene.add(placards);

  const yaw = Math.atan2(-(SHOP_SPAWN.lookAt.x - SHOP_SPAWN.x), -(SHOP_SPAWN.lookAt.z - SHOP_SPAWN.z));
  const walker = createWalker({
    spawn: { x: SHOP_SPAWN.x, z: SHOP_SPAWN.z },
    yaw,
    pitch: -0.05,
    colliders: shop.colliders,
  });

  let preset: ShopCamera | null = null;
  let walkInput: (() => { forward: number; strafe: number }) | null = null;
  let ready = false;
  const frameMs: number[] = [];
  let statsAt = performance.now();
  let lastStats = { calls: 0, triangles: 0, meanMs: 0 };

  const hud = document.createElement('div');
  hud.id = 'shop-stats';
  hud.style.cssText =
    'position:fixed;left:12px;top:12px;z-index:10;font:12px/1.4 ui-monospace,monospace;' +
    'color:#2C1B15;background:rgba(244,236,224,0.86);padding:8px 10px;border-radius:6px;' +
    'pointer-events:none;white-space:pre';
  document.body.appendChild(hud);
  if (import.meta.env.DEV && !play && params?.has('layoutPreview')) {
    const note = document.createElement('div');
    note.style.cssText = 'position:fixed;bottom:12px;left:12px;z-index:10;background:#fff4db;color:#32251b;padding:8px 12px;pointer-events:none';
    const planned = SHOP_LAYOUT.props.filter(item=>item.planned).map(item=>item.id);
    note.textContent = `Shop layout preview · ${activeCabinets.length} active cabinets · ${plan.slots.length} tape slots${planned.length ? ` · Planned, not rendered: ${planned.join(', ')}` : ''}\nClick to look · WASD walks · 1-${Object.keys(SHOP_LAYOUT.stations).length} stations · 0 walks again`;
    note.style.whiteSpace = 'pre';
    document.body.append(note);
  }

  if (walking) {
    // Walk the saved layout with the room's own controller: no new movement or
    // collision code, only the input wiring the shell already has.
    const keys = new Set<string>();
    const canvas = renderer.domElement;
    window.addEventListener('keydown', (event) => keys.add(event.code));
    window.addEventListener('keyup', (event) => keys.delete(event.code));
    canvas.addEventListener('click', () => { if (!preset) void canvas.requestPointerLock(); });
    canvas.addEventListener('pointermove', (event) => {
      const rect = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    });
    canvas.addEventListener('pointerdown', (event) => {
      // A diagnostic camera is still a camera: the hand works while it is set,
      // which is what lets an evidence run click what it has just framed.
      if (event.button !== 0) return;
      event.preventDefault();
      act();
    });
    window.addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLElement && event.target.matches('input,select,textarea')) return;
      if (event.code === 'KeyB') fileFromCarry();
      if (event.code === 'KeyQ') {
        const held = [...game!.inventory.places.entries()].find(([, place]) => place.kind === 'held')?.[0];
        if (held !== undefined) handle.game?.drop?.(held);
      }
      if (event.code === 'Escape') handle.game?.release?.();
    });
    window.addEventListener('mousemove', (event) => {
      if (document.pointerLockElement === canvas && !preset) walker.look(event.movementX, event.movementY);
    });
    listenerCount += 8;
    walkInput = () => ({
      forward: (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0),
      strafe: (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0),
    });
  }

  // --- P03c: the player's hands, driven by real pointer and key events --------
  //
  // A tape is picked by raycasting the pools' own instances, so what the pointer
  // touches is what the pool drew; a slot is chosen from the same positions the
  // renderer wrote, so aim and picture cannot disagree. Reach is 1.05 m for a
  // shelf, and the nearest slot to the ray wins, ties by the nearer one.
  const SHELF_REACH_M = 1.05;
  const AIM_TOLERANCE_M = 0.075;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  // Every mesh a tape is drawn with - shell, decal, hull, flash - knows its
  // format, so a hit on any of them resolves to the tape rather than the mesh.
  const formatOfMesh = new Map<THREE.Object3D, string>();
  pools.formats.forEach((format, formatIndex) => {
    for (const list of [pools.shells, pools.decals, pools.hulls, pools.flashes]) {
      const mesh = list[formatIndex];
      if (mesh) formatOfMesh.set(mesh, format.id);
    }
  });

  const tapeUnderPointer = (): string | null => {
    if (!index) return null;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pools.group.children, true);
    for (const hit of hits) {
      const mesh = hit.object as THREE.InstancedMesh;
      if (!mesh.isInstancedMesh || hit.instanceId === undefined) continue;
      const formatId = formatOfMesh.get(mesh);
      if (!formatId) continue;
      const homeKey = index.tapeAt(formatId, hit.instanceId);
      if (homeKey) return homeKey;
    }
    return null;
  };

  const aimedSlot = (): string | null => {
    raycaster.setFromCamera(pointer, camera);
    const origin = raycaster.ray.origin;
    let best: { homeKey: string; offRay: number; along: number } | null = null;
    for (const cabinet of activeCabinets) {
      for (let row = 0; row < cabinet.rows; row += 1) {
        for (let slot = 0; slot < cabinet.slotsPerRow; slot += 1) {
          const at = slotWorld(cabinet, row, slot);
          if (at.distanceTo(origin) > SHELF_REACH_M) continue;
          const toPoint = at.clone().sub(origin);
          const along = toPoint.dot(raycaster.ray.direction);
          if (along <= 0) continue;
          const offRay = toPoint.clone().sub(raycaster.ray.direction.clone().multiplyScalar(along)).length();
          if (offRay > AIM_TOLERANCE_M) continue;
          if (!best || offRay < best.offRay || (offRay === best.offRay && along < best.along)) {
            best = { homeKey: `${cabinetId(cabinet)}/${row}/${slot}`, offRay, along };
          }
        }
      }
    }
    return best?.homeKey ?? null;
  };

  const act = (): void => {
    if (!game || !handle.game) return;
    const held = [...game.inventory.places.entries()].find(([, place]) => place.kind === 'held')?.[0];
    if (held === undefined) {
      const target = tapeUnderPointer();
      if (target) handle.game.pick(target);
      return;
    }
    const slot = aimedSlot();
    // `place` moves the instance itself, so the click path does not repeat it.
    if (slot && handle.game.place(held, slot)) return;
    handle.game.drop?.(held);
  };

  const fileFromCarry = (): void => {
    if (!game || !handle.game) return;
    const slot = aimedSlot();
    if (!slot) return;
    const carried = [...game.inventory.places.entries()]
      .filter(([, place]) => place.kind === 'carried')
      .sort((a, b) => (a[1] as { slot: number }).slot - (b[1] as { slot: number }).slot)
      .map(([key]) => key);
    for (const key of carried) handle.game.place(key, slot);
  };

  const applyPreset = (view: ShopCamera): void => {
    camera.position.set(...view.position);
    camera.lookAt(new THREE.Vector3(...view.lookAt));
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
  };

  const applyWalker = (): void => {
    const eye = walker.eye();
    camera.position.set(eye.x, eye.y, eye.z);
    walker.applyTo(camera, PLAYER_FOV);
  };

  if (import.meta.env.DEV && !play && params?.has('layoutPreview')) {
    const station = params.get('station');
    if (station === 'repair') preset = { name: 'repair', ...SHOP_LAYOUT.repairView };
    else if (station && Object.hasOwn(SHOP_LAYOUT.stations, station)) preset = { name: station, ...SHOP_LAYOUT.stations[station] };
  }
  const wanted = params?.get('camera');
  if (wanted) {
    const found = findShopCamera(wanted);
    if (found) preset = found;
  }
  const stations = import.meta.env.DEV && !play && params?.has('layoutPreview') ? Object.entries(SHOP_LAYOUT.stations) : [];
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLElement && event.target.matches('input,select,textarea')) return;
    if (stations.length) {
      // The dev preview's own camera list: 1-4 the stations, 0 walks again.
      const station = stations[Number(event.key) - 1];
      if (station) preset = { name: station[0], ...station[1] };
      if (event.key === '0') preset = null;
      return;
    }
    const index = Number(event.key) - 1;
    if (Number.isInteger(index) && index >= 0 && index < SHOP_CAMERAS.length) preset = SHOP_CAMERAS[index];
    if (event.key === '0') preset = null;
  });

  applyWalker();

  // Resizing is the scene kit's job now: it owns the renderer, the camera and
  // the ink pass, and a second listener here would resize them twice.

  // The scene kit owns the render; this route owns the camera, the level of
  // detail pass and the numbers it prints.
  sceneKit.onCamera(() => {
    if (preset) applyPreset(preset);
    else applyWalker();
  });
  sceneKit.onFrame((deltaMs, now) => {
    if (!preset && walkInput) walker.step(walkInput(), deltaMs);
    // The held tape is anchored to the camera, so it is written after the
    // camera has been applied and before the frame is composited.
    syncHeld();
    updateLod(now);
    frameMs.push(deltaMs);
    if (frameMs.length > 60) frameMs.shift();
    if (now - statsAt > 1000) {
      statsAt = now;
      const stats = sceneKit.stats();
      lastStats = { calls: stats.calls, triangles: stats.triangles, meanMs: stats.meanMs };
      hud.textContent =
        `shop  formats=${active.join(',')}\n` +
        `draw calls ${lastStats.calls}  triangles ${lastStats.triangles}\n` +
        `frame ${lastStats.meanMs} ms  ${Math.round(1000 / Math.max(0.001, lastStats.meanMs))} fps`;
      console.log(
        `[shop] formats=${active.join(',')} calls=${lastStats.calls} triangles=${lastStats.triangles} meanMs=${lastStats.meanMs}`,
      );
    }
    if (sceneKit.frames() >= 2) ready = true;
  });
  sceneKit.start();

  const handle: ShopHandle = {
    ready: () => ready,
    cameras: () => SHOP_CAMERAS,
    setCamera: (name) => {
      const found = findShopCamera(name);
      if (!found) return false;
      preset = found;
      return true;
    },
    spawn: () => ({ x: SHOP_SPAWN.x, z: SHOP_SPAWN.z, yaw }),
    eye: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z }),
    drawCalls: () => lastStats.calls,
    stats: () => ({ ...lastStats }),
    board: () => {
      const first = activeCabinets[0];
      const at = slotWorld(first, 0, 0);
      const format3 = formatOf(active[0]);
      return {
        tapes: seated,
        slots: plan.slots.length,
        placards: placard,
        problems: checkOneToOne(plan, tapesFromSlots(plan)),
        sample: {
          tapeY: at.y,
          tapeTop: at.y + format3.widthM / 2,
          placardY: at.y + format3.widthM / 2 + 0.015,
          placardBottom: at.y + format3.widthM / 2 + 0.003,
          meshMinY: meshBox.min.y,
          meshMaxY: meshBox.max.y,
        },
      };
    },
    triangles: () => renderer.info.render.triangles,
    lod: () => ({
      near: detailMeshes[0]?.count ?? 0,
      far: proxy?.count ?? 0,
      detailedTrianglesPerTape: detailMeshes.reduce((sum, mesh) => sum + meshTriangles(mesh), 0),
      proxyTrianglesPerTape: proxy ? meshTriangles(proxy) : 0,
    }),
    cabinets: () =>
      cabinetList.map((cabinet) => ({
        id: cabinetId(cabinet),
        format: cabinet.format,
        facing: cabinet.facing,
        cupboard: cabinet.cupboard,
        columns: cabinet.columns,
        shelves: cabinet.shelves,
        columnPitch: Number(cabinet.columnPitch.toFixed(4)),
        shelfPitch: Number(cabinet.shelfPitch.toFixed(4)),
        rows: cabinet.rows,
        slots: cabinet.rows * cabinet.slotsPerRow,
        active: activeCabinets.includes(cabinet),
      })),
    firstSlots: () =>
      cabinetList.map((cabinet) => {
        const point = slotWorld(cabinet, 0, 0);
        return {
          format: cabinet.format,
          x: Number(point.x.toFixed(4)),
          y: Number(point.y.toFixed(4)),
          z: Number(point.z.toFixed(4)),
        };
      }),
    room: () => ({ halfX: SHOP_ROOM.halfX, halfZ: SHOP_ROOM.halfZ, height: SHOP_ROOM.height }),
  };

  // P03b: the instrumentation the evidence run needs, so "the instance moved"
  // is read from the pool's own matrix rather than from a separately recomputed
  // layout box, which could agree with the code and disagree with the screen.
  const shellOf = (formatId: string): THREE.InstancedMesh | null => {
    const poolIndex = pools.formats.findIndex((format) => format.id === formatId);
    return poolIndex >= 0 ? (pools.shells[poolIndex] ?? null) : null;
  };
  const boxOf = (homeKey: string) => {
    if (!index) return null;
    const where = index.instanceOf(homeKey);
    if (where === null) return null;
    const shell = shellOf(where.formatId);
    if (!shell) return null;
    const m = new THREE.Matrix4();
    shell.getMatrixAt(where.instance, m);
    const geometryBox = shell.geometry.boundingBox ?? new THREE.Box3().setFromBufferAttribute(
      shell.geometry.getAttribute('position') as THREE.BufferAttribute,
    );
    const box = geometryBox.clone().applyMatrix4(m);
    return {
      min: [box.min.x, box.min.y, box.min.z] as [number, number, number],
      max: [box.max.x, box.max.y, box.max.z] as [number, number, number],
    };
  };
  /** Assigned by the session below; a placement can settle before it is built. */
  let settle: () => void = () => {};
  if (game) {
    const groupOf = (key: string): number | undefined =>
      rowOfKey(key)?.group;
    handle.game = {
      progress: () => {
        const p = jobProgress(options.job!, seatsOf(game.inventory, groupOf));
        return { correct: p.correct, total: p.total, misfiles: p.misfiles, filed: p.filed };
      },
      milestones: () => game.model.milestones(),
      pick: (homeKey) => {
        const before = game.inventory.places.get(homeKey);
        if (before && before.kind === 'seated') origins.set(homeKey, homeKey);
        if (!before) return false;
        if (before.kind === 'seated') {
          if (!unseat(game.inventory, homeKey)) return false;
          const id = game.built.idOfKey.get(homeKey);
          if (id !== undefined) game.model.unfile(id);
          settle();
          return true;
        }
        // A pending or loose tape is picked up the same way a seated one is:
        // the hand does not care where the tape came from.
        const picked = pickUp(game.inventory, homeKey);
        if (picked) settle();
        return picked;
      },
      place: (homeKey, destinationKey) => {
        const place = game.inventory.places.get(homeKey);
        if (!place || place.kind !== 'held') return false;
        if (!seatTape(game.inventory, homeKey, destinationKey)) return false;
        const id = game.built.idOfKey.get(homeKey);
        if (id === undefined) return false;
        const rowIndex = rowIndexOfKey(destinationKey);
        const slot = Number(destinationKey.split('/').pop());
        const result = game.model.file(id, rowIndex, slot);
        if (!result.ok) {
          unseat(game.inventory, homeKey);
          return false;
        }
        // The picture follows the rules, here rather than at the call site: a
        // placement through the handle and a placement through a real click are
        // the same placement, and only one of them was moving the instance.
        syncSeated(homeKey, destinationKey);
        settle();
        return true;
      },
      where: (homeKey) => game.inventory.places.get(homeKey)?.kind ?? null,
      deliver: () => {
        const arrived = game.deliver();
        syncIntake();
        settle();
        return arrived;
      },
      delivery: () => ({ openCount: game.delivery().openCount, issued: [...game.delivery().issued] }),
      pending: () => {
        const keys: string[] = [];
        for (const [key, place] of game.inventory.places) if (place.kind === 'pending') keys.push(key);
        return keys;
      },
    };
  }

  // P03c: the render follows a placement. One helper, called after the model has
  // accepted a filing, so the picture cannot move before the rules did.
  /**
   * Put a tape's instance where it now sits.
   *
   * `tapeKey` names the tape, `destinationKey` the slot: they are the same only
   * when a tape is filed into its own home. Taking the slot's key alone drew the
   * tape that *belongs* in that slot, so a tape filed anywhere else moved the
   * model and the record and left the picture showing an empty row.
   */
  const syncSeated = (tapeKey: string, destinationKey: string = tapeKey): void => {
    if (!index || !game) return;
    const id = game.built.idOfKey.get(tapeKey);
    if (id === undefined) return;
    const row = rowOfKey(destinationKey);
    if (!row) return;
    const cabinet = activeCabinets.find((entry) => cabinetId(entry) === row.cabinetId);
    if (!cabinet) return;
    const slot = Number(destinationKey.split('/').pop());
    const at = slotWorld(cabinet, row.bayIndex, slot);
    const quaternion = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0, facingYaw[cabinet.facing] - Math.PI / 2, 0),
    );
    pools.writeMatrix(id, new THREE.Matrix4().compose(at, quaternion, new THREE.Vector3(1, 1, 1)));
    pools.writeColor(id, shellColor(row.group));
    pools.writeLabelIndex(id, row.group);
    index.place(destinationKey, id);
  };

  /**
   * STOPGAP until P06's hands: draw the tape he is holding in front of the
   * camera.
   *
   * A held tape has no world position - `pickUp` takes it out of the inventory's
   * seats and puts it in his hand - so nothing was drawn and the player could not
   * see what he was carrying, nor could the bench be photographed. This anchors
   * the held tape's own instance to the camera, down and to the right. It is not
   * a hand: no pose, no fingers, no occlusion against the room, and it disappears
   * the moment the tape is put down, filed or dropped.
   */
  const HELD_OFFSET = new THREE.Vector3(0.19, -0.17, -0.52);
  // The cassette's own long axis is vertical, which is right in a row and wrong
  // in a hand: a quarter turn about the view axis puts the label upright.
  const HELD_TWIST = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2));
  const heldQuaternion = new THREE.Quaternion();
  const heldMatrix = new THREE.Matrix4();
  const heldPoint = new THREE.Vector3();
  const hideTape = (homeKey: string): void => {
    if (!index || !game) return;
    const id = game.built.idOfKey.get(homeKey);
    if (id === undefined) return;
    pools.writeMatrix(id, new THREE.Matrix4().makeScale(0, 0, 0));
  };
  const syncHeld = (): void => {
    if (!game) return;
    const held = [...game.inventory.places.entries()].find(([, place]) => place.kind === 'held')?.[0];
    if (held === undefined) return;
    const id = game.built.idOfKey.get(held);
    if (id === undefined) return;
    heldPoint.copy(HELD_OFFSET);
    camera.localToWorld(heldPoint);
    heldQuaternion.copy(camera.quaternion).multiply(HELD_TWIST);
    heldMatrix.compose(heldPoint, heldQuaternion, new THREE.Vector3(1, 1, 1));
    pools.writeMatrix(id, heldMatrix);
    const row = rowOfKey(held);
    if (row) {
      pools.writeColor(id, shellColor(row.group));
      pools.writeLabelIndex(id, row.group);
    }
  };

  if (game) {
    handle.game!.drop = (homeKey) => {
      const place = game.inventory.places.get(homeKey);
      if (!place || place.kind !== 'held') return false;
      const dropped = dropTape(game.inventory, homeKey, 'floor');
      if (dropped) {
        hideTape(homeKey);
        settle();
      }
      return dropped;
    };
    handle.game!.release = () => {
      const held = [...game.inventory.places.entries()].find(([, place]) => place.kind === 'held')?.[0];
      if (held === undefined) return false;
      const origin = origins.get(held);
      if (origin !== undefined) {
        if (!seatTape(game.inventory, held, origin)) return false;
        syncSeated(held, origin);
        return true;
      }
      return dropTape(game.inventory, held, 'floor');
    };
    handle.game!.aim = () => aimedSlot();
    handle.game!.underPointer = () => tapeUnderPointer();

    // P03c: the bench. The rules are the room's own - beginBenchRepair refuses a
    // tape that is not at the bench, fetchAtBench refuses the wrong tool, and the
    // winding gesture is still a full turn - so the shop cannot mend a tape from
    // across the room or in half a gesture.
    const benchSurface = shop.surfaces.get('shop-bench') ?? shop.surfaces.get('bench-top') ?? null;
    const BENCH_REACH_M = 1.2;
    const atBench = (): boolean => {
      if (!benchSurface) return false;
      const feet = walker.position();
      const cx = (benchSurface.min.x + benchSurface.max.x) / 2;
      const cz = (benchSurface.min.z + benchSurface.max.z) / 2;
      return Math.hypot(feet.x - cx, feet.z - cz) <= BENCH_REACH_M;
    };
    handle.game!.atBench = () => atBench();
    handle.game!.repair = (homeKey) => {
      const place = game.inventory.places.get(homeKey);
      if (!place || (place.kind !== 'held' && place.kind !== 'carried')) {
        return { ok: false, reason: 'not-in-hand' };
      }
      const id = game.built.idOfKey.get(homeKey);
      if (id === undefined) return { ok: false, reason: 'unknown-tape' };
      const tape = game.model.tape(id);
      if (!tape || tape.defect === null || tape.repaired) return { ok: false, reason: 'needs-nothing' };
      const started = beginBenchRepair({ id, defect: tape.defect, repaired: tape.repaired, colourId: tape.colorId }, atBench());
      if (!started) return { ok: false, reason: 'not-at-bench' };
      let session = started;
      if (session.needs === 'marker') {
        session = fetchAtBench(session, { kind: 'marker', colourId: session.colourId ?? tape.colorId }).session;
      } else if (session.needs !== null) {
        session = fetchAtBench(session, { kind: session.needs }).session;
      }
      const radius = 0.08;
      session = crankTurn(session, 2 * Math.PI * radius, radius);
      if (!isRepaired(session)) return { ok: false, reason: 'unfinished' };
      if (!game.model.markRepaired(id)) return { ok: false, reason: 'model-refused' };
      pools.setDefect(id, null);
      if (place.kind === 'carried') takeFromCarry(game.inventory, homeKey);
      return { ok: true };
    };

    // P03c: the session. The record is the save; the board is the job's rows
    // with the model's own answer about each of them, so the notebook, the
    // unlocks and the purchases all read the one thing the room is playing.
    let record: ShopRecord | null = options.record ?? null;
    const sessionBoard = (): SessionBoard => ({
      rows: options.job!.rows.map((row, index) => ({
        rowKey: row.rowKey,
        cabinetId: row.cabinetId,
        group: row.group,
        complete: game.model.rowState(index).complete,
      })),
      tapes: options.job!.rows.reduce((total, row) => total + row.slotCount, 0),
    });
    const change = (next: ShopRecord): void => {
      record = next;
      options.onRecordChange?.(next);
    };
    /**
     * Pay what the room has finished and note what is open. Called after every
     * transaction rather than on a timer, so the notebook he opens is never a
     * frame behind the room he is standing in.
     */
    settle = (): void => {
      if (!record) return;
      let next = record;
      const paid = payCompletedRows(next, sessionBoard());
      if (paid.changed) next = paid.record;
      const opened = noteOpenCabinets(next, game.delivery().openCount);
      if (opened.changed) next = opened.record;
      // The board itself, so a reload puts the room back rather than starting it
      // over. Compared by content, so a settle that changes nothing writes
      // nothing.
      const board = game.snapshot();
      const sameSeats = JSON.stringify(board.seated) === JSON.stringify(next.run.seated);
      const sameIssued = JSON.stringify(board.issued) === JSON.stringify(next.run.issued);
      if (!sameSeats || !sameIssued || board.openCount !== next.run.openCount) {
        next = { ...next, run: { ...next.run, ...board } };
      }
      if (next !== record) change(next);
    };
    const pagesNow = (): NotebookPage[] => {
      if (!record) return [];
      const groupOfKey = (key: string): number | undefined =>
        rowOfKey(key)?.group;
      const progress = jobProgress(options.job!, seatsOf(game.inventory, groupOfKey));
      const rowsWithTab = options.job!.rows.reduce(
        (total, _row, index) => (game.model.rowState(index).unsound > 0 ? total + 1 : total),
        0,
      );
      const groups = new Set(options.job!.rows.map((row) => row.group));
      return notebookPages(
        sessionNotebook(
          record,
          sessionBoard(),
          {
            filed: progress.filed,
            correct: progress.correct,
            rowsWithTab,
            playSeconds: Math.max(0, Math.round((performance.now() - bootedAt) / 1000)),
          },
          { rows: options.job!.rows.length, groups: groups.size, blocks: options.job!.cabinets.length },
        ),
      );
    };
    const buy = (id: string): string => {
      if (!record) return 'unknown';
      const result = buySkill(record, sessionBoard(), id);
      if (result.changed) {
        change(result.record);
        if (notebookView?.isOpen()) notebookView.show(pagesNow());
      }
      return result.outcome;
    };
    let notebookView: ReturnType<typeof installNotebook> | null = null;
    const openNotebook = (): boolean => {
      if (!notebookView || !record) return false;
      const pages = pagesNow();
      notebookView.open(pages, openingPage(pages));
      // The stamp is written after the pages are built, so the marks he is
      // looking at stay on screen and the next opening has none.
      change({ ...record, lifetime: { ...record.lifetime, notebookReadAtMs: Date.now() } });
      return true;
    };
    // The notebook has no prop in the layout yet (P03d/P05 own the furniture and
    // the art is frozen until he rules on the look), so its home is the table's
    // own surface and the reach is the plan's 1.2 m.
    const notebookSurface = shop.surfaces.get('table') ?? null;
    const atNotebook = (): boolean => {
      if (!notebookSurface) return false;
      const feet = walker.position();
      const cx = (notebookSurface.min.x + notebookSurface.max.x) / 2;
      const cz = (notebookSurface.min.z + notebookSurface.max.z) / 2;
      return Math.hypot(feet.x - cx, feet.z - cz) <= 1.2;
    };
    if (play && record) {
      notebookView = installNotebook(container, {
        onBuy: (id) => {
          buy(id);
        },
        onClose: () => {
          notebookView?.close();
        },
      });
      window.addEventListener('keydown', (event) => {
        if (event.key !== 'e' && event.key !== 'E') return;
        if (notebookView?.isOpen()) {
          notebookView.close();
          return;
        }
        if (atNotebook()) openNotebook();
      });
    }
    handle.game!.notebook = {
      atNotebook,
      open: () => openNotebook(),
      close: () => notebookView?.close(),
      isOpen: () => notebookView?.isOpen() ?? false,
      page: () => notebookView?.page() ?? null,
      pages: () => pagesNow(),
      buy,
      ledger: () => (record ? ledgerOf(record, sessionBoard()) : { rows: 0, ceiling: 0, spent: 0, available: 0 }),
      openCount: () => record?.run.openCount ?? 0,
      paid: () => [...(record?.lifetime.paidRowKeys ?? [])],
      owned: () => [...(record?.lifetime.ownedSkills ?? [])],
    };
    handle.game!.settle = () => settle();
    handle.game!.needsRepair = (homeKey) => {
      const id = game.built.idOfKey.get(homeKey);
      if (id === undefined) return false;
      const tape = game.model.tape(id);
      return tape !== null && tape !== undefined && tape.defect !== null && !tape.repaired;
    };
    handle.game!.groupOf = (homeKey) =>
      rowOfKey(homeKey)?.group ?? null;
    handle.game!.seats = () => game.snapshot().seated;
    handle.game!.deliveryDebug = () => {
      const groupOfKey = (key: string): number | undefined =>
        rowOfKey(key)?.group;
      const state = game.delivery();
      const index = Math.max(0, state.openCount - 1);
      const cabinet = options.job!.cabinets[index];
      const seats = seatsOf(game.inventory, groupOfKey);
      return {
        openCount: state.openCount,
        cabinet: cabinet?.id ?? '',
        outstanding: cabinet ? outstandingIn(game.inventory, cabinet.id) : 0,
        seated: cabinet ? seatedIn(game.inventory, cabinet.id) : 0,
        rowsMatch: cabinet ? cabinet.rows.every((row) => rowComplete(row, seats)) : false,
        rows: (cabinet?.rows ?? []).map((row) => {
          const rowIndex = options.job!.rows.findIndex((candidate) => candidate.rowKey === row.rowKey);
          const view = game.model.rowState(rowIndex);
          return {
            rowKey: row.rowKey,
            group: row.group,
            complete: rowComplete(row, seats),
            filled: view.filled,
            correct: view.correct,
            unsound: view.unsound,
          };
        }),
      };
    };
  }

  handle.instrument = {
    move: (homeKey, x, y, z) => {
      if (!index) return false;
      const handleId = index.handleOf(homeKey);
      if (handleId === null) return false;
      const m = new THREE.Matrix4().makeTranslation(x, y, z);
      pools.writeMatrix(handleId, m);
      return true;
    },
    boxOf,
    canvases: () => document.querySelectorAll('canvas').length,
    listeners: () => listenerCount,
    worldPointOf: (homeKey) => {
      if (!index) return null;
      const where = index.instanceOf(homeKey);
      if (where === null) return null;
      const shell = shellOf(where.formatId);
      if (!shell) return null;
      const m = new THREE.Matrix4();
      shell.getMatrixAt(where.instance, m);
      const point = new THREE.Vector3().setFromMatrixPosition(m);
      return { x: point.x, y: point.y, z: point.z };
    },
    standAt: (x, z) => {
      // Standing somewhere ends any framing: the body is the camera's home.
      preset = null;
      walker.setPosition(x, z);
      applyWalker();
      camera.updateMatrixWorld(true);
    },
    slotPointOf: (homeKey) => {
      const row = rowOfKey(homeKey);
      if (!row) return null;
      const cabinet = activeCabinets.find((entry) => cabinetId(entry) === row.cabinetId);
      if (!cabinet) return null;
      const slot = Number(homeKey.split('/').pop());
      const at = slotWorld(cabinet, row.bayIndex, slot);
      return { x: at.x, y: at.y, z: at.z };
    },
    slotScreenPointOf: (homeKey) => {
      const row = rowOfKey(homeKey);
      if (!row) return null;
      const cabinet = activeCabinets.find((entry) => cabinetId(entry) === row.cabinetId);
      if (!cabinet) return null;
      const slot = Number(homeKey.split('/').pop());
      const point = slotWorld(cabinet, row.bayIndex, slot).project(camera);
      return {
        x: ((point.x + 1) / 2) * renderer.domElement.clientWidth,
        y: ((1 - point.y) / 2) * renderer.domElement.clientHeight,
      };
    },
    frameRow: (homeKey, distance = 0.9) => {
      const row = rowOfKey(homeKey);
      if (!row) return false;
      const cabinet = activeCabinets.find((entry) => cabinetId(entry) === row.cabinetId);
      if (!cabinet) return false;
      const slot = Number(homeKey.split('/').pop());
      const point = slotWorld(cabinet, row.bayIndex, slot);
      preset = {
        name: 'capture-row',
        position: [point.x, point.y + 0.06, point.z + distance],
        lookAt: [point.x, point.y, point.z],
        fov: 55,
      };
      applyPreset(preset);
      return true;
    },
    lookAtPoint: (x, y, z) => {
      // The framing is the player's own eye, wherever the body is standing.
      const eye = walker.eye();
      preset = {
        name: 'diagnostic',
        position: [eye.x, eye.y, eye.z],
        lookAt: [x, y, z],
        fov: PLAYER_FOV,
      };
      // Applied at once, so a projection taken in the same turn uses the camera
      // the caller just asked for rather than the previous frame's.
      applyPreset(preset);
      camera.updateMatrixWorld(true);
    },
    screenPointOf: (homeKey) => {
      if (!index || !game) return null;
      const id = game.built.idOfKey.get(homeKey);
      const where = index.instanceOf(homeKey);
      if (id === undefined || where === null) return null;
      const shell = shellOf(where.formatId);
      if (!shell) return null;
      const m = new THREE.Matrix4();
      shell.getMatrixAt(where.instance, m);
      const point = new THREE.Vector3().setFromMatrixPosition(m).project(camera);
      return {
        x: ((point.x + 1) / 2) * renderer.domElement.clientWidth,
        y: ((1 - point.y) / 2) * renderer.domElement.clientHeight,
      };
    },
  };

  if (index) {
    handle.tapeIndex = {
      placed: () => index.placed(),
      instanceOf: (homeKey) => index.instanceOf(homeKey),
      tapeAt: (formatId, instance) => index.tapeAt(formatId, instance),
      handleOf: (homeKey) => index.handleOf(homeKey),
    };
  }
  if (play) {
    if (options.note) {
      const line = document.createElement('div');
      line.dataset.shopPlayNote = '';
      line.style.cssText =
        'position:fixed;left:12px;bottom:12px;z-index:10;font:12px/1.4 ui-monospace,monospace;' +
        'color:#2C1B15;background:rgba(244,236,224,0.86);padding:6px 9px;border-radius:6px;pointer-events:none';
      line.textContent = options.note;
      document.body.append(line);
    }
    (window as unknown as { __SHOP_PLAY__: ShopHandle }).__SHOP_PLAY__ = handle;
  } else {
    (window as unknown as { __SHOP__: ShopHandle }).__SHOP__ = handle;
  }
  (window as unknown as { __booted: boolean }).__booted = true;
  return handle;
}

/** True when the page asked for the shop. Exported so `main.ts` stays one line. */
export const shopRequested = (): boolean => SHOP_ENABLED;
