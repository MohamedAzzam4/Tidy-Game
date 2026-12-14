// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installGameTuning } from '../../src/three/game-tuning';
import { SAVE_KEY, defaultSettings, freshSave, parseSave, writeSaveTo, type SaveStorage } from '../../src/game/save';
import { TAPE_SIZE } from '../../src/three/layout';

/**
 * T4.2c — the mixer, asserted in a document.
 *
 * The panel is DOM, so before jsdom there was no unit test of it at all: the
 * mute rule and the gain arithmetic were only ever checked by hand in the room.
 * R17 says muting must not be implemented by zeroing the sliders, because then
 * turning the sound back on loses the levels he set. That is a claim about what
 * the panel does to its own settings, and it is cheap to hold here.
 *
 * The mute control itself is still to come (the panel has no toggle yet), so
 * what is asserted is the rule the UI will be a wrapper around: the persisted
 * flag, and `gain` reading it.
 */

const CONTEXT = { tapeSizePercent: TAPE_SIZE.percent };

const mount = (hooks: Parameters<typeof installGameTuning>[1] = {}) => {
  const container = document.createElement('div');
  document.body.append(container);
  const panel = installGameTuning(container, hooks);
  return { container, panel };
};

const slider = (container: HTMLElement, channel: string): HTMLInputElement => {
  const input = container.querySelector<HTMLInputElement>(`[data-sound-channel="${channel}"]`);
  if (!input) throw new Error(`no slider for ${channel}`);
  return input;
};

const move = (input: HTMLInputElement, value: number): void => {
  input.value = String(value);
  input.dispatchEvent(new Event('input'));
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('the gain rule (R17)', () => {
  it('mutes to zero without touching the sliders he set', () => {
    const { panel } = mount({
      settings: { ...defaultSettings(), muted: true, volumes: { ...defaultSettings().volumes, master: 0.8, 'tape-pickup': 0.5 } },
    });
    expect(panel.gain('tape-pickup')).toBe(0);
    expect(panel.gain('tape-seat')).toBe(0);
    const settings = panel.settings();
    expect(settings.muted).toBe(true);
    expect(settings.volumes.master).toBe(0.8);
    expect(settings.volumes['tape-pickup']).toBe(0.5);
  });

  it('multiplies master by the channel', () => {
    const { panel } = mount({
      settings: { ...defaultSettings(), volumes: { ...defaultSettings().volumes, master: 0.8, 'tape-clack': 0.5 } },
    });
    expect(panel.gain('tape-clack')).toBeCloseTo(0.4);
    expect(panel.gain('tape-seat')).toBeCloseTo(0.8);
  });

  it('is zero when a channel is at zero and master is not', () => {
    const { panel } = mount({
      settings: { ...defaultSettings(), volumes: { ...defaultSettings().volumes, 'tape-impact': 0 } },
    });
    expect(panel.gain('tape-impact')).toBe(0);
  });

  it('reads the flag from the settings it was built with, not from a default', () => {
    const quiet = mount({ settings: { ...defaultSettings(), muted: true } });
    const loud = mount({ settings: { ...defaultSettings(), muted: false } });
    expect(quiet.panel.gain('tape-seat')).toBe(0);
    expect(loud.panel.gain('tape-seat')).toBe(1);
  });
});

describe('the panel is a view of the settings block', () => {
  it('seeds its sliders from the saved settings', () => {
    const { container, panel } = mount({
      settings: { ...defaultSettings(), sensitivity: 1.8, volumes: { ...defaultSettings().volumes, master: 0.4 } },
    });
    expect(panel.sensitivity()).toBe(1.8);
    expect(slider(container, 'master').valueAsNumber).toBe(40);
    expect(panel.gain('tape-seat')).toBeCloseTo(0.4);
  });

  it('reports the whole block when a slider moves', () => {
    const onChange = vi.fn();
    const { container, panel } = mount({ onChange });
    move(slider(container, 'tape-pickup'), 30);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(panel.settings().volumes['tape-pickup']).toBeCloseTo(0.3);
    expect(panel.gain('tape-pickup')).toBeCloseTo(0.3);
  });

  it('hands "New game" to the shell rather than reloading itself', () => {
    const onNewGame = vi.fn();
    const { container } = mount({ onNewGame });
    const button = [...container.querySelectorAll('button')].find((el) => el.textContent === 'New game');
    expect(button).toBeTruthy();
    button?.click();
    expect(onNewGame).toHaveBeenCalledTimes(1);
  });
});

describe('the muted flag survives the save (R17)', () => {
  const fakeStorage = (): SaveStorage => {
    const dump = new Map<string, string>();
    return {
      getItem: (key) => dump.get(key) ?? null,
      setItem: (key, value) => {
        dump.set(key, value);
      },
      removeItem: (key) => {
        dump.delete(key);
      },
    };
  };

  it('writes muted true, reads it back, and the gain follows it', () => {
    const { panel } = mount({ settings: { ...defaultSettings(), muted: true, volumes: { ...defaultSettings().volumes, master: 0.6 } } });
    const save = { ...freshSave(11, true, TAPE_SIZE.percent), settings: panel.settings() };
    const storage = fakeStorage();
    expect(writeSaveTo(storage, save)).toBe(true);
    const parsed = parseSave(storage.getItem(SAVE_KEY), CONTEXT);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save.settings.muted).toBe(true);
    expect(parsed.save.settings.volumes.master).toBeCloseTo(0.6);
    const reopened = mount({ settings: parsed.save.settings });
    expect(reopened.panel.gain('tape-seat')).toBe(0);
    expect(reopened.panel.settings().volumes.master).toBeCloseTo(0.6);
  });
});

describe('the size form hands the work to the shell (P01a)', () => {
  const sizeInput = (container: HTMLElement) =>
    container.querySelector<HTMLInputElement>('input[aria-label="Tape size"]') as HTMLInputElement;
  const submitButton = (container: HTMLElement) =>
    container.querySelector<HTMLButtonElement>('button[type="submit"]') as HTMLButtonElement;
  const status = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('[data-size-status]') as HTMLElement;
  const submit = (container: HTMLElement): void => {
    container.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  };

  it('asks the shell for the destination size and locks the control while it writes', async () => {
    let settle: (ok: boolean) => void = () => {};
    const prepareSizeChange = vi.fn(() => new Promise<boolean>((resolve) => { settle = resolve; }));
    const { container } = mount({ prepareSizeChange });
    move(sizeInput(container), 125);
    expect(submitButton(container).disabled).toBe(false);

    submit(container);
    expect(prepareSizeChange).toHaveBeenCalledTimes(1);
    expect(prepareSizeChange).toHaveBeenCalledWith(125);
    expect(submitButton(container).disabled).toBe(true);
    expect(sizeInput(container).disabled).toBe(true);

    // A second submit while the first is still writing is not a second restart.
    submit(container);
    expect(prepareSizeChange).toHaveBeenCalledTimes(1);

    settle(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(sizeInput(container).disabled).toBe(false);
    expect(status(container).textContent).toContain('not restarted');
  });

  it('treats a rejected write as a failed one, and says the run is unchanged', async () => {
    const prepareSizeChange = vi.fn(() => Promise.reject(new Error('quota')));
    const { container } = mount({ prepareSizeChange });
    move(sizeInput(container), 100);
    submit(container);
    await Promise.resolve();
    await Promise.resolve();
    expect(status(container).textContent).toContain('Your run is unchanged');
    expect(submitButton(container).disabled).toBe(false);
  });

  it('does nothing when the size is the one the page already runs at', () => {
    const prepareSizeChange = vi.fn(() => Promise.resolve(true));
    const { container } = mount({ prepareSizeChange });
    submit(container);
    expect(prepareSizeChange).not.toHaveBeenCalled();
  });
});
