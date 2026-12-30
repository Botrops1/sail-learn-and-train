import { boat, hasFeature } from '../model/boat';
import type { ControlId } from '../model/controls';
import { placeKind } from '../model/places';
import type { Action, AppState } from './store';

/**
 * Sail on an upright phone (M174, PHASE_PHONE_SPEC 10), pure: which one thing can be worked, what
 * the phone leaves to the larger screens, and the commands of its few buttons.
 */

/** What the segments offer: a line or the tiller with one slider, the dinghy's seats, the wind. */
export type SailChoice = 'mainsheet' | 'jib' | 'tiller' | 'seat' | 'wind';

/** The choices of this boat, left to right. */
export function sailChoices(): SailChoice[] {
  return hasFeature('autopilot')
    ? ['mainsheet', ...(hasFeature('jib') ? (['jib'] as const) : []), 'wind']
    : ['tiller', 'mainsheet', 'seat', 'wind'];
}

/** The control a choice moves with the slider. */
export const CHOICE_CONTROL: Readonly<Partial<Record<SailChoice, ControlId>>> = {
  mainsheet: 'ctl_mainsheet',
  jib: 'ctl_jib_sheet',
  tiller: 'ctl_rudder',
};

/** A sail rolled in further than this is put away, in % of it out. */
const PUT_AWAY_PCT = 5;

/**
 * True where the phone's few controls cannot sail her: in the marina or a bay (engine, thrusters,
 * anchor, mooring lines), with the engine running, the gennaker rigged, or both sails rolled away.
 */
export function needsLargerScreen(state: AppState): boolean {
  if (placeKind(state.harbour.place) !== 'open' || state.engine.running) return true;
  if (state.gennaker.stage > 0) return true;
  const { ctl_main_furl: main, ctl_jib_furl: jib } = state.controls;
  return main <= PUT_AWAY_PCT && (jib <= PUT_AWAY_PCT || !hasFeature('jib'));
}

/** Out of the marina, engine off, the gennaker away, sails out: what the phone can sail. */
export function openWater(state: AppState): Action[] {
  return [
    ...(placeKind(state.harbour.place) === 'open'
      ? []
      : [{ type: 'goToPlace', place: 'open' } as const]),
    { type: 'engine', command: 'stop' },
    { type: 'gennaker', command: 'stow' },
    { type: 'setControls', values: { ctl_main_furl: 100, ctl_jib_furl: 100 } },
    { type: 'setBoatMode', mode: 'sailing' },
  ];
}

/** One tap on Port or Starboard: the autopilot steers, so she keeps the new heading. */
export function turnBy(state: AppState, side: -1 | 1): Action[] {
  return [
    ...(state.boat.mode === 'held' ? [{ type: 'setBoatMode', mode: 'sailing' } as const] : []),
    ...(state.autopilot.mode === 'off' ? [{ type: 'autopilot', command: 'heading' } as const] : []),
    {
      type: 'autopilot',
      command: { turnDeg: side * boat.physics.autopilot.largeStepDeg },
    },
  ];
}
