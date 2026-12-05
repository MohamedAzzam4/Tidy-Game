import { TRAY_SLOTS, type TrayState } from './tray';

/**
 * T2.5 — the HUD, as DOM. Only the tray and its hint live here so far: five
 * slots, a header you can drop on a row, and one line of hint text.
 *
 * Styling is deliberately plain and is waiting on G2 like every other look
 * decision. The structure and the text are the part this task owns: a test
 * reads the slots and the hint, not a colour.
 */

export interface Hud {
  /** Paint the tray's five slots from the rules' state. */
  tray(state: TrayState, label?: (tapeId: number) => string): void;
  /** Show a hint line; null clears it. */
  hint(text: string | null): void;
  hintText(): string | null;
  /** The element a header drag starts from. */
  header(): HTMLElement;
  root(): HTMLElement;
  dispose(): void;
}

export interface HudOptions {
  /** How long a hint stays up, in ms. */
  hintMs?: number;
}

export function installHud(container: HTMLElement, options: HudOptions = {}): Hud {
  const hintMs = options.hintMs ?? 1600;
  const root = document.createElement('div');
  root.id = 'hud';
  root.style.cssText = 'position:absolute;left:50%;bottom:16px;transform:translateX(-50%);font:12px/1.4 system-ui;color:#2C1B15;pointer-events:none;';

  const trayEl = document.createElement('div');
  trayEl.className = 'tray';
  trayEl.style.cssText = 'display:flex;gap:4px;align-items:center;background:#f6ecd8;border:1px solid #2C1B15;border-radius:4px;padding:4px;pointer-events:auto;';

  const headerEl = document.createElement('div');
  headerEl.className = 'tray-header';
  headerEl.textContent = 'tray';
  headerEl.style.cssText = 'padding:2px 6px;border-right:1px solid #2C1B15;cursor:grab;user-select:none;';

  const slotEls: HTMLElement[] = [];
  for (let index = 0; index < TRAY_SLOTS; index += 1) {
    const slot = document.createElement('div');
    slot.className = 'tray-slot';
    slot.dataset.slot = String(index);
    slot.style.cssText = 'width:34px;height:24px;border:1px solid #2C1B15;border-radius:2px;display:flex;align-items:center;justify-content:center;';
    slotEls.push(slot);
  }

  const hintEl = document.createElement('div');
  hintEl.className = 'hint';
  hintEl.style.cssText = 'margin-top:6px;text-align:center;min-height:16px;';

  trayEl.append(headerEl, ...slotEls);
  root.append(trayEl, hintEl);
  container.appendChild(root);

  let hintTimer: number | null = null;
  let text: string | null = null;

  const clearHint = (): void => {
    text = null;
    hintEl.textContent = '';
    if (hintTimer !== null) {
      clearTimeout(hintTimer);
      hintTimer = null;
    }
  };

  return {
    tray: (state, label) => {
      state.slots.forEach((tapeId, index) => {
        const slot = slotEls[index];
        slot.textContent = tapeId === null ? '' : label ? label(tapeId) : String(tapeId);
        slot.style.background = tapeId === null ? 'transparent' : '#e8d6b4';
      });
    },
    hint: (value) => {
      clearHint();
      if (value === null) return;
      text = value;
      hintEl.textContent = value;
      hintTimer = window.setTimeout(() => {
        hintEl.textContent = '';
        text = null;
        hintTimer = null;
      }, hintMs);
    },
    hintText: () => text,
    header: () => headerEl,
    root: () => root,
    dispose: () => {
      clearHint();
      root.remove();
    },
  };
}
