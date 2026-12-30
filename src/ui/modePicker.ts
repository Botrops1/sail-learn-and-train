import { activitiesForBoat, activityOf, modeFor, type Activity } from '../app/activity';
import { modesForBoat } from '../app/appMode';
import type { AppState, Store } from '../app/store';
import { boat, boatId } from '../model/boat';
import type { RopesMode } from '../model/settings';
import { el } from './dom';
import { t } from './i18n';

/**
 * The mode picker (M38; M124, PHASE_CONSOLE_SPEC 12.6): two radiogroups, "What you are doing"
 * (Learn, Sail freely, Exercise) and "Controls" (Easy, Realistic). It is the body of the
 * console's mode card, and with the controls alone of the first section of the phone's Sail
 * (`panel.ts` puts it there). An activity dispatches
 * `setAppMode` with `modeFor`, then `onChosen` runs (the card closes); a control style dispatches `setRopesMode` and stays. Only what the boat offers is
 * listed (M113); Controls is disabled while an exercise is loaded (it sets its own ropes mode).
 */
export function createModePicker(store: Store, onChosen?: () => void): HTMLElement {
  const choice = (testid: string, name: string, hint: string) =>
    el(
      'button',
      {
        type: 'button',
        class: 'mode-choice',
        role: 'radio',
        'aria-checked': 'false',
        'data-testid': testid,
      },
      [
        el('span', { class: 'mode-option-name' }, [name]),
        el('span', { class: 'mode-option-hint' }, [hint]),
      ],
    );

  const activities = activitiesForBoat(boat, boatId).map((activity) => {
    const button = choice(
      `activity-choice-${activity}`,
      t(`activity.${activity}`),
      t(`activity.${activity}.desc`),
    );
    button.dataset.activity = activity;
    button.addEventListener('click', () => {
      const state = store.getState();
      store.dispatch({ type: 'setAppMode', mode: modeFor(activity, state.settings.ropesMode) });
      onChosen?.();
    });
    return { activity, button };
  });

  const offered = modesForBoat(boat, boatId);
  const ropes = (['easy', 'realistic'] as const)
    .filter((mode) => offered.includes(mode))
    .map((mode) => {
      const button = choice(
        `controls-choice-${mode}`,
        t(`controls.${mode}`),
        t(`controls.${mode}.desc`),
      );
      button.dataset.controls = mode;
      button.addEventListener('click', () => {
        if (store.getState().exercise !== null) return;
        store.dispatch({ type: 'setRopesMode', mode });
      });
      return { mode, button };
    });

  const activityGroup = radioGroup(
    'activity-choices',
    t('mode.activity'),
    activities.map(({ button }) => button),
  );
  const controlsGroup = radioGroup(
    'controls-choices',
    t('mode.controls'),
    ropes.map(({ button }) => button),
  );
  const root = el('div', { class: 'mode-picker' }, [
    el('p', { class: 'mode-group-title', id: 'mode-activity-title' }, [t('mode.activity')]),
    activityGroup,
    el('p', { class: 'mode-group-title', id: 'mode-controls-title' }, [t('mode.controls')]),
    controlsGroup,
  ]);

  const sync = (state: AppState) => {
    const current: Activity = activityOf(state.appMode);
    for (const { activity, button } of activities) {
      button.setAttribute('aria-checked', String(activity === current));
    }
    const locked = state.exercise !== null;
    const style: RopesMode = state.settings.ropesMode;
    for (const { mode, button } of ropes) {
      button.setAttribute('aria-checked', String(mode === style));
      button.setAttribute('aria-disabled', String(locked));
    }
    controlsGroup.setAttribute('aria-disabled', String(locked));
  };
  store.subscribe((state, previous) => {
    if (
      state.appMode !== previous.appMode ||
      state.settings.ropesMode !== previous.settings.ropesMode ||
      (state.exercise === null) !== (previous.exercise === null)
    ) {
      sync(state);
    }
  });
  sync(store.getState());
  return root;
}

/** A radiogroup of `.mode-choice` buttons; the arrow keys move between them. */
function radioGroup(testid: string, label: string, buttons: HTMLElement[]): HTMLElement {
  const group = el(
    'div',
    { class: 'mode-choices', role: 'radiogroup', 'aria-label': label, 'data-testid': testid },
    buttons,
  );
  group.addEventListener('keydown', (event) => {
    const index = buttons.findIndex((button) => button === document.activeElement);
    const last = buttons.length - 1;
    let next: number | undefined;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight')
      next = index >= last ? 0 : index + 1;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft')
      next = index <= 0 ? last : index - 1;
    if (next === undefined) return;
    event.preventDefault();
    buttons[next]?.focus();
  });
  return group;
}
