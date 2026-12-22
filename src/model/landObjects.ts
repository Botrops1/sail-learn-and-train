/**
 * The real area's land objects as numbers (PHASE_REAL_AREA_SPEC section 7b; pure): buildings from
 * the map's footprints, and trees, bushes and stones scattered over the land by the map's woods,
 * scrub, orchards and bare rock (and sparsely over the rest of the land), plus the map's single
 * trees. The scatter is seeded by the cell's map position, so a place shows the same objects every
 * time and after the terrain is rebuilt round a new centre.
 */
import type { Rect } from './marina';
import { mulberry32 } from './random';

export type LandKind = 'wood' | 'scrub' | 'orchard' | 'rock';
/** `content/areas/<id>-land.json`, written by `npm run area:land -- <id>`. */
export interface RealLandData {
  id: string;
  credits: string[];
  fetched: string;
  buildingsFields: string[];
  /** [eastM, northM, lengthM, widthM, angleDeg (long side, counter-clockwise from east, [0, 180)), heightM] */
  buildings: number[][];
  /** Rings of [e0, n0, e1, n1, …], counter-clockwise, by kind. */
  areas: Record<LandKind, number[][]>;
  /** [e0, n0, e1, n1, …] */
  trees: number[];
}

export interface PlacedBuilding {
  eastM: number;
  northM: number;
  lengthM: number;
  widthM: number;
  angleDeg: number;
  /** The walls' foot (the lowest corner's ground, sunk by `LAND.sinkM`) and top, m above the water. */
  baseM: number;
  topM: number;
  /** A big building (flat roof); a small one gets a pitched tile roof. */
  big: boolean;
}
export interface PlacedThing {
  eastM: number;
  northM: number;
  /** The ground's height, m above the water. */
  baseM: number;
  /** The overall height, m. */
  sizeM: number;
  /** A random number in [0, 1) for turn and shade. */
  variant: number;
}
export interface LandObjects {
  buildings: PlacedBuilding[];
  trees: PlacedThing[];
  /** Tall, narrow trees (cypresses), a share of the trees. */
  cypresses: PlacedThing[];
  /** Umbrella pines (a tall bare trunk under a wide, flat crown), a share of the trees. */
  pines: PlacedThing[];
  bushes: PlacedThing[];
  stones: PlacedThing[];
  /** Low scrub, drawn at High detail only. */
  scrub: PlacedThing[];
}

type Odds = { tree: number; bush: number; stone: number };
/** The rules of the land objects (assumptions in BOAT_REFERENCE section 5; all tunable). */
export const LAND = {
  /** The scatter's cell, m (one object at most per cell), by detail. */
  cellM: { high: 14, low: 22 },
  /** Objects are placed within this distance of the terrain's centre, m. */
  reachM: 950,
  /** Ground lower than this (m above the water) gets no object: the water's edge and the beach. */
  minGroundM: 0.6,
  /** The chance of a tree, a bush or a stone in a cell, by land kind; `open` is the rest of the land. */
  odds: {
    wood: { tree: 0.75, bush: 0.15, stone: 0.02 },
    scrub: { tree: 0.12, bush: 0.6, stone: 0.08 },
    orchard: { tree: 0.55, bush: 0.05, stone: 0.02 },
    rock: { tree: 0.03, bush: 0.12, stone: 0.5 },
    open: { tree: 0.06, bush: 0.16, stone: 0.08 },
  } satisfies Record<LandKind | 'open', Odds>,
  /** The low dark scrub of the coast (maquis) between everything else, High detail only: its cell, how far, the chance in a cell by land kind, heights. */
  scrub: {
    cellM: 6.5,
    reachM: 620,
    odds: { wood: 0.7, scrub: 0.85, orchard: 0.12, rock: 0.35, open: 0.5 } satisfies Record<
      LandKind | 'open',
      number
    >,
    /** It thins out to nothing in clearings this wide, m. */
    clearingM: 55,
    /** None this close to a house, m. */
    houseClearM: 7,
    sizeM: [1.2, 3.4],
  },
  /** The share of the scattered trees that are cypresses, and that are umbrella pines. */
  cypressShare: 0.15,
  pineShare: 0.35,
  /** Heights, m: [least, greatest]. */
  treeM: [6, 12],
  cypressM: [8, 14],
  pineM: [8, 15],
  orchardTreeM: [3, 5],
  bushM: [1.1, 2.6],
  stoneM: [0.4, 1.4],
  /** Stones along the coast: one chance every `everyM` along each coast edge, `odds` of a stone,
   *  `acrossM` from the coast line (− into the water, + onto the land), standing on ground above `lowM`. */
  shore: { everyM: 4, odds: 0.6, acrossM: [-1.5, 5], lowM: -1.2, stoneM: [0.4, 1.8] },
  /** No plant or stone this close to a building's walls, m. */
  buildingClearM: 1.5,
  /** A building is big (flat roof) from this footprint (m²) or this wall height (m). */
  bigAreaM2: 300,
  bigHeightM: 10,
  /** How far the walls go into the ground below the lowest corner, m. */
  sinkM: 0.5,
} as const;

/**
 * The terrain's surface height (m, + up) at a map point, interpolated over the same triangles as
 * the terrain mesh (`render3d/seabed.ts`): vertex (row, col) at (west + col·step, south + row·step),
 * each cell split into (p00, p01, p10) and (p01, p11, p10), p01 to the east and p10 to the north.
 * Outside the grid: the nearest edge.
 */
export function gridGround(
  rect: Rect,
  stepM: number,
  columns: number,
  heights: ArrayLike<number>,
): (eastM: number, northM: number) => number {
  const rows = Math.round(heights.length / columns);
  return (e, n) => {
    const x = Math.min(Math.max((e - rect.west) / stepM, 0), columns - 1);
    const y = Math.min(Math.max((n - rect.south) / stepM, 0), rows - 1);
    const c = Math.min(Math.floor(x), columns - 2);
    const r = Math.min(Math.floor(y), rows - 2);
    const fx = x - c;
    const fy = y - r;
    const h00 = heights[r * columns + c] ?? 0;
    const h01 = heights[r * columns + c + 1] ?? 0;
    const h10 = heights[(r + 1) * columns + c] ?? 0;
    const h11 = heights[(r + 1) * columns + c + 1] ?? 0;
    if (fx + fy <= 1) return h00 + fx * (h01 - h00) + fy * (h10 - h00);
    return h11 + (1 - fx) * (h10 - h11) + (1 - fy) * (h01 - h11);
  };
}

/** A whole-number hash of a cell's indices: the seed of its objects. */
export function cellSeed(i: number, j: number): number {
  let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Ray-casting point-in-ring for a flat [e0, n0, e1, n1, …] ring. */
export function inFlatRing(flat: readonly number[], e: number, n: number): boolean {
  let odd = false;
  const count = flat.length / 2;
  for (let i = 0, j = count - 1; i < count; j = i++) {
    const ae = flat[i * 2] ?? 0;
    const an = flat[i * 2 + 1] ?? 0;
    const be = flat[j * 2] ?? 0;
    const bn = flat[j * 2 + 1] ?? 0;
    if (an > n !== bn > n && e < ((be - ae) * (n - an)) / (bn - an) + ae) odd = !odd;
  }
  return odd;
}

const KIND_ORDER: readonly LandKind[] = ['rock', 'orchard', 'scrub', 'wood'];

/**
 * The land kind of each scatter cell in a window, by testing each cell's centre against the
 * rings whose box overlaps the window. Later kinds in `KIND_ORDER` win where rings overlap.
 * Returns a lookup `(i, j) => kind | 'open'` for global cell indices inside the window.
 */
function kindRaster(
  land: RealLandData,
  i0: number,
  j0: number,
  cols: number,
  rows: number,
  cellM: number,
): (i: number, j: number) => LandKind | 'open' {
  const codes = new Uint8Array(cols * rows); // 0 = open, 1 + index in KIND_ORDER
  const west = i0 * cellM;
  const south = j0 * cellM;
  const east = west + cols * cellM;
  const north = south + rows * cellM;
  KIND_ORDER.forEach((kind, k) => {
    for (const ring of land.areas[kind] ?? []) {
      let minE = Infinity;
      let maxE = -Infinity;
      let minN = Infinity;
      let maxN = -Infinity;
      for (let p = 0; p < ring.length; p += 2) {
        const e = ring[p] ?? 0;
        const n = ring[p + 1] ?? 0;
        if (e < minE) minE = e;
        if (e > maxE) maxE = e;
        if (n < minN) minN = n;
        if (n > maxN) maxN = n;
      }
      if (maxE < west || minE > east || maxN < south || minN > north) continue;
      const ja = Math.max(0, Math.floor((minN - south) / cellM));
      const jb = Math.min(rows - 1, Math.floor((maxN - south) / cellM));
      const count = ring.length / 2;
      for (let jj = ja; jj <= jb; jj += 1) {
        // Scanline at the cells' centre line: the crossings, sorted, fill between pairs.
        const y = south + (jj + 0.5) * cellM;
        const xs: number[] = [];
        for (let a = 0, b = count - 1; a < count; b = a++) {
          const ae = ring[a * 2] ?? 0;
          const an = ring[a * 2 + 1] ?? 0;
          const be = ring[b * 2] ?? 0;
          const bn = ring[b * 2 + 1] ?? 0;
          if (an > y !== bn > y) xs.push(ae + ((y - an) * (be - ae)) / (bn - an));
        }
        xs.sort((p, q) => p - q);
        for (let x = 0; x + 1 < xs.length; x += 2) {
          const from = Math.max(0, Math.ceil(((xs[x] ?? 0) - west) / cellM - 0.5));
          const to = Math.min(cols - 1, Math.floor(((xs[x + 1] ?? 0) - west) / cellM - 0.5));
          for (let ii = from; ii <= to; ii += 1) codes[jj * cols + ii] = k + 1;
        }
      }
    }
  });
  return (i, j) => {
    const ii = i - i0;
    const jj = j - j0;
    if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) return 'open';
    const code = codes[jj * cols + ii] ?? 0;
    return code === 0 ? 'open' : (KIND_ORDER[code - 1] ?? 'open');
  };
}

const between = (range: readonly [number, number] | readonly number[], t: number) =>
  (range[0] ?? 0) + ((range[1] ?? 0) - (range[0] ?? 0)) * t;

/**
 * The land objects within `LAND.reachM` of `centre` (7b.3). `ground` is the terrain's height
 * (m, + up; `gridGround` of the terrain drawn). Buildings and the map's single trees come from the
 * data; trees, bushes and stones are scattered one per cell at most, by the cell's land kind.
 * Nothing stands where the ground is lower than `LAND.minGroundM`, and no plant or stone stands
 * within `LAND.buildingClearM` of a building.
 */
export function landObjectsNear(
  land: RealLandData,
  centre: { eastM: number; northM: number },
  cellM: number,
  ground: (eastM: number, northM: number) => number,
  coast: readonly (readonly number[])[] = [],
  scrub = false,
): LandObjects {
  const out: LandObjects = {
    buildings: [],
    trees: [],
    cypresses: [],
    pines: [],
    bushes: [],
    stones: [],
    scrub: [],
  };
  const reach = LAND.reachM;
  const near = (e: number, n: number) => Math.hypot(e - centre.eastM, n - centre.northM) <= reach;

  // Buildings, and a coarse hash of their footprints for the clearance test.
  const hashM = 25;
  const hash = new Map<
    string,
    { e: number; n: number; ux: number; uy: number; hl: number; hw: number }[]
  >();
  for (const b of land.buildings) {
    const [e = 0, n = 0, length = 0, width = 0, angleDeg = 0, height = 0] = b;
    if (!near(e, n)) continue;
    const a = (angleDeg * Math.PI) / 180;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const hl = length / 2;
    const hw = width / 2;
    const corners: [number, number][] = [
      [e + ux * hl - uy * hw, n + uy * hl + ux * hw],
      [e + ux * hl + uy * hw, n + uy * hl - ux * hw],
      [e - ux * hl - uy * hw, n - uy * hl + ux * hw],
      [e - ux * hl + uy * hw, n - uy * hl - ux * hw],
    ];
    const g = ground(e, n);
    if (g < LAND.minGroundM) continue;
    const low = Math.min(...corners.map(([ce, cn]) => ground(ce, cn)));
    if (low < 0) continue; // a corner in the water (a pier or a thin spit)
    out.buildings.push({
      eastM: e,
      northM: n,
      lengthM: length,
      widthM: width,
      angleDeg,
      baseM: low - LAND.sinkM,
      topM: g + height,
      big: length * width >= LAND.bigAreaM2 || height >= LAND.bigHeightM,
    });
    const r = Math.hypot(hl, hw) + (scrub ? LAND.scrub.houseClearM : LAND.buildingClearM);
    for (let i = Math.floor((e - r) / hashM); i <= Math.floor((e + r) / hashM); i += 1) {
      for (let j = Math.floor((n - r) / hashM); j <= Math.floor((n + r) / hashM); j += 1) {
        const key = `${i},${j}`;
        const list = hash.get(key) ?? [];
        list.push({ e, n, ux, uy, hl, hw });
        hash.set(key, list);
      }
    }
  }
  const clear = (e: number, n: number, byM: number = LAND.buildingClearM) => {
    for (const b of hash.get(`${Math.floor(e / hashM)},${Math.floor(n / hashM)}`) ?? []) {
      const de = e - b.e;
      const dn = n - b.n;
      const u = Math.abs(de * b.ux + dn * b.uy);
      const v = Math.abs(-de * b.uy + dn * b.ux);
      if (u <= b.hl + byM && v <= b.hw + byM) return false;
    }
    return true;
  };

  // The map's single trees.
  for (let p = 0; p + 1 < land.trees.length; p += 2) {
    const e = land.trees[p] ?? 0;
    const n = land.trees[p + 1] ?? 0;
    if (!near(e, n) || !clear(e, n)) continue;
    const g = ground(e, n);
    if (g < LAND.minGroundM) continue;
    const random = mulberry32(cellSeed(Math.round(e), Math.round(n)));
    out.trees.push({
      eastM: e,
      northM: n,
      baseM: g,
      sizeM: between(LAND.treeM, random()),
      variant: random(),
    });
  }

  // The scatter.
  const i0 = Math.floor((centre.eastM - reach) / cellM);
  const j0 = Math.floor((centre.northM - reach) / cellM);
  const cols = Math.floor((centre.eastM + reach) / cellM) - i0 + 1;
  const rows = Math.floor((centre.northM + reach) / cellM) - j0 + 1;
  const kindAt = kindRaster(land, i0, j0, cols, rows, cellM);
  for (let j = j0; j < j0 + rows; j += 1) {
    for (let i = i0; i < i0 + cols; i += 1) {
      const random = mulberry32(cellSeed(i, j));
      const e = (i + random()) * cellM;
      const n = (j + random()) * cellM;
      const pick = random();
      const size = random();
      const variant = random();
      if (!near(e, n)) continue;
      const kind = kindAt(i, j);
      const odds: Odds = LAND.odds[kind];
      if (pick >= odds.tree + odds.bush + odds.stone) continue;
      const g = ground(e, n);
      if (g < LAND.minGroundM || !clear(e, n)) continue;
      const thing = { eastM: e, northM: n, baseM: g, variant };
      if (pick < odds.tree) {
        if (kind === 'orchard')
          out.trees.push({ ...thing, sizeM: between(LAND.orchardTreeM, size) });
        else if (variant < LAND.cypressShare)
          out.cypresses.push({ ...thing, sizeM: between(LAND.cypressM, size) });
        else if (variant < LAND.cypressShare + LAND.pineShare)
          out.pines.push({ ...thing, sizeM: between(LAND.pineM, size) });
        else out.trees.push({ ...thing, sizeM: between(LAND.treeM, size) });
      } else if (pick < odds.tree + odds.bush) {
        out.bushes.push({ ...thing, sizeM: between(LAND.bushM, size) });
      } else {
        out.stones.push({ ...thing, sizeM: between(LAND.stoneM, size) });
      }
    }
  }
  if (scrub) {
    const s = LAND.scrub;
    const si = Math.floor((centre.eastM - s.reachM) / s.cellM);
    const sj = Math.floor((centre.northM - s.reachM) / s.cellM);
    const across = Math.ceil((2 * s.reachM) / s.cellM) + 1;
    for (let j = sj; j < sj + across; j += 1) {
      for (let i = si; i < si + across; i += 1) {
        const random = mulberry32(cellSeed(i + 7919, j - 104729));
        const e = (i + random()) * s.cellM;
        const n = (j + random()) * s.cellM;
        const pick = random();
        const size = random();
        const variant = random();
        if (Math.hypot(e - centre.eastM, n - centre.northM) > s.reachM) continue;
        const kind = kindAt(Math.floor(e / cellM), Math.floor(n / cellM));
        // Thickets and clearings, not an even sprinkle.
        const w = (2 * Math.PI) / (2 * s.clearingM);
        const thick =
          0.62 + 0.5 * Math.sin(e * w + 1.7 * Math.sin(n * w * 0.6)) * Math.cos(n * w * 0.9 + 1.1);
        if (pick >= s.odds[kind] * thick) continue;
        const g = ground(e, n);
        if (g < LAND.minGroundM + 0.4 || !clear(e, n, s.houseClearM)) continue;
        out.scrub.push({ eastM: e, northM: n, baseM: g, sizeM: between(s.sizeM, size), variant });
      }
    }
  }
  // Stones along the coast (the rings are counter-clockwise: the outward normal points to the water).
  const sh = LAND.shore;
  coast.forEach((ring, r) => {
    const count = ring.length / 2;
    for (let a = 0; a < count; a += 1) {
      const b = (a + 1) % count;
      const ae = ring[a * 2] ?? 0;
      const an = ring[a * 2 + 1] ?? 0;
      const ex = (ring[b * 2] ?? 0) - ae;
      const ey = (ring[b * 2 + 1] ?? 0) - an;
      const length = Math.hypot(ex, ey);
      if (length === 0) continue;
      if (!near(ae, an) && !near(ae + ex, an + ey) && length < 2 * reach) continue;
      const outE = ey / length;
      const outN = -ex / length;
      const steps = Math.max(1, Math.round(length / sh.everyM));
      for (let k = 0; k < steps; k += 1) {
        const random = mulberry32(cellSeed(r * 100003 + a, k));
        const t = (k + random()) / steps;
        const across = between(sh.acrossM, random());
        const pick = random();
        const size = random();
        const variant = random();
        if (pick >= sh.odds) continue;
        const e = ae + ex * t - outE * across;
        const n = an + ey * t - outN * across;
        if (!near(e, n)) continue;
        const g = ground(e, n);
        if (g < sh.lowM || !clear(e, n)) continue;
        out.stones.push({
          eastM: e,
          northM: n,
          baseM: g,
          sizeM: between(sh.stoneM, size),
          variant,
        });
      }
    }
  });
  return out;
}
