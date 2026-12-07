import { describe, expect, it } from 'vitest';
import {
  beginBenchRepair,
  benchView,
  crankTurn,
  fetchAtBench,
  turnsForDrag,
} from '../../src/game/bench';
import { FETCH_FOR, isRepaired, type RepairCandidate, type RepairSession } from '../../src/game/repair';

/**
 * T10.3 — the session between a tape and the station: how a tape gets on the
 * spindle, what the station shows, and how a drag becomes turns.
 */

const tape = (patch: Partial<RepairCandidate> = {}): RepairCandidate => ({
  id: 12,
  defect: 'paint',
  repaired: false,
  colourId: 5,
  ...patch,
});

const session = (defect: RepairCandidate['defect'] = 'paint'): RepairSession =>
  beginBenchRepair(tape({ defect }), true)!;

const fetched = (defect: RepairCandidate['defect'] = 'paint'): RepairSession =>
  fetchAtBench(session(defect), { kind: FETCH_FOR[defect!], colourId: 5 }).session;

describe('a tape gets on the spindle only at the bench', () => {
  it('refuses a tape that is not at the bench, so nothing is mended from across the room', () => {
    expect(beginBenchRepair(tape(), false)).toBeNull();
  });

  it('takes a damaged tape at the bench', () => {
    const started = beginBenchRepair(tape(), true)!;
    expect(started.tapeId).toBe(12);
    expect(started.needs).toBe('marker');
  });

  it('refuses a sound tape and one already mended', () => {
    expect(beginBenchRepair(tape({ defect: null }), true)).toBeNull();
    expect(beginBenchRepair(tape({ repaired: true }), true)).toBeNull();
  });
});

describe('the drag on the crank', () => {
  it('a full circumference is one turn, which is the whole gesture', () => {
    expect(turnsForDrag(2 * Math.PI * 40, 40)).toBeCloseTo(1);
    expect(turnsForDrag(Math.PI * 40, 40)).toBeCloseTo(0.5);
  });

  it('a drag with no radius or no distance is no turn', () => {
    expect(turnsForDrag(100, 0)).toBe(0);
    expect(turnsForDrag(0, 40)).toBe(0);
    expect(turnsForDrag(-30, 40)).toBe(0);
  });

  it('does not turn the crank until the fetch is done', () => {
    const before = session('sticker');
    expect(crankTurn(before, 1000, 40)).toBe(before);
  });

  it('mends the tape when he has fetched and then turned it round once', () => {
    const ready = fetched('sticker');
    const mended = crankTurn(ready, 2 * Math.PI * 40, 40);
    expect(isRepaired(mended)).toBe(true);
  });

  it('a part turn leaves it short, and the next drag finishes it', () => {
    const ready = fetched('rewind');
    const half = crankTurn(ready, Math.PI * 40, 40);
    expect(isRepaired(half)).toBe(false);
    expect(isRepaired(crankTurn(half, Math.PI * 40, 40))).toBe(true);
  });
});

describe('what the station shows', () => {
  it('asks for the matching marker only on a scuff', () => {
    expect(benchView(session('paint')).markerColourId).toBe(5);
    expect(benchView(session('sticker')).markerColourId).toBeNull();
    expect(benchView(session('rewind')).markerColourId).toBeNull();
  });

  it('points at the sticker strip for a sticker and at the tape for a rewind', () => {
    expect(benchView(session('sticker')).stickerWanted).toBe(true);
    expect(benchView(session('sticker')).looseEndWanted).toBe(false);
    expect(benchView(session('rewind')).looseEndWanted).toBe(true);
    expect(benchView(session('rewind')).stickerWanted).toBe(false);
  });

  it('keeps the crank dead until the fetch is done', () => {
    expect(benchView(session('paint')).crankLive).toBe(false);
    expect(benchView(fetched('paint')).crankLive).toBe(true);
  });

  it('turns the crank arm through a full circle as the gesture completes', () => {
    const ready = fetched('rewind');
    expect(benchView(ready).crankAngle).toBe(0);
    const half = crankTurn(ready, Math.PI * 40, 40);
    expect(benchView(half).crankAngle).toBeCloseTo(Math.PI);
    const full = crankTurn(half, Math.PI * 40, 40);
    expect(benchView(full).crankAngle).toBeCloseTo(Math.PI * 2);
    expect(benchView(full).done).toBe(true);
    expect(benchView(half).done).toBe(false);
  });

  it('reports progress the view can draw, clamped', () => {
    expect(benchView(session('rewind')).progress).toBe(0);
    const over = crankTurn(fetched('rewind'), 10 * 2 * Math.PI * 40, 40);
    expect(benchView(over).progress).toBe(1);
  });
});
