import type { SoundName } from '../audio/sfx';
import { TAPE_SIZE } from './layout';
import type { TrayState } from './tray';
import { defaultSettings, type SavedSettings } from '../game/save';

const soundChannels = [
  ['master', 'Master'],
  ['tape-pickup', 'Pickup'],
  ['tape-impact', 'Floor and furniture'],
  ['tape-clack', 'Tape-on-tape'],
  ['tape-seat', 'Shelf placement'],
] as const;

function range(label: string, min: number, max: number, initial: number, change: (value: number) => void) {
  const row = document.createElement('label');
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = '1';
  input.value = String(initial);
  input.setAttribute('aria-label', label);
  const output = document.createElement('output');
  output.setAttribute('aria-hidden', 'true');
  const refresh = (): void => {
    output.textContent = input.value + '%';
    input.setAttribute('aria-valuetext', output.textContent);
  };
  refresh();
  input.addEventListener('input', () => {
    refresh();
    change(input.valueAsNumber);
  });
  row.append(name, output, input);
  return { row, input };
}

export interface TuningHooks {
  /** The settings the save carries, read once when the panel is built. */
  settings?: SavedSettings;
  /** Called on every slider move, with the whole settings block. */
  onChange?(settings: SavedSettings): void;
  /** "New game": write what survives it, then reload. Defaults to a plain reload. */
  onNewGame?(): void;
  /** "Apply size": write the whole save before the page navigates away. */
  flush?(): void;
  /**
   * P01a — an intentional size change. The shell writes a new run at the
   * destination size and reads it back; the panel navigates only when this
   * resolves true, and keeps the player on the page (with his run untouched)
   * when it resolves false or rejects.
   */
  prepareSizeChange?(percent: number): Promise<boolean>;
}

export function installGameTuning(container: HTMLElement, hooks: TuningHooks = {}) {
  // The settings live in the save now (T4.1b): the panel is a view of this
  // object, and the shell persists it. The old `sessionStorage`/`localStorage`
  // keys are read once by the shell (T4.2a, `readLegacySettings`) and arrive
  // here as `hooks.settings`, so the panel itself never touches storage.
  const settings: SavedSettings = {
    ...defaultSettings(),
    ...(hooks.settings ?? {}),
    volumes: { ...defaultSettings().volumes, ...(hooks.settings?.volumes ?? {}) },
  };
  const changed = (): void => hooks.onChange?.(settings);
  const panel = document.createElement('aside');
  panel.className = 'game-tuning';
  panel.dataset.gameTuning = '';
  panel.setAttribute('aria-label', 'Game tuning');

  const sizeForm = document.createElement('form');
  const apply = document.createElement('button');
  apply.type = 'submit';
  apply.textContent = 'Apply size';
  apply.disabled = true;
  const size = range('Tape size', TAPE_SIZE.min, TAPE_SIZE.max, TAPE_SIZE.percent, (value) => {
    apply.disabled = value === TAPE_SIZE.percent;
  });
  const newGame = document.createElement('button');
  newGame.type = 'button';
  newGame.textContent = 'New game';
  newGame.addEventListener('click', () => {
    if (hooks.onNewGame) hooks.onNewGame();
    else location.reload();
  });
  const restart = document.createElement('p');
  restart.textContent = 'Applying a new size restarts the room.';
  const status = document.createElement('p');
  status.dataset.sizeStatus = '';
  status.setAttribute('role', 'status');
  sizeForm.append(size.row, apply, newGame, restart, status);

  const navigate = (percent: number): void => {
    const url = new URL(location.href);
    if (percent === TAPE_SIZE.defaultPercent) url.searchParams.delete('tapeSize');
    else url.searchParams.set('tapeSize', String(percent));
    location.assign(url);
  };

  let pending = false;
  sizeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    // A second submit while the first is still writing is a second restart on
    // the same bytes; ignore it rather than racing the writer.
    if (apply.disabled || pending) return;
    const percent = size.input.valueAsNumber;
    if (percent === TAPE_SIZE.percent) return;

    if (!hooks.prepareSizeChange) {
      // The old path, for a caller that has not taken the hook yet.
      hooks.flush?.();
      navigate(percent);
      return;
    }

    pending = true;
    apply.disabled = true;
    size.input.disabled = true;
    status.textContent = 'Saving the new size…';
    const done = (ok: boolean): void => {
      pending = false;
      if (ok) {
        status.textContent = 'Saved. Opening the room at ' + percent + '%.';
        navigate(percent);
        return;
      }
      size.input.disabled = false;
      apply.disabled = size.input.valueAsNumber === TAPE_SIZE.percent;
      status.textContent = 'The new size could not be saved, so the room was not restarted. Your run is unchanged.';
    };
    hooks.prepareSizeChange(percent).then(done, () => done(false));
  });

  const sensitivity = range('Mouse sensitivity', 25, 250, Math.round(settings.sensitivity * 100), (value) => {
    settings.sensitivity = value / 100;
    changed();
  });
  sensitivity.row.className = 'sensitivity';
  const sound = document.createElement('details');
  sound.open = true;
  const summary = document.createElement('summary');
  summary.textContent = 'Sound mixer';
  sound.append(summary);
  // R17: mute is its own boolean, and it never writes a slider. The five levels
  // he set survive it, so unmuting returns to exactly what he had.
  const muteRow = document.createElement('label');
  muteRow.className = 'mute';
  const muteName = document.createElement('span');
  muteName.textContent = 'Muted';
  const muteInput = document.createElement('input');
  muteInput.type = 'checkbox';
  muteInput.checked = settings.muted;
  muteInput.setAttribute('aria-label', 'Muted');
  muteInput.addEventListener('change', () => {
    settings.muted = muteInput.checked;
    changed();
  });
  muteRow.append(muteName, muteInput);
  sound.append(muteRow);
  const sliders = new Map<SoundName | 'master', HTMLInputElement>();
  for (const [channel, label] of soundChannels) {
    const slider = range(label, 0, 150, Math.round((settings.volumes[channel] ?? 1) * 100), (value) => {
      settings.volumes[channel] = value / 100;
      changed();
    });
    slider.input.dataset.soundChannel = channel;
    sound.append(slider.row);
    sliders.set(channel, slider.input);
  }
  const hint = document.createElement('p');
  hint.textContent = 'E collects and opens the notebook. 1–5 select. Q throws. C crouches. Space jumps. M mutes. Esc frees the mouse.';
  panel.append(sizeForm, sensitivity.row, sound, hint);
  container.append(panel);

  const volume = (channel: SoundName | 'master'): number => (sliders.get(channel)?.valueAsNumber ?? 100) / 100;
  return {
    contains: (target: EventTarget | null): boolean => target instanceof Node && panel.contains(target),
    sensitivity: (): number => settings.sensitivity,
    // R17: effective gain is `muted ? 0 : slider`, so muting never has to zero
    // a slider and the levels he set survive it.
    gain: (sound: SoundName): number => (settings.muted ? 0 : volume('master') * volume(sound)),
    /** The live settings block, for the shell's snapshot. */
    settings: (): SavedSettings => settings,
    /** R17's key: M drives this, and the panel's checkbox follows it. */
    muted: (): boolean => settings.muted,
    setMuted: (value: boolean): void => {
      settings.muted = value;
      muteInput.checked = value;
      changed();
    },
    dispose: (): void => panel.remove(),
  };
}

export function installLeftHand(container: HTMLElement, hud: HTMLElement, capacity: number, describe: (id: number) => { group: number; color: string }) {
  hud.classList.add('tidy-left-hand-hud');
  const panel = document.createElement('div');
  panel.className = 'tidy-left-hand';
  panel.setAttribute('aria-label', 'Left-hand tapes');
  const title = document.createElement('span');
  title.className = 'tidy-hand-count';
  title.setAttribute('aria-live', 'polite');
  const stack = document.createElement('div');
  stack.className = 'tidy-hand-stack';
  panel.append(title, stack);
  container.append(panel);
  const cards = new Map<number, HTMLElement>();
  const symbols = ['★', '♥', '☾', 'ϟ'];

  const update = ({ slots }: TrayState): void => {
    const active = slots.filter(id => id !== null).length;
    title.textContent = 'Left hand ' + active + '/' + capacity;
    for (const [id, card] of cards) {
      if (!slots.includes(id)) {
        card.remove();
        cards.delete(id);
      }
    }
    slots.forEach((id, index) => {
      if (id === null || cards.has(id)) return;
      const { group, color } = describe(id);
      const card = document.createElement('div');
      card.className = 'tidy-hand-card';
      card.dataset.slot = String(index + 1);
      card.dataset.tape = String(id);
      card.style.setProperty('--tape-color', color);
      const face = document.createElement('span');
      face.className = 'tidy-hand-face';
      face.textContent = symbols[group % 4] + ' ' + String(group + 1).padStart(2, '0');
      const key = document.createElement('kbd');
      key.textContent = String(index + 1);
      card.append(face, key);
      const next = Array.from(stack.children).find(element => Number((element as HTMLElement).dataset.slot) > index + 1);
      stack.insertBefore(card, next ?? null);
      cards.set(id, card);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const bounds = card.getBoundingClientRect();
        const dx = innerWidth / 2 - bounds.left - bounds.width / 2;
        const dy = innerHeight / 2 - bounds.top - bounds.height / 2;
        card.animate([
          { transform: `translate(${dx}px, ${dy}px) scale(.65) rotate(15deg)`, zIndex: 10 },
          { transform: `translate(${dx * .55}px, ${dy * .6 - 35}px) scale(.9) rotate(-6deg)`, zIndex: 10 },
          { transform: 'translate(0, 0) scale(1)', zIndex: 10 },
        ], { duration: 320, easing: 'cubic-bezier(.2,.7,.3,1)' });
      }
    });
  };
  update({ slots: [] });
  return { update, dispose: () => panel.remove() };
}
