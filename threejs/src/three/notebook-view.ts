import type { NotebookPage, NotebookPageId } from '../game/notebook';

/**
 * T5.2 — the notebook's overlay, as plain DOM in the spirit of `hud.ts`.
 *
 * It is a view and nothing else: the pages arrive already decided
 * (`game/notebook.ts`), so this file has no rule in it. The one thing it owns is
 * which page is showing, and the rule for that lives beside the pages
 * (`openingPage`), which is why `open` asks for it rather than choosing.
 *
 * Two behaviours are the plan's, not taste (§6): the panel never covers the tray,
 * so it sits on the left; and it never takes the keyboard, so walking away closes
 * it and the player can always walk.
 */

export interface NotebookViewHooks {
  /** Buy one skill. The shell owns the rule and the spools; this only asks. */
  onBuy(id: string): void;
  /** Esc, the close button, or the shell deciding he walked away. */
  onClose(): void;
}

export interface NotebookView {
  open(pages: NotebookPage[], page?: NotebookPageId): void;
  /** Re-render while open, after a purchase. Does nothing when closed. */
  show(pages: NotebookPage[]): void;
  close(): void;
  isOpen(): boolean;
  page(): NotebookPageId | null;
  /** True when the event happened inside the panel, so the room can ignore it. */
  contains(target: EventTarget | null): boolean;
  dispose(): void;
}

const STATE_TEXT: Record<string, string> = {
  owned: 'Owned',
  buyable: 'Buy',
  short: 'Not yet',
};

export function installNotebook(container: HTMLElement, hooks: NotebookViewHooks): NotebookView {
  const panel = document.createElement('aside');
  panel.className = 'tidy-notebook';
  panel.dataset.notebook = '';
  panel.setAttribute('aria-label', 'Notebook');
  panel.hidden = true;

  const head = document.createElement('header');
  const title = document.createElement('h2');
  title.textContent = 'Notebook';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'tidy-notebook-close';
  close.textContent = 'Close';
  close.setAttribute('aria-label', 'Close the notebook');
  close.addEventListener('click', () => hooks.onClose());
  head.append(title, close);

  const tabs = document.createElement('div');
  tabs.className = 'tidy-notebook-tabs';
  tabs.setAttribute('role', 'tablist');

  const note = document.createElement('p');
  note.className = 'tidy-notebook-note';

  const list = document.createElement('ol');
  list.className = 'tidy-notebook-rows';

  panel.append(head, tabs, note, list);
  container.append(panel);

  let current: NotebookPageId | null = null;
  let pages: NotebookPage[] = [];
  let tabButtons = new Map<NotebookPageId, HTMLButtonElement>();

  const renderTabs = (): void => {
    tabs.textContent = '';
    tabButtons = new Map();
    for (const page of pages) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = page.title;
      button.setAttribute('role', 'tab');
      button.dataset.page = page.id;
      button.setAttribute('aria-selected', String(page.id === current));
      button.addEventListener('click', () => {
        current = page.id;
        render();
      });
      tabButtons.set(page.id, button);
      tabs.append(button);
    }
  };

  const render = (): void => {
    const page = pages.find((candidate) => candidate.id === current) ?? pages[0];
    if (!page) return;
    current = page.id;
    for (const [id, button] of tabButtons) button.setAttribute('aria-selected', String(id === current));
    note.textContent = page.note;
    list.textContent = '';
    for (const row of page.rows) {
      const item = document.createElement('li');
      item.className = 'tidy-notebook-row';
      item.dataset.row = row.id;
      item.dataset.state = row.state;
      const name = document.createElement('span');
      name.className = 'tidy-notebook-name';
      name.textContent = row.isNew ? `${row.name} ·` : row.name;
      const line = document.createElement('span');
      line.className = 'tidy-notebook-line';
      line.textContent = row.line;
      item.append(name, line);
      if (row.state === 'buyable' || row.state === 'owned' || row.state === 'short') {
        const cell = document.createElement('span');
        cell.className = 'tidy-notebook-cost';
        if (row.state === 'buyable') {
          const buy = document.createElement('button');
          buy.type = 'button';
          buy.textContent = `Buy · ${row.cost}`;
          buy.dataset.buy = row.id;
          buy.addEventListener('click', () => hooks.onBuy(row.id));
          cell.append(buy);
        } else if (row.state === 'owned') {
          cell.textContent = STATE_TEXT.owned;
        } else {
          cell.textContent = `${row.shortBy} more`;
        }
        item.append(cell);
      }
      list.append(item);
    }
  };

  return {
    open(next, page) {
      pages = next;
      current = page ?? next[0]?.id ?? null;
      renderTabs();
      render();
      panel.hidden = false;
    },
    show(next) {
      if (panel.hidden) return;
      pages = next;
      renderTabs();
      render();
    },
    close() {
      panel.hidden = true;
    },
    isOpen: () => !panel.hidden,
    page: () => (panel.hidden ? null : current),
    contains: (target) => target instanceof Node && panel.contains(target),
    dispose: () => panel.remove(),
  };
}
