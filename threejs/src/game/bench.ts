import { fetchFor, startRepair, wind, type FetchOutcome, type RepairCandidate, type RepairFetch, type RepairSession } from './repair';

/**
 * T10.3 — the bench session: the rules between a tape and the station.
 *
 * `repair.ts` says what mending takes. This says how a tape gets onto the
 * spindle, what the station should be showing while it is there, and how a drag
 * on the crank becomes turns of the winding gesture. Pure, so the bench view and
 * the input can be built against something that is already proven.
 *
 * The user's condition (7 Dec 2026) is in `beginBenchRepair`: the tape has to be
 * at the bench. There is no door here that mends a defect from across the room,
 * and the full turn is still the full turn.
 */

/**
 * Put a tape on the spindle. Null unless he is at the bench and the tape still
 * needs the bench: a repair is a thing he walks to, which is what keeps a rewind
 * from being a click that undoes a defect from anywhere in the room.
 */
export function beginBenchRepair(candidate: RepairCandidate, atBench: boolean): RepairSession | null {
  if (!atBench) return null;
  return startRepair(candidate);
}

/**
 * Offer something to the bench. One door, so a marker picked off the rack and a
 * sticker picked off the strip go through the same rule the session does.
 */
export const fetchAtBench = (
  session: RepairSession,
  pick: { kind: RepairFetch; colourId?: number },
): { session: RepairSession; outcome: FetchOutcome } => fetchFor(session, pick);

/**
 * Turns for a drag across the crank. The crank's knob travels a circle of
 * `radiusPx` on screen, so the fraction of that circle he has dragged is the
 * fraction of a turn — a full circumference is one turn, which is exactly what
 * `WIND_TURNS` asks for.
 */
export function turnsForDrag(distancePx: number, radiusPx: number): number {
  if (!(radiusPx > 0) || !(distancePx > 0)) return 0;
  return distancePx / (2 * Math.PI * radiusPx);
}

/** Turn the crank by a drag, through the same rule the rules module owns. */
export const crankTurn = (session: RepairSession, distancePx: number, radiusPx: number): RepairSession =>
  wind(session, turnsForDrag(distancePx, radiusPx));

/**
 * What the station shows for this session. The view draws this and decides
 * nothing: which marker is right, whether the strip is the thing to reach for,
 * whether the crank will take a turn yet, and where the crank points.
 */
export interface BenchViewState {
  tapeId: number;
  /** The marker that matches this tape, for a scuff. Null for the other two. */
  markerColourId: number | null;
  /** The sticker strip is the thing to reach for. */
  stickerWanted: boolean;
  /** The tape's own loose end is the thing to find, which is on the tape itself. */
  looseEndWanted: boolean;
  /** Whether the crank will take a turn: only once the fetch is done. */
  crankLive: boolean;
  /** The crank's angle in radians, from the wound fraction, so the arm moves. */
  crankAngle: number;
  /** How much of the gesture is done, 0 to 1. */
  progress: number;
  done: boolean;
}

export function benchView(session: RepairSession): BenchViewState {
  const waiting = session.needs;
  return {
    tapeId: session.tapeId,
    markerColourId: session.defect === 'paint' ? session.colourId : null,
    stickerWanted: waiting === 'sticker',
    looseEndWanted: waiting === 'loose-end',
    crankLive: waiting === null,
    crankAngle: Math.min(1, session.wound) * Math.PI * 2,
    progress: Math.min(1, session.wound),
    done: session.wound >= 1,
  };
}
