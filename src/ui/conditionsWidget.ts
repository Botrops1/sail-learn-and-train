import type { Store } from '../app/store';
import { compassDeg } from '../model/angles';
import { el } from './dom';
import { t } from './i18n';
import type { ConsoleMenu } from './consoleMenu';
import { drawWindDial } from './windPanel';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** The widget's picture colours: the instrument card's own (light) look (owner, after M122). */
const COLOURS = {
  ring: 'rgb(23 34 43 / 0.3)',
  north: 'var(--muted)',
  arrow: 'var(--accent)',
  boat: 'var(--text)',
};

let setupOn = false;
const setupListeners: (() => void)[] = [];

/** True while the Conditions drawer's Set up toggle is on (the controls then work). */
export function conditionsSetupOn(): boolean {
  return setupOn;
}

/** Called when Set up turns on or off. */
export function onConditionsSetupChange(fn: () => void): void {
  setupListeners.push(fn);
}

function setSetup(on: boolean): void {
  if (setupOn === on) return;
  setupOn = on;
  for (const fn of setupListeners) fn();
}

/**
 * The Conditions drawer's header toggle "Set up" (`conditions-setup`). Off while the drawer
 * opens; closing the drawer turns it off. While an exercise is loaded it is disabled: the
 * exercise's own lock stands (10.8a, item 1).
 */
export function createConditionsSetup(
  store: Store,
  getMenu: () => ConsoleMenu | undefined,
): HTMLElement {
  const toggle = el(
    'button',
    {
      type: 'button',
      class: 'conditions-setup',
      'data-testid': 'conditions-setup',
      'aria-pressed': 'false',
    },
    [t('conditions.setup')],
  );
  toggle.addEventListener('click', () => setSetup(!setupOn));
  onConditionsSetupChange(() => toggle.setAttribute('aria-pressed', String(setupOn)));
  const sync = () => {
    toggle.disabled = store.getState().exercise !== null;
  };
  store.subscribe(sync);
  sync();
  queueMicrotask(() =>
    getMenu()?.onChange((id) => {
      if (id !== 'conditions') setSetup(false);
    }),
  );
  return toggle;
}

/**
 * The wind compass (PHASE_CONSOLE_SPEC 10.4): the wind dial's picture with the true wind in the
 * middle. It stands inside the instrument card at the top left, at its right end (owner, after
 * M122; app.ts puts it there). A click opens the Conditions drawer, a second one closes it.
 */
export function createConditionsWidget(store: Store, menu: ConsoleMenu): HTMLElement {
  const picture = document.createElementNS(SVG_NS, 'svg');
  picture.setAttribute('class', 'conditions-picture');
  picture.setAttribute('aria-hidden', 'true');
  const speed = el('span', { class: 'conditions-speed', 'data-testid': 'conditions-widget-speed' });
  const button = el(
    'button',
    {
      type: 'button',
      class: 'conditions-widget',
      'data-testid': 'conditions-widget',
      'data-target': 'wind',
      'aria-expanded': 'false',
      'aria-controls': 'console-drawer',
    },
    [picture, speed],
  );
  button.hidden = true;

  let shown = '';
  const refresh = () => {
    const state = store.getState();
    drawWindDial(picture, state, COLOURS);
    const kn = Math.round(state.wind.twsKn);
    const deg = Math.round(compassDeg(state.wind.dirDeg)) % 360;
    const text = t('conditions.speed', { kn });
    if (text !== speed.textContent) speed.textContent = text;
    const label = t('conditions.widget', { kn, deg });
    if (label !== shown) {
      shown = label;
      button.setAttribute('aria-label', label);
    }
  };
  store.subscribe(refresh);
  refresh();

  button.addEventListener('click', () => {
    if (menu.openId() === 'conditions') menu.close();
    else menu.open('conditions');
  });
  menu.onChange((id) => button.setAttribute('aria-expanded', String(id === 'conditions')));
  return button;
}
