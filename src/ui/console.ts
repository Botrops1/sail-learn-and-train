import type { AppState, Store } from '../app/store';
import { atLineStation } from './consoleLines';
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

/**
 * Under this window width Wheel and Engine fold at a side station even on a wide console (9.4a):
 * the station card needs about 620 px, and the two side blocks of a wider window than this have it.
 */
export const FOLD_BELOW_PX = 2040;

/** What the sails strip opens: a Learn entry by id, and the Sails drawer. */
export interface ConsoleHooks {
  openLearn?: (id: string) => void;
  openSails?: () => void;
}

export interface ConsoleView {
  root: HTMLElement;
  /** The block's element: a title row (`.console-title`), then the sections placed in it. */
  slot(id: BlockId): HTMLElement;
  /** The top of the band, for the camera (CSS px, window). The sails strip stands in the chip row. */
  top(): number;
  /** The harbour block (M122): unfolded or folded; not stored, folded at every page load. */
  setHarbourOpen(open: boolean): void;
  harbourOpen(): boolean;
  /** Called after every fold or unfold. */
  onHarbourChange(fn: () => void): void;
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
  const hiddenAtStart: readonly BlockId[] = ['harbour'];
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
  // The sails slot is a strip in the chip row over the band (with the mini-map and the mode,
  // camera and sound chips), not a block of the band.
  const strip = slots.get('sails') as HTMLElement;
  const band = el(
    'div',
    { class: 'console-band' },
    BLOCK_IDS.filter((id) => id !== 'sails').map((id) => slots.get(id) as HTMLElement),
  );
  const root = el(
    'section',
    { class: 'console', 'data-testid': 'console', 'aria-label': t('console.label') },
    [band],
  );
  view.append(root);
  // The strip stands first in the chip row: free room between the mini-map and the chips is its.
  const chipRow = view.querySelector('.view-bottom');
  if (chipRow) chipRow.prepend(strip);
  else view.append(strip);

  // The strip: one button per sail with its state in words, and More (the Sails drawer).
  const sailButtons = new Map<string, HTMLButtonElement>();
  const more = el(
    'button',
    { type: 'button', class: 'sails-more', 'data-testid': 'sails-strip-more' },
    [t('sails.more')],
  );
  more.addEventListener('click', () => hooks.openSails?.());
  strip.append(more);
  /** A strip with no room for the sail names shows the state words only. */
  const fit = () => {
    if (strip.hidden) return;
    delete strip.dataset.compact;
    if (strip.scrollWidth > strip.clientWidth + 1) strip.dataset.compact = 'true';
  };
  let changed = false;
  const refreshStrip = (state: Parameters<typeof sailsStatus>[0]) => {
    changed = false;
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
      if (nameNode && nameNode.textContent !== entry.name) {
        nameNode.textContent = entry.name;
        changed = true;
      }
      if (wordNode && wordNode.textContent !== entry.word) {
        wordNode.textContent = entry.word;
        changed = true;
      }
      button.setAttribute('aria-label', `${entry.name}: ${entry.word}`);
    }
    // A button list in order of the sails.
    for (const entry of list) strip.insertBefore(sailButtons.get(entry.sail) as HTMLElement, more);
    // Only a new word can change the width (the check reads the layout).
    if (changed) fit();
  };
  store.subscribe(refreshStrip);
  refreshStrip(store.getState());

  // The harbour block: folded at every load. The band's `data-harbour` (none, folded, open) is what
  // the CSS reads for the column's width; a hidden slot (no harbour on the boat) is `none`.
  const harbourSlot = slots.get('harbour') as HTMLElement;
  let harbourIsOpen = false;
  const harbourListeners: (() => void)[] = [];
  const setHarbourOpen = (open: boolean) => {
    if (harbourIsOpen === open) return;
    harbourIsOpen = open;
    syncHarbour();
    for (const fn of harbourListeners) fn();
  };

  // Strips. Wheel and Engine fold while the captain is at Port or Starboard in Realistic (9.4a):
  // the room goes to the station card; a tap walks back to the helm. The unfolded harbour gear
  // also folds the other blocks where they do not fit beside it (owner, after M122): Wheel and
  // Engine under FOLD_BELOW_PX, and on a narrow console the line card too, so the harbour gear
  // takes the band. A tap on any strip then folds the harbour gear again.
  const folds: { id: BlockId; slot: HTMLElement; button: HTMLButtonElement }[] = [];
  for (const id of ['port', 'wheel', 'engine'] as const) {
    const slot = slots.get(id) as HTMLElement;
    const name =
      id === 'port' ? t('console.lines') : t(id === 'wheel' ? 'wheel.title' : 'engine.title');
    const button = el(
      'button',
      { type: 'button', class: 'console-fold', 'data-testid': `${id}-fold`, hidden: '' },
      [name],
    );
    button.addEventListener('click', () => {
      if (harbourIsOpen) setHarbourOpen(false);
      if (id !== 'port' && atLineStation(store.getState())) {
        store.dispatch({ type: 'realistic', action: { type: 'station', station: 'helm' } });
      }
    });
    slot.append(button);
    folds.push({ id, slot, button });
  }
  const syncFold = (state: AppState) => {
    const here = atLineStation(state);
    const viewport = layout.viewport();
    const onConsole = viewport.mode === 'console';
    const short = viewport.console === 'narrow' || viewport.width < FOLD_BELOW_PX;
    const atStation = onConsole && here !== null && short;
    const squeezed = onConsole && harbourIsOpen && !harbourSlot.hidden && short;
    const folded = atStation || squeezed;
    root.dataset.folded = String(folded);
    root.dataset.squeezed = String(squeezed);
    if (here) root.dataset.station = here;
    else delete root.dataset.station;
    for (const { id, slot, button } of folds) {
      const on = id === 'port' ? squeezed && viewport.console === 'narrow' : folded;
      slot.dataset.folded = String(on);
      button.hidden = !on;
      const name = button.textContent ?? '';
      button.setAttribute(
        'aria-label',
        squeezed ? t('console.foldHarbour', { name }) : t('console.fold', { name }),
      );
    }
  };
  store.subscribe(syncFold);

  const syncHarbour = () => {
    const state = harbourSlot.hidden ? 'none' : harbourIsOpen ? 'open' : 'folded';
    if (band.dataset.harbour !== state) band.dataset.harbour = state;
    harbourSlot.dataset.open = String(harbourIsOpen && !harbourSlot.hidden);
    syncFold(store.getState());
  };
  syncHarbour();
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(syncHarbour).observe(harbourSlot, {
      attributes: true,
      attributeFilter: ['hidden'],
    });
  }

  const apply = () => {
    syncFold(store.getState());
    const onConsole = layout.viewport().mode === 'console';
    root.hidden = !onConsole;
    strip.hidden = !onConsole;
    fit();
  };
  layout.onChange(apply);
  apply();
  window.addEventListener('resize', fit);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(fit).observe(view);
  }

  return {
    root,
    slot: (id) => slots.get(id) as HTMLElement,
    top: () => band.getBoundingClientRect().top,
    setHarbourOpen,
    harbourOpen: () => harbourIsOpen,
    onHarbourChange: (fn) => harbourListeners.push(fn),
  };
}
