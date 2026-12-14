import { TAPES_TOTAL, type DefectType } from './constants';
import { GROUP_COUNT, ROWS, SKILL_SURFACES, SLOTS_PER_ROW, STACK_LIMITS, SURFACES, TAPE_SIZE } from '../three/layout';
import { CABINET_BLOCKS } from './model';
import { isAchievementId } from './achievements';
import { TRAY_SLOTS } from '../three/tray';

/**
 * T4.1a — the save file, as data and as rules. Pure: no DOM, no Three.js, no
 * timers. The shell owns when to write; this module owns what a valid file is.
 *
 * The shape is plan §8. Two things about it are worth stating where the code
 * is, because both were decisions rather than accidents:
 *
 *  - **It is a snapshot, not a log.** The loose tapes are physics bodies, and a
 *    log of actions cannot deterministically replay a physics board, so the
 *    file holds each loose tape's settled pose instead. `spec.md:436-452`'s
 *    action log and FR-20 are superseded by this and by D1.
 *  - **Two halves.** `run` is what "New game" clears; `record` is the lifetime
 *    collection and is kept; `settings` are his preferences and are kept too
 *    (D6, R16). Capacity is *not* stored: it is derived from the unlocked set,
 *    so the tray length and the unlock list cannot disagree (R5).
 */

export const SAVE_KEY = 'tidy-tapes-3d-save-v1';
/**
 * Where an unreadable file is kept once the player has exported a copy and
 * chosen a fresh room (P01a). It is never deleted by a later boot: the point of
 * the copy is that it outlives the warning. R15/D9's "kept for exactly one
 * boot, then removed" is superseded here — deleting it was how the only copy of
 * his run disappeared.
 */
export const REJECTED_KEY = 'tidy-tapes-3d-save-v1-rejected';
export const SAVE_VERSION = 1;

/** The five mixer channels, in the order the panel lists them. */
export const SOUND_CHANNELS = ['master', 'tape-pickup', 'tape-impact', 'tape-clack', 'tape-seat'] as const;
export type SoundChannel = (typeof SOUND_CHANNELS)[number];

export type SavedTapeState = 'shelved' | 'loose' | 'repair';
export type SavedPose = [number, number, number, number, number, number, number];

export interface SavedTape {
  id: number;
  state: SavedTapeState;
  row: number | null;
  slot: number | null;
  defect: DefectType | null;
  repaired: boolean;
  /** Position and quaternion, loose tapes only. */
  pose: SavedPose | null;
  supportId: number | null;
  surfaceId: string | null;
}

/**
 * The act log, as persisted. The achievement predicates (T4.4) read a narrower
 * view of this; the file only has to round-trip it.
 */
export interface SavedActs {
  everMisfiled: boolean;
  misfileRecovered: number;
  handFiledRows: number[];
  batchRows: number[];
  stackRows: number[];
  longCarryFiled: number;
  wallExtremes: {
    right: { top: boolean; bottom: boolean };
    back: { top: boolean; bottom: boolean };
  };
}

export interface SavedMilestones {
  rowIds: number[];
  groupIds: number[];
  blockIds: number[];
  jobComplete: boolean;
}

export interface SavedRun {
  playSeconds: number;
  tapes: SavedTape[];
  /** Tape ids by slot, in tray order. Length is the derived capacity. */
  tray: Array<number | null>;
  acts: SavedActs;
  milestones: SavedMilestones;
}

export interface SavedAchievement {
  id: string;
  at: number;
  correct: number;
  playSeconds: number;
}

export interface SavedRecord {
  /**
   * Unlock ids that are on. Monotonic: the loader trusts this list (D8).
   * Today the only unlocks are the skills, so an id the catalogue does not have
   * is a file this build cannot draw (T4.3a).
   */
  unlocked: Record<string, boolean>;
  switchedOn: Record<string, boolean>;
  /**
   * The rows that have paid a spool, each id once, ever (T9.1). This is the
   * income: what he has earned is derived from its length, and what he has
   * *spent* is derived from `unlocked` and the catalogue's prices (`skills.ts`),
   * so a price change re-prices what he already owns instead of leaving the
   * balance and the flags disagreeing.
   *
   * A set rather than a total because a total has to be policed against the run
   * that produced it, and the run is cleared by "New game" while the income is
   * not. With a set, paying is idempotent and there is nothing to police.
   */
  paidRows: number[];
  achievements: SavedAchievement[];
  notebook: { lastOpenedAt: number };
}

export interface SavedSettings {
  muted: boolean;
  volumes: Record<SoundChannel, number>;
  /** Percent, 25 to 250, as the panel shows it. */
  sensitivity: number;
}

export interface SaveFile {
  version: typeof SAVE_VERSION;
  savedAt: number;
  tapeSizePercent: number;
  seed: number;
  startOnFloor: boolean;
  run: SavedRun;
  record: SavedRecord;
  settings: SavedSettings;
}

/** Unlock ids that each add a tray slot. Empty until the unlock catalogue lands. */
export const CAPACITY_UNLOCKS: readonly string[] = [];

/**
 * The tray's capacity, derived rather than stored (R5). One number, computed
 * from the unlock list the save already carries.
 */
export const capacityFor = (unlocked: Record<string, boolean>): number =>
  TRAY_SLOTS + CAPACITY_UNLOCKS.filter((id) => unlocked[id] === true).length;

export const emptyActs = (): SavedActs => ({
  everMisfiled: false,
  misfileRecovered: 0,
  handFiledRows: [],
  batchRows: [],
  stackRows: [],
  longCarryFiled: 0,
  wallExtremes: {
    right: { top: false, bottom: false },
    back: { top: false, bottom: false },
  },
});

export const emptyMilestones = (): SavedMilestones => ({
  rowIds: [],
  groupIds: [],
  blockIds: [],
  jobComplete: false,
});

export const emptyRecord = (): SavedRecord => ({
  unlocked: {},
  switchedOn: {},
  paidRows: [],
  achievements: [],
  notebook: { lastOpenedAt: 0 },
});

export const defaultSettings = (): SavedSettings => ({
  muted: false,
  volumes: {
    master: 1,
    'tape-pickup': 1,
    'tape-impact': 1,
    'tape-clack': 1,
    'tape-seat': 1,
  },
  sensitivity: 1,
});

/** A run with nothing in it: the state "New game" leaves behind (R16). */
export const emptyRun = (capacity: number): SavedRun => ({
  playSeconds: 0,
  tapes: [],
  tray: Array.from({ length: capacity }, () => null),
  acts: emptyActs(),
  milestones: emptyMilestones(),
});

/** The save a fresh boot starts from, before anything has been filed. */
export const freshSave = (seed: number, startOnFloor: boolean, tapeSizePercent: number): SaveFile => ({
  version: SAVE_VERSION,
  savedAt: 0,
  tapeSizePercent,
  seed,
  startOnFloor,
  run: emptyRun(capacityFor({})),
  record: emptyRecord(),
  settings: defaultSettings(),
});

/** Everything "New game" keeps: the record half and the settings, no run. */
export const recordOnly = (save: SaveFile): SaveFile => ({
  ...save,
  savedAt: Date.now(),
  run: emptyRun(capacityFor(save.record.unlocked)),
});

export interface SaveContext {
  /** `TAPE_SIZE.percent` for the page that is loading. */
  tapeSizePercent: number;
}

const DEFECTS: readonly string[] = ['rewind', 'sticker', 'paint'];
// Both lists: a bought container is a legal place for a tape to rest, and a
// save written with a tape on the cart has to load in a room that still has it.
const SURFACE_IDS: readonly string[] = [...SURFACES, ...SKILL_SURFACES].map((surface) => surface.id);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isIntegerInRange = (value: unknown, min: number, max: number): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const uniqueInRange = (value: unknown, min: number, max: number, label: string, problems: string[]): void => {
  if (!Array.isArray(value)) {
    problems.push(`${label} is not a list`);
    return;
  }
  const seen = new Set<number>();
  for (const entry of value) {
    if (!isIntegerInRange(entry, min, max)) {
      problems.push(`${label} holds ${String(entry)}, outside ${min}..${max}`);
      return;
    }
    if (seen.has(entry)) {
      problems.push(`${label} repeats ${entry}`);
      return;
    }
    seen.add(entry);
  }
};

const validatePose = (pose: unknown, id: number, problems: string[]): void => {
  if (!Array.isArray(pose) || pose.length !== 7 || !pose.every(isFiniteNumber)) {
    problems.push(`tape ${id} has no valid pose`);
    return;
  }
  const [, , , qx, qy, qz, qw] = pose as SavedPose;
  const length = Math.hypot(qx, qy, qz, qw);
  if (Math.abs(length - 1) > 1e-3) problems.push(`tape ${id} has an unnormalised quaternion`);
};

const validateActs = (acts: unknown, problems: string[]): void => {
  if (!isPlainObject(acts)) {
    problems.push('acts is not an object');
    return;
  }
  if (typeof acts.everMisfiled !== 'boolean') problems.push('acts.everMisfiled is not a boolean');
  for (const key of ['misfileRecovered', 'longCarryFiled']) {
    if (!isFiniteNumber(acts[key])) problems.push(`acts.${key} is not a number`);
  }
  for (const key of ['handFiledRows', 'batchRows', 'stackRows']) {
    if (!Array.isArray(acts[key])) problems.push(`acts.${key} is not a list`);
  }
  if (!isPlainObject(acts.wallExtremes)) problems.push('acts.wallExtremes is not an object');
};

const validateSettings = (settings: unknown, problems: string[]): void => {
  if (!isPlainObject(settings)) {
    problems.push('settings is not an object');
    return;
  }
  if (typeof settings.muted !== 'boolean') problems.push('settings.muted is not a boolean');
  if (!isFiniteNumber(settings.sensitivity)) problems.push('settings.sensitivity is not a number');
  if (!isPlainObject(settings.volumes)) {
    problems.push('settings.volumes is not an object');
    return;
  }
  for (const channel of SOUND_CHANNELS) {
    const level = settings.volumes[channel];
    if (!isFiniteNumber(level) || level < 0 || level > 1.5) {
      problems.push(`settings.volumes.${channel} is outside 0..1.5`);
    }
  }
};

const validateRecord = (record: unknown, problems: string[]): void => {
  if (!isPlainObject(record)) {
    problems.push('record is not an object');
    return;
  }
  for (const key of ['unlocked', 'switchedOn'] as const) {
    const map = record[key];
    if (!isPlainObject(map)) {
      problems.push(`record.${key} is not an object`);
      continue;
    }
    for (const [id, value] of Object.entries(map)) {
      if (typeof value !== 'boolean') problems.push(`record.${key}.${id} is not a boolean`);
    }
  }
  // An unlock id the catalogue does not have is *kept*, not rejected, and the
  // ledger ignores it: it costs nothing and draws nothing, so the file stays
  // legal for a build that has not shipped the thing it names yet (D8). An
  // unknown achievement id is rejected instead, and the difference is what the
  // two are for: the collection would draw a nameless row, and the order book
  // simply has one entry fewer.
  // The paid set is the only thing that decides what he has earned, and it is
  // checked as a set: whole row indices, unique, inside the board. Nothing is
  // rejected for disagreeing with a *run* — the balance is clamped on read
  // (`skills.ts`), so a re-price or a board change cannot make every existing
  // save unloadable (T9.1).
  uniqueInRange(record.paidRows, 0, ROWS.length - 1, 'record.paidRows', problems);
  if (!Array.isArray(record.achievements)) {
    problems.push('record.achievements is not a list');
  } else {
    const seen = new Set<string>();
    for (const entry of record.achievements) {
      if (!isPlainObject(entry) || typeof entry.id !== 'string' || !isFiniteNumber(entry.at)) {
        problems.push('record.achievements holds a malformed entry');
        break;
      }
      // An id the catalogue does not have is a file this build cannot draw: the
      // collection would show a row with no name, and re-earning it would be
      // impossible. Rejecting is the only honest answer (§8).
      if (!isAchievementId(entry.id)) {
        problems.push(`record.achievements holds unknown achievement ${entry.id}`);
        break;
      }
      if (!isFiniteNumber(entry.correct) || !isFiniteNumber(entry.playSeconds)) {
        problems.push(`achievement ${entry.id} has no moment`);
        break;
      }
      if (seen.has(entry.id)) {
        problems.push(`achievement ${entry.id} appears twice`);
        break;
      }
      seen.add(entry.id);
    }
  }
  if (!isPlainObject(record.notebook) || !isFiniteNumber(record.notebook.lastOpenedAt)) {
    problems.push('record.notebook.lastOpenedAt is not a number');
  }
};

/**
 * Every rule the file can be checked against without the room's geometry. What
 * this cannot check is stated in plan §8: containment, y and stack stability
 * need the collider set, so they are left to a visual pass.
 */
export const validateSave = (value: unknown, context: SaveContext): string[] => {
  const problems: string[] = [];
  if (!isPlainObject(value)) return ['save is not an object'];
  if (value.version !== SAVE_VERSION) return [`unknown save version ${String(value.version)}`];
  if (!isFiniteNumber(value.savedAt)) problems.push('savedAt is not a number');
  if (value.tapeSizePercent !== context.tapeSizePercent) {
    problems.push(
      `tapeSizePercent ${String(value.tapeSizePercent)} does not match this page's ${context.tapeSizePercent}`,
    );
  }
  if (!isFiniteNumber(value.seed)) problems.push('seed is not a number');
  if (typeof value.startOnFloor !== 'boolean') problems.push('startOnFloor is not a boolean');
  validateRecord(value.record, problems);
  validateSettings(value.settings, problems);

  const run = value.run;
  if (!isPlainObject(run)) return [...problems, 'run is not an object'];
  if (!isFiniteNumber(run.playSeconds)) problems.push('run.playSeconds is not a number');
  validateActs(run.acts, problems);

  const unlocked = isPlainObject(value.record) && isPlainObject(value.record.unlocked)
    ? (value.record.unlocked as Record<string, boolean>)
    : {};
  const capacity = capacityFor(unlocked);

  const tray = run.tray;
  if (!Array.isArray(tray) || tray.length !== capacity) {
    problems.push(`tray length is not the derived capacity (${capacity})`);
  }

  const milestones = run.milestones;
  if (!isPlainObject(milestones)) {
    problems.push('run.milestones is not an object');
  } else {
    uniqueInRange(milestones.rowIds, 0, ROWS.length - 1, 'milestones.rowIds', problems);
    uniqueInRange(milestones.groupIds, 0, GROUP_COUNT - 1, 'milestones.groupIds', problems);
    uniqueInRange(milestones.blockIds, 0, CABINET_BLOCKS.length - 1, 'milestones.blockIds', problems);
    if (typeof milestones.jobComplete !== 'boolean') problems.push('milestones.jobComplete is not a boolean');
  }

  const tapes = run.tapes;
  if (!Array.isArray(tapes)) return [...problems, 'run.tapes is not a list'];
  // A run snapshot is the whole board or nothing at all: a partial list would
  // silently leave the missing tapes where the seed put them, which is a wrong
  // board rather than a damaged file, and the player would never know.
  if (tapes.length !== 0 && tapes.length !== TAPES_TOTAL) {
    problems.push(`run.tapes holds ${tapes.length} tapes; a run holds ${TAPES_TOTAL} and an empty run holds 0`);
  }
  const seenTape = new Set<number>();
  const seated = new Map<string, number>();
  const byId = new Map<number, SavedTape>();
  for (const entry of tapes) {
    if (!isPlainObject(entry) || !isIntegerInRange(entry.id, 0, TAPES_TOTAL - 1)) {
      problems.push('run.tapes holds a tape with no valid id');
      break;
    }
    const tape = entry as unknown as SavedTape;
    if (seenTape.has(tape.id)) {
      problems.push(`tape ${tape.id} appears twice`);
      break;
    }
    seenTape.add(tape.id);
    byId.set(tape.id, tape);
    if (tape.state !== 'shelved' && tape.state !== 'loose' && tape.state !== 'repair') {
      problems.push(`tape ${tape.id} has state ${String(tape.state)}`);
      break;
    }
    if (tape.defect !== null && !DEFECTS.includes(String(tape.defect))) {
      problems.push(`tape ${tape.id} has defect ${String(tape.defect)}`);
      break;
    }
    if (typeof tape.repaired !== 'boolean') {
      problems.push(`tape ${tape.id} has no repaired flag`);
      break;
    }
    if (tape.state === 'shelved') {
      if (!isIntegerInRange(tape.row, 0, ROWS.length - 1)) {
        problems.push(`shelved tape ${tape.id} has no valid row`);
        break;
      }
      if (!isIntegerInRange(tape.slot, 0, SLOTS_PER_ROW - 1)) {
        problems.push(`shelved tape ${tape.id} has no valid slot`);
        break;
      }
      const key = `${tape.row}:${tape.slot}`;
      const occupant = seated.get(key);
      if (occupant !== undefined) {
        problems.push(`row ${tape.row} slot ${tape.slot} holds both ${occupant} and ${tape.id}`);
        break;
      }
      seated.set(key, tape.id);
      if (tape.pose !== null) problems.push(`shelved tape ${tape.id} carries a pose`);
    } else {
      validatePose(tape.pose, tape.id, problems);
      if (tape.surfaceId !== null && !SURFACE_IDS.includes(String(tape.surfaceId))) {
        problems.push(`tape ${tape.id} rests on unknown surface ${String(tape.surfaceId)}`);
        break;
      }
    }
  }

  // Support chains: every supportId names a tape in the file, no cycles, and no
  // chain longer than the stack limit the layout enforces.
  for (const tape of byId.values()) {
    if (tape.supportId === null) continue;
    if (!byId.has(tape.supportId)) {
      problems.push(`tape ${tape.id} rests on tape ${tape.supportId}, which is not in the file`);
      continue;
    }
    let steps = 0;
    let cursor: SavedTape | undefined = tape;
    const walked = new Set<number>();
    while (cursor && cursor.supportId !== null) {
      if (walked.has(cursor.id)) {
        problems.push(`support chain through tape ${tape.id} is a cycle`);
        break;
      }
      walked.add(cursor.id);
      steps += 1;
      if (steps > STACK_LIMITS.maxHeight) {
        problems.push(`support chain through tape ${tape.id} is longer than ${STACK_LIMITS.maxHeight}`);
        break;
      }
      cursor = byId.get(cursor.supportId);
    }
  }

  if (Array.isArray(tray)) {
    const seenTray = new Set<number>();
    for (const id of tray) {
      if (id === null) continue;
      if (!isIntegerInRange(id, 0, TAPES_TOTAL - 1)) {
        problems.push(`tray holds ${String(id)}, which is not a tape id`);
        break;
      }
      if (seenTray.has(id)) {
        problems.push(`tray holds tape ${id} twice`);
        break;
      }
      seenTray.add(id);
      const tape = byId.get(id);
      if (tape && tape.state === 'shelved') {
        problems.push(`tape ${id} is both in the tray and seated in a row`);
        break;
      }
    }
  }

  return problems;
};

export type ParseResult =
  | { ok: true; save: SaveFile }
  | { ok: false; problems: string[] };

/**
 * Files written before T9.1 carry a `record.spools` total instead of the paid
 * set. They do not need a new version: a run's finished rows are in the file, so
 * the set is filled from `run.milestones.rowIds` — the rows that paid — and the
 * old total is dropped rather than trusted, because it is the number that could
 * disagree. The player who tidied twenty rows does not have to tidy them again.
 */
const adoptPaidRows = (value: unknown): void => {
  if (!isPlainObject(value)) return;
  const record = value.record;
  if (!isPlainObject(record)) return;
  // The old total is dropped even when the set is already there: it is the
  // number that could disagree with the set, so nothing downstream may read it.
  delete record.spools;
  if (record.paidRows !== undefined) return;
  const run = value.run;
  const rowIds = isPlainObject(run) && isPlainObject(run.milestones) && Array.isArray(run.milestones.rowIds)
    ? run.milestones.rowIds.filter((id): id is number => Number.isInteger(id))
    : [];
  record.paidRows = [...new Set(rowIds)];
};

export const parseSave = (raw: string | null, context: SaveContext): ParseResult => {
  if (raw === null) return { ok: false, problems: ['there is no save'] };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, problems: ['the save is not valid JSON'] };
  }
  adoptPaidRows(value);
  const problems = validateSave(value, context);
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, save: value as SaveFile };
};

/** The bit of `Storage` this module needs, so a test can pass a fake. */
export type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export type StorageProbe =
  | { status: 'ready'; storage: SaveStorage }
  | { status: 'blocked'; problems: string[] };

/**
 * P01a — reach a storage object without trusting it.
 *
 * A browser can refuse the *property read* itself (a privacy setting, a
 * partitioned third-party frame), before any method is ever called, so a
 * `try { localStorage.getItem(...) }` around the call is not enough: the throw
 * happens on the way to the call. Everything that touches storage goes through
 * here first.
 */
export const probeStorage = (read: () => unknown): StorageProbe => {
  let storage: unknown;
  try {
    storage = read();
  } catch (error) {
    return {
      status: 'blocked',
      problems: [`this browser refuses access to local storage (${describeError(error)})`],
    };
  }
  if (!storage || typeof (storage as Storage).getItem !== 'function') {
    return { status: 'blocked', problems: ['this page has no local storage to read'] };
  }
  return { status: 'ready', storage: storage as SaveStorage };
};

export type SaveRead =
  | { status: 'blocked'; problems: string[] }
  | { status: 'empty' }
  | { status: 'valid'; raw: string; save: SaveFile }
  /**
   * A sound file, written at another tape size than this page asked for. It is
   * not corrupt and it is not a reason to throw the run away: the page can be
   * corrected to the size the file was saved at (P01a).
   */
  | { status: 'size-mismatch'; raw: string; save: SaveFile; savedPercent: number; pagePercent: number }
  | { status: 'invalid'; raw: string; problems: string[] };

/**
 * P01a — read the save without writing anything.
 *
 * The old `loadFrom` copied a rejected file to `REJECTED_KEY` and removed the
 * run key in the same breath, so a boot that could not read his run destroyed
 * it. This one only reads. Every decision about what to do with the bytes (a
 * recovery screen, an export, a fresh room) belongs to the caller, and no path
 * here removes or replaces them.
 */
export const inspectSave = (storage: SaveStorage | null, context: SaveContext): SaveRead => {
  if (!storage) return { status: 'blocked', problems: ['this page has no local storage to read'] };
  let raw: string | null;
  try {
    raw = storage.getItem(SAVE_KEY);
  } catch (error) {
    return { status: 'blocked', problems: [`this browser refuses to read the save (${describeError(error)})`] };
  }
  if (raw === null) return { status: 'empty' };

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { status: 'invalid', raw, problems: ['the save is not valid JSON'] };
  }
  adoptPaidRows(value);

  // Validate the file against the size it declares, when that size is one this
  // build can draw. A size the file does not legally declare is not a second
  // chance: it is an invalid file, and `validateSave` says so.
  const declared = isPlainObject(value) ? value.tapeSizePercent : undefined;
  const declaredOk = isIntegerInRange(declared, TAPE_SIZE.min, TAPE_SIZE.max);
  const problems = validateSave(value, {
    tapeSizePercent: declaredOk ? (declared as number) : context.tapeSizePercent,
  });
  if (problems.length > 0) return { status: 'invalid', raw, problems };

  const save = value as SaveFile;
  if (save.tapeSizePercent !== context.tapeSizePercent) {
    return {
      status: 'size-mismatch',
      raw,
      save,
      savedPercent: save.tapeSizePercent,
      pagePercent: context.tapeSizePercent,
    };
  }
  return { status: 'valid', raw, save };
};

export const writeSaveTo = (storage: Pick<Storage, 'setItem'>, save: SaveFile): boolean => {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    // A full or blocked storage must not take the room down with it. The
    // caller decides what a failed write means; the migration below uses it to
    // keep the old keys until a save that carries them has landed.
    return false;
  }
};

// --- The settings the pre-save build left behind (T4.2a) ---------------------
//
// Before T4.1b the panel kept its own state in the browser: the mouse
// sensitivity in `localStorage` and the five mixer sliders in `sessionStorage`
// (`three/game-tuning.ts` at b9ee10d:75-89). The keys are gone from the code
// now, but a player who set them there still has them, and losing his levels to
// a key move would be a bug he can see. They are read once, folded into the
// settings block, and deleted only after the save that carries them is written.

export const LEGACY_SENSITIVITY_KEY = 'tidy-tapes/mouse-sensitivity';
export const LEGACY_VOLUME_PREFIX = 'tidy-tapes-volume/';
/** The old sliders' ranges, in percent, as the panel declared them. */
export const LEGACY_SENSITIVITY_PERCENT = { min: 25, max: 250 } as const;
export const LEGACY_VOLUME_PERCENT = { min: 0, max: 150 } as const;

export interface LegacyStorages {
  /** `localStorage`, where the sensitivity key lived. */
  local: SaveStorage;
  /** `sessionStorage`, where the five mixer sliders lived. */
  session: SaveStorage;
}

export interface LegacySettings {
  /** Which fields the old keys supplied, in the order they were read. */
  fields: string[];
  /** The old keys that are now safe to delete, one per field. */
  keys: string[];
}

/**
 * One old slider value, as a 0-1.5 level. A missing key is null, and a value
 * that is not a number is null too: a corrupt key must not stop the others from
 * migrating. Out-of-range values are clamped rather than dropped, because the
 * only way to get one is a slider that used to exist.
 */
const legacyLevel = (raw: string | null, range: { min: number; max: number }): number | null => {
  if (raw === null) return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  return Math.min(range.max, Math.max(range.min, value)) / 100;
};

/**
 * Read the old keys into `settings`, in place. Nothing is deleted here: the
 * caller deletes `keys` after the save carrying these values has been written,
 * so a failed write cannot cost the player the levels it was meant to keep.
 */
export const readLegacySettings = (storages: LegacyStorages, settings: SavedSettings): LegacySettings => {
  const fields: string[] = [];
  const keys: string[] = [];
  const sensitivity = legacyLevel(storages.local.getItem(LEGACY_SENSITIVITY_KEY), LEGACY_SENSITIVITY_PERCENT);
  if (sensitivity !== null) {
    settings.sensitivity = sensitivity;
    fields.push('sensitivity');
    keys.push(LEGACY_SENSITIVITY_KEY);
  }
  for (const channel of SOUND_CHANNELS) {
    const key = LEGACY_VOLUME_PREFIX + channel;
    const level = legacyLevel(storages.session.getItem(key), LEGACY_VOLUME_PERCENT);
    if (level === null) continue;
    settings.volumes[channel] = level;
    fields.push(`volumes.${channel}`);
    keys.push(key);
  }
  return { fields, keys };
};

/** Delete the old keys. Only call this once the save that carries them is written. */
export const removeLegacySettings = (storages: LegacyStorages, keys: readonly string[]): void => {
  for (const key of keys) {
    if (key === LEGACY_SENSITIVITY_KEY) storages.local.removeItem(key);
    else storages.session.removeItem(key);
  }
};

/** What `bootGame` needs from the file: the board it rebuilds, and the tray. */
export const bootOptionsFrom = (save: SaveFile): {
  seed: number;
  startOnFloor: boolean;
  trayCapacity: number;
} => ({
  seed: save.seed,
  startOnFloor: save.startOnFloor,
  trayCapacity: capacityFor(save.record.unlocked),
});
