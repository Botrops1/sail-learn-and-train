import type { Action, AppState, Store } from '../app/store';
import { boat, boatHasControl, hasFeature } from '../model/boat';
import { snapControl, type ControlId } from '../model/controls';
import { CAMERA_PRESETS } from '../model/settings';
import { overlayOpen } from './chipMenu';
import { isTypingTarget } from './dom';
import { helmCovered } from './helmAway';
import type { KeyHelp } from './keyHelp';
import { layoutModeFor } from './layoutMode';

/**
 * Keys on a computer (M101, PHASE_FEEDBACK_SPEC 8): ← → steer, W / S the mainsheet, R / F the
 * jib sheet, P the autopilot, ↑ ↓ the engine lever (while the engine runs), H or ? the key list; on
 * the console also Space for Pause, T for Tack, M for the map, V for the close-up window, B to go
 * back in time, 1–7 for the views and C for the
 * controls away or back (PHASE_DESKTOP_SPEC 6.6). Every key does what a button already does; A, D,
 * J and L stay the thruster keys (`thrusterPanel.ts`).
 */
export type KeyResult = Action | 'help' | 'console' | 'pause' | 'map' | 'closeUp' | 'rewind' | null;

/** The views in the camera menu's order: 1 is the first (the console only; a phone's bar has 1–4). */
const VIEW_KEY = /^(?:Digit|Numpad)([1-9])$/;

const SHEET_KEYS: Record<string, readonly [ControlId, 1 | -1]> = {
  KeyW: ['ctl_mainsheet', -1],
  KeyS: ['ctl_mainsheet', 1],
  KeyR: ['ctl_jib_sheet', -1],
  KeyF: ['ctl_jib_sheet', 1],
};

/** What a key press does, or null. Pure: reads the state, dispatches nothing. */
export function keyAction(
  code: string,
  key: string,
  shift: boolean,
  state: AppState,
  onConsole = false,
): KeyResult {
  const helpKey = code === 'KeyH' || key === '?';
  if (helpKey) return 'help';
  // The controls at the foot of the page, away and back: also while the app plays an exercise.
  if (code === 'KeyC') return onConsole ? 'console' : null;
  // Time and the view work also while the app plays an exercise, as their buttons do.
  if (onConsole && code === 'Space') return 'pause';
  if (onConsole && code === 'KeyM') return 'map';
  if (onConsole && code === 'KeyV') return 'closeUp';
  if (onConsole && code === 'KeyB') return 'rewind';
  const view = onConsole ? VIEW_KEY.exec(code) : null;
  if (view) {
    const preset = CAMERA_PRESETS[Number(view[1]) - 1];
    // The view she has already is chosen too: it takes the close-up out of the large view.
    if (preset === undefined) return null;
    return { type: 'setCameraPreset', preset };
  }
  const run = state.exercise;
  // The app is playing an exercise for the learner: no key but the help key acts.
  if (run !== null && run.demo !== null) return null;

  const step = state.settings.step;
  const setControl = (id: ControlId, direction: 1 | -1): Action | null => {
    const value = snapControl(id, state.controls[id] + direction * step, step);
    return value === state.controls[id] ? null : { type: 'setControls', values: { [id]: value } };
  };

  if (code === 'ArrowLeft' || code === 'ArrowRight') {
    // In an exercise the phone's step bar owns ← and →; the console has no bar (PHASE_CONSOLE_SPEC 11.6).
    if (run !== null && !onConsole) return null;
    const direction = code === 'ArrowLeft' ? -1 : 1;
    if (state.autopilot.mode !== 'off') {
      const { smallStepDeg, largeStepDeg } = boat.physics.autopilot;
      const deg = shift ? largeStepDeg : smallStepDeg;
      return { type: 'autopilot', command: { turnDeg: direction * deg } };
    }
    return setControl('ctl_rudder', direction);
  }

  const sheet = SHEET_KEYS[code];
  if (sheet) {
    // In Realistic ropes the sheets are worked at the winches; a boat without that rope has no key.
    if (state.settings.ropesMode !== 'easy' || !boatHasControl(sheet[0])) return null;
    return setControl(sheet[0], sheet[1]);
  }

  if (code === 'ArrowUp' || code === 'ArrowDown') {
    // The engine lever, one step a press: ahead up, astern down. Only while she runs and, in
    // Realistic ropes, while the captain stands at the helm.
    if (!hasFeature('engine') || !state.engine.running || helmCovered(state)) return null;
    const lever = Math.max(
      -100,
      Math.min(100, state.engine.leverPct + (code === 'ArrowUp' ? step : -step)),
    );
    return lever === state.engine.leverPct
      ? null
      : { type: 'engine', command: { leverPct: lever } };
  }

  if (code === 'KeyP') {
    if (!hasFeature('autopilot')) return null;
    if (helmCovered(state)) return null;
    return { type: 'autopilot', command: state.autopilot.mode === 'off' ? 'heading' : 'off' };
  }

  if (code === 'KeyT' && onConsole) {
    // As the Tack button: the autopilot turns her, so it must be steering.
    if (!hasFeature('autopilot') || helmCovered(state)) return null;
    if (state.boat.mode === 'held' || state.autopilot.mode === 'off') return null;
    return { type: 'autopilot', command: 'tack' };
  }
  return null;
}

/** What the keys press that is not an action of the store. */
export interface KeyTargets {
  toggleConsole(): void;
  toggleCloseUp(): void;
  goBack(): void;
  /** Presses the time widget's button: Pause, Resume or Carry on, whichever it shows. */
  pressPause(): void;
  /** Opens the map, or goes back to the view it was opened from; null without the 3D view. */
  toggleMap: (() => void) | null;
}

/** Keys that act once a press, however long they are held. */
const ONCE = new Set(['KeyP', 'KeyT', 'KeyC', 'KeyM', 'KeyV', 'KeyB', 'Space']);

/** What the browser itself presses with Space. */
const PRESSED_BY_SPACE = 'button, a[href], summary, [role="button"], [role="tab"]';

/** A held key acts again after this much real time (milliseconds, tunable). */
const REPEAT_MS = 150;

/** The one `keydown` listener for the keys above; the key list opens and closes with H and ?. */
export function createKeyboard(store: Store, help: KeyHelp, targets: KeyTargets): void {
  const lastActed = new Map<string, number>();
  // Space presses the button the learner went to with Tab, as everywhere; a button that only has
  // the focus because it was clicked does not keep Space from Pause.
  let byTab = false;
  document.addEventListener('pointerdown', () => (byTab = false), true);
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Tab') byTab = true;
    },
    true,
  );
  let spaceTaken = false;
  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (isTypingTarget(event.target)) return;
    // Another handler (the exercise bar's) used the key.
    if (event.defaultPrevented) return;

    const onConsole = layoutModeFor(innerWidth, innerHeight) === 'console';
    const result = keyAction(event.code, event.key, event.shiftKey, store.getState(), onConsole);
    if (result === null) return;
    if (result === 'help') {
      // Another dialog (the welcome card, the language dialog) keeps the key list shut.
      if (document.querySelector('.welcome-backdrop:not([data-testid="key-help-backdrop"])')) {
        return;
      }
      event.preventDefault();
      if (!event.repeat) help.toggle();
      return;
    }
    if (document.querySelector('.welcome-backdrop') !== null || overlayOpen()) return;
    // A focused tab row, slider, menu or drawing keeps its own arrows.
    if (
      (event.code === 'ArrowLeft' ||
        event.code === 'ArrowRight' ||
        event.code === 'ArrowUp' ||
        event.code === 'ArrowDown') &&
      !(event.target === document.body || event.target instanceof HTMLCanvasElement)
    ) {
      return;
    }
    if (
      result === 'pause' &&
      byTab &&
      event.target instanceof Element &&
      event.target.closest(PRESSED_BY_SPACE) !== null
    ) {
      return;
    }
    event.preventDefault();
    if (event.repeat && ONCE.has(event.code)) return;
    if (result === 'console') {
      targets.toggleConsole();
      return;
    }
    if (result === 'closeUp') {
      targets.toggleCloseUp();
      return;
    }
    if (result === 'rewind') {
      targets.goBack();
      return;
    }
    if (result === 'pause') {
      spaceTaken = true;
      targets.pressPause();
      return;
    }
    if (result === 'map') {
      targets.toggleMap?.();
      return;
    }
    if (result.type === 'setCameraPreset' && targets.toggleMap === null) return;
    if (event.repeat) {
      const last = lastActed.get(event.code);
      if (last !== undefined && performance.now() - last < REPEAT_MS) return;
    }
    lastActed.set(event.code, performance.now());
    store.dispatch(result);
  });
  document.addEventListener('keyup', (event) => {
    lastActed.delete(event.code);
    if (event.code !== 'Space' || !spaceTaken) return;
    // Firefox presses a focused button when Space comes up again.
    spaceTaken = false;
    event.preventDefault();
  });
}
