import type { Store } from '../app/store';
import { el } from './dom';
import { t } from './i18n';
import type { ConsoleView } from './console';

export const HARBOUR_CONTENT_ID = 'console-harbour-content';

/**
 * The harbour block's fold button and its content wrapper (PHASE_CONSOLE_SPEC 10.2, 10.8a item 3).
 * Folded at every page load: a 40 px column with vertical words. Unfolded, the button is the
 * block's title bar and `panel.ts` has put the harbour and anchor sections into the content.
 */
export function createConsoleHarbour(_store: Store, consoleView: ConsoleView): HTMLElement {
  const slot = consoleView.slot('harbour');
  slot.querySelector('.console-title')?.remove();
  const word = el('span', { class: 'harbour-toggle-text' }, [t('harbour.fold')]);
  const arrow = el('span', { class: 'harbour-toggle-arrow', 'aria-hidden': 'true' }, ['▸']);
  const button = el(
    'button',
    {
      type: 'button',
      class: 'harbour-toggle',
      'data-testid': 'harbour-toggle',
      'aria-expanded': 'false',
      'aria-controls': HARBOUR_CONTENT_ID,
    },
    [word, arrow],
  );
  const content = el('div', { id: HARBOUR_CONTENT_ID, class: 'harbour-content' });
  content.hidden = true;
  button.addEventListener('click', () => consoleView.setHarbourOpen(!consoleView.harbourOpen()));
  const sync = () => {
    const open = consoleView.harbourOpen();
    button.setAttribute('aria-expanded', String(open));
    arrow.textContent = open ? '◂' : '▸';
    content.hidden = !open;
  };
  consoleView.onHarbourChange(sync);
  sync();
  slot.append(button, content);
  return slot;
}
