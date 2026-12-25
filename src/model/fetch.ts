import { area, type AreaData } from './area';
import { DEG } from './angles';
import { coastIndex, gridAt, inGrid } from './realArea';

/**
 * How far the wind has blown over open water before it reaches the boat (the fetch), measured on
 * the real map (PT-39): the distance to the first land upwind, averaged over a fan of directions,
 * because waves also come in from the sides. The exact coast near the boat, the coarse depth grid
 * further out; past the edge of the map the open Adriatic. Pure.
 */
export const FETCH = {
  /** The fan round the wind's direction, degrees; each ray counts by its cosine squared (assumption). */
  fanDeg: [-40, -20, 0, 20, 40],
  /** Steps along a ray: fine near the boat, coarser with the distance (a share of it), metres. */
  stepMinM: 20,
  stepShare: 0.04,
  stepMaxM: 400,
  /** The result is kept while the boat stays in this square and the wind in this many degrees. */
  keepM: 25,
  keepDeg: 2,
} as const;

/** The distances along a ray at which it looks for land, metres; the last one is `openM` or just past it. */
export function raySteps(openM: number): number[] {
  const steps: number[] = [];
  let s = 0;
  while (s < openM) {
    s += Math.min(FETCH.stepMaxM, Math.max(FETCH.stepMinM, s * FETCH.stepShare));
    steps.push(s);
  }
  return steps;
}

/** How much each ray of the fan counts, and the sum. */
export function fanWeights(): { weights: number[]; sum: number } {
  const weights = FETCH.fanDeg.map((off) => Math.cos(off * DEG) ** 2);
  return { weights, sum: weights.reduce((a, b) => a + b, 0) };
}

/** Along one ray: the metres of water before land, or before the map ends (then `openM`). */
function rayM(
  eastM: number,
  northM: number,
  towardsDeg: number,
  openM: number,
  areaData: AreaData,
): number {
  const real = areaData.real;
  if (!real) return openM;
  const coast = coastIndex(real);
  const origin = areaData.position;
  const e = Math.sin(towardsDeg * DEG);
  const n = Math.cos(towardsDeg * DEG);
  for (const s of raySteps(openM)) {
    const [pe, pn] = [eastM + e * s, northM + n * s];
    if (inGrid(real.grid, pe, pn, origin)) {
      if (coast.isLand(pe, pn)) return s;
    } else if (inGrid(real.farGrid, pe, pn, origin)) {
      if (gridAt(real.farGrid, pe, pn, origin) <= 0) return s;
    } else return openM;
  }
  return openM;
}

/** The wind's direction as the fetch is measured with it, degrees. */
export const fetchDirDeg = (fromDeg: number): number =>
  Math.round(fromDeg / FETCH.keepDeg) * FETCH.keepDeg;

let kept: { areaData: AreaData; key: string; km: number } | null = null;

/** The fetch at a map point for a wind from `fromDeg` (compass), km. Only in the real area. */
export function mapFetchKm(
  eastM: number,
  northM: number,
  fromDeg: number,
  areaData: AreaData = area,
): number {
  const square = (m: number) => Math.round(m / FETCH.keepM) * FETCH.keepM;
  const dir = fetchDirDeg(fromDeg);
  const key = `${square(eastM)}/${square(northM)}/${dir}`;
  if (kept && kept.key === key && kept.areaData === areaData) return kept.km;
  const openM = areaData.sea.fetchKm.open * 1000;
  const { weights, sum: weightSum } = fanWeights();
  let sum = 0;
  FETCH.fanDeg.forEach((off, i) => {
    sum += (weights[i] ?? 0) * rayM(square(eastM), square(northM), dir + off, openM, areaData);
  });
  const km = sum / weightSum / 1000;
  kept = { areaData, key, km };
  return km;
}
