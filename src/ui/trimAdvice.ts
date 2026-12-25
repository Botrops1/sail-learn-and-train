import { inZone, zoneInput, type Zones } from '../app/trimZones';
import type { AppState } from '../app/store';
import { wrap180 } from '../model/angles';
import { boat } from '../model/boat';
import { pointOfSail } from '../model/pointsOfSail';
import { sailTrim, type SailName } from '../model/trim';

/**
 * What to do with a sheet, in words instead of a state (PHASE_DESKTOP_SPEC 8.2). It speaks of the
 * green zone, so of the speed she settles at, not of the moment while she still speeds up.
 */
export type SheetNow = 'good' | 'flaps' | 'loose' | 'tight' | 'noGo' | 'heels';

const SHEET = { main: 'ctl_mainsheet', jib: 'ctl_jib_sheet' } as const;

/**
 * Pure: how a sheet stands beside its zone. Null: there is nothing to say about the sheet (sail
 * rolled away, pushed on a run, in the mainsail's shadow, or no zone worked out), so the sail's
 * state is the better word. An exercise says itself what to do, and may want a sheet out of the
 * green, so the strip gives no advice beside it.
 */
export function sheetNow(state: AppState, zones: Zones, sail: SailName): SheetNow | null {
  if (state.exercise !== null) return null;
  const trim = sailTrim(sail, state.rig, state.rig.wind.awaDeg).state;
  if (trim === 'furled' || trim === 'pushed' || trim === 'blanketed') return null;
  if (trim === 'luffing' && zoneInput(state) !== null) {
    const twaDeg = wrap180(state.wind.dirDeg - state.boat.headingDeg);
    if (pointOfSail(twaDeg).id === 'no_go') return 'noGo';
  }
  const zone = zones[SHEET[sail]];
  if (zone === null) {
    // So much wind that no setting keeps her upright: easing the mainsail helps for now (PT-32).
    const tooFar = Math.abs(state.boat.heelDeg) > boat.physics.heel.overpoweredHeelDeg;
    return tooFar && sail === 'main' && trim !== 'luffing' && zones.settledKn !== null
      ? 'heels'
      : null;
  }
  const value = state.controls[SHEET[sail]];
  if (inZone(zone, value)) return 'good';
  if (value < zone.from) return 'tight';
  return trim === 'luffing' ? 'flaps' : 'loose';
}

/** So far below the speed she settles at she is speeding up, kn, and until so far below it. */
const SPEEDING_UP_KN = { from: 0.4, until: 0.25 } as const;
/** And she has to have gained this much, kn, in this time, s: longer than a wave takes to pass. */
const GAIN_KN = 0.1;
const GAIN_S = 5;

/**
 * Whether she is still speeding up: clearly below the speed she settles at, and really gaining. In
 * strong wind she settles a little lower than worked out, so the gap alone would never close.
 */
export function createSpeedingUp(): (
  nowKn: number,
  settledKn: number | null,
  timeS: number,
) => boolean {
  let rising = false;
  let past: { kn: number; s: number }[] = [];
  return (nowKn, settledKn, timeS) => {
    const last = past.at(-1);
    if (last && timeS < last.s) past = [];
    if (!last || past.length === 0 || timeS - last.s >= 1) past.push({ kn: nowKn, s: timeS });
    while (past[1] !== undefined && timeS - past[1].s >= GAIN_S) past.shift();
    const missing = settledKn === null ? 0 : settledKn - nowKn;
    rising =
      missing > (rising ? SPEEDING_UP_KN.until : SPEEDING_UP_KN.from) &&
      nowKn - (past[0]?.kn ?? nowKn) > GAIN_KN;
    return rising;
  };
}
