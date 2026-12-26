/**
 * Going back in time (PHASE_PRACTISE_SPEC 8): the last two minutes as they were sailed, moment by
 * moment, and sailing on from any of them. The state is never changed in place, so a moment is
 * only a reference to it. Nothing of it is stored. The bar that shows it is `ui/rewindBar.ts`.
 */
import { applyStepSpeed, exercisePauseBlocked, type ExerciseRun } from './exerciseRun';
import { marksOf, type HappenedKind, type Mark, type SheetWords } from './rewindMarks';
import { earlierTrip, slowed } from './trip';
import type { AppState, Store } from './store';
import type { AlertEntry } from '../model/alerts';
import { THRUSTERS_OFF } from '../model/thrusters';

/** Tunable. All seconds are the app's own time: Pause stops it, ×4 runs it four times as fast. */
export const REWIND = {
  keepS: 120,
  everyS: 0.5,
  /** Below this there is nothing worth going back to. */
  leastS: 2,
  /** So long before a mistake the one click goes. */
  beforeMistakeS: 10,
  /** So long the one click is offered. */
  offerS: 30,
  /** She cannot have sailed farther between two moments: she was put there. */
  jumpM: 15,
};

export type MistakeKind = 'gybe' | 'roundUp' | 'capsized' | 'contact' | 'exercise';
export interface Mistake {
  kind: MistakeKind;
  atS: number;
}

/** What the bar marks besides: she tacked, or gybed under control. */
function turnOf(entry: AlertEntry): HappenedKind | null {
  if (entry.kind === 'tack') return 'tack';
  return entry.kind === 'gybe' && !entry.report?.accidental ? 'turned' : null;
}

/** The alerts that a learner would like to undo. */
function mistakeOf(entry: AlertEntry): MistakeKind | null {
  switch (entry.kind) {
    case 'gybe':
      return entry.report?.accidental ? 'gybe' : null;
    case 'contact':
      return entry.severity === 'info' ? null : 'contact';
    case 'roundUp':
    case 'capsized':
      return entry.kind;
    default:
      return null;
  }
}

/** What must stay the same for the moments to be one story. */
function storyOf({ harbour, settings, boat, exercise }: AppState): string {
  const run = exercise ? `${exercise.id} ${exercise.demo} ${exercise.startStep}` : '';
  const { place, layout, traffic } = harbour;
  return [place, layout, traffic, settings.ropesMode, boat.mode, run].join('|');
}

/** Going back is possible: she sails, and an exercise is one the learner is doing. */
export function rewindAllowed(state: AppState): boolean {
  if (state.boat.mode !== 'sailing') return false;
  const run = state.exercise;
  if (run === null) return true;
  if (run.demo !== null || exercisePauseBlocked(state)) return false;
  return run.status === 'running' || run.status === 'mistake' || run.status === 'failed';
}

/**
 * What runs only while a hand holds it is let go: at another moment no hand is there, and nobody
 * would stop it. (The thrusters, the windlass, a winch's button, the handle, a rope by hand.)
 */
export function letGo(state: AppState): AppState {
  const { realistic, anchor } = state;
  const winches = Object.entries(realistic.winches).map(([id, winch]) => [
    id,
    winch.button ? { ...winch, button: false } : winch,
  ]);
  return {
    ...state,
    thrusters: THRUSTERS_OFF,
    anchor: { ...anchor, windlass: 'off' },
    realistic: {
      ...realistic,
      winches: Object.fromEntries(winches) as typeof realistic.winches,
      ease: {},
      pull: null,
      handle: { ...realistic.handle, crank: 0 },
      handleReport: null,
    },
  };
}

/** The run as it was, but its clock and its log go on: a try taken back stays in the summary. */
function runFrom(
  now: ExerciseRun,
  past: ExerciseRun,
  writtenN: number,
  backS: number,
): ExerciseRun {
  // The run's clock goes on, so after a second time it is farther ahead than the boat went back.
  const aheadS = now.elapsedS - past.elapsedS;
  return {
    ...past,
    options: now.options,
    helped: now.helped,
    elapsedS: now.elapsedS,
    stepStartS: past.stepStartS + aheadS,
    settleFromS: now.elapsedS,
    seenAlertN: writtenN,
    lastMistakeS: {},
    mistake: null,
    log: [...now.log, { kind: 'rewind', atS: now.elapsedS, backS, toS: past.elapsedS }],
  };
}

/** The state to sail on from: everything as it was, seen as the learner looks at it now. */
export function rewound(now: AppState, past: AppState): AppState {
  const { written } = now.alerts;
  const state: AppState = {
    ...past,
    settings: slowed(now).settings,
    trip: earlierTrip(past.trip, now.trip),
    camera: now.camera,
    selection: now.selection,
    learn: now.learn,
    appMode: now.appMode,
    // What is undone is not in the list any more; a number is never used twice.
    alerts: { ...past.alerts, written },
    exercise:
      past.exercise &&
      now.exercise &&
      runFrom(now.exercise, past.exercise, written, now.rig.timeS - past.rig.timeS),
  };
  return applyStepSpeed(now, state);
}

export interface Rewind {
  /** Once a frame, after the boat has moved; `words`: what the strip says about the sheets now. */
  frame(words?: SheetWords): void;
  /** So far she can go back now, seconds. */
  lengthS(): number;
  /** The mistake that one click undoes, while it is offered. */
  mistake(): Mistake | null;
  /** The boat shown is not the one of now. */
  browsing(): boolean;
  /** So far back is what shows, seconds. */
  backS(): number;
  /** Stops the time and shows her so many seconds back (0: now). */
  show(backS: number): void;
  /** Back to now, as if nothing had been looked at. */
  cancel(): void;
  /** Time runs on from what shows. */
  sailOn(): void;
  /** What happened in the time that can be gone back, for the bar. */
  marks(): Mark[];
  /** M146: the way that was taken back, moment by moment: the last try. Empty: none. */
  lastTry(): readonly AppState[];
  /** Away with the last try. */
  forgetTry(): void;
}

const NO_WORDS: SheetWords = { main: null, jib: null };

export function createRewind(store: Store): Rewind {
  let moments: AppState[] = [];
  /** What the strip said at each moment, and what happened, for the marks. */
  let said: { atS: number; words: SheetWords }[] = [];
  let happened: { kind: HappenedKind; atS: number }[] = [];
  let lastTry: AppState[] = [];
  let story = '';
  let now: AppState | null = null;
  /** The moment that shows, or null for now itself. */
  let shown: AppState | null = null;
  let mistake: Mistake | null = null;
  let seenN = 0;
  let seenMistake: ExerciseRun['mistake'] = null;
  let backs = 0;

  const backsIn = (run: ExerciseRun | null) =>
    run === null ? 0 : run.log.filter((entry) => entry.kind === 'back').length;
  const forget = (state: AppState) => {
    moments = [];
    said = [];
    happened = [];
    lastTry = [];
    mistake = null;
    story = storyOf(state);
    backs = backsIn(state.exercise);
    seenN = state.alerts.written;
    seenMistake = state.exercise?.mistake ?? null;
  };
  /** That state, looked at as the learner does at this moment: the view, the settings, Learn. */
  const seenAsNow = (state: AppState): AppState => {
    const { camera, settings, selection, learn, appMode } = store.getState();
    return { ...state, camera, settings, selection, learn, appMode };
  };
  const latest = () => moments[moments.length - 1];

  /** The learner sails on from what shows: what came after it is gone. */
  const settle = (state: AppState) => {
    const from = shown;
    if (from !== null && now !== null) {
      const { timeS } = from.rig;
      lastTry = [...moments.filter((one) => one.rig.timeS >= timeS), now];
      said = said.filter(({ atS }) => atS <= timeS);
      happened = happened.filter(({ atS }) => atS <= timeS);
      moments = moments.filter((one) => one.rig.timeS <= timeS);
      mistake = null;
      seenN = state.alerts.written;
      seenMistake = state.exercise?.mistake ?? null;
    }
    now = null;
    shown = null;
  };

  /** Reset and a link begin a new list of messages, or a new track. */
  const begunAnew = (state: AppState, last: AppState) =>
    state.alerts.written < last.alerts.written || state.track.length < last.track.length;
  const jumped = (state: AppState, last: AppState) => {
    const passedS = state.rig.timeS - last.rig.timeS;
    const [east, north] = [
      state.boat.eastM - last.boat.eastM,
      state.boat.northM - last.boat.northM,
    ];
    return passedS < 0 || Math.hypot(east, north) > REWIND.jumpM * Math.max(1, passedS);
  };

  const watch = (state: AppState) => {
    const atS = state.rig.timeS;
    for (const entry of state.alerts.entries) {
      if (entry.n <= seenN) continue;
      const kind = mistakeOf(entry);
      if (kind) mistake = { kind, atS: entry.atS };
      const mark = kind ?? turnOf(entry);
      if (mark) happened.push({ kind: mark, atS: entry.atS });
    }
    seenN = state.alerts.written;
    const coach = state.exercise?.mistake ?? null;
    // The coach often speaks about what the alert has just said: that word is the clearer one.
    const told = mistake !== null && atS - mistake.atS < 1;
    if (coach !== seenMistake && coach !== null && !told) {
      mistake = { kind: 'exercise', atS };
      happened.push(mistake);
    }
    seenMistake = coach;
    if (mistake && atS - mistake.atS > REWIND.offerS) mistake = null;
  };

  return {
    frame(words = NO_WORDS) {
      const state = store.getState();
      if (now !== null) {
        // The exercise was stopped, or another place chosen, while an earlier moment showed.
        if (storyOf(state) !== story) {
          now = null;
          shown = null;
          forget(state);
        } else if (!state.paused) settle(state);
        return;
      }
      const last = latest();
      if (
        storyOf(state) !== story ||
        backsIn(state.exercise) !== backs ||
        (last && (jumped(state, last) || begunAnew(state, last)))
      ) {
        forget(state);
      }
      watch(state);
      if (state.paused || !rewindAllowed(state)) return;
      if (state.exercise !== null && state.exercise.status !== 'running') return;
      const { timeS } = state.rig;
      const before = latest();
      if (before && timeS - before.rig.timeS < REWIND.everyS) return;
      moments.push(state);
      said.push({ atS: timeS, words });
      const from = moments.findIndex((one) => timeS - one.rig.timeS <= REWIND.keepS);
      if (from > 0) {
        moments.splice(0, from);
        said.splice(0, from);
        const firstS = said[0]?.atS ?? timeS;
        happened = happened.filter(({ atS }) => atS >= firstS);
      }
    },
    lengthS() {
      const state = now ?? store.getState();
      const [first] = moments;
      if (!first || !rewindAllowed(state)) return 0;
      const lengthS = state.rig.timeS - first.rig.timeS;
      return lengthS >= REWIND.leastS ? lengthS : 0;
    },
    mistake: () => (now === null ? mistake : null),
    marks: () => marksOf(said, happened),
    lastTry: () => (now === null ? lastTry : []),
    forgetTry() {
      lastTry = [];
    },
    browsing: () => now !== null,
    backS: () => (now && shown ? now.rig.timeS - shown.rig.timeS : 0),
    show(backS) {
      if (now === null) {
        if (this.lengthS() === 0) return;
        now = store.getState();
      }
      const from = seenAsNow(now);
      const toS = now.rig.timeS - backS;
      const until = moments.filter((one) => one.rig.timeS <= toS + 1e-6);
      shown = backS <= 0 ? null : (until[until.length - 1] ?? moments[0] ?? null);
      const state = shown ? rewound(from, shown) : from;
      store.dispatch({ type: 'load', state: letGo({ ...state, paused: true }) });
    },
    cancel() {
      if (now === null) return;
      const state = letGo(seenAsNow(now));
      now = null;
      shown = null;
      store.dispatch({ type: 'load', state });
    },
    sailOn() {
      if (now === null) return;
      if (shown === null) {
        this.cancel();
        return;
      }
      store.dispatch({ type: 'setPaused', paused: false });
      settle(store.getState());
    },
  };
}
