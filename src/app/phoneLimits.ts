import { hasFeature } from '../model/boat';
import type { AppState, Store } from './store';

/**
 * What an upright phone leaves to the larger screens (M174, PHASE_PHONE_SPEC 10.3) and simply
 * switches off: Realistic lines, the full map and a speed of time of your own. A running exercise
 * keeps its lines (it is watched to its end, `needsMoreRoom`).
 */
export type Limited = 'realistic' | 'map';

export interface PhoneLimits {
  /** What a link or folding brought that the phone does not show; null: nothing (or read). */
  told(): Limited | null;
  read(): void;
}

function mayChange(state: AppState): boolean {
  return state.exercise === null || state.exercise.status === 'setup';
}

/**
 * Keeps the state inside what the phone shows while `onPhone()`. Realistic lines come back when
 * the phone is unfolded again and the learner did not change the lines in between.
 */
export function createPhoneLimits(
  store: Store,
  onPhone: () => boolean,
  onLayout: (listener: () => void) => void,
): PhoneLimits {
  let told: Limited | null = null;
  let tookRealistic = false;

  const apply = () => {
    if (!onPhone()) {
      if (tookRealistic && mayChange(store.getState()) && hasFeature('winches')) {
        store.dispatch({ type: 'setRopesMode', mode: 'realistic' });
      }
      tookRealistic = false;
      told = null;
      return;
    }
    const state = store.getState();
    if (state.camera.preset === 'map') {
      if (state.exercise === null) told = 'map';
      store.dispatch({ type: 'setCameraPreset', preset: 'side-port' });
    }
    if (state.settings.ropesMode === 'realistic' && mayChange(state)) {
      if (state.exercise === null) {
        told = 'realistic';
        tookRealistic = true;
        store.dispatch({ type: 'setRopesMode', mode: 'easy' });
      } else store.dispatch({ type: 'exercise', command: { ropes: 'easy' } });
    }
    if (state.settings.timeScale !== 1 && state.exercise === null) {
      store.dispatch({ type: 'setTimeScale', scale: 1 });
    }
  };
  apply();
  store.subscribe((state, previous) => {
    if (
      state.settings !== previous.settings ||
      state.camera.preset !== previous.camera.preset ||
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
