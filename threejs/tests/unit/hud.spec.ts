// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installHud } from '../../src/three/hud';
import { TRAY_SLOTS } from '../../src/three/tray';

/**
 * T4.2b — the HUD, asserted in a document.
 *
 * This suite exists because the HUD is the one part of the page whose job is
 * what it *shows*, and a test that never builds a document can only read the
 * strings it was handed. jsdom is the cheap way to hold the two rules the plan
 * needs here: R15's notice is a line that stays up, and R6 says the collection
 * must not become a panel on the HUD.
 *
 * What jsdom cannot do is look at it. Nothing here says the banner is legible
 * over the room, and that stays a visual pass on the user's machine.
 */

const mount = (options: { hintMs?: number; bannerMs?: number } = {}) => {
  const container = document.createElement('div');
  document.body.append(container);
  const hud = installHud(container, options);
  return { container, hud };
};

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('the tray, as five slots (T2.5)', () => {
  it('paints a tape id per slot and leaves an empty slot blank', () => {
    const { hud } = mount();
    hud.tray({ slots: [3, null, 7, null, null] });
    const slots = [...hud.root().querySelectorAll('.tray-slot')];
    expect(slots).toHaveLength(TRAY_SLOTS);
    expect(slots.map((slot) => slot.textContent)).toEqual(['3', '', '7', '', '']);
  });

  it('takes a label instead of the id when it is given one', () => {
    const { hud } = mount();
    hud.tray({ slots: [3, null, null, null, null] }, (id) => `tape ${id}`);
    expect(hud.root().querySelector('.tray-slot')?.textContent).toBe('tape 3');
  });
});

describe('the hint times out and the notice does not (R15)', () => {
  it('clears the hint after its window', () => {
    vi.useFakeTimers();
    const { hud } = mount({ hintMs: 100 });
    hud.hint('E collects');
    expect(hud.hintText()).toBe('E collects');
    vi.advanceTimersByTime(101);
    expect(hud.hintText()).toBeNull();
    expect(hud.root().querySelector('.hint')?.textContent).toBe('');
  });

  it('keeps the notice up past the hint window, until it is replaced', () => {
    vi.useFakeTimers();
    const { hud } = mount({ hintMs: 100 });
    hud.hint('E collects');
    hud.notice('Your saved run could not be read.');
    vi.advanceTimersByTime(5000);
    expect(hud.hintText()).toBeNull();
    expect(hud.noticeText()).toBe('Your saved run could not be read.');
    hud.notice(null);
    expect(hud.noticeText()).toBeNull();
  });

  it('reads a notice back as null when it is empty', () => {
    const { hud } = mount();
    expect(hud.noticeText()).toBeNull();
    hud.notice('');
    expect(hud.noticeText()).toBeNull();
  });
});

describe('the milestone banner (R10, the class half)', () => {
  it('gives each of the four kinds its own class and a line of text', () => {
    const { hud } = mount({ bannerMs: 100 });
    const seen = new Set<string>();
    for (const kind of ['row', 'combo', 'cabinet', 'job'] as const) {
      hud.milestone(kind);
      const bannerClass = hud.milestoneClass();
      expect(bannerClass).toBe(`banner banner-${kind}`);
      expect(hud.milestoneText()).toBeTruthy();
      seen.add(bannerClass ?? '');
    }
    expect(seen.size).toBe(4);
  });

  it('clears the banner when its window ends', () => {
    vi.useFakeTimers();
    const { hud } = mount({ bannerMs: 100 });
    hud.milestone('row');
    vi.advanceTimersByTime(101);
    expect(hud.milestoneText()).toBeNull();
    expect(hud.milestoneClass()).toBeNull();
    expect(hud.root().querySelector('.banner-name')?.textContent).toBe('row complete');
  });
});

describe('the banner names the achievement (R10) and still says the kind (R11)', () => {
  it('puts the name on the first line and the act on the second, keeping the kind class', () => {
    const { hud } = mount();
    hud.milestone('row', { name: 'By Hand', line: 'finished a row with all eight tapes carried in his hand' });
    expect(hud.milestoneText()).toBe('By Hand');
    expect(hud.bannerLine()).toBe('finished a row with all eight tapes carried in his hand');
    expect(hud.milestoneClass()).toBe('banner banner-row');
    expect(hud.root().querySelector('.banner-name')?.textContent).toBe('By Hand');
    expect(hud.root().querySelector('.banner-line')?.textContent).toContain('all eight tapes');
  });

  it('keeps the kind text on line one and the act on line two when no entry fired', () => {
    const { hud } = mount();
    hud.milestone('cabinet');
    expect(hud.milestoneText()).toBe('cabinet complete');
    expect(hud.bannerLine()).toBe('a cabinet block is tidy');
    expect(hud.milestoneClass()).toBe('banner banner-cabinet');
  });

  it('shows an achievement that arrived with no milestone, under its own class', () => {
    const { hud } = mount();
    hud.achievement({
      name: 'Three to Fix',
      line: 'had three damaged tapes in the tray at once, on their way to the bench',
    });
    expect(hud.milestoneText()).toBe('Three to Fix');
    expect(hud.bannerLine()).toContain('three damaged tapes');
    expect(hud.milestoneClass()).toBe('banner banner-achievement');
  });

  it('never leaves the first line empty for any kind', () => {
    const { hud } = mount();
    for (const kind of ['row', 'combo', 'cabinet', 'job'] as const) {
      hud.milestone(kind);
      expect(hud.milestoneText()).toBeTruthy();
      expect(hud.bannerLine()).toBeTruthy();
    }
  });

  it('clears both lines when the banner goes', () => {
    vi.useFakeTimers();
    const { hud } = mount({ bannerMs: 100 });
    hud.milestone('job', { name: 'Full House', line: 'finished the whole board' });
    vi.advanceTimersByTime(101);
    expect(hud.milestoneText()).toBeNull();
    expect(hud.bannerLine()).toBeNull();
  });
});

describe('the collection does not become a HUD panel (R6)', () => {
  it('puts one root in the container and everything it draws inside it', () => {
    const { container, hud } = mount();
    expect(container.children).toHaveLength(1);
    expect(container.children[0]).toBe(hud.root());
    hud.tray({ slots: [1, 2, 3, null, null] });
    hud.hint('E collects');
    hud.notice('notice');
    hud.milestone('cabinet');
    expect(container.children).toHaveLength(1);
    for (const child of [...container.children]) expect(child).toBe(hud.root());
  });

  it('adds no element outside the root when the banner is shown', () => {
    const { hud } = mount();
    const before = document.body.querySelectorAll('*').length;
    hud.milestone('job');
    expect(document.body.querySelectorAll('*').length).toBe(before);
  });

  it('takes the root away on dispose', () => {
    const { container, hud } = mount();
    hud.dispose();
    expect(container.children).toHaveLength(0);
  });
});
