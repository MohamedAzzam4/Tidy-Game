/**
 * T2.4 — the input state machine, as a normative table plus a pure reducer.
 *
 * The table is `plan.md` §7, row for row. Every row carries the task that makes
 * it live, so a row that is not implemented yet is declared and dated rather
 * than silently missing: the test asserts that every `live` row has a case, and
 * that the deferred ones name the task that will turn them on.
 *
 * The reducer is pure. The DOM shell in `installInput` only translates events
 * into reducer inputs and runs the effects; that keeps the matrix provable
 * without a browser, and keeps the browser test to the wiring.
 */

export type Mode = 'walk-free' | 'walk-locked' | 'drag' | 'bench';

export interface InputState {
  mode: Mode;
  /** Pointer lock is requested, not assumed: a refusal leaves free cursor. */
  pointerLocked: boolean;
  /** True when the browser refused the lock, so the HUD can say so. */
  lockRefused: boolean;
  /** Open panels; Esc closes them before it does anything else. */
  panelsOpen: number;
  /** The tape being dragged, when mode is `drag`. */
  held: number | null;
}

export interface InputEvent {
  type:
    | 'click'
    | 'rightDrag'
    | 'tab'
    | 'escape'
    | 'release'
    | 'mouseMove'
    | 'walk'
    | 'lockResult'
    | 'powerExpired'
    | 'doubleClick'
    | 'outsideClick'
    | 'key'
    | 'benchEnter'
    | 'benchExit';
  /** Click landed on a tape. */
  onTape?: boolean;
  /** A drag is in progress and the pointer was released over this target. */
  target?: 'row' | 'desk' | 'none';
  granted?: boolean;
  key?: string;
}

export type Effect =
  | 'pick'
  | 'beginDrag'
  | 'endDrag'
  | 'cancelDrag'
  | 'requestLock'
  | 'releaseLock'
  | 'look'
  | 'walk'
  | 'pan'
  | 'closePanels'
  | 'hintFreeCursor'
  | 'exitBench';

export interface Transition {
  state: InputState;
  effects: Effect[];
}

export interface MatrixRow {
  id: string;
  mode: string;
  action: string;
  result: string;
  /** `live` when this task implements it; `later` names the task that will. */
  status: 'live' | 'later';
  task?: string;
}

/** `plan.md` §7, verbatim in order. Do not re-word a row to fit the code. */
export const INPUT_MATRIX: readonly MatrixRow[] = [
  { id: 'walk-free.click', mode: 'walk + free cursor', action: 'click tape', result: 'pick topmost, start drag', status: 'live' },
  { id: 'walk-free.rightDrag', mode: 'walk + free cursor', action: 'right-drag', result: 'pan view (or marquee once skill unlocked)', status: 'live' },
  { id: 'walk-free.tab', mode: 'walk + free cursor', action: 'TAB', result: 'request pointer lock', status: 'live' },
  { id: 'walk-locked.mouseMove', mode: 'walk + locked', action: 'mouse move', result: 'look; pitch clamp +-1.2 rad', status: 'live' },
  { id: 'walk-locked.wasd', mode: 'walk + locked', action: 'WASD', result: 'walk (collision keeps player in room)', status: 'live' },
  { id: 'walk-locked.escape', mode: 'walk + locked', action: 'Esc', result: 'browser releases lock => free cursor; also cancels drag', status: 'live' },
  { id: 'drag.releaseRow', mode: 'drag (any)', action: 'release over row channel', result: 'seat nearest free slot', status: 'live' },
  { id: 'drag.releaseElsewhere', mode: 'drag (any)', action: 'click on empty air', result: 'nothing: the tape stays in the hand and the drag stays live (player rule, 2026-12-05)', status: 'live' },
  { id: 'drag.escape', mode: 'drag (any)', action: 'Esc', result: 'cancel: return to prior pose', status: 'live' },
  { id: 'drag.powerExpires', mode: 'drag (any)', action: 'power expires', result: 'no effect on drag', status: 'live' },
  // T3.4's, not T3.2's (corrected 2026-12-06): "enter repair" needs the mat's tape
  // state (T3.3) and the repair machines (T3.4/T3.5), and the camera glide that
  // used to sit beside it is dead by the user's 06:05 decision. Flipping it in
  // T3.2 would mean a live row whose case asserts nothing.
  { id: 'bench.r', mode: 'bench', action: 'R on damaged tape', result: 'enter repair', status: 'later', task: 'T3.4' },
  { id: 'bench.escape', mode: 'bench', action: 'Esc / finish', result: 'exit to walk at bench station', status: 'live' },
  { id: 'tray.doubleClick', mode: 'tray', action: 'double-click tape', result: 'load first free slot; if full: hint + invalid sound', status: 'later', task: 'T2.5' },
  { id: 'tray.headerDrop', mode: 'tray', action: 'drag header onto row', result: 'batch file what fits', status: 'later', task: 'T2.5' },
  { id: 'panel.escape', mode: 'skills panel', action: 'Esc / outside click', result: 'close; powers unaffected', status: 'later', task: 'T4.x' },
] as const;

/**
 * The pitch clamp the locked look applies, in radians: `plan.md` §8.1's ±1.2 rad,
 * which is what the walker reuses rather than carrying a second clamp (T3.1b).
 * It was ±75° before the controller existed.
 */
export const PITCH_CLAMP = 1.2;

export const initialInput = (): InputState => ({
  mode: 'walk-free',
  pointerLocked: false,
  lockRefused: false,
  panelsOpen: 0,
  held: null,
});

/**
 * One event, one transition. Esc is ordered deliberately: panels first, then a
 * live drag, then the pointer lock - closing a panel must not also drop a tape.
 */
export function reduce(state: InputState, event: InputEvent): Transition {
  const next: InputState = { ...state };
  const effects: Effect[] = [];

  if (event.type === 'lockResult') {
    next.pointerLocked = event.granted === true;
    next.lockRefused = event.granted !== true;
    next.mode = next.pointerLocked && next.mode !== 'drag' ? 'walk-locked' : next.mode === 'drag' ? 'drag' : 'walk-free';
    if (!next.pointerLocked) effects.push('hintFreeCursor');
    return { state: next, effects };
  }

  if (event.type === 'tab') {
    // TAB is a request, never an assumption: the answer arrives as lockResult.
    effects.push('requestLock');
    return { state: next, effects };
  }

  if (event.type === 'benchEnter') {
    // The bench answers to the body: the shell says when the player is standing
    // in its reach, and this machine records it. A drag keeps the machine,
    // because a tape in the hand outranks where he is standing.
    if (next.mode === 'walk-free' || next.mode === 'walk-locked') next.mode = 'bench';
    return { state: next, effects };
  }

  if (event.type === 'benchExit') {
    if (next.mode === 'bench') next.mode = next.pointerLocked ? 'walk-locked' : 'walk-free';
    return { state: next, effects };
  }

  if (event.type === 'escape') {
    if (next.panelsOpen > 0) {
      next.panelsOpen -= 1;
      effects.push('closePanels');
      return { state: next, effects };
    }
    if (next.mode === 'drag') {
      next.mode = next.pointerLocked ? 'walk-locked' : 'walk-free';
      next.held = null;
      effects.push('cancelDrag');
      return { state: next, effects };
    }
    if (next.mode === 'bench') {
      // Puts the bench down and stays on his feet where he is. The shell latches
      // this, so standing in reach does not put him back at the bench on the
      // next frame; walking out of reach and back in re-arms it.
      next.mode = next.pointerLocked ? 'walk-locked' : 'walk-free';
      effects.push('exitBench');
      return { state: next, effects };
    }
    if (next.pointerLocked) {
      // The browser owns the release; the game mirrors it.
      next.pointerLocked = false;
      next.mode = 'walk-free';
      effects.push('releaseLock');
      return { state: next, effects };
    }
    return { state: next, effects };
  }

  if (event.type === 'click') {
    if (next.mode === 'walk-free' || next.mode === 'walk-locked') {
      if (event.onTape === true) {
        next.mode = 'drag';
        effects.push('pick', 'beginDrag');
      }
      return { state: next, effects };
    }
    return { state: next, effects };
  }

  if (event.type === 'release') {
    if (next.mode !== 'drag') return { state: next, effects };
    next.mode = next.pointerLocked ? 'walk-locked' : 'walk-free';
    next.held = null;
    effects.push('endDrag');
    return { state: next, effects };
  }

  if (event.type === 'rightDrag') {
    if (next.mode === 'walk-free') effects.push('pan');
    return { state: next, effects };
  }

  if (event.type === 'mouseMove') {
    // Look only when locked: a free cursor that turns the camera cannot be used
    // to aim at a tape.
    if (next.mode === 'walk-locked' || next.mode === 'drag') effects.push('look');
    return { state: next, effects };
  }

  if (event.type === 'walk') {
    if (next.mode === 'walk-locked') effects.push('walk');
    return { state: next, effects };
  }

  if (event.type === 'powerExpired') {
    // Plan §7: no effect on drag. Asserted as an empty effect list, not as
    // "nothing visibly broke".
    return { state: next, effects };
  }

  if (event.type === 'doubleClick' || event.type === 'outsideClick' || event.type === 'key') {
    // Declared rows whose features arrive later: the event is accepted and does
    // nothing yet, so a handler that silently swallows it is visible in a test.
    return { state: next, effects };
  }

  return { state: next, effects };
}

/** Clamp a look pitch to the matrix's +-1.2 rad. */
export function clampPitch(pitch: number): number {
  return Math.max(-1.565, Math.min(PITCH_CLAMP, pitch));
}

export interface InputOptions {
  dom: HTMLElement;
  /** Ask the browser for pointer lock. The answer comes back as a lockResult. */
  requestLock?: () => void;
  onEvent?: (event: InputEvent, transition: Transition) => void;
}

export interface Input {
  state(): InputState;
  /** Feed an event without a DOM event, for tests and for a scripted demo. */
  send(event: InputEvent): Transition;
  setPanels(count: number): void;
  dispose(): void;
}

export function installInput(options: InputOptions): Input {
  let state = initialInput();
  const emit = (event: InputEvent): Transition => {
    const transition = reduce(state, event);
    state = transition.state;
    if (transition.effects.includes('requestLock')) options.requestLock?.();
    options.onEvent?.(event, transition);
    return transition;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.target instanceof Element && event.target.closest('[data-game-tuning]') && event.key !== 'Escape') return;
    if (event.key === 'Tab') {
      // TAB must never move focus out of the canvas mid-drag.
      event.preventDefault();
      emit({ type: 'tab' });
      return;
    }
    if (event.key === 'Escape') {
      emit({ type: 'escape' });
      return;
    }
    if (event.key === 'r' || event.key === 'R') emit({ type: 'key', key: 'r' });
    if (event.key === 'w' || event.key === 'a' || event.key === 's' || event.key === 'd') {
      emit({ type: 'walk' });
    }
  };

  const onMouseMove = (): void => {
    emit({ type: 'mouseMove' });
  };


  const onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
    emit({ type: 'rightDrag' });
  };

  const onPointerLockChange = (): void => {
    emit({ type: 'lockResult', granted: document.pointerLockElement === options.dom });
  };

  // No pointerup listener: a release is the interaction's decision, not the
  // DOM's. Listening here made every pointerup end drag mode, including the
  // click on empty air that is supposed to leave the tape in the hand - and
  // with drag mode gone, Escape had nothing to cancel (found by the verifier,
  // 2026-12-05). The interaction announces a real end through `onDragEnd`.
  window.addEventListener('keydown', onKeyDown);
  options.dom.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('mousemove', onMouseMove);
  document.addEventListener('pointerlockchange', onPointerLockChange);

  return {
    state: () => ({ ...state }),
    send: emit,
    setPanels: (count) => {
      state = { ...state, panelsOpen: Math.max(0, count) };
    },
    dispose: () => {
      window.removeEventListener('keydown', onKeyDown);
      options.dom.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
    },
  };
}
