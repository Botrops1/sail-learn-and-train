import { DEG, wrap180 } from './angles';
import { area, marinaOf, type AreaData } from './area';
import { boat as hanse508, type BoatData } from './boat';
import { boatPoint } from './exercises';
import type { HarbourState } from './harbour';
import { marinaGeometry } from './marina';
import type { BoatState } from './motion';
import { placeKind } from './places';
import { realHarbour } from './realHarbour';
import { areaEntries, bearing, distance, type Point } from './route';

/**
 * Our berth as the captain sees it (PHASE_GOAL_B_SPEC 4): where it lies, the way in from open water
 * to the spot she turns on in front of it, and how the boat lies to it. The same for the made-up
 * marina and the real one. Pure.
 */
export interface Berth {
  /** The middle of its inner end, on the edge of the quay or pier. */
  quay: Point;
  /** Where the bow points when she lies in it, degrees. */
  headingDeg: number;
  widthM: number;
  /** How wide the open water in front of it is, metres (the real marina: not measured, wide). */
  fairwayM: number;
  /** The middle of the open water in front of it, on its axis: she turns here. */
  spot: Point;
  /** From open water to `spot`, which is the last. */
  way: Point[];
}

const along = (from: Point, headingDeg: number, m: number): Point => [
  from[0] + m * Math.sin(headingDeg * DEG),
  from[1] + m * Math.cos(headingDeg * DEG),
];

/** Our berth in the marina `place` of the area, or null where the place is no marina. */
export function berthOf(
  place: string,
  harbour: Pick<HarbourState, 'layout' | 'traffic'>,
  data: BoatData = hanse508,
  areaData: AreaData = area,
): Berth | null {
  if (placeKind(place, areaData) !== 'marina') return null;
  const outer = areaEntries(areaData.id)[place] ?? [];
  const real = realHarbour(harbour.traffic, areaData);
  if (real) {
    const { eastM, northM, headingDeg, widthM } = real.ourBerth;
    const quay: Point = [eastM, northM];
    const spot = along(quay, headingDeg, data.captain.berth.spotM);
    return { quay, headingDeg, widthM, fairwayM: Infinity, spot, way: [...outer, spot] };
  }
  const { ourBerth, fairway } = marinaGeometry(harbour.layout, harbour.traffic, areaData);
  const m = marinaOf(areaData);
  const middle = (fairway.north + fairway.south) / 2;
  const spot: Point = [ourBerth.centreEastM, middle];
  return {
    quay: [ourBerth.centreEastM, m.quayFaceNorthM],
    headingDeg: ourBerth.headingDeg,
    widthM: ourBerth.widthM,
    fairwayM: fairway.north - fairway.south,
    spot,
    way: [...outer, [m.basin.west, middle], spot],
  };
}

/** How the boat lies to the berth. */
export interface BerthView {
  /** From the stern to the quay, metres. */
  gapM: number;
  /** From the middle of the boat to the quay, square to it, metres. */
  outM: number;
  /** How far the stern is off the berth's axis: + = it must go to its own starboard side. */
  asideM: number;
  /** The same for the middle of the boat, along the quay: + = towards the starboard side of a boat in the berth. */
  middleM: number;
  /** How far the bow must turn to point straight out, degrees (+ = to starboard). */
  turnDeg: number;
  /** From the boat to the spot she turns on. */
  spotM: number;
}

export function berthView(b: Berth, state: BoatState): BerthView {
  const stern = boatPoint(state, 'stern');
  const h = b.headingDeg * DEG;
  const e = stern[0] - b.quay[0];
  const n = stern[1] - b.quay[1];
  return {
    gapM: e * Math.sin(h) + n * Math.cos(h),
    outM: (state.eastM - b.quay[0]) * Math.sin(h) + (state.northM - b.quay[1]) * Math.cos(h),
    asideM: -(e * Math.cos(h) - n * Math.sin(h)),
    middleM: -((state.eastM - b.quay[0]) * Math.cos(h) - (state.northM - b.quay[1]) * Math.sin(h)),
    turnDeg: wrap180(b.headingDeg - state.headingDeg),
    spotM: distance([state.eastM, state.northM], b.spot),
  };
}

/** Which point of the way in comes next for a boat at `here`, the end of the nearest piece of it, and how far off that piece she is.
 * Up to `beyondM` past the spot counts as the last piece: she lies further in, or has gone past it. */
export function nextOfWay(b: Berth, here: Point, beyondM: number): { index: number; d: number } {
  let best = { index: 0, d: distance(here, b.way[0] as Point) };
  for (let i = 1; i < b.way.length; i += 1) {
    const from = b.way[i - 1] as Point;
    const to = b.way[i] as Point;
    const length = distance(from, to);
    const angle = wrap180(bearing(from, here) - bearing(from, to)) * DEG;
    const r = distance(from, here);
    const k = Math.max(
      0,
      Math.min(i === b.way.length - 1 ? length + beyondM : length, r * Math.cos(angle)),
    );
    const d = distance(here, along(from, bearing(from, to), k));
    if (d <= best.d) best = { index: i, d };
  }
  return best;
}
