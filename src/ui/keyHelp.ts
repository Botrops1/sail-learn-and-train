import { boat, hasFeature } from '../model/boat';
import { el } from './dom';
import { t, type StringKey } from './i18n';
import { layoutModeFor } from './layoutMode';

/** The key list dialog (M101, PHASE_FEEDBACK_SPEC 8.4): opened by H, ? or the Settings row. */
export interface KeyHelp {
  open(): void;
  close(): void;
  toggle(): void;
  isOpen(): boolean;
}

/** The key caps (never translated) and what they do, one row each. */
const ROWS: readonly (readonly [readonly string[], StringKey])[] = [
  [['Space'], 'keys.pause'],
  [['←', '→'], 'keys.steer'],
  [['W', 'S'], 'keys.main'],
  [['R', 'F'], 'keys.jib'],
  [['P'], 'keys.autopilot'],
  [['T'], 'keys.tack'],
  [['↑', '↓'], 'keys.engine'],
  [['A', 'D'], 'keys.bowThruster'],
  [['J', 'L'], 'keys.sternThruster'],
  [['1–4', 'Space', 'Enter'], 'keys.bar'],
  [['Enter'], 'keys.showMe'],
  [['1–7'], 'keys.views'],
  [['M'], 'keys.map'],
  [['V'], 'keys.closeUp'],
  [['B'], 'keys.rewind'],
  [['C'], 'keys.console'],
  [['H', '?'], 'keys.help'],
];

/** The keys that work on the console only (PHASE_DESKTOP_SPEC 6.6). */
const CONSOLE_KEYS: ReadonlySet<StringKey> = new Set<StringKey>([
  'keys.pause',
  'keys.tack',
  'keys.showMe',
  'keys.views',
  'keys.map',
  'keys.closeUp',
  'keys.rewind',
  'keys.console',
]);

/** Whether the boat in use has what a key works (M113: the dinghy has no jib, autopilot or thrusters). */
function keyApplies(text: StringKey, onConsole: boolean): boolean {
  // M123: the step bar is the phone's; on the console Enter presses the step card's Show me.
  if (text === 'keys.bar') return !onConsole;
  if (CONSOLE_KEYS.has(text) && !onConsole) return false;
  if (text === 'keys.jib') return hasFeature('jib');
  if (text === 'keys.autopilot' || text === 'keys.tack') return hasFeature('autopilot');
  if (text === 'keys.engine') return hasFeature('engine');
  if (text === 'keys.bowThruster' || text === 'keys.sternThruster') {
    return boat.hull.thrusters.length > 0;
  }
  return true;
}

/** Made once; the dialog is built each time it opens (as the language dialog is). */
export function createKeyHelp(): KeyHelp {
  let backdrop: HTMLElement | null = null;
  let returnTo: HTMLElement | null = null;
  const inerted: HTMLElement[] = [];

  function close(): void {
    if (!backdrop) return;
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    backdrop = null;
    for (const node of inerted.splice(0)) node.removeAttribute('inert');
    const back = returnTo;
    returnTo = null;
    if (back?.isConnected) back.focus();
  }
  function onKey(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    event.preventDefault();
    close();
  }

  function open(): void {
    if (backdrop) return;
    returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const list = el('dl', { class: 'key-list' });
    const onConsole = layoutModeFor(innerWidth, innerHeight) === 'console';
    for (const [caps, text] of ROWS.filter(([, key]) => keyApplies(key, onConsole))) {
      list.append(
        el(
          'dt',
          {},
          caps.map((cap) => el('kbd', {}, [cap])),
        ),
        el('dd', {}, [t(text)]),
      );
    }
    const closeButton = el(
      'button',
      { type: 'button', class: 'exercise-button', 'data-testid': 'key-help-close' },
      [t('settings.close')],
    );
    closeButton.addEventListener('click', close);
    const card = el(
      'div',
      {
        class: 'welcome-card language-card key-help-card',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'key-help-title',
        'data-testid': 'key-help',
      },
      [
        el('h2', { class: 'welcome-title', id: 'key-help-title' }, [t('keys.title')]),
        list,
        el('p', { class: 'hint' }, [t('keys.noteRopes')]),
        el('p', { class: 'hint' }, [t(onConsole ? 'keys.noteDemo' : 'keys.noteOff')]),
        closeButton,
      ],
    );
    const overlay = el('div', { class: 'welcome-backdrop', 'data-testid': 'key-help-backdrop' }, [
      card,
    ]);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close();
    });
    backdrop = overlay;
    document.body.append(overlay);
    for (const node of Array.from(document.body.children)) {
      if (node !== overlay && node instanceof HTMLElement && !node.hasAttribute('inert')) {
        node.setAttribute('inert', '');
        inerted.push(node);
      }
    }
    document.addEventListener('keydown', onKey, true);
    closeButton.focus({ preventScroll: true });
  }

  return {
    open,
    close,
    toggle: () => (backdrop ? close() : open()),
    isOpen: () => backdrop !== null,
  };
}
