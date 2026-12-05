/**
 * T2.3 — synthesized sounds. No audio files, no samples: every sound is a
 * buffer this module generates, so a test can render it offline and assert the
 * envelope instead of asserting that a sound object exists.
 *
 * Constants are the approved 2D build's (`origin/tidy-tapes:src/game/audio.ts`),
 * restated in `spec.md` FR-6: magnetic tuck 0.22 s sweeping 1150 -> 360 Hz,
 * invalid hint a 0.09 s 120 -> 80 Hz thud. The random variation the 2D build
 * applied per play is deliberately dropped here: a sound that cannot be
 * reproduced cannot be asserted.
 */

export const SFX = {
  tuck: { durationMs: 220, fromHz: 1150, toHz: 360, gain: 0.32, q: 0.9 },
  tuckTick: { delayMs: 20, durationMs: 100, fromHz: 2200, toHz: 820, gain: 0.045, q: 2 },
  invalid: { durationMs: 90, fromHz: 120, toHz: 80, gain: 0.09 },
} as const;

export type SoundName = 'tuck' | 'invalid';

/** A rendered buffer plus the facts a test can assert about it. */
export interface RenderedSound {
  name: SoundName;
  sampleRate: number;
  samples: Float32Array;
  durationMs: number;
  peak: number;
  /** First sample whose magnitude is above 1% of peak. */
  onsetMs: number;
  /** Last sample above 1% of peak. */
  releaseMs: number;
}

const envelope = (t: number, duration: number): number => {
  // Fast attack, smooth decay: a plastic tick, not a click.
  const attack = Math.min(1, t / 0.004);
  const decay = Math.pow(1 - t / duration, 2.2);
  return attack * decay;
};

/**
 * Filtered noise whose centre frequency sweeps: the "shff". Deterministic
 * pseudo-noise (a fixed LCG), so two renders of the same sound are identical.
 */
const sweepNoise = (
  samples: Float32Array,
  sampleRate: number,
  startMs: number,
  durationMs: number,
  fromHz: number,
  toHz: number,
  gain: number,
): void => {
  const start = Math.floor((startMs / 1000) * sampleRate);
  const length = Math.floor((durationMs / 1000) * sampleRate);
  let seed = 0x2f6e2b1;
  const rand = (): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return (seed / 0x7fffffff) * 2 - 1;
  };
  // One-pole low-pass, its cutoff sweeping with the sound.
  let state = 0;
  for (let i = 0; i < length; i += 1) {
    const p = i / length;
    const hz = fromHz + (toHz - fromHz) * p;
    const alpha = Math.min(1, (2 * Math.PI * hz) / sampleRate);
    state += alpha * (rand() - state);
    const index = start + i;
    if (index >= samples.length) break;
    const t = i / sampleRate;
    samples[index] += state * gain * envelope(t, durationMs / 1000);
  }
};

const sweepTone = (
  samples: Float32Array,
  sampleRate: number,
  durationMs: number,
  fromHz: number,
  toHz: number,
  gain: number,
): void => {
  const length = Math.floor((durationMs / 1000) * sampleRate);
  let phase = 0;
  for (let i = 0; i < length; i += 1) {
    const p = i / length;
    const hz = fromHz + (toHz - fromHz) * p;
    phase += (2 * Math.PI * hz) / sampleRate;
    const index = i;
    if (index >= samples.length) break;
    samples[index] += Math.sin(phase) * gain * envelope(i / sampleRate, durationMs / 1000);
  }
};

const measure = (name: SoundName, samples: Float32Array, sampleRate: number): RenderedSound => {
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  const threshold = peak * 0.01;
  let first = -1;
  let last = -1;
  for (let i = 0; i < samples.length; i += 1) {
    if (Math.abs(samples[i]) > threshold) {
      if (first < 0) first = i;
      last = i;
    }
  }
  return {
    name,
    sampleRate,
    samples,
    durationMs: (samples.length / sampleRate) * 1000,
    peak,
    onsetMs: first < 0 ? 0 : (first / sampleRate) * 1000,
    releaseMs: last < 0 ? 0 : (last / sampleRate) * 1000,
  };
};

/** Render a sound offline. Deterministic: same name and rate, same samples. */
export function renderSound(name: SoundName, sampleRate = 48000): RenderedSound {
  const totalMs = name === 'tuck' ? SFX.tuck.durationMs : SFX.invalid.durationMs;
  const samples = new Float32Array(Math.ceil((totalMs / 1000) * sampleRate));
  if (name === 'tuck') {
    sweepNoise(samples, sampleRate, 0, SFX.tuck.durationMs, SFX.tuck.fromHz, SFX.tuck.toHz, SFX.tuck.gain);
    sweepNoise(
      samples,
      sampleRate,
      SFX.tuckTick.delayMs,
      SFX.tuckTick.durationMs,
      SFX.tuckTick.fromHz,
      SFX.tuckTick.toHz,
      SFX.tuckTick.gain,
    );
  } else {
    sweepTone(samples, sampleRate, SFX.invalid.durationMs, SFX.invalid.fromHz, SFX.invalid.toHz, SFX.invalid.gain);
  }
  return measure(name, samples, sampleRate);
}

/** The playing surface: a thin wrapper over Web Audio, built on the same buffers. */
export interface Sfx {
  play(name: SoundName): void;
  dispose(): void;
}

export function createSfx(context?: AudioContext): Sfx {
  let ctx: AudioContext | null = context ?? null;
  const buffers = new Map<SoundName, AudioBuffer>();

  const ensure = (): AudioContext | null => {
    if (ctx) return ctx;
    const Ctor = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    return ctx;
  };

  return {
    play: (name) => {
      const audio = ensure();
      if (!audio) return;
      let buffer = buffers.get(name);
      if (!buffer) {
        const rendered = renderSound(name, audio.sampleRate);
        buffer = audio.createBuffer(1, rendered.samples.length, audio.sampleRate);
        buffer.getChannelData(0).set(rendered.samples);
        buffers.set(name, buffer);
      }
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      source.start();
    },
    dispose: () => {
      buffers.clear();
      void ctx?.close();
      ctx = null;
    },
  };
}
