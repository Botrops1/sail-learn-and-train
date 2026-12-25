import { inZone, zoneOf, type Zones } from './trimZones';
import type { AppState } from './store';

/**
 * Counts good trims (PHASE_DESKTOP_SPEC 8.5): a sheet moved by hand from outside its green zone
 * into it, and left there for a while. A zone that slides under a sheet at rest does not count.
 */

/** So long the sheet stays in the green before it counts, ms. */
export const STAY_MS = 5000;
/** After this many the app offers to hide the green. */
export const ENOUGH = 10;

const SHEETS = ['ctl_mainsheet', 'ctl_jib_sheet'] as const;

export interface GoodTrims {
  /** One frame; returns how many good trims were finished in it. */
  frame(state: AppState, zones: Zones, nowMs: number): number;
}

export function createGoodTrims(): GoodTrims {
  const seen = SHEETS.map((id) => ({
    id,
    value: null as number | null,
    inside: false,
    sinceMs: null as number | null,
  }));
  return {
    frame(state, zones, nowMs) {
      let done = 0;
      // The app is showing how (M81): these are not the learner's trims.
      if (state.exercise?.demo) {
        for (const sheet of seen)
          Object.assign(sheet, { value: null, inside: false, sinceMs: null });
        return 0;
      }
      for (const sheet of seen) {
        const zone = zoneOf(zones, sheet.id);
        const value = state.controls[sheet.id];
        const inside = inZone(zone, value);
        if (!inside) sheet.sinceMs = null;
        // The first look, and a zone that has only just been worked out, say nothing yet.
        else if (!sheet.inside && sheet.value !== null && value !== sheet.value)
          sheet.sinceMs = nowMs;
        if (sheet.sinceMs !== null && nowMs - sheet.sinceMs >= STAY_MS) {
          sheet.sinceMs = null;
          done += 1;
        }
        sheet.value = zone === null ? null : value;
        sheet.inside = inside;
      }
      return done;
    },
  };
}
