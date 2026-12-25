import { activityOf } from '../app/activity';
import type { AppState, Store } from '../app/store';
import { createChipCard, type ChipCard } from './chipCard';
import { el } from './dom';
import { t } from './i18n';
import type { LayoutShell } from './layout';

export interface ModeChip extends ChipCard {
  /** Fits the chip together with the strip beside it; `strip` fits that one and says whether it had room. */
  fitWith(strip: () => boolean): void;
}

/**
 * The mode chip (PHASE5_SPEC 8.5; M52, PHASE8_SPEC 10.2): first in the chip row, with or without
 * WebGL. A tap opens the mode card, whose body holds the one mode picker (`panel.ts` puts it
 * there). The label reads the activity, and for Sail freely the controls too ("Sail freely ·
 * Easy"; M124, PHASE_CONSOLE_SPEC 12.6), on both console widths; on a phone the chip is hidden
 * (the Mode tab does its job). Where "Sail freely · Realistic" does not fit (a narrow console in
 * German or Russian, issue #318), the label reads the controls alone; the aria label and the card
 * keep the full name. The sails strip beside it goes first: before it would leave out more than
 * the sails' names, the chip takes its short label. Returns the card.
 */
export function createModeChip(row: HTMLElement, store: Store, layout: LayoutShell): ModeChip {
  const label = el('span', { class: 'chip-label' });
  const chip = el(
    'button',
    { type: 'button', class: 'view-chip mode-chip', 'data-testid': 'mode-chip' },
    [label, el('span', { class: 'chip-caret', 'aria-hidden': 'true' }, ['▾'])],
  );
  row.prepend(chip);
  const card = createChipCard(chip, t('mode.label'), 'mode-card', 'mode-card-title');

  let fitStrip = () => true;
  const sync = () => {
    const state = store.getState();
    const name = modeName(state);
    if (label.textContent !== name) label.textContent = name;
    delete chip.dataset.short;
    chip.setAttribute('aria-label', t('mode.chip', { name }));
    // Measured only while the chip shows (on a phone it is hidden). The short label keeps its
    // width (`data-short`, style.css).
    const room = fitStrip();
    if (chip.offsetParent !== null && (!room || label.scrollWidth > label.clientWidth)) {
      const short = modeShortName(state);
      if (short !== name) {
        label.textContent = short;
        chip.dataset.short = 'true';
        fitStrip();
      }
    }
  };
  // The row's width changes with the window and the sails strip beside it; fit the label again
  // after the frame (not inside the observer, whose own size change would loop).
  let fitQueued = false;
  new ResizeObserver(() => {
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(() => {
      fitQueued = false;
      sync();
    });
  }).observe(row);
  store.subscribe((state, previous) => {
    if (
      state.appMode !== previous.appMode ||
      state.settings.ropesMode !== previous.settings.ropesMode
    )
      sync();
  });
  // A layout change closes the card and changes the label.
  let kind = `${layout.viewport().mode}${layout.viewport().console}`;
  layout.onChange((viewport) => {
    sync();
    const now = `${viewport.mode}${viewport.console}`;
    if (now !== kind) card.close(false);
    kind = now;
  });
  sync();
  return {
    ...card,
    fitWith(strip) {
      fitStrip = strip;
      sync();
    },
  };
}

/**
 * The mode's name as the chip, the phone's Mode tab and the Mode section read it (12.10a item 1):
 * "Learn", "Exercise", or "Sail freely · Easy".
 */
export function modeName(state: Pick<AppState, 'appMode' | 'settings'>): string {
  const activity = activityOf(state.appMode);
  if (activity !== 'sail') return t(`activity.${activity}`);
  return t('mode.sailWith', {
    activity: t('activity.sail'),
    controls: t(`controls.${state.settings.ropesMode}`),
  });
}

/** The short form where the full name does not fit: the controls alone for Sail freely ("Easy"). */
export function modeShortName(state: Pick<AppState, 'appMode' | 'settings'>): string {
  const activity = activityOf(state.appMode);
  if (activity !== 'sail') return t(`activity.${activity}`);
  return t(`controls.${state.settings.ropesMode}`);
}
