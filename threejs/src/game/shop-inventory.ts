import type { JobSeats } from './shop-job';

/**
 * P02b — where every tape is, and the rule that makes it a fact.
 *
 * A tape is in exactly one place, and the map below is the only thing that says
 * where. That is the whole point: the bugs this replaces were two copies of the
 * same truth (a mesh position and a model field) drifting until a tape existed
 * twice or nowhere. A reload writes the map and reads it back, so there is
 * nothing to reconcile.
 *
 *  - **pending** — it arrived in the intake and nobody has picked it up.
 *  - **loose** — it is lying on a surface (a table, the floor).
 *  - **seated** — it is in a row's slot.
 *  - **held** — it is in the player's hand.
 *  - **carried** — it is in one of the five carry slots.
 *  - **bench** — it is on the repair bench.
 *
 * Every transition returns false and changes nothing when it would put two
 * tapes in one place, so an overfull tray or a second tape in one slot is a
 * refusal rather than a silent overwrite.
 */
export const CARRY_SLOTS = 5;

export type TapeLocation =
  | { kind: 'pending'; cell: number }
  | { kind: 'loose'; surface: string }
  | { kind: 'seated'; homeKey: string }
  | { kind: 'held' }
  | { kind: 'carried'; slot: number }
  | { kind: 'bench' };

export interface Inventory {
  /** tape key -> its one place. A key absent from the map is not in the world yet. */
  places: Map<string, TapeLocation>;
}

export const emptyInventory = (): Inventory => ({ places: new Map() });

export const locationOf = (inventory: Inventory, key: string): TapeLocation | null =>
  inventory.places.get(key) ?? null;

const holderOf = (inventory: Inventory, predicate: (place: TapeLocation) => boolean): string | null => {
  for (const [key, place] of inventory.places) if (predicate(place)) return key;
  return null;
};

const heldBy = (inventory: Inventory): string | null => holderOf(inventory, (place) => place.kind === 'held');

/** The tape whose seat is this home key, if any. */
export const seatedAt = (inventory: Inventory, homeKey: string): string | null =>
  holderOf(inventory, (place) => place.kind === 'seated' && place.homeKey === homeKey);

export const carrySlotTaken = (inventory: Inventory, slot: number): boolean =>
  holderOf(inventory, (place) => place.kind === 'carried' && place.slot === slot) !== null;

export const intakeCellTaken = (inventory: Inventory, cell: number): boolean =>
  holderOf(inventory, (place) => place.kind === 'pending' && place.cell === cell) !== null;

const set = (inventory: Inventory, key: string, place: TapeLocation): boolean => {
  inventory.places.set(key, place);
  return true;
};

/** A delivery arrives: each key goes to its own intake cell. */
export function arrive(inventory: Inventory, cells: ReadonlyMap<string, number>): boolean {
  for (const [key, cell] of cells) {
    if (inventory.places.has(key)) return false;
    if (intakeCellTaken(inventory, cell)) return false;
  }
  for (const [key, cell] of cells) set(inventory, key, { kind: 'pending', cell });
  return true;
}

/** Take one tape in hand. Only one tape can be held at a time. */
export function pickUp(inventory: Inventory, key: string): boolean {
  const place = inventory.places.get(key);
  if (!place || place.kind === 'held') return false;
  if (place.kind === 'carried' || place.kind === 'bench') return false;
  if (heldBy(inventory) !== null) return false;
  return set(inventory, key, { kind: 'held' });
}

/** Put the held tape into a free carry slot. */
export function carry(inventory: Inventory, key: string, slot: number): boolean {
  const place = inventory.places.get(key);
  if (!place || place.kind !== 'held') return false;
  if (!Number.isInteger(slot) || slot < 0 || slot >= CARRY_SLOTS) return false;
  if (carrySlotTaken(inventory, slot)) return false;
  return set(inventory, key, { kind: 'carried', slot });
}

/** Take a carried tape back into the hand, freeing its slot. */
export function takeFromCarry(inventory: Inventory, key: string): boolean {
  const place = inventory.places.get(key);
  if (!place || place.kind !== 'carried') return false;
  if (heldBy(inventory) !== null) return false;
  return set(inventory, key, { kind: 'held' });
}

/**
 * Seat a tape into a row slot. The row's own rules - group, format - are the
 * model's business; this only insists that the slot is empty.
 */
export function seat(inventory: Inventory, key: string, homeKey: string): boolean {
  const place = inventory.places.get(key);
  if (!place || (place.kind !== 'held' && place.kind !== 'carried')) return false;
  if (seatedAt(inventory, homeKey) !== null) return false;
  return set(inventory, key, { kind: 'seated', homeKey });
}

/** Lift a seated tape back out, into the hand. */
export function unseat(inventory: Inventory, key: string): boolean {
  const place = inventory.places.get(key);
  if (!place || place.kind !== 'seated') return false;
  if (heldBy(inventory) !== null) return false;
  return set(inventory, key, { kind: 'held' });
}

/** Put the held tape down on a surface. */
export function drop(inventory: Inventory, key: string, surface: string): boolean {
  const place = inventory.places.get(key);
  if (!place || place.kind !== 'held') return false;
  return set(inventory, key, { kind: 'loose', surface });
}

/** The held or carried tape goes to the bench. */
export function toBench(inventory: Inventory, key: string): boolean {
  const place = inventory.places.get(key);
  if (!place || (place.kind !== 'held' && place.kind !== 'carried')) return false;
  return set(inventory, key, { kind: 'bench' });
}

/** Repaired, and back in the hand. */
export function fromBench(inventory: Inventory, key: string): boolean {
  const place = inventory.places.get(key);
  if (!place || place.kind !== 'bench') return false;
  if (heldBy(inventory) !== null) return false;
  return set(inventory, key, { kind: 'held' });
}

/** What the rules read: home key -> the group of the tape seated there. */
export function seatsOf(inventory: Inventory, groupOf: (key: string) => number | undefined): JobSeats {
  const map = new Map<string, number>();
  for (const [key, place] of inventory.places) {
    if (place.kind !== 'seated') continue;
    const group = groupOf(key);
    if (group !== undefined) map.set(place.homeKey, group);
  }
  return { get: (homeKey: string) => map.get(homeKey) };
}

/** Tapes of this cabinet that are in the world but not in a row. */
export function outstandingIn(inventory: Inventory, cabinetId: string): number {
  let count = 0;
  for (const [key, place] of inventory.places) {
    if (!key.startsWith(`${cabinetId}/`)) continue;
    if (place.kind === 'seated') continue;
    count += 1;
  }
  return count;
}

/** Tapes of this cabinet seated, right or wrong. */
export function seatedIn(inventory: Inventory, cabinetId: string): number {
  let count = 0;
  for (const [key, place] of inventory.places) {
    if (place.kind === 'seated' && key.startsWith(`${cabinetId}/`)) count += 1;
  }
  return count;
}

/** How many tapes of this cabinet the inventory knows about at all. */
export const knownIn = (inventory: Inventory, cabinetId: string): number => {
  let count = 0;
  for (const key of inventory.places.keys()) if (key.startsWith(`${cabinetId}/`)) count += 1;
  return count;
};

// --- The two things the shop tells the player ------------------------------
//
// P02b, the plan's own words: show "Return outstanding tapes" for loose, held or
// carried stock; show "Check cabinet labels" for an exhausted, mismatched
// current cabinet. Nothing else gates anything - a future row, a combo, a
// purchase or a repair never blocks the next cabinet.
//
// Pending stock is not "outstanding" in this sense: it is still in the intake
// where the delivery put it, so the prompt stays quiet while a batch arrives.

export type ShopPrompt =
  | { kind: 'none' }
  | { kind: 'return-tapes'; cabinetId: string; count: number }
  | { kind: 'check-labels'; cabinetId: string };

export function shopPrompt(
  inventory: Inventory,
  cabinetId: string,
  exhausted: boolean,
  rowsMatch: boolean,
): ShopPrompt {
  let out = 0;
  for (const [key, place] of inventory.places) {
    if (!key.startsWith(`${cabinetId}/`)) continue;
    if (place.kind === 'loose' || place.kind === 'held' || place.kind === 'carried') out += 1;
  }
  if (out > 0) return { kind: 'return-tapes', cabinetId, count: out };
  if (exhausted && !rowsMatch) return { kind: 'check-labels', cabinetId };
  return { kind: 'none' };
}

// --- The loose-tape budget ------------------------------------------------
//
// P03b's rule, in the plan's words: count every loose or reserved loose origin
// exactly once against 64, in flight or at rest, and at the limit block *only* a
// drop or a throw that would add a 65th. Pickup, carrying, shelving and
// restoring a reservation are always allowed - the player must never be trapped
// holding something he cannot put down or file.

export const LOOSE_LIMIT = 64;
export const LOOSE_LIMIT_MESSAGE = 'File a loose tape to make space';

/** Loose tapes at rest, counted once each. */
export const looseCount = (inventory: Inventory): number => {
  let count = 0;
  for (const place of inventory.places.values()) if (place.kind === 'loose') count += 1;
  return count;
};

/**
 * Whether the player may put a tape down right now. A tape already in hand is
 * not loose yet, so the question is asked of the floor, not of the inventory.
 */
export const canDrop = (inventory: Inventory): boolean => looseCount(inventory) < LOOSE_LIMIT;

/** The refusal the view shows, or null when the drop is allowed. */
export const dropRefusal = (inventory: Inventory): string | null =>
  canDrop(inventory) ? null : LOOSE_LIMIT_MESSAGE;
