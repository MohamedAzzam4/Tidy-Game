import { describe, expect, it } from 'vitest';
import { CassettePools } from '../../src/three/cassettes';
import { createTapeIndex } from '../../src/three/shop-scene';

/**
 * P03b item 3 — home key to instance, both ways.
 *
 * The shop names a tape by its home key; the pools draw it by a handle and an
 * instance inside one format. Every lookup goes through this index, and a pick
 * goes back through it, so the two directions have to agree at all times - after
 * a place, a move and a hide.
 */
const pools = () =>
  new CassettePools({
    capacity: 4,
    decals: false,
    formats: [{ id: 'standard' } as never],
    tapeFormats: ['standard', 'standard', 'standard', 'standard'],
  });

describe('the tape index (P03b)', () => {
  it('places a key and answers both directions', () => {
    const index = createTapeIndex(pools());
    expect(index.place('c0/0/0', 0)).toBe(true);
    expect(index.handleOf('c0/0/0')).toBe(0);
    expect(index.homeOf(0)).toBe('c0/0/0');
    const where = index.instanceOf('c0/0/0');
    expect(where).not.toBeNull();
    expect(index.tapeAt(where!.formatId, where!.instance)).toBe('c0/0/0');
    expect(index.placed()).toBe(1);
  });

  it('moves a tape with one write on each side', () => {
    const index = createTapeIndex(pools());
    index.place('c0/0/0', 0);
    index.place('c0/0/1', 1);
    expect(index.move('c0/0/0', 'c1/0/5')).toBe(true);
    expect(index.handleOf('c0/0/0')).toBeNull();
    expect(index.handleOf('c1/0/5')).toBe(0);
    expect(index.homeOf(0)).toBe('c1/0/5');
    const where = index.instanceOf('c1/0/5');
    expect(index.tapeAt(where!.formatId, where!.instance)).toBe('c1/0/5');
    expect(index.placed()).toBe(2);
  });

  it('refuses to put two tapes in one key or one handle in two keys', () => {
    const index = createTapeIndex(pools());
    expect(index.place('c0/0/0', 0)).toBe(true);
    expect(index.place('c0/0/1', 0)).toBe(false);
    expect(index.place('c0/0/0', 1)).toBe(false);
    expect(index.move('c0/0/0', 'c0/0/1')).toBe(true);
    expect(index.place('c0/0/1', 2)).toBe(false);
    expect(index.move('missing', 'c0/0/2')).toBe(false);
  });

  it('a hidden tape keeps its handle and loses its instance', () => {
    const index = createTapeIndex(pools());
    index.place('c0/0/0', 0);
    const where = index.instanceOf('c0/0/0')!;
    expect(index.hide('c0/0/0')).toBe(true);
    expect(index.handleOf('c0/0/0')).toBe(0);
    expect(index.instanceOf('c0/0/0')).toBeNull();
    expect(index.tapeAt(where.formatId, where.instance)).toBeNull();
    expect(index.placed()).toBe(0);
    // Showing it again is a place, and the reverse comes back.
    expect(index.place('c0/0/0', 0)).toBe(true);
    expect(index.tapeAt(where.formatId, where.instance)).toBe('c0/0/0');
  });
});
