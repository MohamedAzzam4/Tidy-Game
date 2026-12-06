import { describe, expect, it } from 'vitest';
import {
  GROUP_FLASH,
  ROW_RIPPLE,
  flashDuration,
  flashLevel,
  rippleDuration,
  rippleOffset,
} from '../../src/game/ripple';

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

/**
 * T-GROUPFLASH (2026-12-06): the outline flash that runs with a group's lift.
 *
 * The lift alone says something happened; the flash says which tapes. It walks
 * the same order as the lift, one tape after another, so it is asserted at exact
 * times the same way the lift is.
 */
describe('the group flash', () => {
  it('is the combo lift, walked 60 ms apart, with each tape lit for 240 ms', () => {
    expect(GROUP_FLASH.liftM).toBe(0.03);
    expect(GROUP_FLASH.upMs).toBe(80);
    expect(GROUP_FLASH.downMs).toBe(110);
    expect(GROUP_FLASH.staggerMs).toBe(60);
    expect(GROUP_FLASH.flashMs).toBe(240);
  });

  it('starts each tape at its own stagger, and the one before it is already lit', () => {
    for (const order of [0, 1, 3, 15]) {
      const turn = order * GROUP_FLASH.staggerMs;
      expect(flashLevel(turn - 1, order)).toBe(0);
      expect(flashLevel(turn, order)).toBe(0);
      expect(flashLevel(turn + 1, order)).toBeGreaterThan(0);
    }
    // At the fourth tape's turn the third is still lit and the fourth has not
    // started: the walk is one tape at a time, not the whole row at once.
    expect(flashLevel(3 * GROUP_FLASH.staggerMs, 2)).toBeGreaterThan(0);
    expect(flashLevel(3 * GROUP_FLASH.staggerMs, 3)).toBe(0);
  });

  it('rises to 1 over the first 20% of flashMs, fades, and is out at flashMs', () => {
    const rise = GROUP_FLASH.flashMs * 0.2;
    expect(rise).toBeCloseTo(48, 9);
    expect(flashLevel(0, 0)).toBe(0);
    expect(flashLevel(rise, 0)).toBeCloseTo(1, 12);
    expect(flashLevel(GROUP_FLASH.flashMs / 2, 0)).toBeGreaterThan(0);
    expect(flashLevel(GROUP_FLASH.flashMs / 2, 0)).toBeLessThan(1);
    expect(flashLevel(GROUP_FLASH.flashMs - 1, 0)).toBeGreaterThan(0);
    expect(flashLevel(GROUP_FLASH.flashMs, 0)).toBe(0);
    expect(flashLevel(GROUP_FLASH.flashMs + 1, 0)).toBe(0);

    // It goes up, then it comes down, and it never jumps back up on the way.
    let last = 0;
    for (let t = 0; t <= rise; t += 1) {
      const value = flashLevel(t, 0);
      expect(value).toBeGreaterThanOrEqual(last);
      last = value;
    }
    for (let t = Math.ceil(rise); t <= GROUP_FLASH.flashMs; t += 1) {
      const value = flashLevel(t, 0);
      expect(value).toBeLessThanOrEqual(last + 1e-12);
      last = value;
    }
  });

  it('never leaves 0..1 over a whole group, and a 16-tape flash is 1,140 ms', () => {
    const orderCount = 16;
    const total = flashDuration(orderCount);
    expect(total).toBe(15 * 60 + 240);
    expect(total).toBe(1140);
    for (let t = 0; t <= total + 60; t += 1) {
      for (let order = 0; order < orderCount; order += 1) {
        const value = flashLevel(t, order);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
    // The last tape's flash is over exactly at the end, and the lift it rides
    // has finished before that: the flash is what sets the group's length.
    expect(flashLevel(total, orderCount - 1)).toBe(0);
    expect(rippleDuration(orderCount, GROUP_FLASH)).toBeLessThan(total);
    expect(flashDuration(0)).toBe(0);
  });
});
