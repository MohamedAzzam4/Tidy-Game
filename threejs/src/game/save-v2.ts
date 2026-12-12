/**
 * Step 2, phase 2: save version 2.
 *
 * Version 1 is keyed to 512 tapes on 64 rows of a room that no longer exists,
 * and a v1 row index has no defined mapping to a (format, group) pair, so v1 is
 * rejected rather than migrated: the file is left on disk untouched and the
 * player is told. What v2 adds over v1 is the active cabinet set (which decides
 * which tapes exist), the tray slot each tape sits in (the carry tray's five
 * slots are ordered), and the support graph's stack membership (which cannot be
 * recovered from six floats a tape).
 */

import type { FormatId } from '../three/formats';

export const SAVE_VERSION_V2 = 2;

export type TapeHome = 'cabinet' | 'surface' | 'tray' | 'cart' | 'floor';

export interface SavedTape {
  /** `formatIndex * 256 + row * 8 + slot`, so a set change cannot renumber it. */
  id: number;
  format: FormatId;
  group: number;
  slot: number;
  home: TapeHome;
  /** Which surface, when the home is not a cabinet. */
  surfaceId?: string;
  /** 0 to 4, only when the home is the tray or the cart. */
  traySlot?: number;
  pose: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
  defect?: string;
}

export interface SaveV2 {
  version: typeof SAVE_VERSION_V2;
  activeFormats: FormatId[];
  tapes: SavedTape[];
  /** `SupportGraph`: one entry per stack, the base layer first. */
  stacks: { surfaceId: string; layers: number[][] }[];
  skills: Record<string, boolean>;
  milestones: { rows: string[]; combos: string[]; cabinets: string[]; job: boolean };
  achievements: string[];
  camera: { x: number; y: number; z: number; yaw: number; pitch: number };
}

export type LoadResult =
  | { status: 'loaded'; save: SaveV2 }
  | { status: 'rejected'; problems: string[] };

/** The exact string the game already shows for a version it cannot read. */
export function versionProblem(version: unknown): string {
  return `unknown save version ${String(version)}`;
}

/**
 * Read a stored value. A v1 file is rejected with the version problem and is
 * never rewritten: the caller leaves it on disk, which is what makes the loss
 * recoverable if he goes back to an older build.
 */
export function loadV2(value: unknown, knownSurfaces: readonly string[]): LoadResult {
  if (typeof value !== 'object' || value === null) return { status: 'rejected', problems: ['not a save file'] };
  const raw = value as Partial<SaveV2> & { version?: unknown };
  if (raw.version !== SAVE_VERSION_V2) return { status: 'rejected', problems: [versionProblem(raw.version)] };

  const problems: string[] = [];
  const activeFormats = Array.isArray(raw.activeFormats) ? [...raw.activeFormats] : [];
  if (activeFormats.length === 0) problems.push('no active cabinets');

  const surfaces = new Set(knownSurfaces);
  const tapes: SavedTape[] = [];
  for (const tape of Array.isArray(raw.tapes) ? raw.tapes : []) {
    // A tape whose surface no longer exists returns to its cabinet home rather
    // than being dropped: the room moved, the tape did not.
    if (tape.home !== 'cabinet' && tape.surfaceId && !surfaces.has(tape.surfaceId)) {
      tapes.push({ ...tape, home: 'cabinet', surfaceId: undefined, traySlot: undefined });
      continue;
    }
    if ((tape.home === 'tray' || tape.home === 'cart') && (tape.traySlot === undefined || tape.traySlot < 0 || tape.traySlot > 4)) {
      problems.push(`tape ${tape.id} is in a tray with no valid slot`);
      continue;
    }
    tapes.push(tape);
  }

  const stacks = (Array.isArray(raw.stacks) ? raw.stacks : []).filter((stack) => {
    if (!surfaces.has(stack.surfaceId)) return false;
    return stack.layers.every((layer) => layer.every((id) => Number.isInteger(id) && id >= 0));
  });

  if (problems.length > 0) return { status: 'rejected', problems };

  return {
    status: 'loaded',
    save: {
      version: SAVE_VERSION_V2,
      activeFormats,
      tapes,
      stacks,
      skills: raw.skills ?? {},
      milestones: raw.milestones ?? { rows: [], combos: [], cabinets: [], job: false },
      achievements: raw.achievements ?? [],
      camera: raw.camera ?? { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 },
    },
  };
}

/** The carry tray's order survives a save, which is why `traySlot` is stored. */
export function trayOrder(save: SaveV2): number[] {
  return save.tapes
    .filter((tape) => (tape.home === 'tray' || tape.home === 'cart') && tape.traySlot !== undefined)
    .sort((a, b) => (a.traySlot as number) - (b.traySlot as number))
    .map((tape) => tape.id);
}
