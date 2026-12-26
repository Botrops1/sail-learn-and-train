import goalsFile from '../../content/areas/goals.json';
import { DEG, wrap180 } from './angles';
import { area, bayOf, marinaOf, type AreaData } from './area';
import { boat } from './boat';
import { coastIndex, rocksNear } from './realArea';
import { depthAt } from './seabed';

/**
 * The way to a goal as geometry (PHASE_GOAL_SPEC 6.3, 8.3): is there open water, the way round
 * land, and the legs a yacht can sail between two points in this wind (a zigzag upwind, gybing
 * legs downwind). Pure. The numbers are the boat's `captain` block, read at call time. Bearings
 * are compass degrees.
 */

/** `[eastM, northM]` in the area's map frame. */
export type Point = [number, number];

export type GoalKind = 'point' | 'anchor' | 'buoy' | 'berth';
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
  entries: Record<string, Point[]>;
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
/** The way into each marina of an area with a berth goal, as far as it is the same for every berth. */
export const areaEntries = (areaId: string = area.id): Record<string, Point[]> =>
  goalData(areaId)?.entries ?? {};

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

/** How far from a point the search looks for its first open cell, in rings of cells. */
const START_RINGS = 4;
/** The boat may lie this close to land when the way begins, metres. */
const START_CLEAR_M = 5;
/** The search gives up after this many cells. */
const MAX_CELLS = 400_000;
const cellKey = (i: number, j: number): number => i * 100_000 + j;

interface Cell {
  i: number;
  j: number;
  /** Metres from the start. */
  g: number;
  /** `g` plus the least that is still to come. */
  f: number;
  from: Cell | null;
}

/** A binary heap: the cell with the smallest `f` comes out first. */
function pushCell(heap: Cell[], cell: Cell): void {
  let at = heap.length;
  heap.push(cell);
  while (at > 0) {
    const up = (at - 1) >> 1;
    const parent = heap[up] as Cell;
    if (parent.f <= cell.f) break;
    heap[at] = parent;
    at = up;
  }
  heap[at] = cell;
}
function popCell(heap: Cell[]): Cell | undefined {
  const top = heap[0];
  const last = heap.pop();
  if (last === undefined || heap.length === 0) return top;
  let at = 0;
  for (;;) {
    let down = 2 * at + 1;
    if (down >= heap.length) break;
    if (down + 1 < heap.length && (heap[down + 1] as Cell).f < (heap[down] as Cell).f) down += 1;
    const child = heap[down] as Cell;
    if (child.f >= last.f) break;
    heap[at] = child;
    at = down;
  }
  heap[at] = last;
  return top;
}

/** A* over square cells of `cellM`, then the corners that are needed; null when there is no way. */
function search(from: Point, to: Point, clearM: number, areaData: AreaData): Point[] | null {
  const { cellM, tightClearM } = boat.captain;
  const known = new Map<number, boolean>();
  const isOpen = (i: number, j: number): boolean => {
    const key = cellKey(i, j);
    let open = known.get(key);
    if (open === undefined) {
      open = waterOk(i * cellM, j * cellM, clearM, areaData);
      known.set(key, open);
    }
    return open;
  };
  /** The nearest open cell with water all the way to it: not one across a spit of land. */
  const nearestOpen = (p: Point, lineM: number): [number, number] | null => {
    const ci = Math.round(p[0] / cellM);
    const cj = Math.round(p[1] / cellM);
    const cells: { i: number; j: number; d: number }[] = [];
    for (let i = ci - START_RINGS; i <= ci + START_RINGS; i += 1) {
      for (let j = cj - START_RINGS; j <= cj + START_RINGS; j += 1) {
        cells.push({ i, j, d: distance(p, [i * cellM, j * cellM]) });
      }
    }
    // A boat in the made-up marina, which counts as closed: any open cell.
    const inWater = waterOk(p[0], p[1], lineM, areaData);
    const found = cells
      .sort((a, b) => a.d - b.d)
      .find(
        ({ i, j }) =>
          isOpen(i, j) && (!inWater || clearWay([i * cellM, j * cellM], p, lineM, areaData)),
      );
    return found ? [found.i, found.j] : null;
  };
  const start = nearestOpen(from, START_CLEAR_M);
  const end = start && nearestOpen(to, tightClearM);
  if (!start || !end) return null;
  const toGo = (i: number, j: number): number => {
    const di = Math.abs(i - end[0]);
    const dj = Math.abs(j - end[1]);
    return cellM * (Math.max(di, dj) + (Math.SQRT2 - 1) * Math.min(di, dj));
  };
  const best = new Map<number, number>([[cellKey(...start), 0]]);
  const closed = new Set<number>();
  const heap: Cell[] = [{ i: start[0], j: start[1], g: 0, f: toGo(...start), from: null }];
  let reached: Cell | null = null;
  for (let cell = popCell(heap); cell; cell = popCell(heap)) {
    if (cell.i === end[0] && cell.j === end[1]) {
      reached = cell;
      break;
    }
    const key = cellKey(cell.i, cell.j);
    if (closed.has(key)) continue;
    closed.add(key);
    if (closed.size > MAX_CELLS) return null;
    for (let di = -1; di <= 1; di += 1) {
      for (let dj = -1; dj <= 1; dj += 1) {
        if (di === 0 && dj === 0) continue;
        const i = cell.i + di;
        const j = cell.j + dj;
        const next = cellKey(i, j);
        if (closed.has(next) || !isOpen(i, j)) continue;
        const g = cell.g + (di !== 0 && dj !== 0 ? cellM * Math.SQRT2 : cellM);
        if (g >= (best.get(next) ?? Infinity)) continue;
        // Two cells with little water round them can have a pier or a spit between them.
        const middle: Point = [(cell.i + i) * 0.5 * cellM, (cell.j + j) * 0.5 * cellM];
        if (clearM < cellM && !waterOk(...middle, clearM, areaData)) continue;
        best.set(next, g);
        pushCell(heap, { i, j, g, f: g + toGo(i, j), from: cell });
      }
    }
  }
  if (!reached) return null;
  const path: Point[] = [to];
  for (let cell: Cell | null = reached; cell; cell = cell.from) {
    path.push([cell.i * cellM, cell.j * cellM]);
  }
  path.push(from);
  path.reverse();
  // Straightened: from each corner to the furthest later point in a clear line.
  const lineClearM = Math.max(tightClearM, 0.8 * clearM);
  const corners: Point[] = [];
  for (let at = 0; at < path.length - 1;) {
    let next = path.length - 1;
    while (
      next > at + 1 &&
      !clearWay(path[at] as Point, path[next] as Point, lineClearM, areaData)
    ) {
      next -= 1;
    }
    corners.push(path[next] as Point);
    at = next;
  }
  return corners;
}

/** The corners from `from` (left out) to `to` (last), round land; null when there is none. */
export function around(from: Point, to: Point, areaData: AreaData = area): Point[] | null {
  const C = boat.captain;
  if (!waterOk(to[0], to[1], C.tightClearM, areaData)) return null;
  if (clearWay(from, to, C.boardClearM, areaData)) return [to];
  return search(from, to, C.clearM, areaData) ?? search(from, to, C.tightClearM, areaData);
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
  const board = up
    ? Math.max(C.maxBoardM, d / C.boardsPerLeg)
    : Math.max(C.maxRunM, d / C.runsPerLeg);
  const k0 = Math.max(1, Math.ceil(longest / board));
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
