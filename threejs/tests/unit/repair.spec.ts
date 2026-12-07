import { describe, expect, it } from 'vitest';
import { DEFECT_TYPES, type DefectType } from '../../src/game/constants';
import {
  FETCH_FOR,
  WIND_TURNS,
  fetchFor,
  isRepaired,
  startRepair,
  wind,
  windProgress,
  type RepairCandidate,
  type RepairSession,
} from '../../src/game/repair';

/**
 * T10.1 — the repair rules. The user's four rules are the whole subject: repair
 * is a reward rather than a gate, one winding gesture mends anything, the three
 * defects differ in what has to be fetched first, and a scuff takes the marker
 * that matches the tape's colour.
 */

const tape = (patch: Partial<RepairCandidate> = {}): RepairCandidate => ({
  id: 7,
  defect: 'rewind',
  repaired: false,
  colourId: 3,
  ...patch,
});

/** A session with the fetch already done, for the tests about the wind alone. */
const fetched = (defect: DefectType = 'rewind'): RepairSession => {
  const started = startRepair(tape({ defect }))!;
  const kind = FETCH_FOR[defect];
  return fetchFor(started, { kind, colourId: started.colourId }).session;
};

describe('what goes on the bench', () => {
  it('takes a damaged tape and refuses a sound one', () => {
    expect(startRepair(tape())).not.toBeNull();
    expect(startRepair(tape({ defect: null }))).toBeNull();
  });

  it('refuses a tape that is already mended, which is waiting to be filed, not damaged', () => {
    expect(startRepair(tape({ repaired: true }))).toBeNull();
  });

  it('starts wound at nothing, with the fetch still owed', () => {
    const session = startRepair(tape({ defect: 'sticker' }))!;
    expect(session.wound).toBe(0);
    expect(session.needs).toBe('sticker');
    expect(isRepaired(session)).toBe(false);
  });
});

describe('the three defects differ in what has to be fetched first', () => {
  it('has a fetch for every defect the board can deal', () => {
    for (const defect of DEFECT_TYPES) expect(FETCH_FOR[defect]).toBeDefined();
    expect(FETCH_FOR).toEqual({ rewind: 'loose-end', sticker: 'sticker', paint: 'marker' });
  });

  it('wants the tape own end for a rewind, a sticker for a sticker, and the marker for a scuff', () => {
    expect(startRepair(tape({ defect: 'rewind' }))!.needs).toBe('loose-end');
    expect(startRepair(tape({ defect: 'sticker' }))!.needs).toBe('sticker');
    expect(startRepair(tape({ defect: 'paint' }))!.needs).toBe('marker');
  });

  it('refuses the wrong thing, and leaves the session untouched', () => {
    const session = startRepair(tape({ defect: 'sticker' }))!;
    const attempt = fetchFor(session, { kind: 'marker', colourId: 3 });
    expect(attempt.outcome).toBe('wrong-tool');
    expect(attempt.session).toBe(session);
    expect(attempt.session.needs).toBe('sticker');
  });

  it('takes the right thing once, and says so if offered again', () => {
    const session = startRepair(tape({ defect: 'rewind' }))!;
    const first = fetchFor(session, { kind: 'loose-end' });
    expect(first.outcome).toBe('fetched');
    expect(first.session.needs).toBeNull();
    expect(fetchFor(first.session, { kind: 'loose-end' }).outcome).toBe('already-fetched');
  });
});

describe('a scuff takes the marker that matches the tape', () => {
  it('refuses a marker of another colour', () => {
    const session = startRepair(tape({ defect: 'paint', colourId: 4 }))!;
    const wrong = fetchFor(session, { kind: 'marker', colourId: 2 });
    expect(wrong.outcome).toBe('wrong-colour');
    expect(wrong.session.needs).toBe('marker');
  });

  it('takes the matching one', () => {
    const session = startRepair(tape({ defect: 'paint', colourId: 4 }))!;
    const right = fetchFor(session, { kind: 'marker', colourId: 4 });
    expect(right.outcome).toBe('fetched');
    expect(right.session.needs).toBeNull();
  });

  it('does not make the other two repairs pick a colour', () => {
    const session = startRepair(tape({ defect: 'sticker', colourId: 4 }))!;
    // A sticker carries no colour argument at all: the fetch is the whole test.
    expect(fetchFor(session, { kind: 'sticker' }).outcome).toBe('fetched');
  });
});

describe('one winding gesture mends it', () => {
  it('does nothing until the fetch is done', () => {
    const session = startRepair(tape())!;
    const turned = wind(session, WIND_TURNS);
    expect(turned).toBe(session);
    expect(turned.wound).toBe(0);
    expect(isRepaired(turned)).toBe(false);
  });

  it('a part turn is not enough, and a full one is', () => {
    const session = fetched();
    const half = wind(session, WIND_TURNS / 2);
    expect(isRepaired(half)).toBe(false);
    expect(windProgress(half)).toBeCloseTo(0.5);
    const full = wind(half, WIND_TURNS / 2);
    expect(isRepaired(full)).toBe(true);
    expect(windProgress(full)).toBe(1);
  });

  it('stops at one turn however hard he winds', () => {
    const session = fetched();
    const over = wind(session, 5);
    expect(over.wound).toBe(WIND_TURNS);
    expect(wind(over, 1)).toBe(over);
  });

  it('ignores a gesture that does not move', () => {
    const session = fetched();
    expect(wind(session, 0)).toBe(session);
    expect(wind(session, -1)).toBe(session);
  });

  it('is the same gesture for all three defects', () => {
    for (const defect of DEFECT_TYPES) {
      expect(isRepaired(wind(fetched(defect), WIND_TURNS)), defect).toBe(true);
    }
  });
});
