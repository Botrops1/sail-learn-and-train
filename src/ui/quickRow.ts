import type { AppState, Store } from '../app/store';
import { el } from './dom';
import { t } from './i18n';
import { nameOf } from './learnTab';
import type { Sheet } from './sheet';
import { setText } from './stepper';

/**
 * The quick row in the sheet's head (PHASE5_SPEC 8.5, M170): what the sheet shows at its lowest
 * height, under the handle: one line with a button that opens the list of parts or of exercises,
 * or the open entry with a Read button. Sail has no such height (M174). CSS alone shows it at peek
 * (`.quick-row` is `display: none` otherwise).
 */
export function createQuickRow(head: HTMLElement, store: Store, sheet: Sheet): void {
  const hint = el('p', { class: 'quick-hint', 'data-testid': 'quick-hint' });
  const name = el('span', { class: 'quick-name', 'data-testid': 'quick-name' });
  const read = el(
    'button',
    { type: 'button', class: 'action-button quick-read', 'data-testid': 'quick-read' },
    [t('quick.read')],
  );
  read.addEventListener('click', () =>
    sheet.setHeight(store.getState().appMode === 'exercise' ? 'full' : 'half'),
  );
  head.append(el('div', { class: 'quick-row', 'data-testid': 'quick-row' }, [hint, name, read]));

  const render = (state: AppState) => {
    const entry = state.appMode === 'exercise' ? null : state.learn;
    name.hidden = entry === null;
    hint.hidden = entry !== null;
    if (entry !== null) setText(name, nameOf(entry));
    else setText(hint, t(state.appMode === 'exercise' ? 'quick.exercise' : 'quick.learn'));
    setText(read, t(entry !== null ? 'quick.read' : 'quick.list'));
  };
  store.subscribe(render);
  render(store.getState());
}
