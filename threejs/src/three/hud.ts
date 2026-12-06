import { TRAY_SLOTS, type TrayState } from './tray';

/**
 * T2.5 — the HUD, as DOM. Only the tray and its hint live here so far: five
 * slots, a header you can drop on a row, and one line of hint text.
 *
 * Styling is deliberately plain and is waiting on G2 like every other look
 * decision. The structure and the text are the part this task owns: a test
 * reads the slots and the hint, not a colour.
 */

/** The four milestone kinds the model records, `model.ts` `recordMilestones`. */
export type MilestoneKind = 'row' | 'combo' | 'cabinet' | 'job';

export interface Hud {
  /** Paint the tray's five slots from the rules' state. */
  tray(state: TrayState, label?: (tapeId: number) => string): void;
  /** Show a hint line; null clears it. */
  hint(text: string | null): void;
  hintText(): string | null;
  /**
   * A line that stays up until it is replaced: the save's notice (R15). null
   * clears it. It is not the hint, which times out, because a rejected save is
   * something he has to be told once and be able to read.
   */
  notice(text: string | null): void;
  noticeText(): string | null;
  /**
   * Show a milestone banner. Each kind carries its own class, so a test can
   * tell a row from a combo from a cabinet from the job without reading colour.
   *
   * `entry` is the achievement this milestone came with, when there is one:
   * its name becomes the first line and its act the second (R10). Without one,
   * the kind text keeps the first line and the kind's own act the second (R11),
   * so the name line is never empty.
   */
  milestone(kind: MilestoneKind, entry?: BannerEntry): void;
  /**
   * Show a banner for an achievement that arrived with no milestone: Second
   * Thoughts comes from an unfile and Three to Fix from the tray, and neither
   * completes a row. The class is `banner-achievement`; the two lines are the
   * entry's.
   */
  achievement(entry: BannerEntry): void;
  /** The banner's first line right now, or null when none is up. */
  milestoneText(): string | null;
  /** The banner's second line right now, or null when none is up. */
  bannerLine(): string | null;
  /** The banner's class right now, or null. Distinct per kind. */
  milestoneClass(): string | null;
  /** The element a header drag starts from. */
  header(): HTMLElement;
  root(): HTMLElement;
  dispose(): void;
}

/** What a banner shows: the name on line one, the act on line two. */
export interface BannerEntry {
  name: string;
  line: string;
}

export interface HudOptions {
  /** How long a hint stays up, in ms. */
  hintMs?: number;
  /** How long a milestone banner stays up, in ms. */
  bannerMs?: number;
}

export function installHud(container: HTMLElement, options: HudOptions = {}): Hud {
  const hintMs = options.hintMs ?? 1600;
  const bannerMs = options.bannerMs ?? 2200;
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

  const bannerEl = document.createElement('div');
  bannerEl.className = 'banner';
  bannerEl.style.cssText = 'margin-top:8px;text-align:center;min-height:18px;font-weight:600;opacity:0;transition:opacity 140ms linear;';
  const bannerNameEl = document.createElement('div');
  bannerNameEl.className = 'banner-name';
  const bannerLineEl = document.createElement('div');
  bannerLineEl.className = 'banner-line';
  bannerLineEl.style.cssText = 'font-weight:400;opacity:0.85;';
  bannerEl.append(bannerNameEl, bannerLineEl);
  root.append(bannerEl);

  const hintEl = document.createElement('div');
  hintEl.className = 'hint';
  hintEl.style.cssText = 'margin-top:6px;text-align:center;min-height:16px;';

  trayEl.append(headerEl, ...slotEls);
  const noticeEl = document.createElement('div');
  noticeEl.className = 'notice';
  noticeEl.style.cssText = 'margin-top:6px;text-align:center;font-weight:600;color:#8a3b2e;';
  root.append(trayEl, hintEl, noticeEl);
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

  const MILESTONE_TEXT: Record<MilestoneKind, string> = {
    row: 'row complete',
    combo: 'combo complete',
    cabinet: 'cabinet complete',
    job: 'job complete',
  };

  /**
   * R11's second line for a milestone with no catalogue entry: the act, in the
   * room's own words. The catalogue's entries carry their own line, so this is
   * only ever the fallback.
   */
  const KIND_ACT: Record<MilestoneKind, string> = {
    row: 'a row is tidy',
    combo: 'a colour group is tidy',
    cabinet: 'a cabinet block is tidy',
    job: 'the whole board is tidy',
  };

  let bannerTimer: number | null = null;
  let bannerName: string | null = null;
  let bannerSecond: string | null = null;
  let bannerClass: string | null = null;

  const showBanner = (className: string, name: string, line: string): void => {
    if (bannerTimer !== null) clearTimeout(bannerTimer);
    bannerName = name;
    bannerSecond = line;
    bannerClass = className;
    bannerEl.className = className;
    bannerNameEl.textContent = name;
    bannerLineEl.textContent = line;
    bannerEl.style.opacity = '1';
    bannerTimer = window.setTimeout(() => {
      bannerEl.style.opacity = '0';
      bannerName = null;
      bannerSecond = null;
      bannerClass = null;
      bannerTimer = null;
    }, bannerMs);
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
    notice: (value) => {
      noticeEl.textContent = value ?? '';
    },
    noticeText: () => (noticeEl.textContent === '' ? null : noticeEl.textContent),
    milestone: (kind, entry) => {
      showBanner(
        `banner banner-${kind}`,
        entry?.name ?? MILESTONE_TEXT[kind],
        entry?.line ?? KIND_ACT[kind],
      );
    },
    achievement: (entry) => {
      showBanner('banner banner-achievement', entry.name, entry.line);
    },
    milestoneText: () => bannerName,
    bannerLine: () => bannerSecond,
    milestoneClass: () => bannerClass,
    header: () => headerEl,
    root: () => root,
    dispose: () => {
      clearHint();
      if (bannerTimer !== null) clearTimeout(bannerTimer);
      root.remove();
    },
  };
}
