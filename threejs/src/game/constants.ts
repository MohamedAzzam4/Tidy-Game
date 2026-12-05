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
 * OQ-3, the Godot rule the user kept: *every* defect blocks filing, and
 * progress counts correct filings only.
 *
 * This deliberately differs from `origin/tidy-tapes:src/game/types.ts`, where
 * `defectBlocksFiling` let a paint scuff through. The user's OQ-3 answer wins
 * over the 2D build; T-DEFECT and T-PAINT assert the 3D behaviour.
 */
export function defectBlocksFiling(defect: DefectType | null): boolean {
  return defect !== null;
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

/** A lying tape's footprint, and the gap kept between two stacks. */
export const TAPE_FOOTPRINT = { w: TAPE_W, d: TAPE_D, h: TAPE_H } as const;
export const SCATTER_GAP = 0.03;

export { GROUP_COUNT, ROWS_PER_GROUP, SLOTS_PER_ROW };
