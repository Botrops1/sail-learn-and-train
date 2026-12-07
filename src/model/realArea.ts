import type { AreaData } from './area';

/**
 * A real sailing area built from open map data (PHASE_REAL_AREA_SPEC 4.1): the depth grid, the
 * coast rings and their index, and the depth at a map point. Pure.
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
}

/** The real area's rules (assumptions in BOAT_REFERENCE section 5; tunable unless marked). */
export const REAL = {
  /** Coast index bucket size, m (not tunable). */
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
} as const;

const M_PER_DEG = (Math.PI / 180) * 6371008.8;

type Origin = { latitudeDeg: number; longitudeDeg: number };

const gridCache = new WeakMap<RealGrid, Int16Array>();

/** The decoded grid: Int16 decimetres of water (negative on land), row 0 = north. Cached per RealGrid object. */
export function gridValues(g: RealGrid): Int16Array {
  const found = gridCache.get(g);
  if (found) return found;
  const bin = atob(g.depthDm);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const values = new Int16Array(bytes.length / 2);
  for (let i = 0; i < values.length; i += 1) values[i] = view.getInt16(i * 2, true);
  gridCache.set(g, values);
  return values;
}

function toLatLon(eastM: number, northM: number, origin: Origin): [number, number] {
  const lat = origin.latitudeDeg + northM / M_PER_DEG;
  const lon =
    origin.longitudeDeg + eastM / (M_PER_DEG * Math.cos((origin.latitudeDeg * Math.PI) / 180));
  return [lat, lon];
}

/** Bilinear depth (m, + water) from the grid at a map point; indices clamped to the grid. */
export function gridAt(g: RealGrid, eastM: number, northM: number, origin: Origin): number {
  const [lat, lon] = toLatLon(eastM, northM, origin);
  const cellLon = (g.east - g.west) / g.cols;
  const cellLat = (g.north - g.south) / g.rows;
  const c = Math.max(0, Math.min(g.cols - 1, (lon - g.west) / cellLon - 0.5));
  const r = Math.max(0, Math.min(g.rows - 1, (g.north - lat) / cellLat - 0.5));
  const c0 = Math.min(g.cols - 2, Math.floor(c));
  const r0 = Math.min(g.rows - 2, Math.floor(r));
  const fc = c - c0;
  const fr = r - r0;
  const v = gridValues(g);
  const at = (rr: number, cc: number): number => (v[rr * g.cols + cc] ?? 0) / 10;
  const top = at(r0, c0) * (1 - fc) + at(r0, c0 + 1) * fc;
  const bottom = at(r0 + 1, c0) * (1 - fc) + at(r0 + 1, c0 + 1) * fc;
  return top * (1 - fr) + bottom * fr;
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
  /** The coast vertices within maxM. */
  verticesNear(eastM: number, northM: number, maxM: number): [number, number][];
}

/** Proper intersection of segments p1–p2 and p3–p4. */
function crosses(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return d1 > 0 !== d2 > 0 && d3 > 0 !== d4 > 0 && d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0;
}

function buildIndex(real: RealAreaData): CoastIndex {
  const size = REAL.bucketM;
  // Edges as flat arrays: ax, ay, bx, by.
  const edges: number[] = [];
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
      const bx = ring[2 * j] ?? 0;
      const by = ring[2 * j + 1] ?? 0;
      edges.push(ax, ay, bx, by);
      minX = Math.min(minX, ax);
      maxX = Math.max(maxX, ax);
      minY = Math.min(minY, ay);
      maxY = Math.max(maxY, ay);
    }
  }
  const cols = Math.max(1, Math.ceil((maxX - minX) / size));
  const rows = Math.max(1, Math.ceil((maxY - minY) / size));
  const buckets: number[][] = Array.from({ length: cols * rows }, () => []);
  const edgeCount = edges.length / 4;
  const colOf = (x: number): number => Math.floor((x - minX) / size);
  const rowOf = (y: number): number => Math.floor((y - minY) / size);
  for (let k = 0; k < edgeCount; k += 1) {
    const ax = edges[4 * k] ?? 0;
    const ay = edges[4 * k + 1] ?? 0;
    const bx = edges[4 * k + 2] ?? 0;
    const by = edges[4 * k + 3] ?? 0;
    const c0 = Math.max(0, colOf(Math.min(ax, bx)));
    const c1 = Math.min(cols - 1, colOf(Math.max(ax, bx)));
    const r0 = Math.max(0, rowOf(Math.min(ay, by)));
    const r1 = Math.min(rows - 1, rowOf(Math.max(ay, by)));
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) buckets[r * cols + c]?.push(k);
    }
  }
  // Each bucket centre's class, by a scanline per bucket row.
  const centreLand = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r += 1) {
    const y = minY + (r + 0.5) * size;
    const xs: number[] = [];
    for (let k = 0; k < edgeCount; k += 1) {
      const ay = edges[4 * k + 1] ?? 0;
      const by = edges[4 * k + 3] ?? 0;
      if (ay > y !== by > y) {
        const ax = edges[4 * k] ?? 0;
        const bx = edges[4 * k + 2] ?? 0;
        xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    }
    xs.sort((a, b) => a - b);
    let i = 0;
    for (let c = 0; c < cols; c += 1) {
      const x = minX + (c + 0.5) * size;
      while (i < xs.length && (xs[i] ?? 0) < x) i += 1;
      centreLand[r * cols + c] = i % 2;
    }
  }
  const inBox = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < cols && r < rows;

  function isLand(e: number, n: number): boolean {
    const c = colOf(e);
    const r = rowOf(n);
    if (!inBox(c, r)) return false;
    const cx = minX + (c + 0.5) * size;
    const cy = minY + (r + 0.5) * size;
    let land = centreLand[r * cols + c] === 1;
    for (const k of buckets[r * cols + c] ?? []) {
      if (
        crosses(
          cx,
          cy,
          e,
          n,
          edges[4 * k] ?? 0,
          edges[4 * k + 1] ?? 0,
          edges[4 * k + 2] ?? 0,
          edges[4 * k + 3] ?? 0,
        )
      ) {
        land = !land;
      }
    }
    return land;
  }

  /** Visits the buckets in square rings round p's bucket until a ring cannot hold a point nearer than `bound()`. */
  function visit(
    e: number,
    n: number,
    maxM: number,
    each: (list: number[]) => void,
    bound: () => number = () => Infinity,
  ): void {
    const pc = colOf(e);
    const pr = rowOf(n);
    const maxRing = Math.ceil(maxM / size) + 1;
    for (let ring = 0; ring <= maxRing; ring += 1) {
      // The nearest a point of this ring's buckets can be to p.
      const reach = Math.max(0, (ring - 1) * size);
      if (reach > maxM || reach > bound()) break;
      for (let r = pr - ring; r <= pr + ring; r += 1) {
        for (let c = pc - ring; c <= pc + ring; c += 1) {
          if (Math.max(Math.abs(r - pr), Math.abs(c - pc)) !== ring || !inBox(c, r)) continue;
          each(buckets[r * cols + c] ?? []);
        }
      }
    }
  }

  function nearestCoast(
    e: number,
    n: number,
    maxM: number,
  ): { distanceM: number; normalE: number; normalN: number } | null {
    let best = Infinity;
    let bestK = -1;
    const seen = new Set<number>();
    visit(
      e,
      n,
      maxM,
      (list) => {
        for (const k of list) {
          if (seen.has(k)) continue;
          seen.add(k);
          const ax = edges[4 * k] ?? 0;
          const ay = edges[4 * k + 1] ?? 0;
          const ex = (edges[4 * k + 2] ?? 0) - ax;
          const ey = (edges[4 * k + 3] ?? 0) - ay;
          const l2 = ex * ex + ey * ey;
          const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((e - ax) * ex + (n - ay) * ey) / l2));
          const d = Math.hypot(e - ax - t * ex, n - ay - t * ey);
          if (d < best) {
            best = d;
            bestK = k;
          }
        }
      },
      () => best,
    );
    if (bestK < 0 || best > maxM) return null;
    const ex = (edges[4 * bestK + 2] ?? 0) - (edges[4 * bestK] ?? 0);
    const ey = (edges[4 * bestK + 3] ?? 0) - (edges[4 * bestK + 1] ?? 0);
    const len = Math.hypot(ex, ey) || 1;
    return { distanceM: best, normalE: ey / len, normalN: -ex / len };
  }

  function verticesNear(e: number, n: number, maxM: number): [number, number][] {
    const out: [number, number][] = [];
    const seen = new Set<number>();
    visit(e, n, maxM, (list) => {
      for (const k of list) {
        if (seen.has(k)) continue;
        seen.add(k);
        const ax = edges[4 * k] ?? 0;
        const ay = edges[4 * k + 1] ?? 0;
        if (Math.hypot(ax - e, ay - n) <= maxM) out.push([ax, ay]);
      }
    });
    return out;
  }

  return { isLand, nearestCoast, verticesNear };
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

/** Depth at a map point in the real area (m, + water, − land height); 0 outside a real area. */
export function realDepthAt(eastM: number, northM: number, areaData: AreaData): number {
  const real = areaData.real;
  if (!real) return 0;
  const g = gridAt(real.grid, eastM, northM, areaData.position);
  const index = coastIndex(real);
  const near = index.nearestCoast(eastM, northM, REAL.shoreSearchM);
  const s = near ? near.distanceM : Infinity;
  if (!index.isLand(eastM, northM)) {
    return Math.min(Math.max(g, REAL.minDepthM), REAL.shoreSlope * s);
  }
  return -Math.min(Math.max(-g, REAL.minLandM), REAL.landSlope * s);
}
