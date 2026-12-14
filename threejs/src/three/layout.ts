/**
 * The only placement source. Every world position in the build derives from
 * here: room shell, bays, rows, stations, stacks and scatter surfaces.
 *
 * Frame: the approved Godot build's world frame, metres, Y up, -Z forward,
 * origin at the room centre. `room.gd:19-21` gives ROOM_X/ROOM_Z as
 * half-extents, so the room is 8.0 x 7.0 x 3.2 m.
 *
 * Tape: the user's OQ-1 answer, 92 x 60 mm footprint with the approved
 * 15.75 mm thickness. TAPE_W is the long dimension that stands vertical in a
 * row, TAPE_H the thickness (the spine width along the row), TAPE_D the depth
 * into the shelf.
 */

export const ROOM = { halfX: 4.0, halfZ: 3.5, height: 3.2 } as const;

/**
 * T3.1b, the player. `plan.md` §8.1's eye height and fov, and the two numbers
 * derived in `plan-m3.md` §3.2: the body radius the bench reach is measured
 * with, and the reach itself (bench half-length 0.95 + radius 0.25).
 *
 * The spawn is the home station's x and z with the eye at `PLAYER_EYE` and the
 * yaw from that station's look-at (`layout.ts:193`), not `shelves`.
 */
export const PLAYER_EYE = 1.62;
export const PLAYER_RADIUS = 0.25;
export const PLAYER_FOV = 60;
export const BENCH_REACH_M = 1.2;
export const PLAYER_SPAWN = { x: -0.1, z: 0.6 } as const;

const defaultTapeSize = 150;
const requestedTapeSize = typeof window === 'undefined' ? defaultTapeSize
  : Number(new URLSearchParams(window.location.search).get('tapeSize') || defaultTapeSize);
const tapeSizeMin = 75;
const tapeSizeMax = 150;
export const TAPE_SIZE = {
  defaultPercent: defaultTapeSize,
  min: tapeSizeMin,
  max: tapeSizeMax,
  percent: Number.isFinite(requestedTapeSize)
    ? Math.min(tapeSizeMax, Math.max(tapeSizeMin, Math.round(requestedTapeSize)))
    : defaultTapeSize,
};
/**
 * The design sizes, before the player's tape-size setting. P02a: the format
 * catalogue is built from these, so a percent always means the same millimetres
 * whatever the page's URL says.
 */
export const TAPE_W_BASE = 0.092;
export const TAPE_H_BASE = 0.01575;
export const TAPE_D_BASE = 0.06;
export const SLOT_PITCH_BASE = 0.0175;
export const TAPE_SCALE = TAPE_SIZE.percent / 100;
export const TAPE_W = TAPE_W_BASE * TAPE_SCALE;
export const TAPE_H = TAPE_H_BASE * TAPE_SCALE;
export const TAPE_D = TAPE_D_BASE * TAPE_SCALE;

export const SLOTS_PER_ROW = 8;
/** Thickness plus 1.75 mm: the approved 0.0135 pitch was smaller than the tape. */
export const SLOT_PITCH = SLOT_PITCH_BASE * TAPE_SCALE;
export const ROW_LEN = SLOTS_PER_ROW * SLOT_PITCH;

export const COLOR_COUNT = 8;
export const SYMBOL_COUNT = 4;
export const GROUP_COUNT = COLOR_COUNT * SYMBOL_COUNT;
export const ROWS_PER_GROUP = 2;

/** Board surface above the level constant the approved build used. */
export const BOARD_TOP = 0.025;

export type Wall = 'right' | 'back';
export type BayKind = 'row' | 'decor';

export interface Bay {
  id: string;
  wall: Wall;
  level: number;
  window: number;
  kind: BayKind;
  x: number;
  y: number;
  z0: number;
}

export interface Row {
  index: number;
  group: number;
  colorId: number;
  symbolId: number;
  bayId: string;
  wall: Wall;
  x: number;
  y: number;
  z0: number;
}

export interface Group {
  id: number;
  colorId: number;
  symbolId: number;
  rowIds: [number, number];
}

export interface CameraPreset {
  name: string;
  position: readonly [number, number, number];
  lookAt: readonly [number, number, number];
  fov: number;
}

const RIGHT_LEVELS = [0.82, 1.2, 1.58, 1.96] as const;
const RIGHT_WINDOWS = [-2.02, -1.6, -1.18, -0.76, -0.34, 0.08, 0.5, 0.92] as const;
const BACK_LEVELS = [0.79, 1.16, 1.53, 1.9] as const;
const BACK_WINDOWS = [-2.72, -2.38, -2.04, -1.7, -1.36, -1.02, -0.68, -0.34] as const;

/** Slot centres, from `tape_manager.gd` (the shelf face, not the carcass). */
const RIGHT_SLOT_X = 3.7;
const BACK_SLOT_X = -3.31;

export function rowY(level: number): number {
  return level + BOARD_TOP + TAPE_W / 2;
}

function buildBays(): Bay[] {
  const bays: Bay[] = [];
  RIGHT_LEVELS.forEach((level, li) => {
    RIGHT_WINDOWS.forEach((window, wi) => {
      bays.push({
        id: `right-l${li}-w${wi}`,
        wall: 'right',
        level,
        window,
        kind: 'row',
        x: RIGHT_SLOT_X,
        y: rowY(level),
        z0: window,
      });
    });
  });
  BACK_LEVELS.forEach((level, li) => {
    BACK_WINDOWS.forEach((window, wi) => {
      bays.push({
        id: `back-l${li}-w${wi}`,
        wall: 'back',
        level,
        window,
        kind: 'row',
        x: BACK_SLOT_X,
        y: rowY(level),
        z0: window,
      });
    });
  });
  return bays;
}

export const BAYS: readonly Bay[] = buildBays();
const RIGHT_BAYS = BAYS.filter((bay) => bay.wall === 'right');
const BACK_BAYS = BAYS.filter((bay) => bay.wall === 'back');

/**
 * Each group gets one bay on either side, with all bays above the low cabinets.
 */
function buildRows(): { rows: Row[]; decor: Bay[] } {
  const rows: Row[] = [];
  const used = new Set<string>();
  for (let group = 0; group < GROUP_COUNT; group += 1) {
    const picks = [RIGHT_BAYS[group], BACK_BAYS[group]];
    for (const bay of picks) {
      used.add(bay.id);
      rows.push({
        index: rows.length,
        group,
        colorId: Math.floor(group / SYMBOL_COUNT),
        symbolId: group % SYMBOL_COUNT,
        bayId: bay.id,
        wall: bay.wall,
        x: bay.x,
        y: bay.y,
        z0: bay.z0,
      });
    }
  }
  const decor = BAYS.filter((bay) => !used.has(bay.id)).map((bay) => ({ ...bay, kind: 'decor' as const }));
  return { rows, decor };
}

const built = buildRows();
export const ROWS: readonly Row[] = built.rows;
export const DECOR_BAYS: readonly Bay[] = built.decor;
export const BAYS_FINAL: readonly Bay[] = [...ROWS.map((row) => ({ ...BAYS.find((bay) => bay.id === row.bayId)!, kind: 'row' as const })), ...DECOR_BAYS];

export const GROUPS: readonly Group[] = Array.from({ length: GROUP_COUNT }, (_, id) => {
  const rowsOfGroup = ROWS.filter((row) => row.group === id);
  return {
    id,
    colorId: Math.floor(id / SYMBOL_COUNT),
    symbolId: id % SYMBOL_COUNT,
    rowIds: [rowsOfGroup[0].index, rowsOfGroup[1].index] as [number, number],
  };
});

export function slotWorld(row: Row, slot: number): { x: number; y: number; z: number } {
  return { x: row.x, y: row.y, z: row.z0 + slot * SLOT_PITCH };
}

export interface Box {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

/** The row's grab volume: the row of slots inflated by half a tape all round. */
export function rowChannel(row: Row): Box {
  const centreZ = row.z0 + ((SLOTS_PER_ROW - 1) * SLOT_PITCH) / 2;
  const halfZ = ROW_LEN / 2 + TAPE_H / 2;
  const halfX = TAPE_D / 2 + TAPE_D / 2;
  const halfY = TAPE_W / 2 + TAPE_W / 2;
  return {
    min: { x: row.x - halfX, y: row.y - halfY, z: centreZ - halfZ },
    max: { x: row.x + halfX, y: row.y + halfY, z: centreZ + halfZ },
  };
}

export const STATIONS = {
  home: { name: 'Home', position: [-0.1, 1.56, 0.6], lookAt: [-0.95, 1.05, -2.9], fov: 62 },
  desk: { name: 'Desk', position: [-0.75, 1.35, -0.55], lookAt: [-1.8, 0.92, -1.5], fov: 58 },
  shelves: { name: 'Shelves', position: [1.7, 1.6, 0.35], lookAt: [3.5, 1.45, -1.0], fov: 70 },
  bench: { name: 'Bench', position: [1.55, 1.45, 0.55], lookAt: [2.6, 0.95, 1.6], fov: 62 },
} as const satisfies Record<string, CameraPreset>;

/** The six approved shots (`room.gd:1204-1212`), used verbatim. */
export const DIAGNOSTIC_CAMERAS: readonly CameraPreset[] = [
  { name: '01_room', position: [-0.1, 1.56, 0.6], lookAt: [-0.95, 1.05, -2.9], fov: 62 },
  { name: '02_pile', position: [-0.75, 1.35, -0.55], lookAt: [-1.8, 0.92, -1.5], fov: 58 },
  { name: '03_bench', position: [1.55, 1.45, 0.55], lookAt: [2.6, 0.95, 1.6], fov: 62 },
  { name: '04_shelf', position: [1.7, 1.6, 0.35], lookAt: [3.5, 1.45, -1.0], fov: 70 },
  { name: '05_macro', position: [-1.15, 1.12, -0.85], lookAt: [-1.6, 0.9, -1.3], fov: 46 },
  { name: '06_backright', position: [0.9, 1.45, 1.1], lookAt: [2.75, 1.1, -3.2], fov: 68 },
];

/**
 * T3.2 - the bench's own view, declared for the look gate and for tests only.
 *
 * It is never applied to the camera. The close-up the user asked for at 06:09 is
 * a lens on the player's own eye (`PLAYER_FOV` 60 -> `BENCH_FOV` 34 while he
 * stands at the mat), and a camera that travelled to this pose would be the
 * "bench is a screen" that `plan-m3.md` 3.2 rules out. The pose is declared so
 * the frame the user is shown is reproducible and can be laid beside the M1
 * frames, and so a test can measure the bench without a player walking there.
 */
export const REPAIR_VIEW = {
  position: [2.86, 1.55, 1.78],
  lookAt: [2.86, 0.87, 1.75],
  fov: 60,
  up: [0, 1, 0],
} as const;

/**
 * Reading-distance budget (user decision, 5 Dec 2026): the tape is measured at
 * ~0.9 m, the distance a player reads a tape from, not at a camera distance.
 * The room and shelf cameras keep their wide framing.
 *
 * Floor 55 px: the worst approved camera at 0.9 m is `04_shelf` (fov 70) at
 * 58.4 px, so 55 keeps a real margin without gating on a value the pipeline
 * clears trivially. The approved Godot build uses the same six camera presets
 * and the same tape dimensions, so its frames subtend the same size at 0.9 m.
 * The printed symbol lives on the row tag, so there is no per-tape symbol
 * budget any more.
 */
export const LEGIBILITY = {
  tapeWidthPxAt900mm: { min: 55 },
} as const;

export const STACK_LIMITS = {
  maxHeight: 8,
  maxYawRad: (6 * Math.PI) / 180,
  maxOffsetM: 0.008,
} as const;

export const CENTRE_SCATTER = {
  id: 'floor-centre', kind: 'floor',
  centre: { x: 0.05, y: 0, z: 0.29 },
  half: { x: 1.9, y: 0, z: 1.25 },
} as const;

/** Scatter surfaces: the desk, two side tables and the floor patches. */
export const SURFACES = [
  CENTRE_SCATTER,
  { id: 'desk', kind: 'desk', centre: { x: -1.7, y: 0.82, z: -1.5 }, half: { x: 1.35, y: 0, z: 0.6 } },
  { id: 'side-left', kind: 'table', centre: { x: -3.1, y: 0.74, z: 1.2 }, half: { x: 0.35, y: 0, z: 0.3 } },
  { id: 'side-right', kind: 'table', centre: { x: 1.05, y: 0.74, z: 2.3 }, half: { x: 0.35, y: 0, z: 0.3 } },
  { id: 'floor-back', kind: 'floor', centre: { x: 0.2, y: 0, z: -2.6 }, half: { x: 1.4, y: 0, z: 0.6 } },
  { id: 'floor-left', kind: 'floor', centre: { x: -2.6, y: 0, z: -0.4 }, half: { x: 0.7, y: 0, z: 0.9 } },
  { id: 'floor-right', kind: 'floor', centre: { x: 2.4, y: 0, z: 1.9 }, half: { x: 0.8, y: 0, z: 0.7 } },
] as const;

/**
 * T4.3b - the two containers the skills add, as support surfaces.
 *
 * They are not in `SURFACES` on purpose: `SCATTER_SURFACES` is that list
 * (`constants.ts`), and the opening pile is scattered over every entry in it, so
 * a cart the player has not bought must not be able to have tapes on it. They
 * are legal in a save (`save.ts` reads both lists), and the interaction counts
 * them as surfaces only while they are owned.
 *
 * Placement is a first pass and the user's to move: the cart stands in the floor
 * band in front of the right-hand shelves, the second tray in front of the back
 * shelves, both clear of the bench and the desk.
 */
/**
 * Where the notebook lies (T5.2): on the right-hand side table, whose top is at
 * 0.74 m (`SURFACES`). Declared here rather than derived in the room so the prop
 * and the reach cannot disagree about where it is.
 */
export const NOTEBOOK_AT = { x: 1.02, y: 0.74, z: 2.28 } as const;
/** The bench's reach, reused: one arm's length is one arm's length (§6). */
export const NOTEBOOK_REACH_M = 1.2;

export const SKILL_SURFACES = [
  {
    id: 'cart',
    kind: 'table',
    centre: { x: 2.2, y: 0.78, z: -0.55 },
    half: { x: 0.36, y: 0, z: 0.2 },
  },
  {
    id: 'far-tray',
    kind: 'table',
    centre: { x: -2.75, y: 0.78, z: -2.65 },
    half: { x: 0.31, y: 0, z: 0.13 },
  },
] as const;

export type SkillSurfaceId = (typeof SKILL_SURFACES)[number]['id'];

export interface SupportGraph {
  surfaceId: string;
  /** Layer 0 rests on the surface, layer n on layer n-1. */
  layers: number[][];
}

/** Structural check for a generated stack; returns problems, empty means valid. */
export function supportGraphSchema(graph: unknown): string[] {
  const problems: string[] = [];
  if (typeof graph !== 'object' || graph === null) return ['graph is not an object'];
  const candidate = graph as Partial<SupportGraph>;
  if (typeof candidate.surfaceId !== 'string' || candidate.surfaceId.length === 0) {
    problems.push('surfaceId missing');
  } else if (!SURFACES.some((surface) => surface.id === candidate.surfaceId)) {
    problems.push(`unknown surfaceId ${candidate.surfaceId}`);
  }
  if (!Array.isArray(candidate.layers) || candidate.layers.length === 0) {
    problems.push('layers missing');
    return problems;
  }
  if (candidate.layers.length > STACK_LIMITS.maxHeight) {
    problems.push(`stack taller than ${STACK_LIMITS.maxHeight}`);
  }
  const seen = new Set<number>();
  candidate.layers.forEach((layer, index) => {
    if (!Array.isArray(layer) || layer.length === 0) {
      problems.push(`layer ${index} is empty`);
      return;
    }
    for (const id of layer) {
      if (!Number.isInteger(id) || id < 0) problems.push(`layer ${index} has a bad tape id`);
      if (seen.has(id)) problems.push(`tape ${id} appears twice`);
      seen.add(id);
    }
  });
  return problems;
}
