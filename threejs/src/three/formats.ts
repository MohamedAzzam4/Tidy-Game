/**
 * The five cassette formats, as numbers.
 *
 * Approved by the user on 2026-12-12 (WhatsApp, the Architectural & Visual
 * Upgrade Specification, Step 1). The rules that live here and nowhere else:
 *
 *  - **Every format is a multiplier on the game's own base unit.** The base is
 *    the OQ-1 tape in `layout.ts`: `TAPE_W` (the long edge, standing vertical
 *    when seated), `TAPE_D` (the depth into the shelf) and `TAPE_H` (the
 *    thickness along the row). The specification calls the same three axes
 *    W / H / D with D as thickness, so this file never uses a bare `D`: the
 *    fields are `width`, `depth`, `thickness` and nothing else. Reading the
 *    spec's "2.2 D" as this codebase's `TAPE_D` would build a 198 mm tape.
 *
 *  - **The multiplier is applied to the scaled base, not to the 92 mm design
 *    size.** `TAPE_W/D/H` in `layout.ts` already carry the player's tape-size
 *    setting (75-150%, default 150%), so a format multiplies *those* and the
 *    factory never re-applies the setting. At the default 150% a standard tape
 *    is 138 x 90 x 23.6 mm and a double album is 47.25 mm thick. `buildFormats`
 *    takes a scale that is relative to the configured size, for a probe that
 *    wants a half-size board; 1 is the game's own.
 *
 *  - **Thickness drives the slot pitch.** The row packing is the format's own
 *    thickness plus the gap the approved board already uses
 *    (`SLOT_PITCH - TAPE_H`, 2.6 mm at 150%), so SP-3 keeps holding per
 *    format instead of only for the standard tape.
 *
 *  - **The double album's 2.0 is a thickness multiplier**, confirmed by the
 *    user on 2026-12-12 after the plan flagged that the spec's 2.2 read as
 *    depth would build a 198 mm tape. He chose 2.0 rather than 2.2 so the
 *    case reads as a double album without going bulky on the shelf.
 */

import { GROUP_COUNT, SLOTS_PER_ROW, SLOT_PITCH_BASE, TAPE_D_BASE, TAPE_H_BASE, TAPE_SCALE, TAPE_SIZE, TAPE_W_BASE } from './layout';

export type FormatId = 'standard' | 'double_wide' | 'micro' | 'transparent' | 'slipcase';

/** Which printed card a format carries. The spine never carries a number. */
export type DecalFace = 'face' | 'spine';

export interface FormatSpec {
  id: FormatId;
  title: string;
  /** Multipliers on the base unit (`TAPE_W`, `TAPE_D`, `TAPE_H`). */
  width: number;
  depth: number;
  thickness: number;
  shell: 'opaque' | 'translucent';
  faces: readonly DecalFace[];
  /**
   * How much of the face's depth the printed card covers. 1 for a full card;
   * the transparent format prints a frosted strip along one edge only, and its
   * atlas cell is that fraction as tall, so the art is never squashed into a
   * strip five times shorter than the cell it was drawn in.
   */
  faceCoverage: number;
}

export const FORMAT_SPECS: readonly FormatSpec[] = [
  {
    id: 'standard',
    title: 'Standard cassette',
    width: 1,
    depth: 1,
    thickness: 1,
    shell: 'opaque',
    faces: ['face', 'spine'],
    faceCoverage: 1,
  },
  {
    id: 'double_wide',
    title: 'Double-wide album',
    width: 1.05,
    depth: 1.08,
    thickness: 2.0,
    shell: 'opaque',
    faces: ['face', 'spine'],
    faceCoverage: 1,
  },
  {
    id: 'micro',
    title: 'Microcassette',
    width: 0.55,
    depth: 0.58,
    thickness: 0.72,
    shell: 'opaque',
    faces: ['face', 'spine'],
    faceCoverage: 1,
  },
  {
    id: 'transparent',
    title: 'Transparent cassette',
    width: 1,
    depth: 1,
    thickness: 1,
    shell: 'translucent',
    faces: ['face', 'spine'],
    faceCoverage: 0.2,
  },
  {
    id: 'slipcase',
    title: 'Cardboard slipcase',
    width: 1.06,
    depth: 1.06,
    thickness: 1.18,
    shell: 'opaque',
    faces: ['face', 'spine'],
    faceCoverage: 1,
  },
];

export interface Format extends FormatSpec {
  /** Metres, already multiplied by `TAPE_SCALE`. */
  widthM: number;
  depthM: number;
  thicknessM: number;
  /** The row packing for this format: thickness plus the approved gap. */
  slotPitch: number;
  /** One row of eight, for this format. */
  rowLength: number;
}

/** The gap the approved board keeps between two seated tapes, at the page's size. */
export const SLOT_GAP = (SLOT_PITCH_BASE - TAPE_H_BASE) * (TAPE_SIZE.percent / 100);

/** The one formula. Every catalogue in the build is this, at some scale. */
function catalogueAt(scale: number): readonly Format[] {
  const baseW = TAPE_W_BASE * scale;
  const baseH = TAPE_H_BASE * scale;
  const baseD = TAPE_D_BASE * scale;
  const gap = (SLOT_PITCH_BASE - TAPE_H_BASE) * scale;
  return FORMAT_SPECS.map((spec) => {
    const thicknessM = baseH * spec.thickness;
    const slotPitch = thicknessM + gap;
    return {
      ...spec,
      widthM: baseW * spec.width,
      depthM: baseD * spec.depth,
      thicknessM,
      slotPitch,
      rowLength: slotPitch * SLOTS_PER_ROW,
    };
  });
}

/** A percent this build can draw, clamped the way the URL is clamped. */
export const clampTapePercent = (percent: number): number =>
  Number.isFinite(percent)
    ? Math.min(TAPE_SIZE.max, Math.max(TAPE_SIZE.min, Math.round(percent)))
    : TAPE_SIZE.defaultPercent;

/**
 * P02a — the five formats at one explicit tape size.
 *
 * The shop's catalogue, the editor's preview and the board all ask this for the
 * percentage they were given, instead of reading a module-level constant that
 * was resolved from the URL at import time. Same numbers at the same percent,
 * so nothing moves today; the difference is that the percent is an argument.
 */
export const createFormatCatalogue = (percent: number): readonly Format[] =>
  catalogueAt(clampTapePercent(percent) / 100);

/**
 * The catalogue relative to the page's own size: `buildFormats()` is the page's
 * formats, `buildFormats(0.5)` is a half-size probe board. Kept because the
 * factory route and several specs call it; it is the same formula.
 */
export function buildFormats(relativeScale = 1): readonly Format[] {
  return catalogueAt(TAPE_SCALE * relativeScale);
}

/** The five formats at the current tape size. */
export const FORMATS: readonly Format[] = buildFormats();

const BY_ID = new Map<FormatId, Format>(FORMATS.map((format) => [format.id, format]));

export function formatOf(id: FormatId): Format {
  const format = BY_ID.get(id);
  if (!format) throw new Error(`no format ${id}`);
  return format;
}

export const FORMAT_IDS: readonly FormatId[] = FORMAT_SPECS.map((spec) => spec.id);

/**
 * The board's shape, approved 2026-12-12: **one row per group per format**.
 *
 * The fixed-size board and format reference use eight slots per group.
 * Shop cabinets use their actual dimensions to determine capacity instead.
 */
export const ROWS_PER_GROUP_PER_FORMAT = 1;
export const GROUPS_PER_FORMAT = GROUP_COUNT;
export const ROWS_PER_FORMAT = GROUPS_PER_FORMAT * ROWS_PER_GROUP_PER_FORMAT;
export const SLOTS_PER_FORMAT = ROWS_PER_FORMAT * SLOTS_PER_ROW;

/** Today's board size, and the default set: two cabinets, 512 tapes. */
export const DEFAULT_ACTIVE_FORMATS: readonly FormatId[] = ['standard', 'micro'];

export function slotsFor(formats: readonly FormatId[]): number {
  return formats.length * SLOTS_PER_FORMAT;
}
