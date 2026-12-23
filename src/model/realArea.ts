import type { RealHarbourData } from './realHarbour';
import type { AreaData } from './area';
import type { RealLandData } from './landObjects';
import { rockMound } from './seabed';

/**
 * A real sailing area built from open map data (PHASE_REAL_AREA_SPEC 4.1): its depth grids, its
 * coast rings and an index over them, and the depth at a map point. Pure.
 */

export interface RealGrid {
  south: number;
  west: number;
  north: number;
  east: number;
  cols: number;
  rows: number;
  depthDm: string;
}
export interface RealLight {
  colour: 'red' | 'green' | 'white' | 'yellow';
  character: 'F' | 'Fl' | 'LFl' | 'Q' | 'VQ' | 'Iso' | 'Oc';
  group: number;
  periodS: number;
}
export type SeamarkKind =
  | 'port'
  | 'starboard'
  | 'north'
  | 'east'
  | 'south'
  | 'west'
  | 'danger'
  | 'special'
  | 'safe'
  | 'light';
export interface RealSeamark {
  kind: SeamarkKind;
  shape: 'buoy' | 'beacon' | 'light';
  eastM: number;
  northM: number;
  name?: string;
  light?: RealLight;
}
export interface RealAreaData {
  credits: string[];
  licence: string;
  fetched: string;
  sailBox: { west: number; east: number; south: number; north: number };
  coast: number[][];
  grid: RealGrid;
  farGrid: RealGrid;
  rocks: [number, number][];
  seamarks: RealSeamark[];
  /** The land objects (section 7b), from their own file, put here by `main.ts`. */
  land?: RealLandData;
  /** The piers and the yachts at them (`realHarbour.ts`): put in when the app loads the area. */
  harbour?: RealHarbourData;
}

/** The rules of the real area's model (assumptions in BOAT_REFERENCE section 5). */
export const REAL = {
  /** Coast index bucket size, m. */
  bucketM: 100,
  /** How far the depth looks for the coast, m. */
  shoreSearchM: 700,
  /** The least depth of water away from the shore, m. */
  minDepthM: 4.0,
  /** Metres of depth per metre from the coast. */
  shoreSlope: 0.15,
  /** The least height of land, m. */
  minLandM: 1.0,
  /** Metres of height per metre from the coast. */
  landSlope: 0.3,
  /** The bottom is rock this close to the coast, m. */
  rockShoreM: 15,
  /** The horizon's samples: from, to and every, m (M126). */
  horizonFromM: 400,
  horizonToM: 25000,
  horizonStepM: 100,
  /** The eye's height for the horizon, m. */
  eyeM: 2.5,
  /** The curvature drop's factor (not tunable). */
  refraction: 0.87,
  /** The Earth's mean radius, m (not tunable). */
  earthRadiusM: 6371008.8,
  /** The boat's move before the horizon is computed again, m. */
  horizonRecomputeM: 300,
  /** A charted rock's mound: its radius and the depth of water over its top, m (M127; OSM gives no depth: an assumption). */
  rockRadiusM: 6,
  rockTopM: 0.5,
  /** The edge of the map (M129): the notice this close to the sail box's edge, m; it shows again only after the boat was this far inside, m; the stop holds the boat this far inside, m. */
  edgeWarnM: 500,
  edgeRearmM: 700,
  edgeInsetM: 0.5,
} as const;

const EARTH_M_PER_DEG = (Math.PI / 180) * 6371008.8;

type Origin = { latitudeDeg: number; longitudeDeg: number };

const gridCache = new WeakMap<RealGrid, Int16Array>();

/** The decoded grid: Int16 decimetres of water (negative on land), row 0 = north. Cached per RealGrid object. */
export function gridValues(g: RealGrid): Int16Array {
  const found = gridCache.get(g);
  if (found) return found;
  const text = atob(g.depthDm);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const values = new Int16Array(bytes.length >> 1);
  for (let i = 0; i < values.length; i += 1) values[i] = view.getInt16(i * 2, true);
  gridCache.set(g, values);
  return values;
}

function toLatLon(eastM: number, northM: number, origin: Origin): [number, number] {
  const cos0 = Math.cos((origin.latitudeDeg * Math.PI) / 180);
  return [
    origin.latitudeDeg + northM / EARTH_M_PER_DEG,
    origin.longitudeDeg + eastM / (EARTH_M_PER_DEG * cos0),
  ];
}

/** Bilinear depth (m, + water) from the grid at a map point; indices clamped to the grid. */
export function gridAt(g: RealGrid, eastM: number, northM: number, origin: Origin): number {
  const values = gridValues(g);
  const [lat, lon] = toLatLon(eastM, northM, origin);
  const cellLon = (g.east - g.west) / g.cols;
  const cellLat = (g.north - g.south) / g.rows;
  const c = Math.max(0, Math.min(g.cols - 1, (lon - g.west) / cellLon - 0.5));
  const r = Math.max(0, Math.min(g.rows - 1, (g.north - lat) / cellLat - 0.5));
  const c0 = Math.floor(c);
  const r0 = Math.floor(r);
  const c1 = Math.min(g.cols - 1, c0 + 1);
  const r1 = Math.min(g.rows - 1, r0 + 1);
  const fc = c - c0;
  const fr = r - r0;
  const at = (row: number, col: number): number => (values[row * g.cols + col] ?? 0) / 10;
  const top = at(r0, c0) * (1 - fc) + at(r0, c1) * fc;
  const bottom = at(r1, c0) * (1 - fc) + at(r1, c1) * fc;
  return top * (1 - fr) + bottom * fr;
}

/** The grid's box in map metres. */
export function gridBox(
  g: RealGrid,
  origin: Origin,
): { west: number; east: number; south: number; north: number } {
  const perLon = EARTH_M_PER_DEG * Math.cos((origin.latitudeDeg * Math.PI) / 180);
  return {
    west: (g.west - origin.longitudeDeg) * perLon,
    east: (g.east - origin.longitudeDeg) * perLon,
    south: (g.south - origin.latitudeDeg) * EARTH_M_PER_DEG,
    north: (g.north - origin.latitudeDeg) * EARTH_M_PER_DEG,
  };
}

/** True when the map point lies inside the grid's box. */
export function inGrid(g: RealGrid, eastM: number, northM: number, origin: Origin): boolean {
  const [lat, lon] = toLatLon(eastM, northM, origin);
  return lat >= g.south && lat <= g.north && lon >= g.west && lon <= g.east;
}

export interface CoastIndex {
  /** True on land. Exact for the stored rings. */
  isLand(eastM: number, northM: number): boolean;
  /** The nearest coast edge within maxM: distance and the outward normal (land → water); null if none. */
  nearestCoast(
    eastM: number,
    northM: number,
    maxM: number,
  ): { distanceM: number; normalE: number; normalN: number } | null;
  /** The coast vertices within maxM (for the corner-in-hull contact test, M127). */
  verticesNear(eastM: number, northM: number, maxM: number): [number, number][];
}

/** Orientation of c against the line a→b: >0 left, <0 right. */
function orient(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function buildIndex(real: RealAreaData): CoastIndex {
  const B = REAL.bucketM;
  // Edges as flat arrays: ax, ay, bx, by.
  const ex: number[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const ring of real.coast) {
    const n = ring.length / 2;
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      const ax = ring[2 * i] ?? 0;
      const ay = ring[2 * i + 1] ?? 0;
      ex.push(ax, ay, ring[2 * j] ?? 0, ring[2 * j + 1] ?? 0);
      minX = Math.min(minX, ax);
      minY = Math.min(minY, ay);
      maxX = Math.max(maxX, ax);
      maxY = Math.max(maxY, ay);
    }
  }
  const edgeCount = ex.length / 4;
  const cols = Math.max(1, Math.ceil((maxX - minX) / B));
  const rows = Math.max(1, Math.ceil((maxY - minY) / B));
  const buckets: number[][] = Array.from({ length: cols * rows }, () => []);
  const col = (x: number): number => Math.floor((x - minX) / B);
  const row = (y: number): number => Math.floor((y - minY) / B);
  const clampC = (c: number): number => Math.max(0, Math.min(cols - 1, c));
  const clampR = (r: number): number => Math.max(0, Math.min(rows - 1, r));
  for (let e = 0; e < edgeCount; e += 1) {
    const ax = ex[4 * e] ?? 0;
    const ay = ex[4 * e + 1] ?? 0;
    const bx = ex[4 * e + 2] ?? 0;
    const by = ex[4 * e + 3] ?? 0;
    const c0 = clampC(col(Math.min(ax, bx)));
    const c1 = clampC(col(Math.max(ax, bx)));
    const r0 = clampR(row(Math.min(ay, by)));
    const r1 = clampR(row(Math.max(ay, by)));
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) buckets[r * cols + c]?.push(e);
    }
  }
  // Each bucket centre's class, by one scanline per bucket row.
  const centreLand = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r += 1) {
    const y = minY + (r + 0.5) * B;
    const seen = new Set<number>();
    const xs: number[] = [];
    for (let c = 0; c < cols; c += 1) {
      for (const e of buckets[r * cols + c] ?? []) {
        if (seen.has(e)) continue;
        seen.add(e);
        const ax = ex[4 * e] ?? 0;
        const ay = ex[4 * e + 1] ?? 0;
        const bx = ex[4 * e + 2] ?? 0;
        const by = ex[4 * e + 3] ?? 0;
        if (ay > y !== by > y) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
    }
    xs.sort((a, b) => a - b);
    let k = 0;
    for (let c = 0; c < cols; c += 1) {
      const x = minX + (c + 0.5) * B;
      while (k < xs.length && (xs[k] ?? 0) < x) k += 1;
      centreLand[r * cols + c] = k % 2;
    }
  }
  const inBox = (x: number, y: number): boolean =>
    x >= minX && x < minX + cols * B && y >= minY && y < minY + rows * B;

  const stamp = new Uint32Array(edgeCount);
  let mark = 0;

  return {
    isLand(x, y) {
      if (!inBox(x, y)) return false;
      const c = clampC(col(x));
      const r = clampR(row(y));
      const cx = minX + (c + 0.5) * B;
      const cy = minY + (r + 0.5) * B;
      let land = centreLand[r * cols + c] === 1;
      for (const e of buckets[r * cols + c] ?? []) {
        const ax = ex[4 * e] ?? 0;
        const ay = ex[4 * e + 1] ?? 0;
        const bx = ex[4 * e + 2] ?? 0;
        const by = ex[4 * e + 3] ?? 0;
        const d1 = orient(ax, ay, bx, by, cx, cy);
        const d2 = orient(ax, ay, bx, by, x, y);
        const d3 = orient(cx, cy, x, y, ax, ay);
        const d4 = orient(cx, cy, x, y, bx, by);
        if (
          ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
          ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
        ) {
          land = !land;
        }
      }
      return land;
    },
    nearestCoast(x, y, maxM) {
      mark += 1;
      const pc = clampC(col(x));
      const pr = clampR(row(y));
      let best = Infinity;
      let bestE = -1;
      const maxK = Math.max(cols, rows);
      for (let k = 0; k <= maxK; k += 1) {
        let ringMin = Infinity;
        for (let r = pr - k; r <= pr + k; r += 1) {
          if (r < 0 || r >= rows) continue;
          const edgeRow = r === pr - k || r === pr + k;
          for (let c = pc - k; c <= pc + k; c += edgeRow ? 1 : 2 * k) {
            if (c >= 0 && c < cols) {
              const bx0 = minX + c * B;
              const by0 = minY + r * B;
              const dx = Math.max(bx0 - x, 0, x - (bx0 + B));
              const dy = Math.max(by0 - y, 0, y - (by0 + B));
              const d = Math.hypot(dx, dy);
              ringMin = Math.min(ringMin, d);
              if (d <= Math.min(best, maxM)) {
                for (const e of buckets[r * cols + c] ?? []) {
                  if (stamp[e] === mark) continue;
                  stamp[e] = mark;
                  const ax = ex[4 * e] ?? 0;
                  const ay = ex[4 * e + 1] ?? 0;
                  const sx = (ex[4 * e + 2] ?? 0) - ax;
                  const sy = (ex[4 * e + 3] ?? 0) - ay;
                  const l2 = sx * sx + sy * sy;
                  const t =
                    l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * sx + (y - ay) * sy) / l2));
                  const dist = Math.hypot(x - (ax + t * sx), y - (ay + t * sy));
                  if (dist < best) {
                    best = dist;
                    bestE = e;
                  }
                }
              }
            }
            if (k === 0) break;
          }
        }
        if (ringMin > Math.min(best, maxM)) break;
      }
      if (bestE < 0 || best > maxM) return null;
      const sx = (ex[4 * bestE + 2] ?? 0) - (ex[4 * bestE] ?? 0);
      const sy = (ex[4 * bestE + 3] ?? 0) - (ex[4 * bestE + 1] ?? 0);
      const len = Math.hypot(sx, sy) || 1;
      return { distanceM: best, normalE: sy / len, normalN: -sx / len };
    },
    verticesNear(x, y, maxM) {
      mark += 1;
      const out: [number, number][] = [];
      const c0 = clampC(col(x - maxM));
      const c1 = clampC(col(x + maxM));
      const r0 = clampR(row(y - maxM));
      const r1 = clampR(row(y + maxM));
      for (let r = r0; r <= r1; r += 1) {
        for (let c = c0; c <= c1; c += 1) {
          for (const e of buckets[r * cols + c] ?? []) {
            if (stamp[e] === mark) continue;
            stamp[e] = mark;
            const ax = ex[4 * e] ?? 0;
            const ay = ex[4 * e + 1] ?? 0;
            if (Math.hypot(ax - x, ay - y) <= maxM) out.push([ax, ay]);
          }
        }
      }
      return out;
    },
  };
}

/** The rock bucket size, m. */
const ROCK_BUCKET_M = 100;

const rockCache = new WeakMap<RealAreaData, Map<string, [number, number][]>>();

function rockBuckets(real: RealAreaData): Map<string, [number, number][]> {
  const found = rockCache.get(real);
  if (found) return found;
  const built = new Map<string, [number, number][]>();
  for (const rock of real.rocks) {
    const key = `${Math.floor(rock[0] / ROCK_BUCKET_M)},${Math.floor(rock[1] / ROCK_BUCKET_M)}`;
    const list = built.get(key);
    if (list) list.push(rock);
    else built.set(key, [rock]);
  }
  rockCache.set(real, built);
  return built;
}

/** The charted rocks within maxM (≤ 100 m) of a map point: the point's 100 m bucket and its 8 neighbours. */
export function rocksNear(
  real: RealAreaData,
  eastM: number,
  northM: number,
  maxM: number,
): [number, number][] {
  const buckets = rockBuckets(real);
  const c = Math.floor(eastM / ROCK_BUCKET_M);
  const r = Math.floor(northM / ROCK_BUCKET_M);
  const out: [number, number][] = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      for (const rock of buckets.get(`${c + dc},${r + dr}`) ?? []) {
        if (Math.hypot(rock[0] - eastM, rock[1] - northM) <= maxM) out.push(rock);
      }
    }
  }
  return out;
}

const indexCache = new WeakMap<RealAreaData, CoastIndex>();

/** Built once per RealAreaData and cached. */
export function coastIndex(real: RealAreaData): CoastIndex {
  const found = indexCache.get(real);
  if (found) return found;
  const built = buildIndex(real);
  indexCache.set(real, built);
  return built;
}

/** Depth at a map point in the real area (m, + water, − land height). */
export function realDepthAt(eastM: number, northM: number, areaData: AreaData): number {
  const real = areaData.real;
  if (!real) return areaData.openDepthM;
  const index = coastIndex(real);
  const g = gridAt(real.grid, eastM, northM, areaData.position);
  const near = index.nearestCoast(eastM, northM, REAL.shoreSearchM);
  const s = near ? near.distanceM : Infinity;
  const natural = index.isLand(eastM, northM)
    ? -Math.min(Math.max(-g, REAL.minLandM), REAL.landSlope * s)
    : Math.min(Math.max(g, REAL.minDepthM), REAL.shoreSlope * s);
  let depth = natural;
  for (const [rockE, rockN] of rocksNear(real, eastM, northM, REAL.rockRadiusM)) {
    const rock = {
      eastM: rockE,
      northM: rockN,
      radiusM: REAL.rockRadiusM,
      topDepthM: REAL.rockTopM,
    };
    depth = Math.min(depth, rockMound(natural, eastM, northM, rock));
  }
  return depth;
}

/**
 * Elevation angle (deg ≥ 0) of the highest land on each bearing (i · stepDeg) seen from a map
 * point: samples from `REAL.horizonFromM` to `REAL.horizonToM` every `REAL.horizonStepM`, the
 * height from the data grid where it reaches, else the far grid (the raw grids, not
 * `realDepthAt`); angle = atan2(h − drop − eye, d) with the curvature drop. Water is skipped;
 * a bearing with no land above the horizon gives 0.
 */
export function realHorizonProfile(
  eastM: number,
  northM: number,
  areaData: AreaData,
  stepDeg = 1,
): number[] {
  const real = areaData.real;
  if (!real) return [];
  const origin = areaData.position;
  const count = Math.round(360 / stepDeg);
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const b = ((i * stepDeg) / 180) * Math.PI;
    const se = Math.sin(b);
    const sn = Math.cos(b);
    let best = 0;
    for (let d = REAL.horizonFromM; d <= REAL.horizonToM; d += REAL.horizonStepM) {
      const e = eastM + se * d;
      const n = northM + sn * d;
      const g = inGrid(real.grid, e, n, origin)
        ? gridAt(real.grid, e, n, origin)
        : gridAt(real.farGrid, e, n, origin);
      const h = -g;
      if (h <= 0) continue;
      const drop = (REAL.refraction * d * d) / (2 * REAL.earthRadiusM);
      const angle = (Math.atan2(h - drop - REAL.eyeM, d) * 180) / Math.PI;
      if (angle > best) best = angle;
    }
    out.push(best);
  }
  return out;
}
