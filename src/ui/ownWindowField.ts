import {
  canInstall,
  inOwnWindow,
  install,
  offlineState,
  onOwnWindowChange,
} from '../app/ownWindow';
import { el } from './dom';
import { t } from './i18n';

/**
 * Settings, on a computer (PHASE_DESKTOP2_SPEC 11): the button that gives the app its own window,
 * where the browser offers it (elsewhere where to find it in the browser's menu), and whether the
 * app already opens without internet.
 */
export function buildOwnWindowField(): HTMLElement {
  const button = el(
    'button',
    { type: 'button', class: 'exercise-button', 'data-testid': 'own-window' },
    [t('ownWindow.button')],
  );
  button.addEventListener('click', () => void install());
  const how = el('p', { class: 'hint', 'data-testid': 'own-window-how' });
  const offline = el('p', { class: 'hint', 'data-testid': 'offline-state', role: 'status' });
  const sync = () => {
    button.hidden = !canInstall();
    how.hidden = inOwnWindow();
    how.textContent = t(canInstall() ? 'ownWindow.hint' : 'ownWindow.menu');
    const state = offlineState();
    offline.hidden = state === 'none';
    offline.textContent = t(state === 'ready' ? 'offline.ready' : 'offline.saving');
  };
  onOwnWindowChange(sync);
  sync();
  return el('div', { class: 'field keys-field console-only' }, [
    el('p', { class: 'field-title' }, [t('ownWindow.title')]),
    how,
    button,
    offline,
  ]);
}
