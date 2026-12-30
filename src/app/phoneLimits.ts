import { hasFeature } from '../model/boat';
import { stepSpeedUp } from './exerciseRun';
import type { AppState, Store } from './store';

/**
 * What an upright phone leaves to the larger screens (M174, PHASE_PHONE_SPEC 10.3): Realistic
 * lines, the full map and a speed of time of your own are switched off; a goal (Sail to) stays,
 * unseen, for the unfolded phone. A running exercise keeps its lines (it is watched to its end,
 * `needsMoreRoom`).
 */
export type Limited = 'realistic' | 'map' | 'goal';

export interface PhoneLimits {
  /** What a link or folding brought that the phone does not show; null: nothing (or read). */
  told(): Limited | null;
  read(): void;
}

/**
 * Keeps the state inside what the phone shows while `onPhone()`. Realistic lines come back when
 * the phone is unfolded again; if an exercise runs then, once it is over.
 */
export function createPhoneLimits(
  store: Store,
  onPhone: () => boolean,
  onLayout: (listener: () => void) => void,
): PhoneLimits {
  let told: Limited | null = null;
  /** Realistic lines the phone took: from sailing freely, and from an exercise's start card. */
  let tookFree = false;
  let tookStart = false;
  let goalTold = false;

  const giveBack = ({ exercise }: AppState) => {
    const start = exercise?.status === 'setup' && (tookFree || tookStart);
    const free = exercise === null && tookFree;
    tookStart = false;
    if (free) tookFree = false;
    if (!hasFeature('winches')) return;
    if (start) store.dispatch({ type: 'exercise', command: { ropes: 'realistic' } });
    if (free) store.dispatch({ type: 'setRopesMode', mode: 'realistic' });
  };

  let phone = false;
  const apply = () => {
    const state = store.getState();
    const { exercise, settings } = state;
    if (!onPhone()) {
      told = null;
      goalTold = false;
      // At the unfolding, and once more when the exercise that ran then is left.
      if (phone || (tookFree && exercise === null)) {
        phone = false;
        giveBack(state);
      }
      return;
    }
    phone = true;
    if (exercise === null && (state.goal !== null) !== goalTold) {
      goalTold = !goalTold;
      if (goalTold) told = 'goal';
      else if (told === 'goal') told = null;
    }
    if (state.camera.preset === 'map') {
      if (exercise === null) told = 'map';
      store.dispatch({ type: 'setCameraPreset', preset: 'side-port' });
    }
    if (settings.ropesMode === 'realistic') {
      if (exercise === null) {
        told = 'realistic';
        tookFree = true;
        store.dispatch({ type: 'setRopesMode', mode: 'easy' });
      } else if (exercise.status === 'setup') {
        tookStart = true;
        store.dispatch({ type: 'exercise', command: { ropes: 'easy' } });
      }
    }
    // The app's own playing sets its speed itself, and so do a day out and a step of waiting (M96).
    const own = stepSpeedUp(state) ?? 1;
    if (
      settings.timeScale !== 1 &&
      settings.timeScale !== own &&
      !exercise?.demo &&
      state.trip === null
    ) {
      store.dispatch({ type: 'setTimeScale', scale: own });
    }
  };
  apply();
  store.subscribe((state, previous) => {
    if (
      state.settings !== previous.settings ||
      state.camera.preset !== previous.camera.preset ||
      (state.goal === null) !== (previous.goal === null) ||
      state.trip !== previous.trip ||
      state.exercise?.demo !== previous.exercise?.demo ||
      state.exercise?.status !== previous.exercise?.status
    ) {
      apply();
    }
  });
  onLayout(apply);
  return {
    told: () => told,
    read: () => {
      told = null;
    },
  };
}
