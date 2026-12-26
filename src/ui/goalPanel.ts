import type { AppState, Store } from '../app/store';
import { goalsHere } from '../app/berthAdvice';
import { turnsLeft, type GoalTarget } from '../app/goal';
import { area } from '../model/area';
import { boat } from '../model/boat';
import { areaGoals } from '../model/route';
import { el } from './dom';
import { t, type StringKey } from './i18n';
import { setText } from './stepper';
import { createTripEntry } from './tripCard';

/** The goal's name: from the area's list, or "Your point" for one tapped on the map. */
export function goalName(target: Pick<GoalTarget, 'id'>): string {
  return target.id === null ? t('goal.tapped') : t(`goal.${area.id}.${target.id}` as StringKey);
}

/** From this many nautical miles on a distance is written in miles, below it in metres. */
const MILES_FROM = 0.5;

/** "1.2 nm" from half a nautical mile, below that metres rounded to 10 (PHASE_GOAL_SPEC 6.5). */
export function goalDistance(metres: number): string {
  const miles = metres / (boat.physics.constants.knotMps * 3600);
  return miles >= MILES_FROM
    ? t('goal.distance.nm', { nm: miles.toFixed(1) })
    : t('goal.distance.m', { m: Math.round(metres / 10) * 10 });
}

/** The status line: no goal, no way, the distance and the turns still to make, or there. */
export function goalStatus(state: AppState): string {
  const { goal } = state;
  if (goal === null) return t('goal.status.none');
  const name = goalName(goal.target);
  if (goal.done) return t('goal.status.done', { name });
  if (goal.legs.length === 0) return t('goal.status.noWay');
  const distance = goalDistance(distanceTo(state, goal.target));
  if (goal.memo.park) return t('goal.status.park', { name, distance });
  const turns = turnsLeft(goal);
  return turns === 0
    ? t('goal.status.straight', { name, distance })
    : t('goal.status.sail', { name, distance, turns });
}

function distanceTo(state: AppState, point: { eastM: number; northM: number }): number {
  return Math.hypot(point.eastM - state.boat.eastM, point.northM - state.boat.northM);
}

/**
 * Puts off the search for a way, which can stop the page for a moment, until the text that says so
 * is on the screen: two frames. `plan` replaces what is still waiting, `cancel` drops it.
 */
export function createPlanner(): {
  waiting(): boolean;
  plan(work: () => void): void;
  cancel(): void;
} {
  let work: (() => void) | null = null;
  return {
    waiting: () => work !== null,
    plan(next) {
      const started = work !== null;
      work = next;
      if (started) return;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const now = work;
          work = null;
          now?.();
        }),
      );
    },
    cancel() {
      if (work !== null) work = () => {};
    },
  };
}

/**
 * The section *Sail to* (PHASE_GOAL_SPEC 6.5): the area's goals with their distance, *Choose on
 * the map*, the status line, *Show the way* for the ropes mode in use, *Advice from the captain* and *Stop sailing there*.
 * `onPickOnMap` opens the map and starts picking (`app.ts` knows the map, this panel does not).
 */
export function createGoalPanel(store: Store, onPickOnMap: () => void): HTMLElement[] {
  const hint = el('p', { class: 'hint' }, [t('goal.hint')]);
  const status = el('p', { class: 'goal-status', 'data-testid': 'goal-status' });
  const planner = createPlanner();
  const goals = areaGoals().map((goal) => {
    const distance = el('span', { class: 'goal-distance' });
    const button = el(
      'button',
      {
        type: 'button',
        class: 'goal-choice',
        'aria-pressed': 'false',
        'data-testid': `goal-${goal.id}`,
      },
      [el('span', { class: 'goal-name' }, [goalName(goal)]), distance],
    );
    button.addEventListener('click', () => {
      planner.plan(() => {
        store.dispatch({ type: 'setGoal', target: { id: goal.id } });
        sync(store.getState());
      });
      setText(status, t('goal.status.planning'));
    });
    return { goal, button, distance };
  });
  const onMap = el(
    'button',
    { type: 'button', class: 'goal-choice goal-action', 'data-testid': 'goal-map' },
    [t('goal.onMap')],
  );
  onMap.addEventListener('click', onPickOnMap);
  const wayBox = el('input', { type: 'checkbox', 'data-testid': 'goal-show-way' });
  wayBox.addEventListener('change', () =>
    store.dispatch({ type: 'setShowWay', on: wayBox.checked }),
  );
  const way = el('label', { class: 'toggle', 'data-testid': 'goal-show-way-row' }, [
    wayBox,
    el('span', {}, [t('goal.showWay')]),
  ]);
  const captainBox = el('input', { type: 'checkbox', 'data-testid': 'goal-captain' });
  captainBox.addEventListener('change', () =>
    store.dispatch({ type: 'setCaptain', on: captainBox.checked }),
  );
  const captain = el('label', { class: 'toggle', 'data-testid': 'goal-captain-row' }, [
    captainBox,
    el('span', {}, [t('goal.captain')]),
  ]);
  const stop = el(
    'button',
    { type: 'button', class: 'goal-choice goal-action', 'data-testid': 'goal-stop' },
    [t('goal.stop')],
  );
  stop.addEventListener('click', () => {
    planner.cancel();
    store.dispatch({ type: 'setGoal', target: null });
  });

  const sync = (state: AppState, previous?: AppState) => {
    if (
      previous &&
      state.goal === previous.goal &&
      state.harbour === previous.harbour &&
      state.settings === previous.settings &&
      state.boat.eastM === previous.boat.eastM &&
      state.boat.northM === previous.boat.northM
    ) {
      return;
    }
    const here = goalsHere(state);
    goals.forEach(({ goal, button, distance }, i) => {
      setText(distance, goalDistance(distanceTo(state, here[i] ?? goal)));
      const pressed = String(state.goal?.target.id === goal.id);
      if (button.getAttribute('aria-pressed') !== pressed) {
        button.setAttribute('aria-pressed', pressed);
      }
    });
    setText(status, planner.waiting() ? t('goal.status.planning') : goalStatus(state));
    wayBox.checked = state.settings.showWay[state.settings.ropesMode];
    captainBox.checked = state.settings.captain;
    stop.hidden = state.goal === null;
  };
  store.subscribe(sync);
  sync(store.getState());
  return [
    ...createTripEntry(store),
    hint,
    ...goals.map((entry) => entry.button),
    onMap,
    status,
    way,
    captain,
    stop,
  ];
}
