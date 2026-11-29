import type { Store } from '../app/store';
import { el } from './dom';
import { t } from './i18n';
import { sailsStatus } from './sailsPanel';
import type { LayoutShell } from './layout';
import type { BlockId } from './modes';

export type { BlockId } from './modes';

/** The band's blocks, left to right (PHASE_CONSOLE_SPEC 7.5). */
export const BLOCK_IDS: readonly BlockId[] = [
  'port',
  'wheel',
  'engine',
  'sails',
  'starboard',
  'harbour',
];

/** What the sails strip opens: a Learn entry by id, and the Sails drawer. */
export interface ConsoleHooks {
  openLearn?: (id: string) => void;
  openSails?: () => void;
}

export interface ConsoleView {
  root: HTMLElement;
  /** The block's element: a title row (`.console-title`), then the sections placed in it. */
  slot(id: BlockId): HTMLElement;
  /** The smallest top of the band and of the sails strip, for the camera (CSS px, window). */
  top(): number;
}

/**
 * The console (PHASE_CONSOLE_SPEC 7.5): a band along the bottom of the view with one slot per
 * block. The slots start empty; `panel.ts` moves each section's element into its slot and
 * sets the block's title. Built once on every layout and `hidden` on the phone layout.
 */
export function createConsole(
  view: HTMLElement,
  store: Store,
  layout: LayoutShell,
  hooks: ConsoleHooks = {},
): ConsoleView {
  const slots = new Map<BlockId, HTMLElement>();
  const hiddenAtStart: readonly BlockId[] = ['port', 'starboard', 'harbour'];
  for (const id of BLOCK_IDS) {
    const slot = el(
      'div',
      {
        class:
          id === 'sails'
            ? 'console-block console-sails console-slot'
            : 'console-block console-slot',
        'data-testid': `console-block-${id}`,
        'data-block': id,
      },
      id === 'sails' ? [] : [el('div', { class: 'console-title' })],
    );
    if (hiddenAtStart.includes(id)) slot.hidden = true;
    slots.set(id, slot);
  }
  // M120: the sails slot is a strip over the wheel and engine blocks, not a block of the band.
  const strip = slots.get('sails') as HTMLElement;
  const band = el(
    'div',
    { class: 'console-band' },
    BLOCK_IDS.filter((id) => id !== 'sails').map((id) => slots.get(id) as HTMLElement),
  );
  const root = el(
    'section',
    { class: 'console', 'data-testid': 'console', 'aria-label': t('console.label') },
    [band, strip],
  );
  view.append(root);

  // The strip: one button per sail with its state in words, and More (the Sails drawer).
  const sailButtons = new Map<string, HTMLButtonElement>();
  const more = el(
    'button',
    { type: 'button', class: 'sails-more', 'data-testid': 'sails-strip-more' },
    [t('sails.more')],
  );
  more.addEventListener('click', () => hooks.openSails?.());
  strip.append(more);
  const refreshStrip = (state: Parameters<typeof sailsStatus>[0]) => {
    const list = sailsStatus(state);
    for (const [key, button] of sailButtons) {
      if (!list.some((entry) => entry.sail === key)) {
        button.remove();
        sailButtons.delete(key);
      }
    }
    for (const entry of list) {
      let button = sailButtons.get(entry.sail);
      if (!button) {
        button = el('button', {
          type: 'button',
          class: 'sails-item',
          'data-testid': `sails-strip-${entry.sail}`,
        });
        const partId = entry.partId;
        button.addEventListener('click', () => hooks.openLearn?.(partId));
        button.append(
          el('span', { class: 'sails-dot', 'aria-hidden': 'true' }),
          el('span', { class: 'sails-name' }),
          el('span', { class: 'sails-word' }),
        );
        sailButtons.set(entry.sail, button);
        strip.insertBefore(button, more);
      }
      button.dataset.tone = entry.tone;
      const [, nameNode, wordNode] = Array.from(button.children);
      if (nameNode && nameNode.textContent !== entry.name) nameNode.textContent = entry.name;
      if (wordNode && wordNode.textContent !== entry.word) wordNode.textContent = entry.word;
      button.setAttribute('aria-label', `${entry.name}: ${entry.word}`);
    }
    // A button list in order of the sails.
    for (const entry of list) strip.insertBefore(sailButtons.get(entry.sail) as HTMLElement, more);
  };
  store.subscribe(refreshStrip);
  refreshStrip(store.getState());

  /** The strip stands over the wheel and engine blocks: its sides follow theirs. */
  const placeStrip = () => {
    const wheel = slots.get('wheel');
    const engine = slots.get('engine');
    const rootBox = root.getBoundingClientRect();
    const boxes = [wheel, engine]
      .filter((slot): slot is HTMLElement => Boolean(slot) && !slot?.hidden)
      .map((slot) => slot.getBoundingClientRect())
      .filter((box) => box.width > 0);
    if (boxes.length === 0 || rootBox.width === 0) return;
    const left = Math.min(...boxes.map((box) => box.left));
    const right = Math.max(...boxes.map((box) => box.right));
    strip.style.left = `${left - rootBox.left}px`;
    strip.style.width = `${right - left}px`;
  };
  const apply = () => {
    root.hidden = layout.viewport().mode !== 'console';
    placeStrip();
  };
  layout.onChange(apply);
  apply();
  window.addEventListener('resize', placeStrip);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(placeStrip).observe(root);

  return {
    root,
    slot: (id) => slots.get(id) as HTMLElement,
    top: () => {
      let top = band.getBoundingClientRect().top;
      const sails = slots.get('sails');
      // From M120 the sails slot may stand outside the band, over it.
      if (sails && !band.contains(sails)) top = Math.min(top, sails.getBoundingClientRect().top);
      return top;
    },
  };
}
