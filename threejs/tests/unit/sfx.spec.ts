import { describe, expect, it } from 'vitest';
import { SFX, renderSound } from '../../src/audio/sfx';

/**
 * T-AUDIO-SMOKE (T2.3): the envelope, not the name.
 *
 * Every sound is a buffer this build generates, so it can be rendered offline
 * and measured: duration, peak, onset and release. A test that only asserts a
 * sound object exists would pass for a silent buffer, which is exactly the
 * failure mode this suite is here to catch.
 */

describe('the magnetic tuck is a 0.22 s descending shff', () => {
  it('renders the stated duration, with its energy inside it', () => {
    const tuck = renderSound('tuck');
    expect(SFX.tuck.durationMs).toBe(220);
    expect(tuck.durationMs).toBeCloseTo(220, 0);
    expect(tuck.peak).toBeGreaterThan(0.05);
    expect(tuck.peak).toBeLessThanOrEqual(0.4);
    expect(tuck.onsetMs).toBeLessThan(5);
    expect(tuck.releaseMs).toBeGreaterThan(150);
    expect(tuck.releaseMs).toBeLessThanOrEqual(220);
  });

  it('is not silence, and not a click: the tail is quieter than the head', () => {
    const tuck = renderSound('tuck');
    const head = tuck.samples.slice(0, Math.floor(tuck.samples.length * 0.1));
    const tail = tuck.samples.slice(Math.floor(tuck.samples.length * 0.8));
    const rms = (block: Float32Array): number =>
      Math.sqrt(block.reduce((sum, value) => sum + value * value, 0) / Math.max(1, block.length));
    expect(rms(head)).toBeGreaterThan(0);
    expect(rms(tail)).toBeLessThan(rms(head));
  });

  it('sweeps downward: the zero-crossing rate falls from head to tail', () => {
    const tuck = renderSound('tuck');
    const crossings = (block: Float32Array): number => {
      let count = 0;
      for (let i = 1; i < block.length; i += 1) if (block[i - 1] <= 0 !== (block[i] <= 0)) count += 1;
      return count;
    };
    const size = Math.floor(tuck.samples.length / 4);
    const head = crossings(tuck.samples.slice(0, size));
    const tail = crossings(tuck.samples.slice(size * 2, size * 3));
    expect(head).toBeGreaterThan(tail);
  });

  it('is deterministic: two renders are identical, so a measurement means something', () => {
    const a = renderSound('tuck');
    const b = renderSound('tuck');
    expect(a.samples).toEqual(b.samples);
  });
});

describe('the invalid hint is a 0.09 s low thud, distinct from the tuck', () => {
  it('renders its stated duration and a low, short envelope', () => {
    const invalid = renderSound('invalid');
    expect(SFX.invalid.durationMs).toBe(90);
    expect(invalid.durationMs).toBeCloseTo(90, 0);
    expect(invalid.peak).toBeGreaterThan(0.02);
    expect(invalid.peak).toBeLessThanOrEqual(0.12);
    expect(invalid.releaseMs).toBeLessThanOrEqual(90);
  });

  it('sits an octave and more below the tuck, measured rather than assumed', () => {
    const crossings = (samples: Float32Array): number => {
      let count = 0;
      for (let i = 1; i < samples.length; i += 1) if (samples[i - 1] <= 0 !== (samples[i] <= 0)) count += 1;
      return count;
    };
    const invalid = renderSound('invalid');
    const tuck = renderSound('tuck');
    // Compare per second, since the two sounds are different lengths.
    const rate = (sound: { samples: Float32Array; sampleRate: number }): number =>
      crossings(sound.samples) / (sound.samples.length / sound.sampleRate);
    expect(rate(invalid)).toBeLessThan(rate(tuck) / 2);
  });
});

describe('T2.6 milestone sounds', () => {
  // Constants are the 2D build's (`origin/tidy-tapes:src/game/audio.ts`), so
  // these assert the envelope the constants produce, not that a name exists.
  it('the chime is the 2D Tiny Chime: E5 then B5 at +0.06 s, inside 0.24 s', () => {
    const chime = renderSound('chime');
    expect(chime.durationMs).toBeCloseTo(SFX.chime.durationMs, 6);
    expect(chime.onsetMs).toBeLessThan(5);
    expect(chime.releaseMs).toBeGreaterThan(SFX.chime.first.atMs + SFX.chime.first.durationMs - 20);
    expect(chime.peak).toBeGreaterThan(0.07);
    expect(chime.peak).toBeLessThan(0.13);
  });

  it('the arpeggio is four triangle notes and the cabinet is the same figure with a body under it', () => {
    const arpeggio = renderSound('arpeggio');
    const cabinet = renderSound('cabinet');
    expect(arpeggio.durationMs).toBeCloseTo(SFX.arpeggio.durationMs, 6);
    expect(cabinet.durationMs).toBeCloseTo(SFX.cabinet.durationMs, 6);
    // Same notes, same gain: the body is what makes the cabinet fuller. Peak is
    // the wrong measure for that - the body sums into the notes and can cancel a
    // fraction of one peak sample - so fullness is compared as energy.
    expect(SFX.cabinet.notes).toEqual(SFX.arpeggio.notes);
    const rms = (samples: Float32Array): number => {
      let sum = 0;
      for (const value of samples) sum += value * value;
      return Math.sqrt(sum / samples.length);
    };
    expect(rms(cabinet.samples)).toBeGreaterThan(rms(arpeggio.samples));
    // Both are louder than the row chime, which is the quietest milestone.
    expect(arpeggio.peak).toBeGreaterThan(renderSound('chime').peak);
    expect(arpeggio.onsetMs).toBeLessThan(5);
    expect(cabinet.onsetMs).toBeLessThan(5);
  });

  it('the ratchet is a short noise tick, distinct from every melodic milestone', () => {
    const ratchet = renderSound('ratchet');
    expect(ratchet.durationMs).toBeCloseTo(SFX.ratchet.durationMs, 6);
    expect(ratchet.peak).toBeGreaterThan(0.02);
    expect(ratchet.peak).toBeLessThan(0.08);
    expect(ratchet.durationMs).toBeLessThan(renderSound('chime').durationMs / 4);
  });

  it('every sound is deterministic and every name renders a different buffer length', () => {
    const names = ['tuck', 'invalid', 'chime', 'arpeggio', 'cabinet', 'ratchet'] as const;
    const lengths = new Set<number>();
    for (const name of names) {
      const first = renderSound(name);
      const second = renderSound(name);
      expect(Array.from(first.samples.slice(0, 64))).toEqual(Array.from(second.samples.slice(0, 64)));
      lengths.add(first.samples.length);
    }
    expect(lengths.size).toBe(names.length);
  });
});
