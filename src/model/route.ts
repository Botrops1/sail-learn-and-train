import goalsFile from '../../content/areas/goals.json';
import { DEG, wrap180 } from './angles';
import { area, bayOf, marinaOf, type AreaData } from './area';
import { boat } from './boat';
import { coastIndex, rocksNear } from './realArea';
import { depthAt } from './seabed';

/**
 * The way to a goal as geometry (PHASE_GOAL_SPEC 6.3): is there open water, and the legs a yacht
 * can sail between two points in this wind (a zigzag upwind, gybing legs downwind). Pure. The
 * numbers are the boat's `captain` block, read at call time. Bearings are compass degrees.
 */

/** `[eastM, northM]` in the area's map frame. */
export type Point = [number, number];

export type GoalKind = 'point' | 'anchor' | 'buoy';
/** A goal offered in the list (content/areas/goals.json). */
export interface AreaGoal {
  id: string;
  kind: GoalKind;
  eastM: number;
  northM: number;
  /** The place whose rules apply there. */
  place?: string;
}
interface AreaGoalData {
  goals: AreaGoal[];
  exits: Record<string, Point[]>;
}

const { $comment: _comment, ...GOALS } = goalsFile;
void _comment;
const goalData = (areaId: string): AreaGoalData | undefined =>
  (GOALS as unknown as Record<string, AreaGoalData>)[areaId];

/** The goals of an area; an area that is not in the file has none. */
export const areaGoals = (areaId: string = area.id): AreaGoal[] => goalData(areaId)?.goals ?? [];
/** The way out of each marina of an area, by place id. */
export const areaExits = (areaId: string = area.id): Record<string, Point[]> =>
  goalData(areaId)?.exits ?? {};

export const bearing = (a: Point, b: Point): number =>
  (Math.atan2(b[0] - a[0], b[1] - a[1]) / DEG + 360) % 360;
export const distance = (a: Point, b: Point): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const goPoint = (from: Point, bearingDeg: number, m: number): Point => [
  from[0] + m * Math.sin(bearingDeg * DEG),
  from[1] + m * Math.cos(bearingDeg * DEG),
];

/** Water at least `clearM` from land, rocks and harbour walls. */
export function waterOk(e: number, n: number, clearM: number, areaData: AreaData = area): boolean {
  const real = areaData.real;
  if (real) {
    const { mapEdgeM } = boat.captain;
    const b = real.sailBox;
    if (e < b.west + mapEdgeM || e > b.east - mapEdgeM) return false;
    if (n < b.south + mapEdgeM || n > b.north - mapEdgeM) return false;
    const index = coastIndex(real);
    if (index.isLand(e, n) || index.nearestCoast(e, n, clearM) !== null) return false;
    return !rocksNear(real, e, n, Math.min(100, clearM)).some(
      ([re, rn]) => Math.hypot(re - e, rn - n) < clearM,
    );
  }
  // The whole made-up marina with its breakwater counts as closed.
  const m = marinaOf(areaData).basin;
  if (e > m.west && e < m.east + clearM + 30 && n > m.south - clearM - 30 && n < m.north + 60) {
    return false;
  }
  const bay = bayOf(areaData);
  if (bay.rocks.some((r) => Math.hypot(r.eastM - e, r.northM - n) < r.radiusM + clearM)) {
    return false;
  }
  return depthAt(e, n, areaData) >= bay.slope * clearM;
}

/** Every `sampleM` along the straight line (the start itself is not tested). */
export function clearWay(a: Point, b: Point, clearM: number, areaData: AreaData = area): boolean {
  const k = Math.max(1, Math.ceil(distance(a, b) / boat.captain.sampleM));
  for (let i = 1; i <= k; i += 1) {
    const t = i / k;
    if (!waterOk(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, clearM, areaData)) {
      return false;
    }
  }
  return true;
}

export type LegKind = 'reach' | 'beat' | 'run' | 'motor';
export interface Leg {
  to: Point;
  kind: LegKind;
}

/**
 * The legs from `from` to `to` in this wind: one straight leg, or a zigzag at `upwindTwaDeg` /
 * `downwindTwaDeg`. `tack` is the tack to begin on (1 starboard, -1 port, 0 the longer one).
 */
export function legsBetween(
  from: Point,
  to: Point,
  windDeg: number,
  tack: -1 | 0 | 1,
  areaData: AreaData = area,
): Leg[] {
  const C = boat.captain;
  const d = distance(from, to);
  const abs = Math.abs(wrap180(windDeg - bearing(from, to)));
  if (abs >= C.upwindTwaDeg && abs <= C.downwindTwaDeg) return [{ to, kind: 'reach' }];
  const up = abs < C.upwindTwaDeg;
  const kind: LegKind = up ? 'beat' : 'run';
  const theta = up ? C.upwindTwaDeg : C.downwindTwaDeg;
  const hs = windDeg - theta; // starboard tack
  const hp = windDeg + theta; // port tack
  const [s1, c1] = [Math.sin(hs * DEG), Math.cos(hs * DEG)];
  const [s2, c2] = [Math.sin(hp * DEG), Math.cos(hp * DEG)];
  const E = to[0] - from[0];
  const N = to[1] - from[1];
  const det = s1 * c2 - c1 * s2;
  const s = (E * c2 - N * s2) / det; // metres on starboard tack
  const p = (s1 * N - c1 * E) / det; // metres on port tack
  const first = tack !== 0 ? tack : s >= p ? 1 : -1;
  const longest = Math.max(s, p);
  const far = d > C.maxBoardM;
  const k0 = Math.max(1, Math.ceil(longest / Math.max(C.maxBoardM, d / C.boardsPerLeg)));
  for (const clearM of far ? [C.boardClearM] : [C.boardClearM, C.tightClearM]) {
    for (let k = k0; k === k0 || (longest / k >= C.minBoardM && (!far || k <= k0 + 3)); k += 1) {
      for (const f of [first, -first]) {
        const out: Leg[] = [];
        let at = from;
        let ok = true;
        for (let i = 0; i < k && ok; i += 1) {
          for (const side of [f, -f]) {
            if (at === to) break; // moved onto the goal: no leg from the goal to itself
            const length = (side > 0 ? s : p) / k;
            if (length < 5) continue;
            let q = goPoint(at, side > 0 ? hs : hp, length);
            if (distance(q, to) < 8) q = to;
            if (!clearWay(at, q, clearM, areaData)) {
              ok = false;
              break;
            }
            out.push({ to: q, kind });
            at = q;
          }
        }
        const last = out[out.length - 1];
        if (ok && last) {
          last.to = to;
          return out;
        }
      }
    }
  }
  if (far) {
    // No room for the long boards: the two halves on their own.
    const mid: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    return [
      ...legsBetween(from, mid, windDeg, tack, areaData),
      ...legsBetween(mid, to, windDeg, 0, areaData),
    ];
  }
  return [{ to, kind: 'motor' }]; // too narrow to zigzag
}
