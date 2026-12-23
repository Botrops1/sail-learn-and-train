import { area, type AreaData } from '../model/area';
import { boat } from '../model/boat';
import { depthAt } from '../model/seabed';
import { coastIndex, gridAt, gridBox, REAL } from '../model/realArea';
import type { LandKind } from '../model/landObjects';
import type { MapViewport } from './mapGeometry';

/**
 * The chart under the map and the mini-map: the water shaded by its depth with contour lines, the
 * land with its hills, woods and houses, and what lies outside the real map. It is painted once
 * into square tiles that stand still on the map (north up), a few per frame, and only moved,
 * turned and scaled afterwards, so sliding and zooming stay smooth. The rules (colours, contours,
 * tile levels, depth numbers) are pure and exported for tests.
 */

type Rgb = readonly [number, number, number];

/** Presentation values of the chart (CSS px unless noted). */
const CHART = {
  /** A tile's side, and the distance between its depth samples. */
  tilePx: 256,
  samplePx: 4,
  /** The finest tile, metres per px; each coarser one doubles it. A tile may be drawn this much larger. */
  finestM: 0.125,
  levels: 10,
  enlargeAtMost: 1.3,
  /** Tiles are painted until this much time of a frame is used, and at least one; this many are kept. */
  budgetMs: 8,
  keepTiles: 90,
  /** The water gets deeper from pale to blue: depth (m) and colour. */
  water: [
    [0, [221, 244, 239]],
    [3, [199, 236, 236]],
    [5, [180, 226, 235]],
    [10, [159, 213, 231]],
    [20, [143, 201, 226]],
    [40, [130, 189, 219]],
    [100, [112, 170, 207]],
  ] as readonly (readonly [number, Rgb])[],
  contoursM: [5, 10, 20, 50],
  contour: 'rgb(38 92 134 / 0.3)',
  /** Too shallow for this boat: the tint, how much of it, and its edge; it fades out between these scales. */
  shallow: [236, 158, 138] as Rgb,
  shallowShare: 0.8,
  shallowEdge: 'rgb(186 74 52 / 0.7)',
  shallowFullToM: 2,
  shallowGoneM: 8,
  /** The land by its height (m), and how strongly the light from the north-west models the hills. */
  land: [
    [0, [240, 232, 210]],
    [60, [230, 220, 190]],
    [200, [214, 201, 166]],
    [450, [196, 182, 152]],
    [700, [186, 174, 152]],
  ] as readonly (readonly [number, Rgb])[],
  reliefStepM: 70,
  reliefStrength: 1.4,
  /** The darkest a hill's shady side gets, and the brightest its sunny one (share of its colour). */
  reliefRange: [0.7, 1.04],
  cover: {
    wood: 'rgb(96 142 84 / 0.42)',
    scrub: 'rgb(142 160 96 / 0.32)',
    orchard: 'rgb(166 176 96 / 0.34)',
    rock: 'rgb(168 164 154 / 0.5)',
  } as Readonly<Record<LandKind, string>>,
  house: '#c9a08a',
  houseEdge: 'rgb(120 82 62 / 0.55)',
  /** Houses are drawn up to this scale, with an outline up to the second one. */
  housesToM: 4,
  houseEdgeToM: 0.5,
  /** The pale band along the coast from this scale outwards, where the shallows are too narrow to see. */
  haloFromM: 4,
  halo: 'rgb(226 246 242 / 0.45)',
  coast: '#6d6248',
  /** Outside the waters one can sail in, and outside the map's data. */
  veil: 'rgb(233 236 238 / 0.62)',
  noData: '#dfe5e9',
  /** Depth numbers: about this far apart, and this far off their grid point (share of the distance). */
  numberEveryPx: 92,
  numberShift: 0.28,
} as const;

function mix(stops: readonly (readonly [number, Rgb])[], value: number): [number, number, number] {
  let low = stops[0] as readonly [number, Rgb];
  for (const stop of stops) {
    if (value <= stop[0]) {
      const k = stop[0] === low[0] ? 0 : Math.max(0, (value - low[0]) / (stop[0] - low[0]));
      return [0, 1, 2].map(
        (c) => (low[1][c] ?? 0) + ((stop[1][c] ?? 0) - (low[1][c] ?? 0)) * k,
      ) as [number, number, number];
    }
    low = stop;
  }
  return [...low[1]];
}

/** How much of the "too shallow for us" tint shows at a scale: all of it close, none far out. */
export function shallowShare(metresPerPx: number): number {
  const { shallowFullToM: full, shallowGoneM: gone } = CHART;
  return Math.max(0, Math.min(1, (gone - metresPerPx) / (gone - full)));
}

/** The water's colour at a depth (m): paler where it is shallow, tinted red where she would touch. */
export function waterColour(
  depthM: number,
  tint = 1,
  draftM = boat.dimensions.draft,
): [number, number, number] {
  const colour = mix(CHART.water, Math.max(0, depthM));
  if (tint <= 0 || depthM >= draftM) return colour;
  const share = CHART.shallowShare * tint;
  return colour.map((c, i) => c + ((CHART.shallow[i] ?? 0) - c) * share) as [
    number,
    number,
    number,
  ];
}

/** The land's colour at a height (m) with the slope to the east and north (m per m). */
export function landColour(
  heightM: number,
  slopeEast: number,
  slopeNorth: number,
): [number, number, number] {
  // The light comes from the north-west: a slope that rises towards the south-east faces it.
  const light = 1 + CHART.reliefStrength * 0.5 * (slopeEast - slopeNorth);
  const k = Math.max(CHART.reliefRange[0], Math.min(CHART.reliefRange[1], light));
  return mix(CHART.land, Math.max(0, heightM)).map((c) => Math.min(255, c * k)) as [
    number,
    number,
    number,
  ];
}

/** The tile level for a scale, and that level's metres per px: never much enlarged on the screen. */
export function tileLevel(metresPerPx: number): { level: number; metresPerPx: number } {
  const wanted = Math.floor(Math.log2((metresPerPx * CHART.enlargeAtMost) / CHART.finestM));
  const level = Math.max(0, Math.min(CHART.levels - 1, wanted));
  return { level, metresPerPx: CHART.finestM * 2 ** level };
}

/**
 * The line where a square field of samples (row 0 first, `size` × `size`) crosses `value`, as
 * [x0, y0, x1, y1, …] in sample steps (marching squares). Samples below 0 are land: unless
 * `toShore`, a cell with one is left out, so that steep shores do not get a bundle of lines.
 */
export function contourLines(
  field: ArrayLike<number>,
  size: number,
  value: number,
  toShore = false,
): number[] {
  const out: number[] = [];
  for (let row = 0; row < size - 1; row += 1) {
    for (let col = 0; col < size - 1; col += 1) {
      const a = field[row * size + col] ?? 0;
      const b = field[row * size + col + 1] ?? 0;
      const c = field[(row + 1) * size + col + 1] ?? 0;
      const d = field[(row + 1) * size + col] ?? 0;
      if (!toShore && (a < 0 || b < 0 || c < 0 || d < 0)) continue;
      const above = [a >= value, b >= value, c >= value, d >= value];
      if (above.every((on) => on === above[0])) continue;
      const cross = (from: number, to: number) => (value - from) / (to - from);
      const points: [number, number][] = [];
      if (above[0] !== above[1]) points.push([col + cross(a, b), row]);
      if (above[1] !== above[2]) points.push([col + 1, row + cross(b, c)]);
      if (above[2] !== above[3]) points.push([col + cross(d, c), row + 1]);
      if (above[3] !== above[0]) points.push([col, row + cross(a, d)]);
      for (let i = 0; i + 1 < points.length; i += 2) {
        const p = points[i] as [number, number];
        const q = points[i + 1] as [number, number];
        out.push(p[0], p[1], q[0], q[1]);
      }
    }
  }
  return out;
}

/** The samples round a coarse cell are this many apart. */
const COARSE = 4;

/**
 * Depths (m, below 0 = land) on a square field of points, row 0 in the north. The real area's
 * search for the coast is slow, so where the corners of a coarse cell show that the coast is too
 * far away to matter, the points inside it take the depth grid's value directly.
 */
export function depthField(
  west: number,
  north: number,
  stepM: number,
  size: number,
  data: AreaData = area,
): Float32Array {
  const field = new Float32Array(size * size);
  const real = data.real;
  if (!real) {
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        field[row * size + col] = depthAt(west + col * stepM, north - row * stepM, data);
      }
    }
    return field;
  }
  const index = coastIndex(real);
  const plain = (e: number, n: number) =>
    Math.max(gridAt(real.grid, e, n, data.position), REAL.minDepthM);
  const coarse = Math.ceil((size - 1) / COARSE) + 1;
  /** 0: the coast matters here, 1: open water, 2: land. */
  const kind = new Uint8Array(coarse * coarse);
  for (let row = 0; row < coarse; row += 1) {
    for (let col = 0; col < coarse; col += 1) {
      const e = west + col * COARSE * stepM;
      const n = north - row * COARSE * stepM;
      const reach = Math.max(plain(e, n) / REAL.shoreSlope, COARSE * stepM);
      const alone = index.nearestCoast(e, n, Math.min(reach, REAL.shoreSearchM)) === null;
      kind[row * coarse + col] = alone ? (index.isLand(e, n) ? 2 : 1) : 0;
    }
  }
  for (let row = 0; row < size; row += 1) {
    const r = Math.min(coarse - 2, Math.floor(row / COARSE));
    for (let col = 0; col < size; col += 1) {
      const c = Math.min(coarse - 2, Math.floor(col / COARSE));
      const k = kind[r * coarse + c];
      const same =
        k !== 0 &&
        k === kind[r * coarse + c + 1] &&
        k === kind[(r + 1) * coarse + c] &&
        k === kind[(r + 1) * coarse + c + 1];
      const e = west + col * stepM;
      const n = north - row * stepM;
      field[row * size + col] = same ? (k === 2 ? -1 : plain(e, n)) : depthAt(e, n, data);
    }
  }
  return field;
}

/** A depth as a chart writes it: "4.5" in shallow water, whole metres from 10 m. */
export function depthText(depthM: number): string {
  return depthM < 10 ? depthM.toFixed(1) : String(Math.round(depthM));
}

export interface DepthNumber {
  eastM: number;
  northM: number;
  text: string;
}

const numberCache = new Map<string, DepthNumber | null>();

/**
 * The depth numbers for a view: on a grid of the map that gets twice as wide or half as wide with
 * the zoom, each a little off its grid point so that they do not stand in rows. None on land,
 * outside the real map, or in the practice waters' open sea, where the depth is the same everywhere.
 */
export function depthNumbers(view: MapViewport, data: AreaData = area): DepthNumber[] {
  const stepM = 12.5 * 2 ** Math.ceil(Math.log2((view.metresPerPx * CHART.numberEveryPx) / 12.5));
  const reach = (Math.hypot(view.widthPx, view.heightPx) / 2) * view.metresPerPx;
  const out: DepthNumber[] = [];
  if (numberCache.size > 6000) numberCache.clear();
  const from = (centre: number) => Math.floor((centre - reach) / stepM);
  const to = (centre: number) => Math.ceil((centre + reach) / stepM);
  for (let j = from(view.centreNorthM); j <= to(view.centreNorthM); j += 1) {
    for (let i = from(view.centreEastM); i <= to(view.centreEastM); i += 1) {
      const key = `${data.id}/${stepM}/${i}/${j}`;
      let number = numberCache.get(key);
      if (number === undefined) {
        const noise = (seed: number) => {
          const x = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453;
          return (x - Math.floor(x) - 0.5) * 2 * CHART.numberShift * stepM;
        };
        number = numberAt(i * stepM + noise(1), j * stepM + noise(2), data);
        numberCache.set(key, number);
      }
      if (number) out.push(number);
    }
  }
  return out;
}

function numberAt(eastM: number, northM: number, data: AreaData): DepthNumber | null {
  const box = data.real?.sailBox;
  if (box && (eastM < box.west || eastM > box.east || northM < box.south || northM > box.north)) {
    return null;
  }
  const depth = depthAt(eastM, northM, data);
  if (depth < 0.5 || (!data.real && depth >= data.openDepthM)) return null;
  return { eastM, northM, text: depthText(depth) };
}

interface Box {
  west: number;
  east: number;
  south: number;
  north: number;
}
interface Ring {
  points: readonly number[];
  box: Box;
}

const ringCache = new WeakMap<object, Ring[]>();

/** Closed rings [e0, n0, e1, n1, …] with their boxes, worked out once per list. */
export function ringsOf(list: readonly (readonly number[])[]): Ring[] {
  const found = ringCache.get(list);
  if (found) return found;
  const built = list.map((points) => {
    const box = { west: Infinity, east: -Infinity, south: Infinity, north: -Infinity };
    for (let i = 0; i + 1 < points.length; i += 2) {
      const e = points[i] ?? 0;
      const n = points[i + 1] ?? 0;
      box.west = Math.min(box.west, e);
      box.east = Math.max(box.east, e);
      box.south = Math.min(box.south, n);
      box.north = Math.max(box.north, n);
    }
    return { points, box };
  });
  ringCache.set(list, built);
  return built;
}

const meets = (a: Box, b: Box): boolean =>
  a.west <= b.east && a.east >= b.west && a.south <= b.north && a.north >= b.south;

/** A tile's canvas and the map box it shows. */
interface Tile {
  canvas: HTMLCanvasElement;
  usedAt: number;
}

const tiles = new Map<string, Tile>();
let uses = 0;

/** A canvas of `size` × `size` samples painted by `colour`, to be drawn larger and smooth. */
function raster(
  size: number,
  colour: (index: number) => [number, number, number],
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i += 1) {
    const [r, g, b] = colour(i);
    image.data[4 * i] = r;
    image.data[4 * i + 1] = g;
    image.data[4 * i + 2] = b;
    image.data[4 * i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function paintTile(level: number, col: number, row: number, dpr: number): HTMLCanvasElement | null {
  const { tilePx, samplePx } = CHART;
  const scaleM = CHART.finestM * 2 ** level;
  const sideM = tilePx * scaleM;
  const west = col * sideM;
  const north = (row + 1) * sideM;
  const box: Box = { west, north, east: west + sideM, south: north - sideM };
  const canvas = document.createElement('canvas');
  canvas.width = tilePx * dpr;
  canvas.height = tilePx * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(dpr, dpr);
  ctx.imageSmoothingQuality = 'high';
  ctx.lineJoin = 'round';
  const real = area.real;
  // One sample more on every side, so that the smoothing does not show the tiles' edges.
  const size = tilePx / samplePx + 3;
  const stepM = samplePx * scaleM;
  const originE = west - stepM;
  const originN = north + stepM;
  const place = (picture: HTMLCanvasElement | null) => {
    // A sample's colour stands in the middle of its pixel.
    if (picture) {
      const at = -1.5 * samplePx;
      ctx.drawImage(picture, at, at, size * samplePx, size * samplePx);
    }
  };
  const field = depthField(originE, originN, stepM, size);
  const tint = shallowShare(scaleM);
  place(raster(size, (i) => waterColour(field[i] ?? 0, tint)));

  const contour = (value: number, style: string, width: number, toShore = false) => {
    const line = contourLines(field, size, value, toShore);
    ctx.beginPath();
    for (let i = 0; i + 3 < line.length; i += 4) {
      ctx.moveTo(((line[i] ?? 0) - 1) * samplePx, ((line[i + 1] ?? 0) - 1) * samplePx);
      ctx.lineTo(((line[i + 2] ?? 0) - 1) * samplePx, ((line[i + 3] ?? 0) - 1) * samplePx);
    }
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  for (const value of CHART.contoursM) contour(value, CHART.contour, 1);
  if (tint > 0.5) contour(boat.dimensions.draft, CHART.shallowEdge, 1.25, true);

  const x = (e: number) => (e - west) / scaleM;
  const y = (n: number) => (north - n) / scaleM;
  const trace = (rings: readonly Ring[]): boolean => {
    ctx.beginPath();
    let any = false;
    for (const ring of rings) {
      if (!meets(ring.box, box)) continue;
      any = true;
      for (let i = 0; i + 1 < ring.points.length; i += 2) {
        const px = x(ring.points[i] ?? 0);
        const py = y(ring.points[i + 1] ?? 0);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    return any;
  };

  const coast = real ? ringsOf(real.coast) : area.bay ? ringsOf(bayRing(area.bay)) : [];
  if (trace(coast)) {
    if (scaleM >= CHART.haloFromM) {
      ctx.strokeStyle = CHART.halo;
      for (const width of [9, 4]) {
        ctx.lineWidth = width;
        ctx.stroke();
      }
    }
    ctx.save();
    ctx.clip('evenodd');
    paintLand(ctx, place, { box, originE, originN, stepM, size, scaleM, x, y, trace });
    ctx.restore();
    trace(coast);
    ctx.strokeStyle = CHART.coast;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (real) {
    // Outside the waters one can sail in, and outside the map's data.
    const outside = (b: Box, style: string) => {
      ctx.beginPath();
      ctx.rect(-1, -1, tilePx + 2, tilePx + 2);
      ctx.rect(x(b.west), y(b.north), (b.east - b.west) / scaleM, (b.north - b.south) / scaleM);
      ctx.fillStyle = style;
      ctx.fill('evenodd');
    };
    outside(real.sailBox, CHART.veil);
    outside(gridBox(real.grid, area.position), CHART.noData);
  }
  return canvas;
}

const bayRings = new WeakMap<object, number[][]>();
/** The practice bay's coast as a flat ring, the shape `ringsOf` takes. */
function bayRing(bay: { coast: readonly (readonly [number, number])[] }): number[][] {
  let rings = bayRings.get(bay);
  if (!rings) {
    rings = [bay.coast.flatMap(([e, n]) => [e, n])];
    bayRings.set(bay, rings);
  }
  return rings;
}

/** The land inside the coast (already the clip): height and hills, what grows on it, houses. */
function paintLand(
  ctx: CanvasRenderingContext2D,
  place: (picture: HTMLCanvasElement | null) => void,
  tile: {
    box: Box;
    originE: number;
    originN: number;
    stepM: number;
    size: number;
    scaleM: number;
    x: (e: number) => number;
    y: (n: number) => number;
    trace: (rings: readonly Ring[]) => boolean;
  },
): void {
  const real = area.real;
  const { box, originE, originN, stepM, size, scaleM, x, y } = tile;
  if (!real) {
    const [r, g, b] = landColour(20, 0, 0);
    ctx.fillStyle = `rgb(${r} ${g} ${b})`;
    ctx.fillRect(-1, -1, CHART.tilePx + 2, CHART.tilePx + 2);
    return;
  }
  const height = (e: number, n: number) => Math.max(0, -gridAt(real.grid, e, n, area.position));
  const h = CHART.reliefStepM;
  place(
    raster(size, (i) => {
      const e = originE + (i % size) * stepM;
      const n = originN - Math.floor(i / size) * stepM;
      const slopeEast = (height(e + h, n) - height(e - h, n)) / (2 * h);
      const slopeNorth = (height(e, n + h) - height(e, n - h)) / (2 * h);
      return landColour(height(e, n), slopeEast, slopeNorth);
    }),
  );
  const land = real.land;
  if (!land) return;
  for (const kind of Object.keys(CHART.cover) as LandKind[]) {
    if (!tile.trace(ringsOf(land.areas[kind]))) continue;
    ctx.fillStyle = CHART.cover[kind];
    ctx.fill();
  }
  if (scaleM > CHART.housesToM) return;
  ctx.beginPath();
  for (const house of land.buildings) {
    const [e = 0, n = 0, lengthM = 0, widthM = 0, angleDeg = 0] = house;
    if (
      e + lengthM < box.west ||
      e - lengthM > box.east ||
      n + lengthM < box.south ||
      n - lengthM > box.north
    ) {
      continue;
    }
    const a = (angleDeg * Math.PI) / 180;
    const [ce, cn] = [(Math.cos(a) * lengthM) / 2, (Math.sin(a) * lengthM) / 2];
    const [we, wn] = [(-Math.sin(a) * widthM) / 2, (Math.cos(a) * widthM) / 2];
    ctx.moveTo(x(e + ce + we), y(n + cn + wn));
    ctx.lineTo(x(e - ce + we), y(n - cn + wn));
    ctx.lineTo(x(e - ce - we), y(n - cn - wn));
    ctx.lineTo(x(e + ce - we), y(n + cn - wn));
    ctx.closePath();
  }
  ctx.fillStyle = CHART.house;
  ctx.fill();
  if (scaleM <= CHART.houseEdgeToM) {
    ctx.strokeStyle = CHART.houseEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/**
 * Draws the chart for a view and returns how many of its tiles are still to come (they appear in
 * the next frames; until then a coarser tile stands in, or plain water).
 */
export function drawChart(ctx: CanvasRenderingContext2D, view: MapViewport): number {
  const { widthPx: w, heightPx: h } = view;
  const [r, g, b] = waterColour(area.real ? 40 : area.openDepthM);
  ctx.fillStyle = `rgb(${r} ${g} ${b})`;
  ctx.fillRect(0, 0, w, h);
  if (typeof document === 'undefined') return 0;
  const dpr = Math.max(1, Math.min(2, Math.ceil(ctx.getTransform().a || 1)));
  const { level, metresPerPx } = tileLevel(view.metresPerPx);
  const sideM = CHART.tilePx * metresPerPx;
  // The map box the canvas shows, whichever way is up.
  const a = (view.upDeg * Math.PI) / 180;
  const corners = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ].map(([px = 0, py = 0]) => {
    const right = (px - view.centreXPx) * view.metresPerPx;
    const up = (view.centreYPx - py) * view.metresPerPx;
    return [
      view.centreEastM + right * Math.cos(a) + up * Math.sin(a),
      view.centreNorthM - right * Math.sin(a) + up * Math.cos(a),
    ] as const;
  });
  const es = corners.map((c) => c[0]);
  const ns = corners.map((c) => c[1]);
  const cols = [Math.floor(Math.min(...es) / sideM), Math.floor(Math.max(...es) / sideM)] as const;
  const rows = [Math.floor(Math.min(...ns) / sideM), Math.floor(Math.max(...ns) / sideM)] as const;
  const wanted: [number, number][] = [];
  for (let row = rows[0]; row <= rows[1]; row += 1) {
    for (let col = cols[0]; col <= cols[1]; col += 1) wanted.push([col, row]);
  }
  // The middle of the picture first.
  const midCol = view.centreEastM / sideM - 0.5;
  const midRow = view.centreNorthM / sideM - 0.5;
  wanted.sort(
    (p, q) => Math.hypot(p[0] - midCol, p[1] - midRow) - Math.hypot(q[0] - midCol, q[1] - midRow),
  );
  const keyOf = (l: number, col: number, row: number) => `${area.id}/${dpr}/${l}/${col}/${row}`;
  const start = performance.now();
  let painted = 0;
  let missing = 0;
  ctx.save();
  // From here on: map metres, x east and y south, the view's middle at its place.
  ctx.translate(view.centreXPx, view.centreYPx);
  ctx.rotate(-a);
  const k = 1 / view.metresPerPx;
  ctx.imageSmoothingQuality = 'high';
  const put = (
    picture: CanvasImageSource,
    col: number,
    row: number,
    side: number,
    crop?: number[],
  ) => {
    const px = (col * side - view.centreEastM) * k;
    const py = (view.centreNorthM - (row + 1) * side) * k;
    // Half a pixel more hides the seams.
    const size = side * k + 0.5;
    if (crop) {
      const [sx = 0, sy = 0, s = 0] = crop;
      ctx.drawImage(picture, sx, sy, s, s, px, py, size, size);
    } else ctx.drawImage(picture, px, py, size, size);
  };
  for (const [col, row] of wanted) {
    const key = keyOf(level, col, row);
    let tile = tiles.get(key);
    if (!tile && (painted === 0 || performance.now() - start < CHART.budgetMs)) {
      const canvas = paintTile(level, col, row, dpr);
      painted += 1;
      if (canvas) {
        tile = { canvas, usedAt: 0 };
        tiles.set(key, tile);
      }
    }
    if (tile) {
      tile.usedAt = uses += 1;
      put(tile.canvas, col, row, sideM);
      continue;
    }
    missing += 1;
    // A coarser tile that covers it stands in.
    for (let up = 1; level + up < CHART.levels; up += 1) {
      const n = 2 ** up;
      const parentCol = Math.floor(col / n);
      const parentRow = Math.floor(row / n);
      const parent = tiles.get(keyOf(level + up, parentCol, parentRow));
      if (!parent) continue;
      const s = parent.canvas.width / n;
      put(parent.canvas, col, row, sideM, [
        (col - parentCol * n) * s,
        (n - 1 - (row - parentRow * n)) * s,
        s,
      ]);
      break;
    }
  }
  ctx.restore();
  if (tiles.size > CHART.keepTiles) {
    const oldest = [...tiles.entries()].sort((p, q) => p[1].usedAt - q[1].usedAt);
    const spare = Math.min(oldest.length - CHART.keepTiles, oldest.length - wanted.length);
    for (const [key] of oldest.slice(0, Math.max(0, spare))) tiles.delete(key);
  }
  return missing;
}
