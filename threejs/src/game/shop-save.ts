import { canonicalJson, hashOfJson } from './sha256';
import type { JobCabinet, ShopJob } from './shop-job';

/**
 * P03a — the shop's save record, version 3, and the boundary around it.
 *
 * v1 is the room's file and v2 was a format-shaped experiment; neither is read
 * or migrated here. v3 lives under its own key, carries its own rules version,
 * and is written as one JSON record so a half-written state is not a state at
 * all.
 *
 * The reader is deliberately paranoid, in this order, because each step is
 * cheaper than the next: refuse anything over the byte limit before parsing,
 * parse without building anything, check the version and the integers, then
 * check the shape, then - only if the caller has the job - check every reference
 * against the job's own keys and capacity. Anything that fails comes back as a
 * recovery reason, never as a partly restored run.
 */

export const SHOP_SAVE_KEY = 'tidy-tapes-3d-shop-v3';
export const SHOP_SAVE_VERSION = 3 as const;
export const SHOP_RULES_VERSION = 1 as const;
/** The proposed per-record ceiling, before the worst full job is measured. */
export const SHOP_SAVE_LIMIT_BYTES = 4 * 1024 * 1024;
export const CARRY_SLOT_COUNT = 5;

export interface ShopSettings {
  sensitivity: number;
  muted: boolean;
  /** Per-channel gain, 0..1. */
  channelGains: Record<string, number>;
  /** P06-P08 preferences, by name. */
  preferences: Record<string, boolean>;
}

export interface ShopAchievementRecord {
  id: string;
  atMs: number;
}

export interface ShopLifetime {
  /** Distinct row keys that have paid, in the order they first paid. */
  paidRowKeys: string[];
  ownedSkills: string[];
  flags: Record<string, boolean>;
  achievements: ShopAchievementRecord[];
  progress: number;
  playSeconds: number;
  notebookReadAtMs: number;
}

export interface SeatedPair {
  homeKey: string;
  destinationKey: string;
}

export interface LoosePose {
  key: string;
  surface: string;
  parentKey: string | null;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

export interface StackRecord {
  stackId: string;
  /** The original stack, base layer first: unique issued keys. */
  keys: string[];
}

export interface ShopCamera {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface ShopMilestoneRecord {
  rows: string[];
  combos: number[];
  cabinets: string[];
  job: boolean;
}

/**
 * Where a seated tape came from, and how far it was carried: the facts the
 * badges read. `path` is how it reached the row - in hand, from a carry load, or
 * in a batch; `carryLoadId` names the load it came out of, null when it came by
 * hand; `distanceM` is what the player actually carried it, in metres.
 */
export type PlacementPath = 'hand' | 'carry' | 'batch';

export interface PlacementFact {
  key: string;
  path: PlacementPath;
  carryLoadId: number | null;
  distanceM: number;
}

/**
 * The run's acts. `everMisfiled` is cumulative on purpose - it is what makes
 * Clean Finish something he did rather than a free ride - while `placements` and
 * `priorMistakes` describe the *current* placement only and are cleared when a
 * tape leaves.
 */
export interface ShopActs {
  everMisfiled: boolean;
  misfileRecovered: number;
  longCarryFiled: number;
  handFiledRows: string[];
  batchRows: string[];
  stackRows: string[];
  /** Per cabinet: has its highest row, its lowest row, or both, been filed into. */
  cabinetExtremes: Record<string, { top: boolean; bottom: boolean }>;
  placements: PlacementFact[];
  /** Keys that have a mistake on record and have not yet been corrected. */
  priorMistakes: string[];
}

export interface CarryLoad {
  id: number;
  /** The keys the load started with, in the order they were picked up. */
  keys: string[];
  /** The row the load is credited to, frozen on the first filing. */
  creditedRow: string | null;
}

export interface LoadLedger {
  /** Monotonic: never reused, never rewound. */
  nextLoadId: number;
  activeLoadId: number | null;
  loads: CarryLoad[];
}

export interface PendingDelivery {
  kind: 'refill' | 'advance';
  cabinetId: string;
  expectedIssued: number;
}

export interface ShopRun {
  elapsedSeconds: number;
  cabinetOrder: string[];
  openCount: number;
  issued: Record<string, number>;
  repairedKeys: string[];
  /** Five ordered slots, a key or null each. */
  carryKeys: (string | null)[];
  seated: SeatedPair[];
  loose: LoosePose[];
  stacks: StackRecord[];
  camera: ShopCamera;
  milestones: ShopMilestoneRecord;
  pendingDelivery: PendingDelivery | null;
  acts: ShopActs;
  loads: LoadLedger;
}

export interface ShopRecord {
  version: typeof SHOP_SAVE_VERSION;
  rules: typeof SHOP_RULES_VERSION;
  revision: number;
  savedAtMs: number;
  layoutHash: string;
  jobHash: string;
  sizePercent: number;
  seed: number;
  settings: ShopSettings;
  lifetime: ShopLifetime;
  run: ShopRun;
}

export type RecoveryReason =
  | 'oversized'
  | 'truncated'
  | 'unknown-version'
  | 'unknown-rules'
  | 'bad-revision'
  | 'bad-structure'
  | 'bad-number'
  | 'bad-quaternion'
  | 'duplicate-key'
  | 'unknown-key'
  | 'over-capacity'
  | 'job-mismatch';

export type ShopDecodeResult =
  | { kind: 'ok'; record: ShopRecord }
  | { kind: 'recovery'; reason: RecoveryReason; detail: string };

const utf8Length = (text: string): number => {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
};

/** The record as one JSON string, or a refusal if it would exceed the limit. */
export function encodeShopRecord(
  record: ShopRecord,
  limit = SHOP_SAVE_LIMIT_BYTES,
): { kind: 'ok'; text: string; bytes: number } | { kind: 'recovery'; reason: 'oversized'; bytes: number } {
  const text = canonicalJson(record);
  const bytes = utf8Length(text);
  if (bytes > limit) return { kind: 'recovery', reason: 'oversized', bytes };
  return { kind: 'ok', text, bytes };
}

const isInteger = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const unique = (values: readonly string[]): boolean => new Set(values).size === values.length;

/** Structure only: nothing here knows about a job. */
function checkShape(record: Record<string, unknown>): RecoveryReason | null {
  if (record.version !== SHOP_SAVE_VERSION) return 'unknown-version';
  if (record.rules !== SHOP_RULES_VERSION) return 'unknown-rules';
  if (!isInteger(record.revision) || (record.revision as number) < 1) return 'bad-revision';
  if (!isInteger(record.savedAtMs) || (record.savedAtMs as number) < 0) return 'bad-number';
  if (!isInteger(record.seed)) return 'bad-number';
  if (!isInteger(record.sizePercent) || (record.sizePercent as number) <= 0) return 'bad-number';
  if (typeof record.layoutHash !== 'string' || typeof record.jobHash !== 'string') return 'bad-structure';

  const settings = record.settings as ShopSettings | undefined;
  if (!settings || !isFiniteNumber(settings.sensitivity) || typeof settings.muted !== 'boolean') return 'bad-structure';

  const lifetime = record.lifetime as ShopLifetime | undefined;
  if (!lifetime) return 'bad-structure';
  if (!isStringArray(lifetime.paidRowKeys) || !unique(lifetime.paidRowKeys)) return 'duplicate-key';
  if (!isStringArray(lifetime.ownedSkills) || !unique(lifetime.ownedSkills)) return 'duplicate-key';
  if (!isFiniteNumber(lifetime.progress) || !isFiniteNumber(lifetime.playSeconds)) return 'bad-number';
  if (!Array.isArray(lifetime.achievements)) return 'bad-structure';
  for (const entry of lifetime.achievements) {
    if (!entry || typeof entry.id !== 'string' || !isFiniteNumber(entry.atMs)) return 'bad-structure';
  }

  const run = record.run as ShopRun | undefined;
  if (!run) return 'bad-structure';
  if (!isFiniteNumber(run.elapsedSeconds) || run.elapsedSeconds < 0) return 'bad-number';
  if (!isStringArray(run.cabinetOrder) || run.cabinetOrder.length === 0) return 'bad-structure';
  if (!unique(run.cabinetOrder)) return 'duplicate-key';
  if (!isInteger(run.openCount) || run.openCount < 1 || run.openCount > run.cabinetOrder.length) return 'bad-structure';
  for (const [cabinetId, count] of Object.entries(run.issued ?? {})) {
    if (typeof cabinetId !== 'string' || !isInteger(count) || count < 0) return 'bad-number';
  }
  if (!isStringArray(run.repairedKeys) || !unique(run.repairedKeys)) return 'duplicate-key';

  if (!Array.isArray(run.carryKeys) || run.carryKeys.length !== CARRY_SLOT_COUNT) return 'bad-structure';
  const carried = run.carryKeys.filter((key): key is string => typeof key === 'string');
  if (carried.length !== run.carryKeys.filter((key) => key !== null).length) return 'bad-structure';
  if (!unique(carried)) return 'duplicate-key';

  if (!Array.isArray(run.seated)) return 'bad-structure';
  const homes = run.seated.map((pair) => pair?.homeKey);
  const destinations = run.seated.map((pair) => pair?.destinationKey);
  if (homes.some((key) => typeof key !== 'string') || destinations.some((key) => typeof key !== 'string')) {
    return 'bad-structure';
  }
  if (!unique(homes as string[]) || !unique(destinations as string[])) return 'duplicate-key';

  if (!Array.isArray(run.loose)) return 'bad-structure';
  for (const pose of run.loose) {
    if (!pose || typeof pose.key !== 'string' || typeof pose.surface !== 'string') return 'bad-structure';
    for (const value of [pose.x, pose.y, pose.z]) if (!isFiniteNumber(value)) return 'bad-number';
    for (const value of [pose.qx, pose.qy, pose.qz, pose.qw]) if (!isFiniteNumber(value)) return 'bad-number';
    const length = Math.hypot(pose.qx, pose.qy, pose.qz, pose.qw);
    if (Math.abs(length - 1) > 0.001) return 'bad-quaternion';
  }

  if (!Array.isArray(run.stacks)) return 'bad-structure';
  const stacked = run.stacks.flatMap((stack) => (Array.isArray(stack?.keys) ? stack.keys : []));
  if (stacked.length !== run.stacks.reduce((sum, stack) => sum + (stack?.keys?.length ?? 0), 0)) return 'bad-structure';
  if (!unique(stacked)) return 'duplicate-key';

  const camera = run.camera;
  if (!camera || ![camera.x, camera.y, camera.z, camera.yaw, camera.pitch].every(isFiniteNumber)) return 'bad-number';

  const milestones = run.milestones;
  if (!milestones || !isStringArray(milestones.rows) || !isStringArray(milestones.cabinets)) return 'bad-structure';
  if (!Array.isArray(milestones.combos) || !milestones.combos.every(isInteger)) return 'bad-number';
  if (typeof milestones.job !== 'boolean') return 'bad-structure';

  const acts = run.acts;
  if (!acts || typeof acts.everMisfiled !== 'boolean') return 'bad-structure';
  if (!isInteger(acts.misfileRecovered) || acts.misfileRecovered < 0) return 'bad-number';
  if (!isInteger(acts.longCarryFiled) || acts.longCarryFiled < 0) return 'bad-number';
  for (const list of [acts.handFiledRows, acts.batchRows, acts.stackRows, acts.priorMistakes]) {
    if (!isStringArray(list) || !unique(list)) return 'duplicate-key';
  }
  if (!acts.cabinetExtremes || typeof acts.cabinetExtremes !== 'object') return 'bad-structure';
  for (const flags of Object.values(acts.cabinetExtremes)) {
    if (!flags || typeof flags.top !== 'boolean' || typeof flags.bottom !== 'boolean') return 'bad-structure';
  }
  if (!Array.isArray(acts.placements)) return 'bad-structure';
  const placed = acts.placements.map((fact) => fact?.key);
  if (placed.some((key) => typeof key !== 'string')) return 'bad-structure';
  if (!unique(placed as string[])) return 'duplicate-key';
  for (const fact of acts.placements) {
    if (fact.path !== 'hand' && fact.path !== 'carry' && fact.path !== 'batch') return 'bad-structure';
    if (fact.carryLoadId !== null && (!isInteger(fact.carryLoadId) || fact.carryLoadId < 0)) return 'bad-number';
    if (!isFiniteNumber(fact.distanceM) || fact.distanceM < 0) return 'bad-number';
  }

  const loads = run.loads;
  if (!loads || !isInteger(loads.nextLoadId) || loads.nextLoadId < 1) return 'bad-number';
  if (loads.activeLoadId !== null) {
    if (!isInteger(loads.activeLoadId) || loads.activeLoadId >= loads.nextLoadId) return 'bad-number';
    if (!Array.isArray(loads.loads) || !loads.loads.some((load) => load?.id === loads.activeLoadId)) {
      return 'bad-structure';
    }
  }
  if (!Array.isArray(loads.loads)) return 'bad-structure';
  const loadIds = loads.loads.map((load) => load?.id);
  if (loadIds.some((id) => !isInteger(id) || (id as number) >= loads.nextLoadId)) return 'bad-number';
  if (!unique(loadIds.map(String))) return 'duplicate-key';
  const loadedKeys = loads.loads.flatMap((load) => (Array.isArray(load?.keys) ? load.keys : []));
  if (!unique(loadedKeys)) return 'duplicate-key';
  for (const load of loads.loads) {
    if (load.creditedRow !== null && typeof load.creditedRow !== 'string') return 'bad-structure';
  }

  if (run.pendingDelivery !== null) {
    const pending = run.pendingDelivery;
    if (!pending || (pending.kind !== 'refill' && pending.kind !== 'advance')) return 'bad-structure';
    if (typeof pending.cabinetId !== 'string' || !isInteger(pending.expectedIssued)) return 'bad-structure';
  }

  return null;
}

/**
 * Every reference checked against the job: a key the job does not have is a
 * recovery, a key in two places at once is a recovery, and a cabinet issued more
 * tapes than it holds is a recovery. This is the "inventory conservation" the
 * plan asks for, in the one place that has both halves.
 */
function checkAgainstJob(record: ShopRecord, job: ShopJob): RecoveryReason | null {
  const known = new Set(job.homeKeys);
  const cabinetOfKey = new Map<string, string>();
  for (const cabinet of job.cabinets) for (const key of cabinet.homeKeys) cabinetOfKey.set(key, cabinet.id);

  const seen = new Map<string, string>();
  const claim = (key: string, where: string): RecoveryReason | null => {
    if (!known.has(key)) return 'unknown-key';
    const previous = seen.get(key);
    if (previous !== undefined) return 'duplicate-key';
    seen.set(key, where);
    return null;
  };

  for (const pair of record.run.seated) {
    const problem = claim(pair.homeKey, 'seated');
    if (problem) return problem;
    if (cabinetOfKey.get(pair.homeKey) !== cabinetOfKey.get(pair.destinationKey) && !known.has(pair.destinationKey)) {
      return 'unknown-key';
    }
  }
  for (const pose of record.run.loose) {
    const problem = claim(pose.key, 'loose');
    if (problem) return problem;
    if (pose.parentKey !== null) {
      const parentProblem = claim(pose.parentKey, 'support');
      if (parentProblem) return parentProblem;
    }
  }
  for (const key of record.run.carryKeys) {
    if (key === null) continue;
    const problem = claim(key, 'carry');
    if (problem) return problem;
  }
  for (const key of record.run.repairedKeys) {
    const problem = claim(key, 'repaired');
    if (problem) return problem;
  }
  for (const stack of record.run.stacks) {
    for (const key of stack.keys) {
      const problem = claim(key, 'stack');
      if (problem) return problem;
    }
  }

  for (const cabinet of job.cabinets) {
    const issued = record.run.issued[cabinet.id] ?? 0;
    if (issued > cabinet.homeKeys.length) return 'over-capacity';
  }
  for (const cabinetId of record.run.cabinetOrder) {
    if (!job.cabinets.some((cabinet) => cabinet.id === cabinetId)) return 'unknown-key';
  }
  return null;
}

export interface ShopDecodeOptions {
  /** The job the record must belong to. Omit to check structure only. */
  job?: ShopJob;
  limit?: number;
}

export function decodeShopRecord(text: string, options: ShopDecodeOptions = {}): ShopDecodeResult {
  const limit = options.limit ?? SHOP_SAVE_LIMIT_BYTES;
  const bytes = utf8Length(text);
  if (bytes > limit) return { kind: 'recovery', reason: 'oversized', detail: `${bytes} bytes` };

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { kind: 'recovery', reason: 'truncated', detail: String(error) };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { kind: 'recovery', reason: 'bad-structure', detail: 'not an object' };
  }

  const shape = checkShape(parsed as Record<string, unknown>);
  if (shape) return { kind: 'recovery', reason: shape, detail: 'structure' };

  const record = parsed as ShopRecord;
  if (options.job) {
    const reference = checkAgainstJob(record, options.job);
    if (reference) return { kind: 'recovery', reason: reference, detail: 'reference' };
    const expected = jobHashOf(options.job);
    if (record.jobHash !== expected) return { kind: 'recovery', reason: 'job-mismatch', detail: expected };
  }
  return { kind: 'ok', record };
}

/** A record's own hash, for a writer that wants to compare bytes with content. */
export const recordHash = (record: ShopRecord): string => hashOfJson(record);

/**
 * The job's identity: the rules and generator versions, the size, the cabinets
 * in order with their formats and dimensions, and every row's key, group and
 * capacity, sorted. Two jobs that would play differently never share a hash.
 */
export function jobHashOf(job: ShopJob): string {
  const cabinets = job.cabinets.map((cabinet: JobCabinet) => ({
    id: cabinet.id,
    format: cabinet.format,
    rows: cabinet.rows.map((row) => ({ key: row.rowKey, group: row.group, capacity: row.slotCount })),
  }));
  const rows = job.rows
    .map((row) => ({ key: row.rowKey, group: row.group, capacity: row.slotCount }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return hashOfJson({
    rules: SHOP_RULES_VERSION,
    generator: 1,
    seed: job.seed,
    cabinets,
    rows,
  });
}

export interface LayoutHashInput {
  // `id` is optional because the layout file's own entries are typed with an
  // optional id, and a hash that refuses the real layout is a hash nobody can
  // compute. An entry without one sorts as the empty string rather than
  // throwing, which is also what the layout's own validator refuses.
  cabinets: readonly { id?: string; [key: string]: unknown }[];
  props: readonly { id?: string; [key: string]: unknown }[];
  [key: string]: unknown;
}

/**
 * The layout's identity: cabinet and prop order normalised by id, so moving a
 * prop in the file without changing anything he can see does not invalidate a
 * save. A change he *can* see changes the hash, and the reader revalidates.
 */
export function layoutHashOf(layout: LayoutHashInput): string {
  const byId = (a: { id?: string }, b: { id?: string }) => {
    const left = a.id ?? '';
    const right = b.id ?? '';
    return left < right ? -1 : left > right ? 1 : 0;
  };
  return hashOfJson({
    cabinets: [...layout.cabinets].sort(byId),
    props: [...layout.props].sort(byId),
  });
}

/**
 * The pending delivery token, rechecked against the state it was written
 * against. The plan's rule: apply once and clear, and a stale token never
 * overwrites an applied delivery - so the authoritative cursors decide, not the
 * token. A token whose cabinet is gone or whose expected count no longer holds
 * is dropped, not replayed.
 */
export type PendingDeliveryCheck =
  | { kind: 'apply'; delivery: PendingDelivery }
  | { kind: 'drop'; reason: 'none' | 'unknown-cabinet' | 'stale' };

export function recheckPendingDelivery(
  record: ShopRecord,
  job: ShopJob,
): PendingDeliveryCheck {
  const pending = record.run.pendingDelivery;
  if (!pending) return { kind: 'drop', reason: 'none' };
  const index = job.cabinets.findIndex((cabinet) => cabinet.id === pending.cabinetId);
  if (index < 0) return { kind: 'drop', reason: 'unknown-cabinet' };
  const issued = record.run.issued[pending.cabinetId] ?? 0;
  if (issued !== pending.expectedIssued) return { kind: 'drop', reason: 'stale' };
  if (pending.kind === 'advance' && record.run.openCount !== index + 1) return { kind: 'drop', reason: 'stale' };
  return { kind: 'apply', delivery: pending };
}

// --- When a write is allowed to happen -------------------------------------
//
// P03a's writer discipline, as a state machine with the clock handed in, so the
// timing can be tested without a browser and the caller keeps its own timers.
//
//  - one serialized writer: a generation is only written while nothing is being
//    written, and only the newest generation is acknowledged;
//  - a flush comes after 250 ms of quiet or 1 s from the first dirty edit,
//    whichever comes first - so a burst of filings writes once, and a player
//    who keeps filing still gets a save every second;
//  - a stale writer (one whose write came back after the record moved on)
//    freezes autosave rather than overwriting, and the view offers reload or
//    export.

export interface AutosavePolicy {
  quietMs: number;
  maxDelayMs: number;
}

export const AUTOSAVE_POLICY: AutosavePolicy = { quietMs: 250, maxDelayMs: 1000 };

export interface AutosaveState {
  /** The newest generation that has not been written yet, or null. */
  dirty: number | null;
  firstDirtyAt: number | null;
  lastDirtyAt: number | null;
  /** The generation currently being written, or null. */
  writing: number | null;
  /** The newest generation confirmed on disk. */
  acknowledged: number;
  frozen: boolean;
}

export const emptyAutosave = (acknowledged = 0): AutosaveState => ({
  dirty: null,
  firstDirtyAt: null,
  lastDirtyAt: null,
  writing: null,
  acknowledged,
  frozen: false,
});

/** A model change and a generation bump, together, as the plan requires. */
export function markDirty(state: AutosaveState, generation: number, now: number): AutosaveState {
  if (state.frozen) return state;
  return {
    ...state,
    dirty: state.dirty === null ? generation : Math.max(state.dirty, generation),
    firstDirtyAt: state.firstDirtyAt ?? now,
    lastDirtyAt: now,
  };
}

export type AutosaveDecision =
  | { kind: 'idle' }
  | { kind: 'frozen' }
  | { kind: 'busy'; generation: number }
  | { kind: 'wait'; at: number; generation: number }
  | { kind: 'flush'; generation: number };

export function autosaveDue(
  state: AutosaveState,
  now: number,
  policy: AutosavePolicy = AUTOSAVE_POLICY,
): AutosaveDecision {
  if (state.frozen) return { kind: 'frozen' };
  if (state.dirty === null) return state.writing === null ? { kind: 'idle' } : { kind: 'busy', generation: state.writing };
  if (state.writing !== null) return { kind: 'busy', generation: state.writing };
  const quietAt = (state.lastDirtyAt ?? now) + policy.quietMs;
  const capAt = (state.firstDirtyAt ?? now) + policy.maxDelayMs;
  const at = Math.min(quietAt, capAt);
  if (now >= at) return { kind: 'flush', generation: state.dirty };
  return { kind: 'wait', at, generation: state.dirty };
}

export function markWriting(state: AutosaveState, generation: number): AutosaveState {
  return { ...state, writing: generation };
}

/** A write came back. Only the newest generation is acknowledged. */
export function acknowledge(state: AutosaveState, generation: number): AutosaveState {
  const acknowledged = Math.max(state.acknowledged, generation);
  const settled = state.dirty !== null && generation >= state.dirty;
  return {
    ...state,
    writing: null,
    acknowledged,
    dirty: settled ? null : state.dirty,
    firstDirtyAt: settled ? null : state.firstDirtyAt,
    lastDirtyAt: settled ? null : state.lastDirtyAt,
  };
}

/**
 * A write came back for a generation the record has already moved past. The
 * writer stops rather than clobbering it.
 */
export const freezeAutosave = (state: AutosaveState): AutosaveState => ({ ...state, writing: null, frozen: true });

/** A hidden tab, a pagehide, a controlled navigation, a restart or an unlock. */
export const flushNow = (state: AutosaveState): AutosaveDecision =>
  state.frozen
    ? { kind: 'frozen' }
    : state.dirty === null
      ? { kind: 'idle' }
      : state.writing !== null
        ? { kind: 'busy', generation: state.writing }
        : { kind: 'flush', generation: state.dirty };

// --- The boot order --------------------------------------------------------
//
// P03a's order, as one pure decision so the page cannot do it in a different
// order by accident: read the v3 envelope first, decide the size, then say what
// the page should do. Nothing here writes.
//
// The rules it encodes, in the plan's words:
//  - a valid saved size wins when no explicit size is present;
//  - a conflicting or invalid explicit `tapeSize` enters recovery without
//    writing, and the view offers Resume at the saved size;
//  - with no record, a valid requested size or 150;
//  - a v1 record is not migrated: the profiles are separate, v1 bytes are
//    preserved, and the first shop visit explains it and offers the legacy
//    route.

export const DEFAULT_SHOP_SIZE = 150;

export interface BootInput {
  /** The raw v3 value, or null when the key is empty. */
  stored: string | null;
  /** `?tapeSize=` as it arrived, or null when absent. */
  requestedSize: number | null;
  /** Whether a v1 room record exists under its own key. */
  v1Present?: boolean;
  /** The layout's own size range, as a predicate the page supplies. */
  isValidSize: (sizePercent: number) => boolean;
  /** The job a record's size and seed produce, or null when they cannot. */
  jobForSize: (sizePercent: number, seed: number) => ShopJob | null;
  limit?: number;
}

export type BootPlan =
  | { kind: 'fresh'; sizePercent: number; source: 'default' | 'requested'; v1Present: boolean }
  | { kind: 'resume'; sizePercent: number; record: ShopRecord }
  | { kind: 'recovery'; reason: RecoveryReason | 'size-conflict' | 'size-invalid'; detail: string; offerResumeAt: number | null };

const sizeOf = (record: ShopRecord): number | null =>
  Number.isInteger(record.sizePercent) && record.sizePercent > 0 ? record.sizePercent : null;

export function planShopBoot(input: BootInput): BootPlan {
  const requested = input.requestedSize;
  const requestedValid = requested !== null && Number.isInteger(requested) && input.isValidSize(requested);

  if (input.stored === null || input.stored === '') {
    const sizePercent = requestedValid ? requested : DEFAULT_SHOP_SIZE;
    return {
      kind: 'fresh',
      sizePercent,
      source: requestedValid ? 'requested' : 'default',
      v1Present: input.v1Present === true,
    };
  }

  const decoded = decodeShopRecord(input.stored, { limit: input.limit });
  if (decoded.kind === 'recovery') {
    return { kind: 'recovery', reason: decoded.reason, detail: decoded.detail, offerResumeAt: null };
  }

  const record = decoded.record;
  const saved = sizeOf(record);
  const job = saved === null ? null : input.jobForSize(saved, record.seed);
  if (saved === null || job === null || !input.isValidSize(saved)) {
    return {
      kind: 'recovery',
      reason: 'size-invalid',
      detail: `saved size ${String(record.sizePercent)}`,
      offerResumeAt: null,
    };
  }

  const jobCheck = decodeShopRecord(input.stored, { job, limit: input.limit });
  if (jobCheck.kind === 'recovery') {
    return { kind: 'recovery', reason: jobCheck.reason, detail: jobCheck.detail, offerResumeAt: saved };
  }

  if (requested !== null && !requestedValid) {
    return {
      kind: 'recovery',
      reason: 'size-invalid',
      detail: `requested size ${String(requested)}`,
      offerResumeAt: saved,
    };
  }
  if (requested !== null && requested !== saved) {
    return {
      kind: 'recovery',
      reason: 'size-conflict',
      detail: `requested ${requested}, saved ${saved}`,
      offerResumeAt: saved,
    };
  }

  return { kind: 'resume', sizePercent: saved, record };
}

/** Whether a boot plan forbids every automatic write (recovery does). */
export const suppressesWrites = (plan: BootPlan): boolean => plan.kind === 'recovery';

/**
 * The recovery view's own state: what happened, and the three ways out. A fresh
 * job is only ever offered after a working export, which the view enforces by
 * requiring `exported` before `startFresh` is allowed.
 */
export interface RecoveryView {
  reason: RecoveryReason | 'size-conflict' | 'size-invalid';
  detail: string;
  original: string | null;
  exported: boolean;
  offerResumeAt: number | null;
}

export const recoveryViewFor = (
  plan: Extract<BootPlan, { kind: 'recovery' }>,
  original: string | null,
): RecoveryView => ({
  reason: plan.reason,
  detail: plan.detail,
  original,
  exported: false,
  offerResumeAt: plan.offerResumeAt,
});

export const canStartFresh = (view: RecoveryView): boolean => view.exported && view.original !== null;

// --- A new profile -----------------------------------------------------------
//
// P03c: a fresh run, built from the same job the room is stocked with, so the
// record a new profile writes is one the reader accepts. It is deliberately a
// factory rather than an object literal at the call site: the hashes have to be
// the job's own, and a literal that recomputed them by hand would be a second
// answer to a question `jobHashOf` already answers.

export interface NewShopRecordInput {
  sizePercent: number;
  seed: number;
  job: ShopJob;
  layout: LayoutHashInput;
  nowMs: number;
  settings?: ShopSettings;
}

/** The settings a profile starts with: unchanged inputs, sound on, nothing bought. */
export const DEFAULT_SHOP_SETTINGS = (): ShopSettings => ({
  sensitivity: 1,
  muted: false,
  channelGains: {},
  preferences: {},
});

export function createShopRecord(input: NewShopRecordInput): ShopRecord {
  return {
    version: SHOP_SAVE_VERSION,
    rules: SHOP_RULES_VERSION,
    revision: 1,
    savedAtMs: input.nowMs,
    layoutHash: layoutHashOf(input.layout),
    jobHash: jobHashOf(input.job),
    sizePercent: input.sizePercent,
    seed: input.seed,
    settings: input.settings ?? DEFAULT_SHOP_SETTINGS(),
    lifetime: {
      paidRowKeys: [],
      ownedSkills: [],
      flags: {},
      achievements: [],
      progress: 0,
      playSeconds: 0,
      notebookReadAtMs: 0,
    },
    run: {
      elapsedSeconds: 0,
      cabinetOrder: input.job.cabinets.map((cabinet) => cabinet.id),
      openCount: Math.min(1, input.job.cabinets.length),
      issued: Object.fromEntries(input.job.cabinets.map((cabinet) => [cabinet.id, 0])),
      repairedKeys: [],
      carryKeys: [null, null, null, null, null],
      seated: [],
      loose: [],
      stacks: [],
      camera: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 },
      milestones: { rows: [], combos: [], cabinets: [], job: false },
      pendingDelivery: null,
      acts: {
        everMisfiled: false,
        misfileRecovered: 0,
        longCarryFiled: 0,
        handFiledRows: [],
        batchRows: [],
        stackRows: [],
        cabinetExtremes: {},
        placements: [],
        priorMistakes: [],
      },
      loads: { nextLoadId: 1, activeLoadId: null, loads: [] },
    },
  };
}
