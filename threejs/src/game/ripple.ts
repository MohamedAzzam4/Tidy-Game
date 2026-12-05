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
