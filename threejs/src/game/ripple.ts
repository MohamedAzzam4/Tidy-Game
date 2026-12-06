/**
 * T2.6 — the row ripple, as a pure function of time.
 *
 * The approved build ripples a completed row tape by tape: `tape_manager.gd`
 * `:242-245` lifts each tape +0.022 m, 0.09 s up and 0.12 s down, starting
 * 0.045 s after the one before it. Keeping the curve out of the render loop
 * means it can be asserted at exact times instead of being watched.
 *
 * The order a tape ripples in is its slot order, which is the order the row is
 * read in and the order the tapes sit in.
 */
export interface RippleSpec {
  /** Delay between neighbouring tapes, ms. */
  staggerMs: number;
  /** Peak lift, metres. */
  liftM: number;
  /** Time from rest to peak, ms. */
  upMs: number;
  /** Time from peak back to rest, ms. */
  downMs: number;
}

/** `tape_manager.gd:242-245`, unchanged. */
export const ROW_RIPPLE: RippleSpec = { staggerMs: 45, liftM: 0.022, upMs: 90, downMs: 120 };

/**
 * The lift of the tape in position `order` at `elapsedMs` after the ripple
 * started. Zero before its turn, a smooth rise to the peak and a smooth fall
 * back, and zero once it is over - never a discontinuity at either end.
 */
export function rippleOffset(elapsedMs: number, order: number, spec: RippleSpec = ROW_RIPPLE): number {
  const local = elapsedMs - order * spec.staggerMs;
  if (local <= 0) return 0;
  if (local < spec.upMs) {
    // Smoothstep up: no jerk at the start, no corner at the peak.
    const t = local / spec.upMs;
    return spec.liftM * t * t * (3 - 2 * t);
  }
  const down = local - spec.upMs;
  if (down < spec.downMs) {
    const t = down / spec.downMs;
    return spec.liftM * (1 - t * t * (3 - 2 * t));
  }
  return 0;
}

/** How long a whole row's ripple lasts, ms. */
export function rippleDuration(orderCount: number, spec: RippleSpec = ROW_RIPPLE): number {
  if (orderCount <= 0) return 0;
  return (orderCount - 1) * spec.staggerMs + spec.upMs + spec.downMs;
}

/**
 * The combo and cabinet ripples (T2.6).
 *
 * The approved build has one curve, the row's (`tape_manager.gd:242-245`), so
 * these are not ported numbers: they take the same smoothstep curve at a
 * different scale so the three celebrations are told apart by eye, with the
 * row the lightest, the combo faster and wider, the cabinet the heaviest. A
 * combo sweeps the completed row's group row by row, a cabinet sweeps its
 * block bay by bay; both are built from the tapes seated in those rows.
 */
export const COMBO_RIPPLE: RippleSpec = { staggerMs: 18, liftM: 0.03, upMs: 80, downMs: 110 };
export const CABINET_RIPPLE: RippleSpec = { staggerMs: 30, liftM: 0.04, upMs: 110, downMs: 150 };

/**
 * The flash that goes with a group's lift (user, 2026-12-06).
 *
 * The lift alone says "something happened"; it does not say *which* tapes. The
 * flash is the same walk in the same order - one tape after another, in the
 * group's row then slot order - with each tape's outline lighting up as its
 * turn comes and settling back to the room's ink line as the lift comes down.
 * The stagger is slower than the combo ripple's 18 ms because at 18 ms sixteen
 * tapes light faster than the eye can follow the walk.
 */
export interface FlashSpec extends RippleSpec {
  /** How long one tape's outline stays lit, ms. */
  flashMs: number;
}

/**
 * The group flash: the combo's lift, walked 60 ms apart, each tape lit for
 * 240 ms. The lift itself is unchanged (0.03 m, 80 ms up, 110 ms down).
 */
export const GROUP_FLASH: FlashSpec = { ...COMBO_RIPPLE, staggerMs: 60, flashMs: 240 };

/** The share of `flashMs` spent rising; the rest is the fade back to ink. */
const FLASH_RISE = 0.2;

/**
 * How lit the tape in position `order` is at `elapsedMs` after the flash
 * started: 0 before its turn and after its `flashMs`, a smoothstep rise over
 * the first 20% of `flashMs`, a smoothstep fall back, and a peak of exactly 1.
 */
export function flashLevel(elapsedMs: number, order: number, spec: FlashSpec = GROUP_FLASH): number {
  const local = elapsedMs - order * spec.staggerMs;
  if (local <= 0 || local >= spec.flashMs) return 0;
  const rise = spec.flashMs * FLASH_RISE;
  if (local < rise) {
    const t = local / rise;
    return t * t * (3 - 2 * t);
  }
  const t = (local - rise) / (spec.flashMs - rise);
  return 1 - t * t * (3 - 2 * t);
}

/**
 * How long a whole group's flash lasts, ms: the last tape's stagger plus
 * whichever of the flash and the lift runs longer. Sixteen tapes is 1,140 ms.
 */
export function flashDuration(orderCount: number, spec: FlashSpec = GROUP_FLASH): number {
  if (orderCount <= 0) return 0;
  return (orderCount - 1) * spec.staggerMs + Math.max(spec.flashMs, spec.upMs + spec.downMs);
}
