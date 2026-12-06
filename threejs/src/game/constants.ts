/**
 * Gameplay constants for the 3D build: the numbers that are *rules*, not look.
 *
 * Geometry lives in `../three/layout.ts` (the single placement source). This
 * file only re-states what a board must contain, and it imports the geometry
 * values it needs so there is never a second copy of a tape dimension.
 *
 * Source of the 512 rule: OQ-2 (user, 2026-12-05) — 512 tapes, 512 slots,
 * 64 rows, 2 declared decor bays, and the user's standing instruction that
 * tapes == slots exactly with every slot filled (2026-11-30, "ثابتة").
 */

import { GROUP_COUNT, ROWS, ROWS_PER_GROUP, SLOTS_PER_ROW, STACK_LIMITS, SURFACES, TAPE_D, TAPE_H, TAPE_W } from '../three/layout';

/** OQ-2: the board holds exactly this many tapes. */
export const TAPES_TOTAL = 512;

/** Two rows of eight per group: 16 tapes per group, 16 slots to hold them. */
export const TAPES_PER_GROUP = ROWS_PER_GROUP * SLOTS_PER_ROW;

/** 64 playable rows (66 bays minus the 2 declared decor bays). */
export const BOARD_ROWS = ROWS.length;

/** ~28% of the board starts loose on the scatter surfaces (plan §8). */
export const LOOSE_RATE = 0.28;

/** 143 tapes start loose: enough to sort, not so many the shelves look empty. */
export const LOOSE_TOTAL = Math.round(TAPES_TOTAL * LOOSE_RATE);

/** Defects: `max(18, round(512 * 0.11))` = 56 (tasks T1.7 / T-MATH-CORE). */
export const DEFECT_RATE = 0.11;
export const DEFECT_TOTAL = Math.max(18, Math.round(TAPES_TOTAL * DEFECT_RATE));

export const DEFECT_TYPES = ['rewind', 'sticker', 'paint'] as const;
export type DefectType = (typeof DEFECT_TYPES)[number];

/**
 * Does this tape still need the bench? (user, 06:15: a damaged tape files and
 * groups like any other, and what it does not do is earn its group's
 * completion.)
 *
 * This replaces `defectBlocksFiling`, which answered "does the defect block
 * filing" - a question the rule change deleted. The two fields are not
 * redundant: `repaired` is set between `markRepaired` and `clearDefect` inside
 * the completion seam, so a tape can be repaired and still carry its defect,
 * and that tape does not need the bench again.
 */
export function tapeNeedsRepair(tape: { defect: DefectType | null; repaired: boolean }): boolean {
  return tape.defect !== null && !tape.repaired;
}

/** Stacks of loose tapes: 1..8 high, and a chain that never leans past limits. */
export const STACK_MIN_HEIGHT = 1;
export const STACK_MAX_HEIGHT = STACK_LIMITS.maxHeight;
export const STACK_MAX_YAW = STACK_LIMITS.maxYawRad;
export const STACK_MAX_OFFSET = STACK_LIMITS.maxOffsetM;

/**
 * The declared scatter surfaces. `worldgen` places loose tapes against this
 * list and nothing else, so T1.6 can replace the geometry behind an id without
 * touching generation.
 */
export const SCATTER_SURFACES = SURFACES;

/**
 * T3.1b, the walker's feel (`plan.md` §8.1, `plan-m3.md` §3.2). Walk speed and
 * acceleration are the spec's; the look sensitivity is the spec's rad per pixel;
 * `MAX_STEP_MS` is the tab-asleep guard, so a backgrounded tab cannot teleport
 * the player across the room on its first frame back.
 */
export const WALK_SPEED = 2.6;
export const ACCELERATION = 12;
export const LOOK_SENSITIVITY = 0.0022;
export const MAX_STEP_MS = 50;

/**
 * `plan-m3.md` §3.2.1: `mode` becomes `'bench'` within `BENCH_REACH_M` and
 * returns to `'walk'` only past the reach plus this, so standing on the
 * threshold cannot flicker the close-up.
 */
export const REACH_HYSTERESIS_M = 0.1;

/**
 * The bench close-up (`plan-m3.md` §3.2): the lens eases from the player's 60° to
 * 34° over 350 ms while he is in reach, and back when he walks away. The camera's
 * position never changes - it is a lens, not a move.
 */
export const BENCH_FOV = 34;
export const ZOOM_MS = 350;

/** A lying tape's footprint, and the gap kept between two stacks. */
export const TAPE_FOOTPRINT = { w: TAPE_W, d: TAPE_D, h: TAPE_H } as const;
export const SCATTER_GAP = 0.03;

/**
 * Where a stack must not be centred: under or inside furniture and props that
 * share a scatter surface. Rectangles are centre + half-extent on the floor
 * plane, already padded by a tape's half footprint, and apply to the desk top
 * or to the floor patches. Measured off the built room (props, plants, bench,
 * desk) so a stack never stands in a lamp base or a plant pot.
 */
export const SCATTER_KEEP_OUT: readonly { on: 'desk' | 'floor'; x: number; z: number; hx: number; hz: number }[] = [
  { on: 'desk', x: -2.765, z: -1.9, hx: 0.22, hz: 0.2 }, // desk lamp
  { on: 'desk', x: -0.77, z: -1.84, hx: 0.3, hz: 0.26 }, // books
  { on: 'desk', x: -2.595, z: -1.12, hx: 0.34, hz: 0.3 }, // mug
  // The desk's far left stays clear (decided 2026-12-06): a loose tape on that
  // rim is what the `05_macro` frame cut at its left edge, and the approved
  // camera and its measurements do not move for a stray tape.
  { on: 'desk', x: -2.95, z: -1.5, hx: 0.12, hz: 0.7 }, // desk far-left rim
  { on: 'floor', x: -1.7, z: -1.5, hx: 1.42, hz: 0.67 }, // under the desk
  { on: 'floor', x: 2.75, z: 1.75, hx: 1.02, hz: 0.5 }, // under the bench
  { on: 'floor', x: 0.2, z: -3.14, hx: 0.42, hz: 0.42 }, // plant-fiddle-back
  { on: 'floor', x: 1.0, z: -3.0, hx: 0.42, hz: 0.42 }, // plant-snake-wall
  { on: 'floor', x: -3.45, z: -3.1, hx: 0.42, hz: 0.42 }, // plant-snake-corner
  { on: 'floor', x: 3.57, z: -2.92, hx: 0.42, hz: 0.42 }, // plant-right
  { on: 'floor', x: -3.6, z: 2.55, hx: 0.5, hz: 0.5 }, // plant-left
  { on: 'floor', x: 1.9, z: 3.05, hx: 0.45, hz: 0.45 }, // plant-fiddle-bench
];

/**
 * The desk is the sorting desk and the pile belongs on it (decided
 * 2026-12-06): its stacks are the tall ones, and it takes every other stack
 * before any other surface is offered a cell.
 *
 * 6 to 8, not the 6 to 10 asked for: `STACK_LIMITS.maxHeight` is 8 in the
 * approved layout, and raising it is a change to the source's stack rule, not
 * a scatter tweak. Two more tapes per desk stack is one constant away.
 */
export const DESK_STACK_MIN = 6;
export const DESK_STACK_MAX = STACK_LIMITS.maxHeight;
/** Every other stack goes to the desk first: it is the sorting desk, and the pile should be on it. */
export const DESK_FIRST_EVERY = 2;

export { GROUP_COUNT, ROWS_PER_GROUP, SLOTS_PER_ROW };
