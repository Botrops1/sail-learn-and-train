import { mpsToKn, wrap180 } from '../model/angles';
import { exerciseDef } from '../model/exercises';
import { pointOfSail, type PointOfSail } from '../model/pointsOfSail';
import type { AppState } from './store';

/** Below this wind the sails hang and there is no course to name, kn. */
const MIN_WIND_KN = 2;
/** Slower than this under engine she is between the berths, not on a course, kn. */
const HARBOUR_KN = 3;

/**
 * Pure: the ring on the water belongs to sailing (PHASE_DESKTOP_SPEC 9): not at a berth, at anchor or
 * under engine alone, nor in the first lesson.
 */
export function roseShown(state: AppState): boolean {
  if (state.boat.mode !== 'sailing' || state.wind.twsKn < MIN_WIND_KN) return false;
  if (state.camera.preset === 'map') return false;
  // First sail (M161) brings one new word a step; the ring writes nine names on the water.
  if (state.exercise && exerciseDef(state.exercise.id)?.fromBehind) return false;
  if (state.lines.lines.length > 0 || state.anchor.phase !== 'stowed') return false;
  if (!state.engine.running) return true;
  const { ctl_main_furl: main, ctl_jib_furl: jib } = state.controls;
  return (main > 0 || jib > 0) && mpsToKn(Math.abs(state.boat.speedMps)) >= HARBOUR_KN;
}

export interface RoseNow {
  /** Where the wind comes from, clockwise from the bow, −180 … 180: how far the ring is turned. */
  windFromBowDeg: number;
  /** The course she sails, and the side the wind comes over. */
  lit: PointOfSail['id'];
  side: 'starboard' | 'port';
}

/** Pure: how the ring lies round the boat now. It belongs to the wind; the boat turns inside it. */
export function roseNow({ wind, boat }: Pick<AppState, 'wind' | 'boat'>): RoseNow {
  const windFromBowDeg = wrap180(wind.dirDeg - boat.headingDeg);
  return {
    windFromBowDeg,
    lit: pointOfSail(windFromBowDeg).id,
    side: windFromBowDeg >= 0 ? 'starboard' : 'port',
  };
}
