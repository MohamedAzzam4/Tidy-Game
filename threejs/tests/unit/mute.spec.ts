// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installGameTuning } from '../../src/three/game-tuning';
import { defaultSettings, type SavedSettings } from '../../src/game/save';
import { SOUND_CHANNELS } from '../../src/game/save';
import type { SoundName } from '../../src/audio/sfx';

/**
 * T7.1 — mute, per R17.
 *
 * The rule is one sentence: **effective gain is `muted ? 0 : level`**, and mute
 * never writes a slider, so the five levels he set survive it and unmuting
 * returns to exactly what he had. That is a claim about the panel's own state,
 * which is why it is asserted in a document rather than by ear.
 *
 * M is the key (free since D3). The panel's checkbox and the key are the same
 * control: both go through `setMuted`, so they cannot disagree.
 */

const mounted: HTMLElement[] = [];
afterEach(() => {
  for (const node of mounted) node.remove();
  mounted.length = 0;
});

const mount = (patch: Partial<SavedSettings> = {}) => {
  const container = document.createElement('div');
  document.body.append(container);
  mounted.push(container);
  const onChange = vi.fn();
  const panel = installGameTuning(container, {
    settings: { ...defaultSettings(), ...patch, volumes: { ...defaultSettings().volumes, ...(patch.volumes ?? {}) } },
    onChange,
  });
  return { container, panel, onChange };
};

const checkbox = (container: HTMLElement): HTMLInputElement => {
  const input = container.querySelector<HTMLInputElement>('.game-tuning .mute input');
  if (!input) throw new Error('no mute control');
  return input;
};

const sliderValues = (container: HTMLElement): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const channel of SOUND_CHANNELS) {
    const input = container.querySelector<HTMLInputElement>(`[data-sound-channel="${channel}"]`);
    if (input) out[channel] = input.value;
  }
  return out;
};

const CHANNELS: SoundName[] = ['tape-pickup', 'tape-impact', 'tape-clack', 'tape-seat'];

describe('mute is its own flag, not a slider at zero (R17)', () => {
  it('starts from the saved flag', () => {
    const { container } = mount({ muted: true });
    expect(checkbox(container).checked).toBe(true);
  });

  it('silences every channel while the sliders keep their values', () => {
    const { container, panel } = mount({
      volumes: { master: 0.6, 'tape-pickup': 0.4, 'tape-impact': 0.8, 'tape-clack': 0.2, 'tape-seat': 0.9 },
    });
    const before = sliderValues(container);
    const gainsBefore = CHANNELS.map((channel) => panel.gain(channel));

    checkbox(container).checked = true;
    checkbox(container).dispatchEvent(new Event('change'));

    expect(panel.muted()).toBe(true);
    for (const channel of CHANNELS) expect(panel.gain(channel)).toBe(0);
    // The point: not one slider moved.
    expect(sliderValues(container)).toEqual(before);
    expect(panel.settings().volumes).toEqual({ master: 0.6, 'tape-pickup': 0.4, 'tape-impact': 0.8, 'tape-clack': 0.2, 'tape-seat': 0.9 });

    // And unmuting returns the exact gain it had, not an approximation of it.
    checkbox(container).checked = false;
    checkbox(container).dispatchEvent(new Event('change'));
    expect(CHANNELS.map((channel) => panel.gain(channel))).toEqual(gainsBefore);
    // master 0.6 x pickup 0.4, exactly what it was before the mute.
    expect(panel.gain('tape-pickup')).toBeCloseTo(0.24, 10);
  });

  it('takes the key and the checkbox through one door, so they cannot disagree', () => {
    const { container, panel } = mount();
    panel.setMuted(true);
    expect(checkbox(container).checked).toBe(true);
    expect(panel.muted()).toBe(true);
    panel.setMuted(false);
    expect(checkbox(container).checked).toBe(false);
    expect(panel.muted()).toBe(false);
  });

  it('tells the shell, so the flag reaches the save', () => {
    const { panel, onChange } = mount();
    panel.setMuted(true);
    expect(onChange).toHaveBeenCalled();
    const last = onChange.mock.calls.at(-1)?.[0] as SavedSettings;
    expect(last.muted).toBe(true);
    // The levels are untouched in what the shell is handed, too.
    expect(last.volumes).toEqual(defaultSettings().volumes);
  });

  it('multiplies master by the channel, so a quiet channel stays quieter', () => {
    const { panel } = mount({ volumes: { master: 0.5, 'tape-pickup': 0.5, 'tape-impact': 1, 'tape-clack': 1, 'tape-seat': 1 } });
    expect(panel.gain('tape-pickup')).toBeCloseTo(0.25, 10);
    expect(panel.gain('tape-seat')).toBeCloseTo(0.5, 10);
  });
});
