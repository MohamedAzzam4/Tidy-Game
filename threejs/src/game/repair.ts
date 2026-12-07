import type { DefectType } from './constants';

/**
 * T10.1 — the repair loop at the bench, as rules. Pure: no DOM, no Three.js, no
 * timers. The bench view owns the gesture and the sound; this owns what is
 * allowed, what it takes and when the tape is done.
 *
 * The rules are the user's (1:13 AM, 7 Dec 2026, plan §1.4):
 *
 *  - **Repair is a reward, not a gate.** A damaged tape files, groups and lets
 *    its row complete; the row is marked not tidy until it is mended (T8.1-T8.3).
 *  - **One winding gesture.** Every defect is mended by turning the spool. Not a
 *    mini-game, not a second verb: the same gesture, once per tape.
 *  - **The three defects differ in what has to be fetched first.** The wind
 *    will not take until the right thing is in his hand, and what that is
 *    depends on the damage: the tape's own loose end for a rewind, a sticker for
 *    a sticker, and the marker for a scuff.
 *  - **The scuff is repaired by colouring it in with the matching marker.** The
 *    marker has to match the tape's colour, so the bench holds a set and the
 *    tape decides which one is right.
 */

/**
 * What a defect needs in his hand before the wind will take.
 *
 * `loose-end` is not a tool: it is the tape itself, so fetching it is finding
 * the end of the tape he is holding. That is why a rewind is the one repair with
 * nothing to look for on the bench, and the other two are the ones that make him
 * reach for something.
 */
export type RepairFetch = 'loose-end' | 'sticker' | 'marker';

/** Which fetch each defect wants. Total over `DefectType`, so a fourth defect cannot be added silently. */
export const FETCH_FOR: Record<DefectType, RepairFetch> = {
  rewind: 'loose-end',
  sticker: 'sticker',
  paint: 'marker',
};

/** What a fetch attempt came to. */
export type FetchOutcome = 'fetched' | 'wrong-tool' | 'wrong-colour' | 'already-fetched';

/** One winding gesture: a full turn of the spool, in turns. */
export const WIND_TURNS = 1;

/**
 * The bench's state for one tape. `needs` is null once the fetch is done, and
 * `wound` only ever moves while it is null, so the two cannot get out of step.
 */
export interface RepairSession {
  readonly tapeId: number;
  readonly defect: DefectType;
  /** What still has to be fetched, or null when the wind will take. */
  readonly needs: RepairFetch | null;
  /** The tape's colour. A marker has to match it; nothing else reads it. */
  readonly colourId: number;
  /** Turns wound so far, 0 to `WIND_TURNS`. */
  readonly wound: number;
}

/** A tape as the bench sees it. `defect` is null for a sound tape, which cannot be worked on. */
export interface RepairCandidate {
  readonly id: number;
  readonly defect: DefectType | null;
  readonly repaired: boolean;
  readonly colourId: number;
}

/**
 * Put a tape on the bench. Null when there is nothing to mend: a sound tape, or
 * one already repaired and waiting to be filed (the two are not the same state,
 * and `tapeNeedsRepair` is the rule for both).
 */
export function startRepair(tape: RepairCandidate): RepairSession | null {
  if (tape.defect === null || tape.repaired) return null;
  return {
    tapeId: tape.id,
    defect: tape.defect,
    needs: FETCH_FOR[tape.defect],
    colourId: tape.colourId,
    wound: 0,
  };
}

/**
 * Offer something to the bench. A rewind takes the tape's own end; a sticker
 * takes a sticker; a scuff takes a marker of the tape's colour and refuses any
 * other, which is what makes the marker set a choice rather than a formality.
 */
export function fetchFor(
  session: RepairSession,
  held: { kind: RepairFetch; colourId?: number },
): { session: RepairSession; outcome: FetchOutcome } {
  if (session.needs === null) return { session, outcome: 'already-fetched' };
  if (held.kind !== session.needs) return { session, outcome: 'wrong-tool' };
  if (held.kind === 'marker' && held.colourId !== session.colourId) {
    return { session, outcome: 'wrong-colour' };
  }
  return { session: { ...session, needs: null }, outcome: 'fetched' };
}

/**
 * Turn the spool. The gesture is the same for every defect and it does nothing
 * until the fetch is done: that is the whole of "the three defects differ in
 * what has to be fetched first", and it is one line of rule rather than three
 * separate repair modes.
 */
export function wind(session: RepairSession, turns: number): RepairSession {
  if (session.needs !== null || !(turns > 0)) return session;
  const wound = Math.min(WIND_TURNS, session.wound + turns);
  return wound === session.wound ? session : { ...session, wound };
}

/** Is the tape mended? True only on the gesture that finishes it. */
export const isRepaired = (session: RepairSession): boolean => session.wound >= WIND_TURNS;

/** How much of the gesture is left, 0 to 1, for the bench to draw. */
export const windProgress = (session: RepairSession): number =>
  Math.min(1, session.wound / WIND_TURNS);
