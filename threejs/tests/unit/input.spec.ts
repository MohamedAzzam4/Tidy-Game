import { describe, expect, it } from 'vitest';
import {
  INPUT_MATRIX,
  PITCH_CLAMP,
  clampPitch,
  initialInput,
  reduce,
  type InputEvent,
  type InputState,
  type Transition,
} from '../../src/three/input';

/**
 * T-INPUT (T2.4): the input matrix from `plan.md` §7, row by row.
 *
 * The claim is not "a handler exists". It is that every live row of the matrix
 * produces the result the matrix names, that a deferred row names the task that
 * will turn it on, and that the two orderings that bite - Esc closing a panel
 * before it drops a tape, and TAB never dropping a tape - are asserted.
 */

const at = (patch: Partial<InputState> = {}): InputState => ({ ...initialInput(), ...patch });

const run = (state: InputState, events: InputEvent[]): Transition =>
  events.reduce<Transition>((current, event) => reduce(current.state, event), { state, effects: [] });

/** One case per live matrix row, keyed by the row's id. */
const CASES: Record<string, () => Transition> = {
  'walk-free.click': () => run(at(), [{ type: 'click', onTape: true }]),
  'walk-free.rightDrag': () => run(at(), [{ type: 'rightDrag' }]),
  'walk-free.tab': () => run(at(), [{ type: 'tab' }]),
  'walk-locked.mouseMove': () => run(at({ mode: 'walk-locked', pointerLocked: true }), [{ type: 'mouseMove' }]),
  'walk-locked.wasd': () => run(at({ mode: 'walk-locked', pointerLocked: true }), [{ type: 'walk' }]),
  'walk-locked.escape': () => run(at({ mode: 'walk-locked', pointerLocked: true }), [{ type: 'escape' }]),
  'drag.releaseRow': () =>
    run(at({ mode: 'drag', held: 3, pointerLocked: true }), [{ type: 'release', target: 'row' }]),
  'drag.releaseElsewhere': () =>
    run(at({ mode: 'drag', held: 3, pointerLocked: true }), [{ type: 'release', target: 'none' }]),
  'drag.escape': () => run(at({ mode: 'drag', held: 3 }), [{ type: 'escape' }]),
  'drag.powerExpires': () => run(at({ mode: 'drag', held: 3 }), [{ type: 'powerExpired' }]),
  'bench.escape': () => run(at({ mode: 'bench' }), [{ type: 'escape' }]),
};

describe('T-INPUT: every live row of the matrix has a case', () => {
  it('covers exactly the live rows, and every deferred row names its task', () => {
    const live = INPUT_MATRIX.filter((row) => row.status === 'live').map((row) => row.id);
    expect(Object.keys(CASES).sort()).toEqual(live.sort());
    for (const row of INPUT_MATRIX) {
      if (row.status === 'later') expect(row.task, `${row.id} names the task that turns it on`).toBeTruthy();
    }
    // The table is plan §7 verbatim: fifteen rows, unique ids.
    expect(INPUT_MATRIX).toHaveLength(15);
    expect(new Set(INPUT_MATRIX.map((row) => row.id)).size).toBe(15);
  });

  it('each live row states what it does, and the empty-air row states the player rule', () => {
    for (const row of INPUT_MATRIX) {
      expect(row.result.length, `${row.id} says what it does`).toBeGreaterThan(8);
    }
    const elsewhere = INPUT_MATRIX.find((row) => row.id === 'drag.releaseElsewhere');
    // The row is not just present, it says the thing the page now does: a click
    // on empty air leaves the tape in the hand and the drag live. It used to
    // say "glide back to prior pose", and nothing failed when the code changed.
    expect(elsewhere?.result).toContain('stays in the hand');
    expect(elsewhere?.result).toContain('stays live');
  });

  it('every case runs and returns a transition', () => {
    for (const [id, testCase] of Object.entries(CASES)) {
      const transition = testCase();
      expect(transition, id).toBeTruthy();
      expect(Array.isArray(transition.effects), id).toBe(true);
    }
  });
});

describe('T-INPUT: the results the matrix names', () => {
  it('a click on a tape picks it and starts a drag; a click on nothing does not', () => {
    expect(run(at(), [{ type: 'click', onTape: true }])).toMatchObject({
      state: { mode: 'drag' },
      effects: ['pick', 'beginDrag'],
    });
    expect(run(at(), [{ type: 'click', onTape: false }])).toMatchObject({ state: { mode: 'walk-free' }, effects: [] });
  });

  it('TAB requests the lock and changes nothing by itself', () => {
    const transition = run(at(), [{ type: 'tab' }]);
    expect(transition.effects).toEqual(['requestLock']);
    expect(transition.state.mode).toBe('walk-free');
    expect(transition.state.pointerLocked).toBe(false);
  });

  it('a refused lock stays in free cursor with the hint, never a dead mode', () => {
    const transition = run(at(), [{ type: 'tab' }, { type: 'lockResult', granted: false }]);
    expect(transition.state).toMatchObject({ mode: 'walk-free', pointerLocked: false, lockRefused: true });
    expect(transition.effects).toEqual(['hintFreeCursor']);
  });

  it('a granted lock enters walk + locked, and Esc leaves it', () => {
    const locked = run(at(), [{ type: 'tab' }, { type: 'lockResult', granted: true }]);
    expect(locked.state).toMatchObject({ mode: 'walk-locked', pointerLocked: true, lockRefused: false });
    const escaped = reduce(locked.state, { type: 'escape' });
    expect(escaped.state).toMatchObject({ mode: 'walk-free', pointerLocked: false });
    expect(escaped.effects).toEqual(['releaseLock']);
  });

  it('Esc closes a panel before it cancels a drag', () => {
    const state = at({ mode: 'drag', held: 9, panelsOpen: 1 });
    const closed = reduce(state, { type: 'escape' });
    expect(closed.effects).toEqual(['closePanels']);
    // The tape is still held: closing a panel must not drop it.
    expect(closed.state).toMatchObject({ mode: 'drag', held: 9, panelsOpen: 0 });
    const cancelled = reduce(closed.state, { type: 'escape' });
    expect(cancelled.effects).toEqual(['cancelDrag']);
    expect(cancelled.state).toMatchObject({ mode: 'walk-free', held: null });
  });

  it('TAB during a drag drops nothing: it is a lock request, not a release', () => {
    const state = at({ mode: 'drag', held: 4 });
    const transition = run(state, [{ type: 'tab' }, { type: 'lockResult', granted: true }]);
    expect(transition.state.mode).toBe('drag');
    expect(transition.state.held).toBe(4);
    expect(transition.effects).not.toContain('endDrag');
    expect(transition.effects).not.toContain('cancelDrag');
  });

  it('a power expiring mid-drag has no effect on the drag', () => {
    const transition = run(at({ mode: 'drag', held: 2 }), [{ type: 'powerExpired' }]);
    expect(transition.effects).toEqual([]);
    expect(transition.state).toMatchObject({ mode: 'drag', held: 2 });
  });

  it('look only when the pointer is captured, and pan only with a free cursor', () => {
    expect(run(at({ mode: 'walk-free' }), [{ type: 'mouseMove' }]).effects).toEqual([]);
    expect(run(at({ mode: 'walk-locked', pointerLocked: true }), [{ type: 'mouseMove' }]).effects).toEqual(['look']);
    expect(run(at({ mode: 'walk-free' }), [{ type: 'rightDrag' }]).effects).toEqual(['pan']);
    expect(run(at({ mode: 'walk-locked', pointerLocked: true }), [{ type: 'rightDrag' }]).effects).toEqual([]);
  });

  it('walking only happens with the pointer captured', () => {
    expect(run(at({ mode: 'walk-free' }), [{ type: 'walk' }]).effects).toEqual([]);
    expect(run(at({ mode: 'walk-locked', pointerLocked: true }), [{ type: 'walk' }]).effects).toEqual(['walk']);
  });

  it('a release ends the drag and returns to the mode the pointer is in', () => {
    const free = run(at({ mode: 'drag', held: 1 }), [{ type: 'release', target: 'row' }]);
    expect(free.state).toMatchObject({ mode: 'walk-free', held: null });
    expect(free.effects).toEqual(['endDrag']);
    const locked = run(at({ mode: 'drag', held: 1, pointerLocked: true }), [{ type: 'release', target: 'desk' }]);
    expect(locked.state.mode).toBe('walk-locked');
  });
});

describe('T-INPUT: the pitch clamp is the matrix number', () => {
  it("clamps up at the matrix's 1.2 rad and down at 1.565", () => {
    // plan.md §8.1: ±1.2 rad, and that is still what looking up is clamped to.
    // The first-person controller (2026-12-06) opens the down limit to a
    // hardcoded 1.565 rad, so the player can look at the desk and floor in front
    // of him; `PITCH_CLAMP` is still the matrix number and still the up limit.
    expect(PITCH_CLAMP).toBeCloseTo(1.2, 12);
    expect(clampPitch(10)).toBeCloseTo(PITCH_CLAMP, 12);
    expect(clampPitch(-10)).toBeCloseTo(-1.565, 12);
    expect(clampPitch(0.3)).toBe(0.3);
  });
});
