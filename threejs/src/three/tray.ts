/**
 * T2.5 — the carry tray, as rules. Five slots, loaded in the order the player
 * fills them, and a batch drop that files in tray order.
 *
 * The tray is deliberately model-agnostic: it holds tape ids and asks two
 * questions of the caller — may this tape enter, and may this tape file. That
 * keeps the defect rule (OQ-3: every defect blocks filing) in the model, where
 * it belongs, and lets the tray be tested without a board.
 *
 * Rules from `spec.md` US4:
 *  - five slots; a double-click loads the first free slot;
 *  - a full tray keeps the tape where it is, with the hint and the invalid sound;
 *  - damaged tapes may sit in the tray and cannot file until repaired;
 *  - a header drop on a row files what fits, in tray order, and the rest stay;
 *  - a drop anywhere else cancels and files nothing.
 */

export const TRAY_SLOTS = 5;

export interface TrayState {
  /** Tape ids by slot, `null` for an empty slot. Length is always TRAY_SLOTS. */
  slots: Array<number | null>;
}

export const emptyTray = (): TrayState => ({ slots: Array.from({ length: TRAY_SLOTS }, () => null) });

export const trayCount = (tray: TrayState): number => tray.slots.filter((id) => id !== null).length;

export const trayIsFull = (tray: TrayState): boolean => trayCount(tray) >= TRAY_SLOTS;

export const firstFreeSlot = (tray: TrayState): number => tray.slots.findIndex((id) => id === null);

/** Tape ids in the order they were loaded, which is the order a batch files. */
export const trayOrder = (tray: TrayState): number[] =>
  tray.slots.filter((id): id is number => id !== null);

export interface LoadResult {
  tray: TrayState;
  /**
   * 'loaded', 'full' (no slot free), 'already' (it is in the tray), or
   * 'refused' (the caller's gate says this is not a tape that may be carried).
   */
  outcome: 'loaded' | 'full' | 'already' | 'refused';
  slot: number | null;
}

/**
 * Load one tape into the first free slot. A full tray is a refusal, not a
 * queue: the tape stays where the player double-clicked it.
 */
export function loadTape(
  tray: TrayState,
  tapeId: number,
  mayEnter: (tapeId: number) => boolean = () => true,
): LoadResult {
  // The entry gate is a rule, not a convention: an id that is not a tape in
  // play never enters the tray, whatever the caller passes.
  if (!mayEnter(tapeId)) return { tray, outcome: 'refused', slot: null };
  if (tray.slots.includes(tapeId)) {
    return { tray, outcome: 'already', slot: tray.slots.indexOf(tapeId) };
  }
  if (trayIsFull(tray)) return { tray, outcome: 'full', slot: null };
  const slot = firstFreeSlot(tray);
  const slots = tray.slots.slice();
  slots[slot] = tapeId;
  return { tray: { slots }, outcome: 'loaded', slot };
}

/** Take one tape out, by slot or by id. Emptying a slot leaves the order intact. */
export function unloadTape(tray: TrayState, which: { slot: number } | { tapeId: number }): { tray: TrayState; tapeId: number | null } {
  const slot = 'slot' in which ? which.slot : tray.slots.indexOf(which.tapeId);
  if (slot < 0 || slot >= TRAY_SLOTS) return { tray, tapeId: null };
  const tapeId = tray.slots[slot];
  if (tapeId === null) return { tray, tapeId: null };
  const slots = tray.slots.slice();
  slots[slot] = null;
  return { tray: { slots }, tapeId };
}

export interface BatchTarget {
  /** Free slots in the target row, in the order they would be filled. */
  free: number;
  /** May this tape file here? A blocking defect says no, and it stays. */
  canFile: (tapeId: number) => boolean;
}

export interface BatchResult {
  /** Tape ids that filed, in tray order. */
  filed: number[];
  /** Tape ids that stayed, in tray order. */
  stayed: number[];
  /** Slots the batch consumed. */
  used: number;
  tray: TrayState;
}

/**
 * Header drop. Files what fits, in tray order, and leaves the rest exactly where
 * they were. A blocked tape is skipped, not a stopper: the tapes behind it in
 * the tray still file if the row has room, which is what "tray tapes without
 * blocking defects file ... until the row is full" says.
 */
export function batchFile(tray: TrayState, target: BatchTarget): BatchResult {
  const order = trayOrder(tray);
  const filed: number[] = [];
  const stayed: number[] = [];
  let free = Math.max(0, target.free);
  for (const tapeId of order) {
    if (free > 0 && target.canFile(tapeId)) {
      filed.push(tapeId);
      free -= 1;
    } else {
      stayed.push(tapeId);
    }
  }
  const slots = tray.slots.map((id) => (id !== null && filed.includes(id) ? null : id));
  return { filed, stayed, used: filed.length, tray: { slots } };
}
