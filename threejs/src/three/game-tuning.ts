import type { SoundName } from '../audio/sfx';
import { TAPE_SIZE } from './layout';
import type { TrayState } from './tray';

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

function savedPercent(storage: Storage, key: string): number {
  const saved = storage.getItem(key);
  const value = saved === null ? 100 : Number(saved);
  return Number.isFinite(value) ? value : 100;
}

export function installGameTuning(container: HTMLElement) {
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
  newGame.addEventListener('click', () => location.reload());
  const restart = document.createElement('p');
  restart.textContent = 'Applying a new size restarts the room.';
  sizeForm.append(size.row, apply, newGame, restart);
  sizeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (apply.disabled) return;
    const url = new URL(location.href);
    if (size.input.valueAsNumber === TAPE_SIZE.defaultPercent) url.searchParams.delete('tapeSize');
    else url.searchParams.set('tapeSize', size.input.value);
    location.assign(url);
  });

  const sensitivityKey = 'tidy-tapes/mouse-sensitivity';
  const sensitivity = range('Mouse sensitivity', 25, 250, savedPercent(localStorage, sensitivityKey), (value) => {
    localStorage.setItem(sensitivityKey, String(value));
  });
  sensitivity.row.className = 'sensitivity';
  const sound = document.createElement('details');
  sound.open = true;
  const summary = document.createElement('summary');
  summary.textContent = 'Sound mixer';
  sound.append(summary);
  const sliders = new Map<SoundName | 'master', HTMLInputElement>();
  for (const [channel, label] of soundChannels) {
    const key = 'tidy-tapes-volume/' + channel;
    const slider = range(label, 0, 150, savedPercent(sessionStorage, key), (value) => {
      sessionStorage.setItem(key, String(value));
    });
    slider.input.dataset.soundChannel = channel;
    sound.append(slider.row);
    sliders.set(channel, slider.input);
  }
  const hint = document.createElement('p');
  hint.textContent = 'E collects. 1–5 select. Q throws. C crouches. Space jumps. Esc frees the mouse.';
  panel.append(sizeForm, sensitivity.row, sound, hint);
  container.append(panel);

  const volume = (channel: SoundName | 'master'): number => (sliders.get(channel)?.valueAsNumber ?? 100) / 100;
  return {
    contains: (target: EventTarget | null): boolean => target instanceof Node && panel.contains(target),
    sensitivity: (): number => sensitivity.input.valueAsNumber / 100,
    gain: (sound: SoundName): number => volume('master') * volume(sound),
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
