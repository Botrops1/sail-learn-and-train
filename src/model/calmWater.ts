import { DEG } from './angles';
import { area, type AreaData } from './area';
import bays from '../../content/areas/bays.json';
import { FETCH, fanWeights, fetchDirDeg, mapFetchKm, raySteps } from './fetch';
import { localWindMean } from './localWinds';
import { coastIndex, gridAt, gridBox } from './realArea';
import { seaSize } from './waves';

/**
 * Where the water stays calm in a wind (PHASE_DESKTOP2_SPEC 6): the waves the app itself would
 * make at every place of the real map, worked out ahead for the whole chart. The same rays and
 * steps as `mapFetchKm`, over a land map with small cells instead of the exact coast, so the whole
 * area takes well under a second and can be done in slices. Pure.
 */
export const CALM = {
  /** The side of a cell of the result and of the land map, metres. */
  cellM: 50,
  landCellM: 25,
  farCellM: 200,
  /** Up to this wave height (m) a band reaches: calm, some movement, rolling; above it rough (assumptions). */
  bandsM: [0.2, 0.4, 0.7],
  /** Less open water than this (km) counts as land close by (assumption). */
  landKm: 1,
} as const;

/** Long enough after a wind was chosen that it blows at full strength, seconds. */
const RISEN_S = 3600;

export const CALM_BANDS = ['calm', 'some', 'rolling', 'rough'] as const;
export type CalmBand = (typeof CALM_BANDS)[number];

/** The band of a wave height (m). */
export function calmBand(heightM: number): CalmBand {
  const i = CALM.bandsM.findIndex((upTo) => heightM < upTo);
  return CALM_BANDS[i < 0 ? CALM_BANDS.length - 1 : i] ?? 'rough';
}

export interface Bay {
  id: string;
  /** Written as on Croatian charts, the same in every language. */
  name: string;
  /** Where a yacht would lie. */
  eastM: number;
  northM: number;
  /** It has a button on the card. */
  inCard: boolean;
  /** The map is fitted to these when the card opens. */
  inView: boolean;
}

/** The bays to choose from in an area; none where there is no real map. */
export function calmBays(areaData: AreaData = area): readonly Bay[] {
  return (bays as unknown as Record<string, { bays: Bay[] }>)[areaData.id]?.bays ?? [];
}

/** The winds to choose from: the area's own, each at the strongest the app lets it blow. */
export type CalmWindId = 'bura' | 'jugo' | 'summer';
export interface CalmWind {
  id: CalmWindId;
  fromDeg: number;
  kn: number;
}

export function calmWinds(areaData: AreaData = area): CalmWind[] {
  const { bura, jugo, summer } = areaData.localWinds;
  return [
    { id: 'bura', fromDeg: bura.fromDeg, kn: bura.sizeKn.max },
    { id: 'jugo', fromDeg: jugo.fromDeg, kn: jugo.sizeKn.max },
    { id: 'summer', fromDeg: summer.seaBreeze.fromDeg, kn: summer.sizeKn.max },
  ];
}

/**
 * The strength to start a wind of the card with, so that it blows as hard as the card says at this
 * hour: the bura is stronger after dark.
 */
export function startSizeKn(
  wind: { id: CalmWindId; kn: number },
  utcMs: number,
  areaData: AreaData = area,
): number {
  const { twsKn } = localWindMean(wind.id, wind.kn, utcMs, RISEN_S, areaData);
  if (twsKn <= wind.kn) return wind.kn;
  const size = Math.round((wind.kn * wind.kn) / twsKn);
  return Math.max(areaData.localWinds[wind.id].sizeKn.min, size);
}

/** The waves at a place in a wind, exactly as the boat would get them there. */
export interface PlaceWaves {
  heightM: number;
  fetchKm: number;
  band: CalmBand;
}

/**
 * Why a place is as it is: `light`, this wind raises no waves even on the open sea; `land`, land
 * close by leaves them no room; `small`, there is open water but the wind is too light for more;
 * `open`, they grow over the open water.
 */
export type CalmReason = 'light' | 'land' | 'small' | 'open';

export function calmReason(
  { band, fetchKm }: PlaceWaves,
  windKn: number,
  areaData: AreaData = area,
): CalmReason {
  if (band !== 'calm') return 'open';
  const { heightM } = seaSize(windKn, areaData.sea.fetchKm.open);
  if (calmBand(heightM) === 'calm') return 'light';
  return fetchKm < CALM.landKm ? 'land' : 'small';
}

export function wavesAt(
  eastM: number,
  northM: number,
  wind: { fromDeg: number; kn: number },
  areaData: AreaData = area,
): PlaceWaves {
  const fetchKm = mapFetchKm(eastM, northM, wind.fromDeg, areaData);
  const { heightM } = seaSize(wind.kn, fetchKm);
  return { heightM, fetchKm, band: calmBand(heightM) };
}

interface Cells {
  west: number;
  south: number;
  cellM: number;
  cols: number;
  rows: number;
}
interface LandMap extends Cells {
  /** 1 = land; row 0 in the south. */
  land: Uint8Array;
}

function cellsOver(
  box: { west: number; east: number; south: number; north: number },
  cellM: number,
): Cells {
  return {
    west: box.west,
    south: box.south,
    cellM,
    cols: Math.ceil((box.east - box.west) / cellM),
    rows: Math.ceil((box.north - box.south) / cellM),
  };
}

/** The coast rings as cells: a cell is land when its middle is, found with one scan line per row. */
function coastMap(rings: readonly (readonly number[])[], cells: Cells): LandMap {
  const land = new Uint8Array(cells.cols * cells.rows);
  const crossings: number[][] = Array.from({ length: cells.rows }, () => []);
  for (const ring of rings) {
    const n = ring.length / 2;
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      const ax = ring[2 * i] ?? 0;
      const ay = ((ring[2 * i + 1] ?? 0) - cells.south) / cells.cellM - 0.5;
      const bx = ring[2 * j] ?? 0;
      const by = ((ring[2 * j + 1] ?? 0) - cells.south) / cells.cellM - 0.5;
      const from = Math.max(0, Math.ceil(Math.min(ay, by)));
      const to = Math.min(cells.rows - 1, Math.ceil(Math.max(ay, by)) - 1);
      for (let row = from; row <= to; row += 1) {
        crossings[row]?.push(ax + ((row - ay) * (bx - ax)) / (by - ay));
      }
    }
  }
  crossings.forEach((xs, row) => {
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const col = (x: number) => Math.ceil((x - cells.west) / cells.cellM - 0.5);
      const from = Math.max(0, col(xs[k] ?? 0));
      const to = Math.min(cells.cols, col(xs[k + 1] ?? 0));
      if (to > from) land.fill(1, row * cells.cols + from, row * cells.cols + to);
    }
  });
  return { ...cells, land };
}

const landMaps = new WeakMap<object, { near: LandMap; far: LandMap }>();

/** The land near by from the coast rings, further out from the coarse depth grid. Kept per area. */
function landOf(areaData: AreaData): { near: LandMap; far: LandMap } | null {
  const real = areaData.real;
  if (!real) return null;
  let maps = landMaps.get(real);
  if (!maps) {
    const near = coastMap(
      real.coast,
      cellsOver(gridBox(real.grid, areaData.position), CALM.landCellM),
    );
    const cells = cellsOver(gridBox(real.farGrid, areaData.position), CALM.farCellM);
    const land = new Uint8Array(cells.cols * cells.rows);
    for (let row = 0; row < cells.rows; row += 1) {
      for (let col = 0; col < cells.cols; col += 1) {
        const e = cells.west + (col + 0.5) * cells.cellM;
        const n = cells.south + (row + 0.5) * cells.cellM;
        if (gridAt(real.farGrid, e, n, areaData.position) <= 0) land[row * cells.cols + col] = 1;
      }
    }
    maps = { near, far: { ...cells, land } };
    landMaps.set(real, maps);
  }
  return maps;
}

/** The fetch at every cell of the waters one can sail in; −1 on land. Row 0 in the south. */
export interface FetchField extends Cells {
  fromDeg: number;
  km: Float32Array;
  /** The rows worked out so far; all of them when it is `rows`. */
  done: number;
}

/** An empty field for a wind from `fromDeg` (compass), or null without a real map. */
export function newFetchField(fromDeg: number, areaData: AreaData = area): FetchField | null {
  if (!areaData.real) return null;
  const cells = cellsOver(areaData.real.sailBox, CALM.cellM);
  return { ...cells, fromDeg, km: new Float32Array(cells.cols * cells.rows).fill(-1), done: 0 };
}

/** Works out `rows` more rows of the field; true once it is complete. */
export function growFetchField(
  field: FetchField,
  rows: number,
  areaData: AreaData = area,
): boolean {
  const maps = landOf(areaData);
  const real = areaData.real;
  if (!maps || !real) return true;
  const { near, far } = maps;
  const openM = areaData.sea.fetchKm.open * 1000;
  const steps = raySteps(openM);
  const { weights, sum: weightSum } = fanWeights();
  const rays = FETCH.fanDeg.map((off) => {
    const towards = (fetchDirDeg(field.fromDeg) + off) * DEG;
    return { e: Math.sin(towards), n: Math.cos(towards) };
  });
  const coast = coastIndex(real);
  const to = Math.min(field.rows, field.done + rows);
  for (let row = field.done; row < to; row += 1) {
    const n0 = field.south + (row + 0.5) * field.cellM;
    for (let col = 0; col < field.cols; col += 1) {
      const e0 = field.west + (col + 0.5) * field.cellM;
      if (coast.isLand(e0, n0)) continue;
      let sum = 0;
      for (let r = 0; r < rays.length; r += 1) {
        const ray = rays[r] ?? { e: 0, n: 1 };
        let reached = openM;
        for (let k = 0; k < steps.length; k += 1) {
          const s = steps[k] ?? openM;
          const e = e0 + ray.e * s;
          const n = n0 + ray.n * s;
          const inside = landAt(near, e, n);
          const hit = inside < 0 ? landAt(far, e, n) : inside;
          if (hit < 0) break;
          if (hit === 1) {
            reached = s;
            break;
          }
        }
        sum += (weights[r] ?? 0) * reached;
      }
      field.km[row * field.cols + col] = sum / weightSum / 1000;
    }
  }
  field.done = to;
  return to === field.rows;
}

/** 1 = land, 0 = water, −1 = outside the map. */
function landAt(map: LandMap, eastM: number, northM: number): number {
  const col = Math.floor((eastM - map.west) / map.cellM);
  const row = Math.floor((northM - map.south) / map.cellM);
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return -1;
  return map.land[row * map.cols + col] ?? 0;
}
