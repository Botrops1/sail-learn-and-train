import type { AppState, Store } from '../app/store';
import { boat, hasFeature } from '../model/boat';
import { createStartStopButton, gearText, leverText, rpmNumber } from './enginePanel';
import { el } from './dom';
import { createHelmAway } from './helmAway';
import { t } from './i18n';
import { setText } from './stepper';
import { createThrusterPair, hasAnyThruster, thrusterStatusText } from './thrusterPanel';

function keyCap(text: string): HTMLElement {
  return el('kbd', { class: 'key-cap' }, [text]);
}

/**
 * The engine block of the console (PHASE_CONSOLE_SPEC 8): a vertical lever, Start / Stop, the rpm
 * and, on a boat that has them, the thruster joysticks, which work whatever the mode. Built only
 * for a boat with an engine; the dinghy's Balance section is placed in the same block by
 * `panel.ts`. It reads the state and dispatches `engine` commands.
 */
export function createConsoleEngine(store: Store): HTMLElement {
  const root = el('div', { class: 'console-engine', 'data-testid': 'console-engine' });
  if (!hasFeature('engine')) {
    root.hidden = true;
    return root;
  }
  const startStop = createStartStopButton(store);
  const rpm = el('span', { class: 'engine-rpm', 'data-testid': 'engine-rpm' });
  const tach = el('span', { class: 'engine-tach', 'data-testid': 'engine-tach' }, [
    rpm,
    el('span', { class: 'engine-unit' }, [t('engine.rpmUnit')]),
  ]);
  const status = el('p', { class: 'engine-status', 'data-testid': 'engine-status' });
  status.id = 'engine-status';
  const value = el('span', { class: 'engine-lever-value', 'data-testid': 'engine-lever-value' });

  const set = (leverPct: number) => {
    const clamped = Math.max(-100, Math.min(100, leverPct));
    if (clamped !== store.getState().engine.leverPct) {
      store.dispatch({ type: 'engine', command: { leverPct: clamped } });
    }
  };
  const nudge = (direction: 1 | -1) => {
    const state = store.getState();
    set(state.engine.leverPct + direction * state.settings.step);
  };
  // A vertical range input: ahead at the top (`vertical-lr` with `rtl` in the CSS).
  const lever = el('input', {
    type: 'range',
    id: 'engine-lever',
    class: 'engine-lever',
    min: '-100',
    max: '100',
    step: '1',
    'data-testid': 'engine-lever',
    'aria-label': t('engine.lever'),
    'aria-orientation': 'vertical',
    'aria-describedby': 'engine-status',
  });
  lever.addEventListener('input', () => set(Number(lever.value)));
  lever.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    nudge(event.key === 'ArrowUp' ? 1 : -1);
  });
  lever.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (event.deltaY !== 0) nudge(event.deltaY < 0 ? 1 : -1);
    },
    { passive: false },
  );

  // What an exercise step outlines (PHASE_CONSOLE_SPEC 11.3): the lever and Start / Stop.
  const column = el('div', { class: 'engine-column', 'data-target': 'engine' }, [
    el('div', { class: 'engine-lever-box' }, [
      el('div', { class: 'engine-lever-row' }, [
        // The neutral band is shaded across the middle of the track (`neutralBandPct` each side).
        el('div', { class: 'engine-lever-track' }, [
          lever,
          el('div', {
            class: 'engine-neutral-band',
            'aria-hidden': 'true',
            style: `top: ${50 - boat.physics.engine.neutralBandPct / 2}%; height: ${boat.physics.engine.neutralBandPct}%`,
          }),
        ]),
        el('div', { class: 'engine-lever-words', 'aria-hidden': 'true' }, [
          el('span', {}, [t('engine.ahead')]),
          el('span', {}, [t('engine.astern')]),
        ]),
      ]),
      el('div', { class: 'engine-lever-text' }, [
        el('span', { class: 'engine-lever-keys' }, [keyCap('↑'), keyCap('↓')]),
        value,
      ]),
    ]),
    el('div', { class: 'engine-side' }, [startStop.button, tach, status, startStop.note]),
  ]);
  // Realistic ropes: until the captain stands at the helm a layer covers the lever, Start / Stop and
  // the thrusters (`display: contents` keeps the block's own layout).
  const helmAway = createHelmAway(store, 'engine', false);
  const controls = el('div', { class: 'engine-controls' }, [column]);
  root.append(controls, helmAway.layer);
  const thrusterStatus = el('p', {
    class: 'thrusters-status',
    'data-testid': 'thrusters-status',
    'aria-live': 'polite',
  });
  if (hasAnyThruster()) {
    controls.append(
      el(
        'div',
        { class: 'engine-thrusters', 'data-testid': 'thrusters-block', 'data-target': 'thrusters' },
        [createThrusterPair(store, 'section'), thrusterStatus],
      ),
    );
  }

  const refresh = (state: AppState) => {
    startStop.update(state);
    const level = String(state.engine.leverPct);
    if (lever.value !== level) lever.value = level;
    setText(value, leverText(state.engine.leverPct));
    setText(rpm, rpmNumber(state.engine.rpm));
    setText(status, gearText(state));
    setText(thrusterStatus, thrusterStatusText(state));
    // How to use them is in Learn and the buttons' labels; the line shows while one works.
    const idle = state.thrusters.bow === 0 && state.thrusters.stern === 0;
    thrusterStatus.classList.toggle('visually-hidden', idle);
    root.dataset.running = String(state.engine.running);
    // The block's title shows a dot and "on" while she runs (CSS reads these).
    const slot = root.closest<HTMLElement>('.console-slot');
    if (slot) {
      slot.dataset.running = String(state.engine.running);
      const title = slot.querySelector<HTMLElement>('.console-title');
      if (title) title.dataset.onLabel = t('engine.on');
    }
    root.dataset.gear = state.engine.gear;
    lever.setAttribute('aria-valuetext', leverText(state.engine.leverPct));
    helmAway.sync(state, controls);
  };
  store.subscribe(refresh);
  refresh(store.getState());
  return root;
}
