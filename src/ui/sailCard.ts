import type { PhoneLimits } from '../app/phoneLimits';
import {
  CHOICE_CONTROL,
  needsLargerScreen,
  openWater,
  sailChoices,
  turnBy,
  type SailChoice,
} from '../app/phoneSail';
import type { Action, AppState, Store } from '../app/store';
import { wrap180 } from '../model/angles';
import { boat, hasFeature, isDinghy } from '../model/boat';
import { normalizeWindFrom } from '../model/controls';
import type { Sit } from '../model/dinghy';
import { entryFor } from '../model/panelEntries';
import { PHONE_WINDS } from '../model/wind';
import { isClockWind } from '../model/windModes';
import { el } from './dom';
import { t, type StringKey } from './i18n';
import { createOneSlider } from './oneSlider';
import { controlView } from './ropeControls';
import type { Sheet } from './sheet';
import { setText } from './stepper';
import { relativeText } from './windPanel';

export interface SailCard {
  readonly element: HTMLElement;
  /** Sail is the place shown, or not. */
  setShown(on: boolean): void;
  /** Puts one of the choices in front (the wind in the top line was tapped). */
  choose(choice: SailChoice): void;
}

/** The bar with the three places under the card, CSS px. */
const BAR_PX = 57;
const SITS: readonly Sit[] = ['in', 'side', 'out'];
const CHOICE_NAME: Readonly<Record<SailChoice, StringKey>> = {
  mainsheet: controlView('ctl_mainsheet').name,
  jib: controlView('ctl_jib_sheet').name,
  tiller: controlView('ctl_rudder').name,
  seat: 'dinghy.sit.label',
  wind: 'sail.wind',
};

/**
 * Sail on an upright phone (M174, PHASE_PHONE_SPEC 10): turn her 10° at a tap, and one thing at a
 * time under it: the mainsheet, the jib sheet or the wind (the dinghy: tiller, sheet, where you
 * sit, the wind). The sheet is as tall as this card. Where she needs the engine or the harbour
 * gear, the card says where that is and offers open water.
 */
export function createSailCard(store: Store, sheet: Sheet, limits: PhoneLimits): SailCard {
  const send = (actions: readonly Action[]) => actions.forEach((action) => store.dispatch(action));
  const button = (testId: string, text: string, onClick: () => void, className = 'part-button') => {
    const node = el('button', { type: 'button', class: className, 'data-testid': testId }, [text]);
    node.addEventListener('click', onClick);
    return node;
  };

  // --- Turning -------------------------------------------------------------------------------
  const turnDeg = boat.physics.autopilot.largeStepDeg;
  const turn = (side: -1 | 1) =>
    button(
      side < 0 ? 'sail-turn-port' : 'sail-turn-starboard',
      t(side < 0 ? 'sail.turnPort' : 'sail.turnStarboard', { deg: turnDeg }),
      () => send(turnBy(store.getState(), side)),
      'part-button sail-turn',
    );
  const turns = el('div', { class: 'part-buttons' }, [turn(-1), turn(1)]);

  // --- One thing at a time -------------------------------------------------------------------
  const choices = sailChoices();
  let chosen: SailChoice = 'mainsheet';
  const tabs = choices.map((choice) => {
    const node = button(`sail-choice-${choice}`, t(CHOICE_NAME[choice]), () => choose(choice), '');
    return { choice, node };
  });
  const segments = el(
    'div',
    { class: 'sail-choices', role: 'group', 'aria-label': t('sail.choices') },
    tabs.map(({ node }) => node),
  );
  const sliders = choices.flatMap((choice) => {
    const control = CHOICE_CONTROL[choice];
    if (!control) return [];
    const slider = createOneSlider(store, control, 'sail');
    return [
      { choice, slider, box: el('div', { class: 'part-slider' }, [slider.top, slider.line]) },
    ];
  });

  const seats = SITS.map((sit) => ({
    sit,
    node: button(
      `sail-sit-${sit}`,
      t(`dinghy.sit.${sit}` as StringKey),
      () => store.dispatch({ type: 'dinghy', command: { kind: 'sit', sit } }),
      '',
    ),
  }));
  const seatBox = el(
    'div',
    { class: 'sail-choices', role: 'group', 'aria-label': t('dinghy.sit.label') },
    seats.map(({ node }) => node),
  );

  // --- The wind ------------------------------------------------------------------------------
  /** A wind that follows a clock sets itself: choosing one by hand makes it steady first. */
  const setWind = (values: { ctl_wind_speed?: number; ctl_wind_dir?: number }) => {
    if (isClockWind(store.getState().windMode.mode)) {
      store.dispatch({ type: 'setWindMode', mode: 'steady' });
    }
    store.dispatch({ type: 'setControls', values });
  };
  const winds = PHONE_WINDS.map(({ id, speedKn }) => {
    const node = el(
      'button',
      { type: 'button', class: 'sail-wind', 'data-testid': `sail-wind-${id}` },
      [el('b', {}, [t(`sail.wind.${id}`)]), el('span', {}, [t('sail.wind.knots', { n: speedKn })])],
    );
    node.addEventListener('click', () => setWind({ ctl_wind_speed: speedKn }));
    return { speedKn, node };
  });
  const windFrom = el('b', { 'data-testid': 'sail-wind-from', 'aria-live': 'polite' });
  const shift = (side: -1 | 1) => {
    const node = button(
      side < 0 ? 'sail-wind-left' : 'sail-wind-right',
      side < 0 ? '↺' : '↻',
      () =>
        setWind({
          ctl_wind_dir: normalizeWindFrom(store.getState().controls.ctl_wind_dir + side * turnDeg),
        }),
      'part-button sail-shift',
    );
    node.setAttribute(
      'aria-label',
      t(side < 0 ? 'sail.wind.anticlockwise' : 'sail.wind.clockwise', { deg: turnDeg }),
    );
    return node;
  };
  const windBox = el('div', { class: 'sail-wind-box' }, [
    el(
      'div',
      { class: 'sail-winds' },
      winds.map(({ node }) => node),
    ),
    el('div', { class: 'sail-from' }, [
      shift(-1),
      el('p', {}, [el('span', {}, [t('sail.wind.from')]), windFrom]),
      shift(1),
    ]),
  ]);

  const note = el('p', { class: 'sail-note', role: 'status', 'data-testid': 'sail-note' });
  const working = el('div', { class: 'sail-working' }, [
    note,
    turns,
    ...sliders.map(({ box }) => box),
    seatBox,
    windBox,
    segments,
  ]);

  // --- What needs a larger screen ------------------------------------------------------------
  const elsewhere = el('div', { class: 'sail-elsewhere', 'data-testid': 'sail-elsewhere' }, [
    el('h2', { class: 'watch-title' }, [t('sail.elsewhere.title')]),
    el('p', { class: 'part-short' }, [t('sail.elsewhere.text')]),
    button(
      'sail-open-water',
      t('sail.elsewhere.go'),
      () => send(openWater(store.getState())),
      'part-button sail-main',
    ),
  ]);

  const element = el(
    'section',
    { class: 'sail-card', 'data-testid': 'sail-card', 'aria-label': t('place.sail'), hidden: '' },
    [working, elsewhere],
  );

  let shown = false;
  const fit = () => {
    if (shown) sheet.setFit(element.offsetHeight + BAR_PX);
  };

  function refresh(state: AppState): void {
    if (!shown) return;
    const away = needsLargerScreen(state);
    working.hidden = away;
    elsewhere.hidden = !away;
    const told = limits.told();
    note.hidden = told === null;
    if (told) setText(note, t(`sail.told.${told}`));
    for (const { choice, node } of tabs)
      node.setAttribute('aria-pressed', String(choice === chosen));
    for (const { choice, slider, box } of sliders) {
      box.hidden = choice !== chosen;
      if (choice === chosen) slider.refresh(state);
    }
    seatBox.hidden = chosen !== 'seat';
    if (isDinghy()) {
      for (const { sit, node } of seats) {
        node.setAttribute('aria-pressed', String(state.dinghy.sit === sit));
      }
    }
    windBox.hidden = chosen !== 'wind';
    turns.hidden = chosen === 'wind' || !hasFeature('autopilot');
    if (chosen === 'wind') {
      for (const { speedKn, node } of winds) {
        node.setAttribute('aria-pressed', String(state.controls.ctl_wind_speed === speedKn));
      }
      setText(windFrom, relativeText(wrap180(state.controls.ctl_wind_dir - state.boat.headingDeg)));
    }
  }

  function choose(choice: SailChoice): void {
    if (!choices.includes(choice)) return;
    chosen = choice;
    limits.read();
    refresh(store.getState());
  }

  new ResizeObserver(fit).observe(element);
  store.subscribe((state, previous) => {
    // A sheet or the tiller tapped on the boat comes to the front.
    if (state.selection !== previous.selection) {
      const control = entryFor(state.selection)?.controlId;
      const choice = choices.find((one) => control && CHOICE_CONTROL[one] === control);
      if (choice) chosen = choice;
    }
    refresh(state);
  });

  return {
    element,
    choose,
    setShown(on) {
      if (on === shown) return;
      shown = on;
      element.hidden = !on;
      if (on) {
        refresh(store.getState());
        fit();
      } else sheet.setFit(null);
    },
  };
}
