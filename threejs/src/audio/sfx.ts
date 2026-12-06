/**
 * UI cues are synthesized for deterministic envelopes. Tape handling and
 * collisions use short recorded clips, decoded once after a player gesture.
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
  /**
   * Row completion, T2.6. The 2D build's Tiny Chime, unchanged:
   * `origin/tidy-tapes:src/game/audio.ts` case 'chime' - a 0.22 s 659.25 Hz
   * (E5) sine with a 0.18 s 987.77 Hz (B5) sine at +0.06 s, gains 0.08 / 0.04.
   */
  chime: {
    durationMs: 240,
    first: { atMs: 0, durationMs: 220, hz: 659.25, gain: 0.08 },
    second: { atMs: 60, durationMs: 180, hz: 987.77, gain: 0.04 },
  },
  /**
   * Combo completion, T2.6 revised (user, 2026-12-06). This used to be the
   * cabinet's four notes at a shorter length, which is why a combo and a
   * cabinet were told apart by fullness alone and not by ear. It is now its
   * own figure: three notes an octave up (C5 E5 G5), 0.11 s apart, 0.3 s each,
   * in the same triangle mallet voice. Shorter and brighter than the cabinet,
   * which is the point - a group finishing is a smaller thing than a bay.
   */
  arpeggio: {
    durationMs: 410,
    stepMs: 110,
    noteMs: 300,
    notes: [523.25, 659.25, 783.99],
    gain: 0.075,
  },
  /** Cabinet completion, T2.6: the same four notes plus the 130.81 Hz body. */
  cabinet: {
    durationMs: 520,
    stepMs: 100,
    noteMs: 420,
    notes: [261.63, 329.63, 392, 523.25],
    gain: 0.085,
    body: { durationMs: 500, hz: 130.81, gain: 0.05 },
  },
  /**
   * Job completion, 2026-12-06. The finished board used to fall through to the
   * cabinet branch, so finishing 512 tapes sounded exactly like finishing one
   * bay of them. It now has the longest figure in the game: the cabinet's rise
   * continued up to the sixth (C4 E4 G4 C5 E5 G5), a low body under the whole
   * thing, and a shimmer on top once the run has landed. Same mallet voice.
   */
  job: {
    durationMs: 900,
    stepMs: 110,
    noteMs: 360,
    notes: [261.63, 329.63, 392, 523.25, 659.25, 783.99],
    gain: 0.075,
    body: { durationMs: 820, hz: 130.81, gain: 0.045 },
    shimmer: { atMs: 600, durationMs: 300, hz: 1046.5, gain: 0.03 },
  },
  /** Pencil ratchet, T2.6: a 0.03 s noise tick, 2600 -> 1400 Hz, gain 0.05. */
  ratchet: { durationMs: 30, fromHz: 2600, toHz: 1400, gain: 0.05 },
} as const;

const foley: Partial<Record<SoundName, readonly string[]>> = {
  'tape-impact': ['floor-soft', 'floor-hard'],
  'tape-clack': ['clack'],
  'tape-pickup': ['pickup'],
  'tape-seat': ['seat'],
};

export type SoundName = keyof typeof SFX | 'tape-impact' | 'tape-clack' | 'tape-pickup' | 'tape-seat';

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
  startMs = 0,
  shape: 'sine' | 'triangle' = 'sine',
): void => {
  const start = Math.floor((startMs / 1000) * sampleRate);
  const length = Math.floor((durationMs / 1000) * sampleRate);
  let phase = 0;
  for (let i = 0; i < length; i += 1) {
    const p = i / length;
    const hz = fromHz + (toHz - fromHz) * p;
    phase += (2 * Math.PI * hz) / sampleRate;
    const index = start + i;
    if (index >= samples.length) break;
    const wave = shape === 'sine' ? Math.sin(phase) : (2 / Math.PI) * Math.asin(Math.sin(phase));
    samples[index] += wave * gain * envelope(i / sampleRate, durationMs / 1000);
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

/**
 * A mallet figure: notes on a step grid, and the layers that make the longer
 * tiers fuller rather than merely louder. The cabinet has a body, the job has a
 * body and a shimmer, the combo has neither.
 */
interface MelodicFigure {
  durationMs: number;
  stepMs: number;
  noteMs: number;
  notes: readonly number[];
  gain: number;
  body?: { durationMs: number; hz: number; gain: number };
  shimmer?: { atMs: number; durationMs: number; hz: number; gain: number };
}

/** Render a sound offline. Deterministic: same name and rate, same samples. */
export function renderSound(name: keyof typeof SFX, sampleRate = 48000): RenderedSound {
  const totalMs = SFX[name].durationMs;
  const samples = new Float32Array(Math.ceil((totalMs / 1000) * sampleRate));
  if (name === 'chime') {
    sweepTone(samples, sampleRate, SFX.chime.first.durationMs, SFX.chime.first.hz, SFX.chime.first.hz, SFX.chime.first.gain, SFX.chime.first.atMs);
    sweepTone(samples, sampleRate, SFX.chime.second.durationMs, SFX.chime.second.hz, SFX.chime.second.hz, SFX.chime.second.gain, SFX.chime.second.atMs);
    return measure(name, samples, sampleRate);
  }
  if (name === 'arpeggio' || name === 'cabinet' || name === 'job') {
    const figure: MelodicFigure = SFX[name];
    figure.notes.forEach((hz, index) => {
      sweepTone(samples, sampleRate, figure.noteMs, hz, hz, figure.gain, index * figure.stepMs, 'triangle');
    });
    if (figure.body) {
      sweepTone(samples, sampleRate, figure.body.durationMs, figure.body.hz, figure.body.hz, figure.body.gain);
    }
    if (figure.shimmer) {
      sweepTone(
        samples,
        sampleRate,
        figure.shimmer.durationMs,
        figure.shimmer.hz,
        figure.shimmer.hz,
        figure.shimmer.gain,
        figure.shimmer.atMs,
      );
    }
    return measure(name, samples, sampleRate);
  }
  if (name === 'ratchet') {
    sweepNoise(samples, sampleRate, 0, SFX.ratchet.durationMs, SFX.ratchet.fromHz, SFX.ratchet.toHz, SFX.ratchet.gain);
    return measure(name, samples, sampleRate);
  }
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
  play(name: SoundName, volume?: number, intensity?: number): void;
  unlock(): void;
  dispose(): void;
}

export function createSfx(context?: AudioContext, readGain: (sound: SoundName) => number = () => 1): Sfx {
  let ctx: AudioContext | null = context ?? null;
  const buffers = new Map<string, AudioBuffer>();
  const pending = new Map<string, Promise<AudioBuffer | null>>();

  const ensure = (): AudioContext | null => {
    if (ctx) return ctx;
    const Ctor = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    return ctx;
  };

  const loadClip = (audio: AudioContext, clip: string): Promise<AudioBuffer | null> => {
    const existing = pending.get(clip);
    if (existing) return existing;
    const loading = fetch(import.meta.env.BASE_URL + 'audio/tapes/' + clip + '.wav')
      .then((response) => {
        if (!response.ok) throw new Error('Tape recording unavailable');
        return response.arrayBuffer();
      })
      .then((data) => audio.decodeAudioData(data))
      .then((buffer) => {
        if (ctx !== audio) return null;
        buffers.set(clip, buffer);
        return buffer;
      })
      .catch(() => null);
    pending.set(clip, loading);
    return loading;
  };

  let limiter: DynamicsCompressorNode | null = null;
  const playBuffer = (audio: AudioContext, buffer: AudioBuffer, volume: number, recorded: boolean, intensity = 0.5): void => {
    if (!limiter) {
      limiter = audio.createDynamicsCompressor();
      limiter.threshold.value = -9;
      limiter.knee.value = 10;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.075;
      limiter.connect(audio.destination);
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    if (recorded) source.playbackRate.value = 0.928 + 0.12 * intensity + Math.random() * 0.025;
    if (volume === 1) {
      source.connect(limiter);
    } else {
      const gain = audio.createGain();
      gain.gain.value = Math.max(0, Math.min(volume, 2.25));
      source.connect(gain);
      gain.connect(limiter);
      source.onended = () => gain.disconnect();
    }
    source.start();
  };

  return {
    unlock: () => {
      const audio = ensure();
      if (!audio) return;
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
      for (const clips of Object.values(foley)) {
        for (const clip of clips) void loadClip(audio, clip);
      }
    },
    play: (name, volume = 1, intensity = volume) => {
      volume *= readGain(name);
      if (volume <= 0) return;
      const audio = ensure();
      if (!audio) return;
      const clips = foley[name];
      if (clips) {
        const clip = clips.length > 1 && intensity >= 0.72 ? clips[1] : clips[0];
        const ready = buffers.get(clip);
        if (ready) playBuffer(audio, ready, volume, true, intensity);
        else void loadClip(audio, clip).then((buffer) => {
          if (buffer && ctx === audio) playBuffer(audio, buffer, volume, true, intensity);
        });
        return;
      }
      let buffer = buffers.get(name);
      if (!buffer) {
        const rendered = renderSound(name as keyof typeof SFX, audio.sampleRate);
        buffer = audio.createBuffer(1, rendered.samples.length, audio.sampleRate);
        buffer.getChannelData(0).set(rendered.samples);
        buffers.set(name, buffer);
      }
      playBuffer(audio, buffer, volume, false);
    },
    dispose: () => {
      buffers.clear();
      pending.clear();
      limiter?.disconnect();
      limiter = null;
      void ctx?.close();
      ctx = null;
    },
  };
}

/**
 * The four milestone tiers, in the order a player hears them grow.
 *
 * A row, a colour group, a cabinet bay and the finished job are four different
 * events, so they are four different figures rather than one figure at four
 * volumes. `SFX[tier].durationMs` is how long each one rings.
 */
export type AchievementTier = 'chime' | 'arpeggio' | 'cabinet' | 'job';

export interface AchievementQueueOptions {
  /** How a tier is actually sounded. The page passes `sfx.play`. */
  play: (tier: AchievementTier) => void;
  /** Silence kept between one tier ending and the next starting, ms. */
  gapMs?: number;
  /** How long a tier rings for, ms. Defaults to its rendered length. */
  durationOf?: (tier: AchievementTier) => number;
}

export interface AchievementQueue {
  /** Ask for a tier. Never plays here: `tick` does, on the clock it is given. */
  push(tier: AchievementTier): void;
  /** Play the next tier if its turn has come. At most one tier per call. */
  tick(nowMs: number): void;
  /** The tiers still waiting, oldest first. */
  pending(): AchievementTier[];
  /** When the tier now ringing has finished and its gap has passed. */
  busyUntil(): number;
}

/**
 * The milestone sounds, one at a time.
 *
 * One filing can complete a row, its colour group and the job in the same
 * model update, and three figures played on top of each other are noise. This
 * queue sounds them in order instead, each one after the one before it has
 * finished plus `gapMs`. Nothing is dropped: a tier pushed during another
 * tier's turn waits its turn.
 *
 * It owns no timer. `tick` takes the clock as an argument, so a test can walk
 * it a millisecond at a time without waiting for a frame.
 */
export function createAchievementQueue({
  play,
  gapMs = 320,
  durationOf = (tier) => SFX[tier].durationMs,
}: AchievementQueueOptions): AchievementQueue {
  const waiting: AchievementTier[] = [];
  let busyUntilMs = 0;
  return {
    push: (tier) => {
      waiting.push(tier);
    },
    tick: (nowMs) => {
      if (nowMs < busyUntilMs) return;
      const next = waiting.shift();
      if (next === undefined) return;
      play(next);
      busyUntilMs = nowMs + durationOf(next) + gapMs;
    },
    pending: () => waiting.slice(),
    busyUntil: () => busyUntilMs,
  };
}
