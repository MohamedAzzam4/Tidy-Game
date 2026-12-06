/**
 * Tidy Tapes 3D — deterministic board generation (pure; no Three.js, no DOM).
 *
 * Ported from `origin/tidy-tapes:src/game/worldgen.ts` (the 2D build): same
 * seed semantics and the same forked streams (counts / layout / scatter /
 * stacks / defects), so a change in one system never reshuffles another.
 *
 * What changes from the 2D generator, because the 3D brief changes the board:
 *
 *  - **512 tapes exactly, 16 per group** (OQ-2, and the user's standing rule
 *    that tapes == slots with every slot filled). The 2D board topped up to 405
 *    from a seeded fill fraction; here the count is fixed and the *filing* is
 *    seeded instead: a seeded number of each group's 16 tapes starts loose.
 *  - **No pixel coordinates.** Loose tapes are placed on the *declared* scatter
 *    surfaces from `layout.ts`, never against room geometry, so T1.6 can wire
 *    the real surfaces in without this file changing.
 *  - **Stacks, not piles.** Loose tapes are arranged in stacks of 1..8 with a
 *    support chain (`supportId` = the tape below), each layer inside the yaw and
 *    offset limits the layout declares.
 *  - **Filing is a slot**, so `greedyFileAll` can prove 512/512 with zero
 *    misfiles instead of asserting it.
 *
 * Every array here is iterated in a fixed order and every number comes from a
 * forked stream, so `generateBoard(seed)` is reproducible to the last digit.
 */

import { Rng } from './rng';
import {
  BOARD_ROWS,
  DEFECT_TOTAL,
  DEFECT_TYPES,
  LOOSE_TOTAL,
  SCATTER_GAP,
  SCATTER_KEEP_OUT,
  DESK_FIRST_EVERY,
  SCATTER_SURFACES,
  SLOTS_PER_ROW,
  STACK_MAX_HEIGHT,
  STACK_MAX_OFFSET,
  STACK_MAX_YAW,
  DESK_STACK_MAX,
  DESK_STACK_MIN,
  STACK_MIN_HEIGHT,
  TAPES_PER_GROUP,
  TAPES_TOTAL,
  TAPE_FOOTPRINT,
  type DefectType,
} from './constants';
import { CENTRE_SCATTER, GROUPS, ROWS, slotWorld, type Wall } from '../three/layout';

/**
 * `'held'` and `'repair'` are the two M3 states `spec.md:362` declares: a tape
 * in the player's hand, and a tape on the bench mat. Nothing writes them until
 * T3.3; the vocabulary lands here so the model, the view and the spec share one
 * list.
 */
export type TapeState = 'shelved' | 'loose' | 'held' | 'repair';

/** One tape on the board. Truth lives here; the renderer is a view of it. */
export interface BoardTape {
  id: number;
  /** Group = colorId * SYMBOL_COUNT + symbolId, 0..31. */
  group: number;
  colorId: number;
  symbolId: number;
  defect: DefectType | null;
  /** True when the tape has no defect, or its defect has been repaired. */
  repaired: boolean;
  state: TapeState;
  /** Row index when shelved, else null. */
  row: number | null;
  /** Slot 0..7 when shelved, else null. */
  slot: number | null;
  /** Loose tapes: the declared scatter surface the stack rests on. */
  surfaceId: string | null;
  /** Stacked tape: the id of the tape directly below it, null on the bottom layer. */
  supportId: number | null;
  x: number;
  y: number;
  z: number;
  /** Yaw in radians. */
  yaw: number;
}

/** One playable row and its eight slots (tape ids, null when empty). */
export interface BoardRow {
  index: number;
  group: number;
  colorId: number;
  symbolId: number;
  wall: Wall;
  bayId: string;
  slots: (number | null)[];
}

/** A stack of loose tapes on a declared surface; layer 0 rests on the surface. */
export interface BoardStack {
  surfaceId: string;
  layers: number[][];
}

export interface Board {
  seed: number;
  totalTapes: number;
  looseCount: number;
  defectCount: number;
  tapes: BoardTape[];
  rows: BoardRow[];
  stacks: BoardStack[];
}

export interface FilingResult {
  total: number;
  filed: number;
  misfiles: number;
  unfilled: number;
  doubleBooked: number;
}

const round6 = (value: number): number => Math.round(value * 1e6) / 1e6;

/**
 * How many of each group's 16 tapes start loose.
 *
 * Exact total by construction: seeded weights make the round-robin order
 * (weight 1..3 per group), then one tape at a time goes loose until the budget
 * is spent. Every group keeps at least one filed and one loose tape, so all
 * eight shells and all 32 groups are visible on the table and on the shelves.
 */
function allocateLoose(rng: Rng, groups: number, total: number): number[] {
  const MIN = 1;
  const MAX = TAPES_PER_GROUP - 1;
  if (total < groups * MIN || total > groups * MAX) {
    throw new Error(`loose budget ${total} does not fit ${groups} groups in [${MIN}, ${MAX}]`);
  }
  const weights = Array.from({ length: groups }, () => 1 + rng.int(3));
  const sequence: number[] = [];
  for (let g = 0; g < groups; g += 1) {
    for (let k = 0; k < weights[g]; k += 1) sequence.push(g);
  }
  rng.shuffle(sequence);

  const result = new Array<number>(groups).fill(MIN);
  let remaining = total - groups * MIN;
  let ptr = 0;
  let guard = 0;
  while (remaining > 0) {
    const group = sequence[ptr % sequence.length];
    ptr += 1;
    guard += 1;
    if (guard > sequence.length * groups * 4) {
      throw new Error('loose allocation did not converge');
    }
    if (result[group] >= MAX) continue;
    result[group] += 1;
    remaining -= 1;
  }
  return result;
}

/** Evenly spaced stack centres on a declared surface, shuffled per surface. */
function surfaceCells(surface: (typeof SCATTER_SURFACES)[number], rng: Rng): { x: number; z: number }[] {
  const centred = surface.id === CENTRE_SCATTER.id;
  // Leave space for both the rotated footprint and the offset of each stack.
  const width = TAPE_FOOTPRINT.w + (centred ? TAPE_FOOTPRINT.d * 0.31 : 0);
  const depth = TAPE_FOOTPRINT.d + (centred ? TAPE_FOOTPRINT.w * 0.31 : 0);
  const gap = centred ? 0.043 : SCATTER_GAP;
  const usableX = surface.half.x * 2 - width;
  const usableZ = surface.half.z * 2 - depth;
  const cols = Math.max(1, Math.floor(usableX / (width + gap)) + 1);
  const rowsN = Math.max(1, Math.floor(usableZ / (depth + gap)) + 1);
  const cells: { x: number; z: number }[] = [];
  for (let c = 0; c < cols; c += 1) {
    for (let r = 0; r < rowsN; r += 1) {
      cells.push({
        x: surface.centre.x - usableX / 2 + (cols === 1 ? usableX / 2 : (c * usableX) / (cols - 1)),
        z: surface.centre.z - usableZ / 2 + (rowsN === 1 ? usableZ / 2 : (r * usableZ) / (rowsN - 1)),
      });
    }
  }
  const kind = surface.kind === 'desk' ? 'desk' : surface.kind === 'floor' ? 'floor' : null;
  const free = kind
    ? cells.filter(
        (cell) =>
          !SCATTER_KEEP_OUT.some(
            (box) => box.on === kind && Math.abs(cell.x - box.x) < box.hx && Math.abs(cell.z - box.z) < box.hz,
          ),
      )
    : cells;
  return rng.shuffle(free);
}

export function generateBoard(seed: number, startOnFloor = false): Board {
  const rng = new Rng(seed);
  const counts = rng.fork('counts');
  const layout = rng.fork('layout');
  const scatter = rng.fork('scatter');
  const stacksRng = rng.fork('stacks');
  const defects = rng.fork('defects');

  // --- rows: fixed geometry from the placement source ---
  if (ROWS.length !== BOARD_ROWS) {
    throw new Error(`layout has ${ROWS.length} rows, constants declare ${BOARD_ROWS}`);
  }
  const rows: BoardRow[] = ROWS.map((row) => ({
    index: row.index,
    group: row.group,
    colorId: row.colorId,
    symbolId: row.symbolId,
    wall: row.wall,
    bayId: row.bayId,
    slots: new Array<number | null>(SLOTS_PER_ROW).fill(null),
  }));

  // --- tapes in id order, 16 per group ---
  const tapes: BoardTape[] = [];
  for (let g = 0; g < GROUPS.length; g += 1) {
    for (let n = 0; n < TAPES_PER_GROUP; n += 1) {
      tapes.push({
        id: tapes.length,
        group: g,
        colorId: GROUPS[g].colorId,
        symbolId: GROUPS[g].symbolId,
        defect: null,
        repaired: true,
        state: 'loose',
        row: null,
        slot: null,
        surfaceId: null,
        supportId: null,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
      });
    }
  }
  if (tapes.length !== TAPES_TOTAL) {
    throw new Error(`built ${tapes.length} tapes, the 512 rule wants ${TAPES_TOTAL}`);
  }

  // --- who starts filed: a seeded permutation of ids, per group ---
  const looseOf = startOnFloor ? Array(GROUPS.length).fill(TAPES_PER_GROUP)
    : allocateLoose(counts, GROUPS.length, LOOSE_TOTAL);
  const idsOfGroup: number[][] = GROUPS.map(() => []);
  for (const id of scatter.shuffle(tapes.map((tape) => tape.id))) {
    idsOfGroup[tapes[id].group].push(id);
  }

  // --- seat the filed tapes, alternating the group's two rows ---
  const slotOrder = new Map<number, number[]>();
  const slotOrderOf = (row: number): number[] => {
    let list = slotOrder.get(row);
    if (!list) {
      list = counts.shuffle([...Array(SLOTS_PER_ROW).keys()]);
      slotOrder.set(row, list);
    }
    return list;
  };
  const used = new Map<number, number>();
  const takeSlot = (row: number): number | null => {
    const next = used.get(row) ?? 0;
    if (next >= SLOTS_PER_ROW) return null;
    used.set(row, next + 1);
    return slotOrderOf(row)[next];
  };

  for (let g = 0; g < GROUPS.length; g += 1) {
    const filedCount = TAPES_PER_GROUP - looseOf[g];
    const filedIds = idsOfGroup[g].slice(0, filedCount);
    const [rowA, rowB] = GROUPS[g].rowIds;
    let turn = counts.next() < 0.5 ? 0 : 1;
    for (const id of filedIds) {
      let row = turn === 0 ? rowA : rowB;
      let slot = takeSlot(row);
      if (slot === null) {
        row = turn === 0 ? rowB : rowA;
        slot = takeSlot(row);
      }
      if (slot === null) throw new Error(`group ${g} has no free slot for tape ${id}`);
      const seat = slotWorld(ROWS[row], slot);
      const tape = tapes[id];
      tape.state = 'shelved';
      tape.row = row;
      tape.slot = slot;
      tape.x = seat.x;
      tape.y = seat.y;
      tape.z = seat.z;
      rows[row].slots[slot] = id;
      turn = 1 - turn;
    }
  }

  // --- loose tapes: stacks of 1..8 on the declared scatter surfaces ---
  const looseIds = stacksRng.shuffle(tapes.filter((tape) => tape.state === 'loose').map((tape) => tape.id));
  const cells = new Map<string, { x: number; z: number }[]>();
  const cellsOf = (id: string, surface: (typeof SCATTER_SURFACES)[number]): { x: number; z: number }[] => {
    let list = cells.get(id);
    if (!list) {
      list = surfaceCells(surface, layout);
      cells.set(id, list);
    }
    return list;
  };

  const boardStacks: BoardStack[] = [];
  const scatterSurfaces = startOnFloor ? [CENTRE_SCATTER] : SCATTER_SURFACES.filter(surface => surface !== CENTRE_SCATTER);
  let surfaceTurn = layout.int(scatterSurfaces.length);
  let at = 0;
  // A desk stack is taken from the few nearest free cells to the desk centre
  // rather than the first cell offered: the pile has to read in the middle of
  // the desk in `02_pile`, not trail round its rim (decided 2026-12-06). The
  // rest of the candidates go back, so no cell is lost.
  const takeNear = (
    list: { x: number; z: number }[],
    centre: { x: number; z: number },
    count = 5,
  ): { x: number; z: number } | null => {
    const picked: { x: number; z: number }[] = [];
    for (let i = 0; i < count; i += 1) {
      const next = list.pop();
      if (!next) break;
      picked.push(next);
    }
    if (picked.length === 0) return null;
    const dist = (cell: { x: number; z: number }): number => (cell.x - centre.x) ** 2 + (cell.z - centre.z) ** 2;
    picked.sort((a, b) => dist(a) - dist(b));
    const chosen = picked.shift()!;
    for (const rest of picked) list.push(rest);
    return chosen;
  };
  while (at < looseIds.length) {
    let surface: (typeof SCATTER_SURFACES)[number] | null = null;
    let cell: { x: number; z: number } | null = null;
    // The desk goes first every DESK_FIRST_EVERY stacks; otherwise, and when the
    // desk is full, surfaces are taken in turn.
    const deskIndex = scatterSurfaces.findIndex((entry) => entry.kind === 'desk');
    const deskTurn = deskIndex >= 0 && boardStacks.length % DESK_FIRST_EVERY === 0;
    const order: number[] = [];
    if (deskTurn) order.push(deskIndex);
    for (let k = 0; k < scatterSurfaces.length; k += 1) order.push((surfaceTurn + k) % scatterSurfaces.length);
    for (const index of order) {
      const candidate = scatterSurfaces[index];
      const list = cellsOf(candidate.id, candidate);
      const next = candidate.kind === 'desk' ? takeNear(list, candidate.centre) : (list.pop() ?? null);
      if (next) {
        surface = candidate;
        cell = next;
        if (!(deskTurn && index === deskIndex)) surfaceTurn = (index + 1) % scatterSurfaces.length;
        break;
      }
    }
    if (!surface || !cell) {
      throw new Error(`no free scatter cell for ${looseIds.length - at} loose tapes`);
    }
    const low = surface.kind === 'desk' ? DESK_STACK_MIN : STACK_MIN_HEIGHT;
    const high = startOnFloor ? 4 : surface.kind === 'desk' ? DESK_STACK_MAX : STACK_MAX_HEIGHT;
    const height = Math.min(low + stacksRng.int(high - low + 1), looseIds.length - at);
    const layerIds = looseIds.slice(at, at + height);
    at += height;
    boardStacks.push({ surfaceId: surface.id, layers: layerIds.map((id) => [id]) });
    const stackX = cell.x + (startOnFloor ? layout.jitter(0.013) : 0);
    const stackZ = cell.z + (startOnFloor ? layout.jitter(0.013) : 0);
    const stackYaw = startOnFloor ? layout.jitter(Math.PI / 15) : 0;
    layerIds.forEach((id, layer) => {
      const tape = tapes[id];
      tape.surfaceId = surface!.id;
      tape.supportId = layer === 0 ? null : layerIds[layer - 1];
      tape.x = round6(stackX + layout.jitter(STACK_MAX_OFFSET));
      tape.z = round6(stackZ + layout.jitter(STACK_MAX_OFFSET));
      tape.y = round6(surface!.centre.y + (layer + 0.5) * TAPE_FOOTPRINT.h);
      tape.yaw = round6(stackYaw + stacksRng.jitter(STACK_MAX_YAW));
    });
  }

  // --- defects: 56 tapes, exactly one each, all three types present ---
  const defectIds = defects.shuffle([...Array(TAPES_TOTAL).keys()]).slice(0, DEFECT_TOTAL);
  const typeOrder = defects.shuffle([...DEFECT_TYPES]);
  defectIds.forEach((id, index) => {
    tapes[id].defect = typeOrder[index % DEFECT_TYPES.length];
    tapes[id].repaired = false;
  });

  return {
    seed,
    totalTapes: TAPES_TOTAL,
    looseCount: looseIds.length,
    defectCount: defectIds.length,
    tapes,
    rows,
    stacks: boardStacks,
  };
}

/**
 * File every loose tape into the first free slot of its own group, in id order.
 *
 * This is the constructive proof behind T-MATH-CORE's "greedy filing reaches
 * 512/512 with zero misfiles": if generation ever leaves a group with more loose
 * tapes than free slots, `unfilled` is non-zero and the suite fails. T2.1's
 * model reuses the same rule.
 */
export function greedyFileAll(board: Board): FilingResult {
  const placed = new Map<number, { row: number; slot: number }>();
  const free = new Map<number, number[]>();
  for (const row of board.rows) {
    const empties: number[] = [];
    row.slots.forEach((id, slot) => {
      if (id === null) empties.push(slot);
      else placed.set(id, { row: row.index, slot });
    });
    free.set(row.index, empties);
  }
  const rowsOfGroup = new Map<number, number[]>();
  for (const row of board.rows) {
    const list = rowsOfGroup.get(row.group) ?? [];
    list.push(row.index);
    rowsOfGroup.set(row.group, list);
  }

  let unfilled = 0;
  for (const tape of board.tapes) {
    if (placed.has(tape.id)) continue;
    let done = false;
    for (const rowIndex of rowsOfGroup.get(tape.group) ?? []) {
      const empties = free.get(rowIndex);
      if (!empties || empties.length === 0) continue;
      const slot = empties.shift() as number;
      placed.set(tape.id, { row: rowIndex, slot });
      done = true;
      break;
    }
    if (!done) unfilled += 1;
  }

  let misfiles = 0;
  let doubleBooked = 0;
  const seen = new Set<string>();
  for (const [id, where] of placed) {
    if (board.rows[where.row].group !== board.tapes[id].group) misfiles += 1;
    const key = `${where.row}:${where.slot}`;
    if (seen.has(key)) doubleBooked += 1;
    else seen.add(key);
  }

  return { total: board.tapes.length, filed: placed.size, misfiles, unfilled, doubleBooked };
}

/** Rows that accept a group's tapes, from the board itself (not a second opinion). */
export function rowsForGroup(board: Board, group: number): BoardRow[] {
  return board.rows.filter((row) => row.group === group);
}
