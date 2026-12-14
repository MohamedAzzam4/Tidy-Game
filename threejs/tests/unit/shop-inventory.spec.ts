import { describe, expect, it } from 'vitest';
import {
  CARRY_SLOTS,
  LOOSE_LIMIT,
  arrive,
  canDrop,
  dropRefusal,
  looseCount,
  carry,
  drop,
  emptyInventory,
  fromBench,
  knownIn,
  locationOf,
  outstandingIn,
  pickUp,
  seat,
  seatedAt,
  seatedIn,
  seatsOf,
  shopPrompt,
  takeFromCarry,
  toBench,
  unseat,
} from '../../src/game/shop-inventory';

/**
 * P02b — one durable place per tape.
 *
 * Every case here is a way the old model could hold a tape twice or lose it:
 * two tapes in one slot, a second tape in the hand, an overfull carry load, a
 * tape that arrives into an occupied intake cell. Each is refused rather than
 * overwritten.
 */
const keys = (count: number, prefix = 'c0/0'): Map<string, number> =>
  new Map(Array.from({ length: count }, (_, index) => [`${prefix}/${index}`, index]));

describe('the inventory (P02b)', () => {
  it('puts a delivery into its own cells and knows every tape once', () => {
    const inventory = emptyInventory();
    expect(arrive(inventory, keys(3))).toBe(true);
    expect(knownIn(inventory, 'c0')).toBe(3);
    expect(locationOf(inventory, 'c0/0/0')).toEqual({ kind: 'pending', cell: 0 });
    // The same delivery again would put two tapes in one cell.
    expect(arrive(inventory, keys(1))).toBe(false);
    expect(locationOf(inventory, 'c0/0/0')).toEqual({ kind: 'pending', cell: 0 });
  });

  it('holds one tape at a time and five in the carry slots', () => {
    const inventory = emptyInventory();
    arrive(inventory, keys(7));
    expect(pickUp(inventory, 'c0/0/0')).toBe(true);
    expect(pickUp(inventory, 'c0/0/1')).toBe(false);
    expect(carry(inventory, 'c0/0/0', 0)).toBe(true);
    for (let slot = 1; slot < CARRY_SLOTS; slot += 1) {
      pickUp(inventory, `c0/0/${slot}`);
      expect(carry(inventory, `c0/0/${slot}`, slot)).toBe(true);
    }
    expect(carrySlotIsFull(inventory)).toBe(true);
    pickUp(inventory, 'c0/0/5');
    expect(carry(inventory, 'c0/0/5', 2)).toBe(false);
    expect(carry(inventory, 'c0/0/5', CARRY_SLOTS)).toBe(false);
    expect(drop(inventory, 'c0/0/5', 'table-1')).toBe(true);
    expect(locationOf(inventory, 'c0/0/5')).toEqual({ kind: 'loose', surface: 'table-1' });
  });

  it('seats one tape per home key and will not seat a tape it does not hold', () => {
    const inventory = emptyInventory();
    arrive(inventory, keys(3));
    pickUp(inventory, 'c0/0/0');
    expect(seat(inventory, 'c0/0/0', 'c0/0/0')).toBe(true);
    expect(seatedAt(inventory, 'c0/0/0')).toBe('c0/0/0');
    expect(seatedIn(inventory, 'c0')).toBe(1);
    expect(outstandingIn(inventory, 'c0')).toBe(2);

    pickUp(inventory, 'c0/0/1');
    expect(seat(inventory, 'c0/0/1', 'c0/0/0')).toBe(false);
    expect(locationOf(inventory, 'c0/0/1')).toEqual({ kind: 'held' });

    // A pending tape cannot jump straight into a row.
    expect(seat(inventory, 'c0/0/2', 'c0/0/2')).toBe(false);
  });

  it('lifts a seated tape back into the hand, and the seat is free again', () => {
    const inventory = emptyInventory();
    arrive(inventory, keys(2));
    pickUp(inventory, 'c0/0/0');
    seat(inventory, 'c0/0/0', 'c0/0/0');
    expect(unseat(inventory, 'c0/0/0')).toBe(true);
    expect(seatedAt(inventory, 'c0/0/0')).toBeNull();
    expect(pickUp(inventory, 'c0/0/1')).toBe(false);
    drop(inventory, 'c0/0/0', 'floor-1');
    pickUp(inventory, 'c0/0/1');
    expect(seat(inventory, 'c0/0/1', 'c0/0/0')).toBe(true);
  });

  it('a trip to the bench keeps the tape in one place, and it comes back to the hand', () => {
    const inventory = emptyInventory();
    arrive(inventory, keys(1));
    pickUp(inventory, 'c0/0/0');
    expect(toBench(inventory, 'c0/0/0')).toBe(true);
    expect(locationOf(inventory, 'c0/0/0')).toEqual({ kind: 'bench' });
    expect(seatedIn(inventory, 'c0')).toBe(0);
    expect(outstandingIn(inventory, 'c0')).toBe(1);
    expect(fromBench(inventory, 'c0/0/0')).toBe(true);
    expect(locationOf(inventory, 'c0/0/0')).toEqual({ kind: 'held' });
  });

  it('reads the seats the rules want, and a carried tape can go straight into a row', () => {
    const inventory = emptyInventory();
    arrive(inventory, keys(2));
    pickUp(inventory, 'c0/0/0');
    carry(inventory, 'c0/0/0', 0);
    expect(seat(inventory, 'c0/0/0', 'c0/0/0')).toBe(true);
    pickUp(inventory, 'c0/0/1');
    expect(takeFromCarry(inventory, 'c0/0/1')).toBe(false);
    const seats = seatsOf(inventory, (key) => (key === 'c0/0/0' ? 5 : undefined));
    expect(seats.get('c0/0/0')).toBe(5);
    expect(seats.get('c0/0/1')).toBeUndefined();
  });
});

const carrySlotIsFull = (inventory: ReturnType<typeof emptyInventory>): boolean => {
  let carried = 0;
  for (const place of inventory.places.values()) if (place.kind === 'carried') carried += 1;
  return carried === CARRY_SLOTS;
};

describe('the two prompts (P02b)', () => {
  it('asks for the tapes back while any is loose, held or carried', () => {
    const inventory = emptyInventory();
    arrive(inventory, keys(3));
    expect(shopPrompt(inventory, 'c0', false, false)).toEqual({ kind: 'none' });
    pickUp(inventory, 'c0/0/0');
    expect(shopPrompt(inventory, 'c0', false, false)).toEqual({ kind: 'return-tapes', cabinetId: 'c0', count: 1 });
    drop(inventory, 'c0/0/0', 'table-1');
    pickUp(inventory, 'c0/0/1');
    carry(inventory, 'c0/0/1', 0);
    expect(shopPrompt(inventory, 'c0', false, false)).toEqual({ kind: 'return-tapes', cabinetId: 'c0', count: 2 });
  });

  it('asks for a label check only once the cabinet is exhausted and still mismatched', () => {
    const inventory = emptyInventory();
    arrive(inventory, keys(2));
    pickUp(inventory, 'c0/0/0');
    seat(inventory, 'c0/0/0', 'c0/0/0');
    expect(shopPrompt(inventory, 'c0', false, false)).toEqual({ kind: 'none' });
    expect(shopPrompt(inventory, 'c0', true, false)).toEqual({ kind: 'check-labels', cabinetId: 'c0' });
    expect(shopPrompt(inventory, 'c0', true, true)).toEqual({ kind: 'none' });
    // Another cabinet's stock never prompts for this one.
    expect(shopPrompt(inventory, 'c1', true, false)).toEqual({ kind: 'check-labels', cabinetId: 'c1' });
  });
});

describe('the loose-tape budget (P03b)', () => {
  it('allows the 64th and refuses the 65th, with the plan\'s message', () => {
    const inventory = emptyInventory();
    arrive(inventory, new Map(Array.from({ length: LOOSE_LIMIT + 1 }, (_, index) => [`c0/0/${index}`, index])));
    for (let index = 0; index < LOOSE_LIMIT; index += 1) {
      expect(pickUp(inventory, `c0/0/${index}`)).toBe(true);
      expect(drop(inventory, `c0/0/${index}`, 'floor-1')).toBe(true);
    }
    expect(looseCount(inventory)).toBe(LOOSE_LIMIT);
    expect(canDrop(inventory)).toBe(false);
    expect(dropRefusal(inventory)).toBe('File a loose tape to make space');

    // Pickup and shelving still work at the limit: only the drop is refused.
    expect(pickUp(inventory, 'c0/0/0')).toBe(true);
    expect(seat(inventory, 'c0/0/0', 'c0/0/0')).toBe(true);
    expect(canDrop(inventory)).toBe(true);
    expect(dropRefusal(inventory)).toBeNull();

    expect(pickUp(inventory, `c0/0/${LOOSE_LIMIT}`)).toBe(true);
    expect(drop(inventory, `c0/0/${LOOSE_LIMIT}`, 'floor-2')).toBe(true);
    expect(looseCount(inventory)).toBe(LOOSE_LIMIT);
  });
});
