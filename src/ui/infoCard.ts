import type { Store } from '../app/store';
import { el } from './dom';
import { part, quoted, t } from './i18n';
import type { LayoutShell } from './layout';

export interface InfoCardOptions {
  /** True while a drawer with the same kind of text (the console's Learn drawer) is open: the card waits. */
  besideDrawer?: () => boolean;
  /** Opens the entry in the Learn section ("More"; sailing in a place stays as it is), also when it is already open there. */
  showLearn?: (id: string) => void;
}

export interface InfoCard {
  /** Shows or hides the card again (e.g. after a section opened or folded). */
  refresh(): void;
}

/**
 * Tap-to-identify card (PHASE1_SPEC 5.2 and 3, item 9): the part's name, its label as written
 * on the boat (if any) and a one-line explanation from the registry. Closed with × or Escape;
 * tapping the sky closes it too.
 *
 * The console only, side by side from the top: a phone shows a part in Boat (partCard.ts).
 */
export function createInfoCard(
  layout: LayoutShell,
  store: Store,
  options: InfoCardOptions = {},
): InfoCard {
  const name = el('h2', { class: 'card-name' });
  const label = el('p', { class: 'card-label' });
  const short = el('p', { class: 'card-short' });
  const more = el('button', { type: 'button', class: 'card-more', 'data-testid': 'card-more' }, [
    t('card.more'),
  ]);
  more.addEventListener('click', () => {
    const id = store.getState().selection;
    if (!id) return;
    if (options.showLearn) options.showLearn(id);
    else store.dispatch({ type: 'openLearn', id });
  });
  const close = el(
    'button',
    { type: 'button', class: 'card-close', 'aria-label': t('card.close') },
    ['×'],
  );
  const dismiss = () => store.dispatch({ type: 'select', partId: null });
  close.addEventListener('click', dismiss);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && store.getState().selection) dismiss();
  });
  const card = el(
    'section',
    { class: 'info-card', 'data-testid': 'info-card', 'aria-label': t('card.label') },
    [close, el('div', { class: 'card-head' }, [name, label]), short, more],
  );
  const live = el('div', { class: 'info-area', 'aria-live': 'polite' }, [card]);

  layout.view.append(live);
  const render = () => {
    const id = store.getState().selection;
    const info = id ? part(id) : undefined;
    // Owner, PR 144: in Exercises mode the card covers the step line and the wind, so it stays away.
    const inExercise = store.getState().appMode === 'exercise';
    // M171, M174: a phone has the part's own card in Boat (partCard.ts), and none in Sail.
    const onPhone = layout.viewport().mode === 'stacked';
    card.hidden = !info || onPhone || inExercise || Boolean(options.besideDrawer?.());
    if (!info) {
      card.removeAttribute('data-part-id');
      return;
    }
    card.setAttribute('data-part-id', info.id);
    name.textContent = info.name;
    label.hidden = info.boatLabels.length === 0;
    label.textContent = t('card.boatLabel', {
      labels: info.boatLabels.map(quoted).join(', '),
    });
    short.textContent = info.short;
  };
  layout.onChange(render);
  store.subscribe((state, previous) => {
    if (state.selection !== previous.selection || state.appMode !== previous.appMode) render();
  });
  render();
  return { refresh: render };
}
