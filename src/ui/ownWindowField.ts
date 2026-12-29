import {
  canInstall,
  hasOwnWindow,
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
  const how = el('p', { class: 'settings-hint', 'data-testid': 'own-window-how' });
  const offline = el('p', {
    class: 'settings-hint',
    'data-testid': 'offline-state',
    role: 'status',
  });
  const field = el('div', { class: 'settings-row console-only' }, [
    el('div', { class: 'settings-text' }, [
      el('span', { class: 'settings-name' }, [t('ownWindow.title')]),
      how,
      offline,
    ]),
    button,
  ]);
  const sync = () => {
    button.hidden = !canInstall();
    // The browser's menu is described for a computer; a tablet's browser has other words.
    const computer = window.matchMedia('(hover: hover)').matches;
    how.textContent = t(canInstall() ? 'ownWindow.hint' : 'ownWindow.menu');
    const state = offlineState();
    offline.hidden = state === 'none';
    // Beside the button there is room for one line: that the app is saved says more.
    how.hidden = hasOwnWindow() || (canInstall() ? !offline.hidden : !computer);
    field.hidden = button.hidden && how.hidden && offline.hidden;
    offline.textContent = t(state === 'ready' ? 'offline.ready' : 'offline.saving');
  };
  onOwnWindowChange(sync);
  sync();
  return field;
}
