import { describe, expect, it } from 'vitest';
import { ROW_RIPPLE, rippleDuration, rippleOffset } from '../../src/game/ripple';

/**
 * T-ROWCOMPLETE (T2.6): the ripple's numbers, asserted at exact times.
 * `tape_manager.gd:242-245`: 0.045 s stagger, +0.022 m, 0.09 s up, 0.12 s down.
 */
describe('the row ripple', () => {
  it('is the approved build\u2019s numbers', () => {
    expect(ROW_RIPPLE).toEqual({ staggerMs: 45, liftM: 0.022, upMs: 90, downMs: 120 });
  });

  it('lifts a tape to the peak at 0.09 s and puts it back by 0.21 s', () => {
    expect(rippleOffset(0, 0)).toBe(0);
    expect(rippleOffset(ROW_RIPPLE.upMs, 0)).toBeCloseTo(ROW_RIPPLE.liftM, 12);
    expect(rippleOffset(ROW_RIPPLE.upMs + ROW_RIPPLE.downMs, 0)).toBe(0);
    expect(rippleOffset(ROW_RIPPLE.upMs + ROW_RIPPLE.downMs + 1, 0)).toBe(0);
  });

  it('starts each tape 0.045 s after the one before it', () => {
    expect(rippleOffset(44, 1)).toBe(0);
    expect(rippleOffset(45, 1)).toBe(0);
    expect(rippleOffset(45 + ROW_RIPPLE.upMs, 1)).toBeCloseTo(ROW_RIPPLE.liftM, 12);
    // Tape 0 is already coming down while tape 1 is still rising.
    expect(rippleOffset(45 + ROW_RIPPLE.upMs, 0)).toBeLessThan(ROW_RIPPLE.liftM);
    expect(rippleOffset(45 + ROW_RIPPLE.upMs, 0)).toBeGreaterThan(0);
  });

  it('never exceeds the lift and never goes below rest', () => {
    for (let t = 0; t <= 400; t += 1) {
      for (let order = 0; order < 8; order += 1) {
        const value = rippleOffset(t, order);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(ROW_RIPPLE.liftM + 1e-12);
      }
    }
  });

  it('a row of eight lasts 0.525 s and is over after that', () => {
    expect(rippleDuration(8)).toBe(7 * 45 + 90 + 120);
    expect(rippleOffset(rippleDuration(8), 7)).toBe(0);
  });
});
