import { placeKind } from '../model/places';
import { boat as boatInUse, boatId as boatIdInUse, type BoatData } from '../model/boat';
import type { RopesMode } from '../model/settings';
import { modesForBoat, type AppMode } from './appMode';
import type { AppState } from './store';

/** What the learner is doing (PHASE_CONSOLE_SPEC 12.2): the first of the mode picker's two choices. */
export type Activity = 'learn' | 'sail' | 'exercise';
export const ACTIVITIES: readonly Activity[] = ['learn', 'sail', 'exercise'];

/** Learn and Exercise are activities of their own; Easy and Realistic are Sail freely. */
export function activityOf(mode: AppMode): Activity {
  return mode === 'learn' || mode === 'exercise' ? mode : 'sail';
}

/** The mode an activity sets: Sail freely takes the ropes mode, the others are themselves. */
export function modeFor(activity: Activity, ropes: RopesMode): AppMode {
  return activity === 'sail' ? ropes : activity;
}

/** Sail freely at the marina or in the bay: what Harbour mode was (12.3). */
export function sailingInPlace(state: Pick<AppState, 'appMode' | 'harbour'>): boolean {
  return activityOf(state.appMode) === 'sail' && placeKind(state.harbour.place) !== 'open';
}

/** The activities a boat offers, from its modes (12.10a item 6); defaults to the boat in use. */
export function activitiesForBoat(
  data: BoatData = boatInUse,
  id: string = boatIdInUse,
): Activity[] {
  const offered = new Set(modesForBoat(data, id).map(activityOf));
  return ACTIVITIES.filter((activity) => offered.has(activity));
}
