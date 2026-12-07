import { area, isRealArea, type AreaData } from '../model/area';
import { hasFeature, type BoatData } from '../model/boat';
import { exercisesForBoat } from '../model/exercises';

/**
 * The app's mode (PHASE5_SPEC 4.1): which sections of the panel come first and which start open.
 * `learn` and `exercise` (M66) are modes of their own that keep the ropes mode; `easy` and
 * `realistic` are the ropes modes (`settings.ropesMode`), so the invariant is: `appMode` is
 * `learn` or `exercise`, or equals `settings.ropesMode`. Harbour mode became Sail freely in a
 * place in M124 (`sailingInPlace`, `activity.ts`).
 */
export const APP_MODES = ['learn', 'easy', 'realistic', 'exercise'] as const;
export type AppMode = (typeof APP_MODES)[number];

/** Learn and Exercises keep the ropes mode as it is (PHASE10_SPEC 4.1). */
export function keepsRopesMode(mode: AppMode): mode is 'learn' | 'exercise' {
  return mode === 'learn' || mode === 'exercise';
}

export function isAppMode(value: string): value is AppMode {
  return (APP_MODES as readonly string[]).includes(value);
}

/**
 * M113 (PHASE_DINGHY_SPEC 7.4): the modes a boat offers. All four, minus Realistic without
 * winches, minus Exercises when no exercise is written for the boat or the area is a real one
 * (PHASE_REAL_AREA_SPEC 6.3: the exercises are written for the practice waters).
 */
export function modesForBoat(data: BoatData, id: string, areaData: AreaData = area): AppMode[] {
  return APP_MODES.filter((mode) => {
    if (mode === 'realistic') return hasFeature('winches', data);
    if (mode === 'exercise') return !isRealArea(areaData) && exercisesForBoat(id).length > 0;
    return true;
  });
}
