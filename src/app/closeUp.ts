/**
 * The close-up window (PHASE_PRACTISE_SPEC 6), pure: what its picture shows now, and the line under
 * it. The picture is drawn by `render3d/closeUp.ts`, the window by `ui/closeUpWindow.ts`.
 */
import { area, type AreaData } from '../model/area';
import { boat, hasFeature } from '../model/boat';
import { DEG } from '../model/angles';
import { pointToMap } from '../model/lowSpeed';
import { marinaGeometry } from '../model/marina';
import type { BoatState } from '../model/motion';
import { placeKind } from '../model/places';
import { realHarbour } from '../model/realHarbour';
import { isTorn, sailTrim, type SailName } from '../model/trim';
import type { AppState } from './store';
import { teachingChoice } from './teaching';

/** Our berth on the map: the middle of the quay's edge there and the way out of it. */
export interface BerthFrame {
  eastM: number;
  northM: number;
  /** Where the bow of a boat lying in it points, compass degrees. */
  headingDeg: number;
  widthM: number;
}

export type CloseUpSubject =
  { kind: 'telltales'; sail: SailName } | { kind: 'berth'; berth: BerthFrame };

/** The berth is watched from this many boat lengths off. */
const BERTH_NEAR_LENGTHS = 4;
/** Which of the three heights the picture shows: the middle one. */
export const TELLTALE_ROW = 1;

/** Our berth in the marina she is in, or null elsewhere. */
export function berthFrame(state: AppState, areaData: AreaData = area): BerthFrame | null {
  const { harbour } = state;
  if (placeKind(harbour.place, areaData) !== 'marina') return null;
  const real = realHarbour(harbour.traffic, areaData);
  if (real) return real.ourBerth;
  const { ourBerth, ourRings } = marinaGeometry(harbour.layout, harbour.traffic, areaData);
  const { west, east } = ourRings;
  return {
    eastM: (west[0] + east[0]) / 2,
    northM: (west[1] + east[1]) / 2,
    headingDeg: ourBerth.headingDeg,
    widthM: ourBerth.widthM,
  };
}

/** A point of the boat (x forward, z starboard) in the berth's directions, metres. */
export function pointInBerth(
  state: BoatState,
  berth: BerthFrame,
  xM: number,
  zM: number,
): { outM: number; acrossM: number } {
  const [east, north] = pointToMap(state, xM, zM);
  const [e, n] = [east - berth.eastM, north - berth.northM];
  const h = berth.headingDeg * DEG;
  return {
    outM: e * Math.sin(h) + n * Math.cos(h),
    acrossM: e * Math.cos(h) - n * Math.sin(h),
  };
}

/** Where her stern is: out from the quay's edge, and across from the berth's middle. */
export function sternInBerth(
  state: AppState,
  berth: BerthFrame,
): { outM: number; acrossM: number } {
  return pointInBerth(state.boat, berth, boat.hull.transomX, 0);
}

const furled = (state: AppState, sail: SailName): boolean =>
  (sail === 'main' ? state.rig.solution : state.rig.jibSolution).furled;

/** The sails that are set, the jib first. */
export function sailsSet(state: AppState): SailName[] {
  const sails: SailName[] = hasFeature('jib') ? ['jib', 'main'] : ['main'];
  return sails.filter((sail) => !furled(state, sail));
}

/** She is handled as a boat in harbour near her berth: under engine, or with no sail set. */
function berthWatched(state: AppState): BerthFrame | null {
  const berth = berthFrame(state);
  if (!berth) return null;
  if (sailsSet(state).length > 0 && !state.engine.running) return null;
  const { outM, acrossM } = sternInBerth(state, berth);
  const nearM = BERTH_NEAR_LENGTHS * (boat.hull.stemX - boat.hull.transomX);
  return Math.hypot(outM, acrossM) <= nearM ? berth : null;
}

export type TelltaleLine =
  'good' | 'edge' | 'lifting' | 'tight' | 'stalled' | 'pushed' | 'blanketed' | 'torn';

/**
 * What the telltales of a sail say at the height the picture shows, never against the sail's word
 * on the strip: a sail still in good trim whose upper ribbons lift is at the `edge`; one just past
 * it, where only the lowest ribbon hangs, is `tight`.
 */
export function telltaleLine(state: AppState, sail: SailName): TelltaleLine {
  if (isTorn(state.sailDamage, sail)) return 'torn';
  const { state: trim, telltales } = sailTrim(sail, state.rig, state.rig.wind.awaDeg);
  const shown = telltales[TELLTALE_ROW];
  if (!shown) return trim === 'blanketed' ? 'blanketed' : 'pushed';
  if (trim === 'luffing') return 'lifting';
  if (trim === 'stalled') return shown.leeward === 'stalled' ? 'stalled' : 'tight';
  return shown.windward === 'lifting' ? 'edge' : 'good';
}

export interface CloseUpChooser {
  /** What to show now, or null when nothing near her is worth a closer look. */
  now(state: AppState): CloseUpSubject | null;
  /** The learner asks for the other sail; it stays until a sheet is worked. */
  pick(sail: SailName): void;
}

/**
 * Chooses the picture: her berth while she is handled near it, otherwise the telltales of the sail
 * whose sheet moved last. It starts with a sail that is not well trimmed, the jib before the main.
 */
export function createCloseUpChooser(): CloseUpChooser {
  let sail: SailName | null = null;
  let sheets: { main: number; jib: number } | null = null;
  return {
    now(state) {
      const { ctl_mainsheet: main, ctl_jib_sheet: jib } = state.controls;
      if (sheets && main !== sheets.main) sail = 'main';
      else if (sheets && jib !== sheets.jib) sail = 'jib';
      sheets = { main, jib };
      const berth = berthWatched(state);
      if (berth) return { kind: 'berth', berth };
      const set = sailsSet(state);
      if (sail === null || !set.includes(sail)) {
        sail = set.find((one) => telltaleLine(state, one) !== 'good') ?? set[0] ?? null;
      }
      return sail === null ? null : { kind: 'telltales', sail };
    },
    pick(next) {
      sail = next;
    },
  };
}

/**
 * Whether the window is open: what the learner chose for these ropes; before any choice it is open
 * in Easy and in every exercise.
 */
export function closeUpWanted(state: AppState): boolean {
  const { ropesMode } = state.settings;
  return teachingChoice('closeUp', ropesMode) ?? (ropesMode === 'easy' || state.exercise !== null);
}
