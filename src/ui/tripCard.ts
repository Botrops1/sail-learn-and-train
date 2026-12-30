import type { AppState, Store } from '../app/store';
import type { TripState } from '../app/trip';
import { PRACTISE, trackLength, worthAgain, type Moment, type PartLog } from '../app/tripLog';
import { readTrips } from '../app/tripMemory';
import { openScene } from '../app/urlSync';
import { area } from '../model/area';
import { boat } from '../model/boat';
import { exerciseDef } from '../model/exercises';
import { TRIPS, type TripDef } from '../model/trips';
import { captainSpeaks } from './captainBubble';
import { clockTime } from './clockPanel';
import { el } from './dom';
import { exerciseTextHere } from './exercisePlaces';
import { loadExercise } from './exercisePanel';
import { t, type StringKey } from './i18n';
import { setText } from './stepper';

/** One nautical mile; shorter parts say nothing about it. */
const NM_M = boat.physics.constants.knotMps * 3600;
const MILES_FROM_M = 200;
const KEPT_MS = 30 * 60_000;

const button = (testId: string, className = '') =>
  el('button', { type: 'button', class: className, 'data-testid': testId });

const partText = (trip: TripDef, id: string, what: 'title' | 'plan' | 'go', values = {}): string =>
  t(`trip.${trip.id}.${id}.${what}` as StringKey, values);

/** What the card says while the anchor does not hold: more where the captain does not speak. */
export const notHeldKey = (state: AppState): StringKey =>
  captainSpeaks(state) ? 'trip.notHeld' : 'trip.notHeld.alone';

/**
 * The day out's card (PHASE_DAYOUT_SPEC 4.1), at the right of the view above the console: before
 * each part the captain's plan and one button, on the way a slim strip with the part, the switch
 * for the fast time and the way out. Not in the upright phone layout.
 */
export function createTripCard(view: HTMLElement, store: Store): void {
  const step = el('p', { class: 'trip-step' });
  const title = el('h2', { class: 'trip-title', tabindex: '-1', 'aria-live': 'polite' });
  const now = el('p', { class: 'trip-now' });
  const plan = el('p', { class: 'trip-plan', 'data-testid': 'trip-plan', 'aria-live': 'polite' });
  const quickBox = el('input', { type: 'checkbox', 'data-testid': 'trip-quick' });
  const running = el('span', { class: 'trip-running' });
  const quick = el('div', { class: 'trip-quick' }, [
    el('label', {}, [quickBox, el('span', {}, [t('trip.quick')])]),
    running,
  ]);
  const book = button('trip-logbook', 'trip-go');
  book.append(t('logbook.open'));
  book.addEventListener('click', () => askLogbook());
  const go = button('trip-go', 'trip-go');
  const stop = button('trip-stop', 'trip-stop');
  const notes = el('div', { class: 'trip-notes', 'data-testid': 'trip-notes' });
  const words = el('div', { class: 'trip-text' }, [plan, notes]);
  const card = el('section', { class: 'trip-card', 'data-testid': 'trip-card', hidden: '' }, [
    step,
    title,
    now,
    words,
    quick,
    el('div', { class: 'trip-buttons' }, [go, book, stop]),
  ]);
  go.addEventListener('click', () => store.dispatch({ type: 'trip', command: 'go' }));
  stop.addEventListener('click', () => {
    store.dispatch({ type: 'trip', command: 'stop' });
    view.querySelector<HTMLElement>('[data-testid="menu-goal"]')?.focus();
  });
  quickBox.addEventListener('change', () =>
    store.dispatch({ type: 'trip', command: { quick: quickBox.checked } }),
  );
  view.append(card);

  let shown: TripState | null = null;
  let noted: PartLog | null = null;

  const show = (state: AppState, trip: TripState) => {
    const { def, phase } = trip;
    const part = def.parts[trip.part];
    const name = t(`trip.${def.id}.name` as StringKey);
    const id = part?.id ?? 'end';
    const until = part?.until ?? '';
    const open = phase === 'plan' || phase === 'end';
    // A trip of one part counts nothing.
    const several = def.parts.length > 1;
    card.dataset.phase = phase;
    setText(
      step,
      part && several ? t('trip.step', { name, n: trip.part + 1, of: def.parts.length }) : name,
    );
    step.hidden = !open;
    const heading = partText(def, id, 'title');
    setText(
      title,
      open || !several ? heading : `${trip.part + 1}/${def.parts.length} · ${heading}`,
    );
    now.hidden = !open;
    // At anchor the hours only pass while it holds.
    const held = until === '' || state.anchor.phase === 'set';
    // On the way neither: then the strip has no empty row.
    words.hidden = phase === 'sail';
    setText(
      plan,
      phase === 'wait'
        ? t('trip.waiting', { until })
        : held
          ? partText(def, id, 'plan')
          : t(notHeldKey(state)),
    );
    const known = open ? (trip.log ?? keptLog(state, trip)) : null;
    const log = known && known.moments.length > 0 ? known : null;
    notes.hidden = log === null;
    if (log && log !== noted) notes.replaceChildren(...partNotes(store, log));
    noted = log;
    quick.hidden = phase !== 'sail';
    quickBox.checked = trip.quick;
    setText(running, trip.fast ? t('trip.running', { x: state.settings.timeScale }) : '');
    go.hidden = phase !== 'plan';
    book.hidden = phase !== 'end';
    go.disabled = !held;
    if (part) setText(go, partText(def, id, 'go', { until }));
    setText(stop, t(phase === 'end' ? 'trip.close' : open ? 'trip.stop' : 'trip.stopShort'));
    // The short word stands alone: what it ends is said for a screen reader.
    stop.setAttribute('aria-label', t(phase === 'end' ? 'trip.close' : 'trip.stop'));
  };

  const sync = (state: AppState, previous?: AppState) => {
    const { trip } = state;
    if (trip === null) {
      if (shown !== null) card.hidden = true;
      shown = null;
      return;
    }
    if (trip.phase !== 'sail' && !now.hidden) {
      const kn = Math.round(state.controls.ctl_wind_speed);
      setText(now, t('trip.now', { time: clockTime(state.clock.utcMs), kn }));
    }
    if (
      shown === trip &&
      state.anchor === previous?.anchor &&
      state.settings === previous.settings
    ) {
      return;
    }
    // The button that was pressed goes away: the keyboard stays in the card.
    const inside = card.contains(document.activeElement);
    const turned = shown !== null && (shown.phase !== trip.phase || shown.part !== trip.part);
    shown = trip;
    show(state, trip);
    card.hidden = false;
    if (inside && turned) title.focus();
  };
  store.subscribe(sync);
  sync(store.getState());
}

/** After the page was loaded again: the notes of the part before, when that was a moment ago. */
function keptLog(state: AppState, trip: TripState): PartLog | null {
  const before = trip.def.parts[trip.part - 1];
  const log = before && readTrips()[before.id];
  const endMs = log?.moments.at(-1)?.utcMs ?? 0;
  return log && Math.abs(state.clock.utcMs - endMs) < KEPT_MS ? log : null;
}

export const momentText = ({ kind, ok, kn, n, bad }: Moment): string =>
  t(`trip.log.${kind}.${ok ? 'ok' : 'again'}` as StringKey, { kn, n, bad });

/** Null: she hardly moved. */
export function milesText(length: { allM: number; engineM: number }): string | null {
  const { allM, engineM } = length;
  if (allM <= MILES_FROM_M) return null;
  const miles = (m: number) => (m / NM_M).toFixed(1);
  return t('trip.log.miles', { nm: miles(allM), engine: miles(engineM) });
}

/** How the part that is over went: a line for each moment, the miles, and one thing to repeat. */
function partNotes(store: Store, { moments, track }: PartLog): HTMLElement[] {
  const lines = [...moments]
    .sort((a, b) => a.utcMs - b.utcMs)
    .map((moment) => el('li', { 'data-ok': String(moment.ok) }, [momentText(moment)]));
  const miles = milesText(trackLength(track));
  if (miles) lines.push(el('li', {}, [miles]));
  const worth = worthAgain(moments);
  const def = exerciseDef((worth && PRACTISE[worth.kind]) ?? '');
  const again: HTMLElement[] = [];
  if (def) {
    const { title } = exerciseTextHere(def.id, def.ropes);
    const open = button('trip-again', 'trip-again');
    open.append(t('trip.log.again', { title }));
    open.addEventListener('click', () => loadExercise(store, def.id, def.ropes));
    again.push(open);
  }
  return [el('h3', {}, [t('trip.log.title')]), el('ul', {}, lines), ...again];
}

/** Opens the logbook page (`createLogbook`). */
let askLogbook: () => void = () => {};
export function onLogbookAsked(open: () => void): void {
  askLogbook = open;
}

/** The trips of the waters she is in: only their chart is here. */
export const tripsHere = (): TripDef[] => TRIPS.filter((trip) => trip.area === area.id);

/** Goes to the start of a part. */
export function openPart(store: Store, partId: string): void {
  const trip = TRIPS.find(({ parts }) => parts.some(({ id }) => id === partId));
  if (!trip) return;
  const mode = store.getState().settings.ropesMode;
  openScene(store, `?ar=${trip.area}&day=${partId}&mode=${mode}`);
}

/** At the top of *Sail to*: the trips, the parts of a longer one, and the logbook. */
export function createTripEntry(store: Store): HTMLElement[] {
  const book = button('open-logbook', 'goal-choice');
  book.append(t('logbook.open'));
  book.addEventListener('click', () => askLogbook());
  const sailed = () => {
    const memory = readTrips();
    book.hidden = !tripsHere().some(({ parts }) => parts.some(({ id }) => id in memory));
  };
  store.subscribe(({ trip }, { trip: before }) => {
    // Once the part that ended is remembered.
    if (trip?.part !== before?.part) queueMicrotask(sailed);
  });
  sailed();
  const entries = TRIPS.map((trip) => {
    const open = (partId: string) => openPart(store, partId);
    const whole = el(
      'button',
      { type: 'button', class: 'goal-choice trip-open', 'data-testid': `trip-${trip.id}` },
      [
        el('span', {}, [
          t(`trip.${trip.id}.name` as StringKey),
          el('span', { class: 'trip-about' }, [t(`trip.${trip.id}.about` as StringKey)]),
        ]),
      ],
    );
    whole.addEventListener('click', () => open((trip.parts[0] as { id: string }).id));
    const ticks: (() => void)[] = [];
    const parts = trip.parts.map((part, i) => {
      const tick = el('span', { class: 'trip-tick', 'aria-hidden': 'true' }, ['✓']);
      const one = el(
        'button',
        { type: 'button', class: 'goal-choice', 'data-testid': `trip-part-${part.id}` },
        [`${i + 1}. ${partText(trip, part.id, 'title')}`, tick],
      );
      ticks.push(() => {
        const done = part.id in readTrips();
        tick.hidden = !done;
        const title = partText(trip, part.id, 'title');
        one.setAttribute('aria-label', done ? t('trip.partDone', { title }) : title);
      });
      one.addEventListener('click', () => open(part.id));
      return one;
    });
    const list = el('details', {}, [el('summary', {}, [t('trip.parts')]), ...parts]);
    list.addEventListener('toggle', () => ticks.forEach((sync) => sync()));
    return el('div', { class: 'trip-entry' }, trip.parts.length > 1 ? [whole, list] : [whole]);
  });
  return [...entries, el('div', { class: 'trip-entry' }, [book])];
}
