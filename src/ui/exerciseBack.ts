import {
  forgetReturn,
  keptState,
  returnArea,
  returnLink,
  returnState,
  storedReturn,
} from '../app/exerciseReturn';
import { linkBoatId, setChosenBoat } from '../app/boatStore';
import { ownLink } from '../app/remembered';
import type { AppState, Store } from '../app/store';
import { parseUrlState } from '../app/urlState';
import { area } from '../model/area';
import { boatId } from '../model/boat';
import { el } from './dom';
import { t } from './i18n';

/** Unpressed for this long, "Leave the exercise?" goes back to the button's own words, ms. */
const ARMED_MS = 4000;

/** Pure: a run is under way, so leaving it asks once more. */
export function leavingNeedsAsking(state: Pick<AppState, 'exercise'>): boolean {
  const status = state.exercise?.status;
  return status === 'running' || status === 'mistake';
}

/**
 * The last button of the console's menu while the learner is with the exercises
 * (PHASE_DESKTOP_SPEC 6.3): "Back to Trogir" starts the app again on the real map where she lay,
 * "Back to sailing" puts her back where she was in these waters. Leaving a run asks once more.
 */
export function createExerciseBack(store: Store, closeDrawer: () => void): HTMLButtonElement {
  const words = el('span', {});
  const button = el(
    'button',
    {
      type: 'button',
      class: 'console-menu-item console-menu-back',
      'data-testid': 'menu-back',
      hidden: '',
    },
    [el('span', { 'aria-hidden': 'true' }, ['‹ ']), words],
  );
  let armed: number | undefined;

  const refresh = () => {
    const state = store.getState();
    const link = state.appMode === 'exercise' ? storedReturn() : null;
    button.hidden = link === null;
    if (link === null) return;
    words.textContent =
      armed !== undefined
        ? t('exercise.back.sure')
        : t(returnArea(link) === 'trogir' ? 'exercise.back.trogir' : 'exercise.back.sailing');
  };
  const disarm = () => {
    window.clearTimeout(armed);
    armed = undefined;
    button.removeAttribute('data-armed');
  };

  button.addEventListener('click', () => {
    const kept = storedReturn();
    if (kept === null) return;
    const state = store.getState();
    if (armed === undefined && leavingNeedsAsking(state)) {
      armed = window.setTimeout(() => {
        disarm();
        refresh();
      }, ARMED_MS);
      button.setAttribute('data-armed', 'true');
      refresh();
      return;
    }
    disarm();
    const link = ownLink(returnLink(kept, state.settings.language), state.settings);
    forgetReturn();
    // Another boat than hers (M147): the app starts again with it.
    if (returnArea(link) !== area.id || linkBoatId(link) !== boatId) {
      setChosenBoat(linkBoatId(link));
      window.location.assign(`${window.location.pathname}${link}`);
      return;
    }
    closeDrawer();
    const before = keptState(kept) ?? parseUrlState(link, state.settings.detail);
    store.dispatch({ type: 'load', state: returnState(before, state) });
  });

  store.subscribe((state, previous) => {
    if (state.appMode === previous.appMode && state.exercise?.status === previous.exercise?.status)
      return;
    disarm();
    refresh();
  });
  refresh();
  return button;
}
