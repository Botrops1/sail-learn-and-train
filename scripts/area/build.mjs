// Builds a real sailing area's data file from OpenStreetMap (coast, rocks, sea marks) and
// EMODnet Bathymetry (depth grids). PHASE_REAL_AREA_SPEC section 3.
// Run: npm run area:build -- trogir   (writes content/areas/<id>.json)

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readTiffFloat32 } from './tiff.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

// The main server last: the cloud sessions cannot reach it, a home connection usually can.
const OVERPASS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];
const WCS = 'https://ows.emodnet-bathymetry.eu/wcs';
const CREDITS = [
  '© OpenStreetMap contributors (ODbL 1.0)',
  'EMODnet Bathymetry Consortium: EMODnet Digital Bathymetry (DTM), CC BY 4.0',
];
const LICENCE =
  'The coast, rocks and sea marks are derived from OpenStreetMap and are available under the Open Database License 1.0; the depths are derived from EMODnet Bathymetry (CC BY 4.0).';
const HEADERS = { 'User-Agent': 'area-build-script/1.0 (open map data for a training app)' };
const K = (Math.PI / 180) * 6371008.8;

/** Local equirectangular projection at the origin (section 2). */
export function projector(/** @type {{ latitudeDeg: number, longitudeDeg: number }} */ origin) {
  const cos0 = Math.cos((origin.latitudeDeg * Math.PI) / 180);
  return (/** @type {number} */ lat, /** @type {number} */ lon) => [
    (lon - origin.longitudeDeg) * K * cos0,
    (lat - origin.latitudeDeg) * K,
  ];
}

/**
 * Joins coastline ways into chains through shared end nodes (3.2 step 1).
 * @param {{ id: number, nodes: number[] }[]} ways
 * @returns {{ closed: number[][], open: number[][] }} node-id chains; a closed one does not repeat its first node
 */
export function joinChains(ways) {
  /** @type {Map<number, { id: number, nodes: number[] }>} */
  const byFirst = new Map();
  const lasts = new Set();
  for (const w of ways) {
    if (w.nodes.length < 2) continue;
    byFirst.set(w.nodes[0], w);
    lasts.add(w.nodes[w.nodes.length - 1]);
  }
  const used = new Set();
  /** @type {number[][]} */
  const open = [];
  /** @type {number[][]} */
  const closed = [];
  const follow = (/** @type {{ id: number, nodes: number[] }} */ start) => {
    /** @type {number[]} */
    const chain = [...start.nodes];
    used.add(start);
    for (;;) {
      const next = byFirst.get(chain[chain.length - 1]);
      if (!next || used.has(next)) break;
      used.add(next);
      chain.push(...next.nodes.slice(1));
    }
    return chain;
  };
  for (const w of byFirst.values()) {
    if (used.has(w) || lasts.has(w.nodes[0])) continue;
    open.push(follow(w));
  }
  for (const w of byFirst.values()) {
    if (used.has(w)) continue;
    const chain = follow(w);
    if (chain[0] === chain[chain.length - 1]) closed.push(chain.slice(0, -1));
    else open.push(chain);
  }
  return { closed, open };
}

/** @typedef {{ west: number, east: number, south: number, north: number }} Box */

const inside = (/** @type {number[]} */ p, /** @type {Box} */ b) =>
  p[0] >= b.west && p[0] <= b.east && p[1] >= b.south && p[1] <= b.north;

/** Liang–Barsky: the [t0, t1] of segment a→b inside the box, or null. */
function clip(/** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {Box} */ box) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [a[0] - box.west, box.east - a[0], a[1] - box.south, box.north - a[1]];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return null;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }
  return [t0, t1];
}

const lerp = (/** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number} */ t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** Counter-clockwise position of a boundary point from the south-west corner. */
function perimeterPos(/** @type {number[]} */ p, /** @type {Box} */ b) {
  const w = b.east - b.west;
  const h = b.north - b.south;
  const d = [
    Math.abs(p[1] - b.south),
    Math.abs(p[0] - b.east),
    Math.abs(p[1] - b.north),
    Math.abs(p[0] - b.west),
  ];
  const edge = d.indexOf(Math.min(...d));
  if (edge === 0) return p[0] - b.west;
  if (edge === 1) return w + (p[1] - b.south);
  if (edge === 2) return w + h + (b.east - p[0]);
  return 2 * w + h + (b.north - p[1]);
}

/**
 * Closes the open chains along the box into rings and keeps the islands that touch the box (3.2 step 3).
 * @param {number[][][]} openChains chains of [east, north] points
 * @param {number[][][]} closedRings
 * @param {Box} box
 * @returns {number[][][]} rings of [east, north]
 */
export function closeRings(openChains, closedRings, box) {
  /** @type {{ pts: number[][], entry: number, exit: number }[]} */
  const pieces = [];
  for (const chain of openChains) {
    if (inside(chain[0], box) || inside(chain[chain.length - 1], box)) {
      throw new Error('A coast chain ends inside the data box: widen the data box');
    }
    /** @type {number[][] | null} */
    let piece = null;
    const end = (/** @type {number[]} */ exit) => {
      if (!piece) return;
      piece.push(exit);
      const entryP = piece[0];
      if (piece.length > 2 || entryP[0] !== exit[0] || entryP[1] !== exit[1]) {
        pieces.push({
          pts: piece,
          entry: perimeterPos(entryP, box),
          exit: perimeterPos(exit, box),
        });
      }
      piece = null;
    };
    for (let i = 0; i + 1 < chain.length; i++) {
      const a = chain[i];
      const b = chain[i + 1];
      if (piece) {
        if (inside(b, box)) piece.push(b);
        else {
          const c = clip(a, b, box);
          end(c ? lerp(a, b, c[1]) : a);
        }
      } else {
        const c = clip(a, b, box);
        if (!c) continue;
        piece = [lerp(a, b, c[0])];
        if (inside(b, box)) piece.push(b);
        else end(lerp(a, b, c[1]));
      }
    }
  }
  const w = box.east - box.west;
  const h = box.north - box.south;
  const per = 2 * (w + h);
  const corners = [
    { p: 0, pt: [box.west, box.south] },
    { p: w, pt: [box.east, box.south] },
    { p: w + h, pt: [box.east, box.north] },
    { p: 2 * w + h, pt: [box.west, box.north] },
  ];
  const mod = (/** @type {number} */ x) => ((x % per) + per) % per;
  /** @type {number[][][]} */
  const rings = [];
  const used = new Set();
  for (let s = 0; s < pieces.length; s++) {
    if (used.has(s)) continue;
    used.add(s);
    /** @type {number[][]} */
    const ring = [...pieces[s].pts];
    let cur = s;
    for (let guard = 0; guard <= pieces.length; guard++) {
      const from = pieces[cur].exit;
      let best = -1;
      let bestGap = Infinity;
      for (let j = 0; j < pieces.length; j++) {
        if (used.has(j) && j !== s) continue;
        const gap = mod(pieces[j].entry - from);
        if (gap < bestGap) {
          bestGap = gap;
          best = j;
        }
      }
      const between = corners
        .map((c) => ({ ...c, d: mod(c.p - from) }))
        .filter((c) => c.d > 0 && c.d < bestGap)
        .sort((x, y) => x.d - y.d);
      for (const c of between) ring.push(c.pt);
      if (best === s) break;
      used.add(best);
      ring.push(...pieces[best].pts);
      cur = best;
    }
    rings.push(dedupe(ring));
  }
  for (const r of closedRings) {
    const es = r.map((p) => p[0]);
    const ns = r.map((p) => p[1]);
    const overlaps =
      Math.max(...es) >= box.west &&
      Math.min(...es) <= box.east &&
      Math.max(...ns) >= box.south &&
      Math.min(...ns) <= box.north;
    if (overlaps) rings.push(r);
  }
  return rings;
}

function dedupe(/** @type {number[][]} */ ring) {
  const out = ring.filter((p, i) => {
    const q = ring[(i + ring.length - 1) % ring.length];
    return i === 0 || p[0] !== q[0] || p[1] !== q[1];
  });
  const f = out[0];
  const l = out[out.length - 1];
  if (out.length > 1 && f[0] === l[0] && f[1] === l[1]) out.pop();
  return out;
}

export function signedArea(/** @type {number[][]} */ ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

function segDist(/** @type {number[]} */ p, /** @type {number[]} */ a, /** @type {number[]} */ b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function dpLine(/** @type {number[][]} */ pts, /** @type {number} */ tol) {
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  /** @type {[number, number][]} */
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = /** @type {[number, number]} */ (stack.pop());
    let worst = -1;
    let dMax = tol;
    for (let k = i + 1; k < j; k++) {
      const d = segDist(pts[k], pts[i], pts[j]);
      if (d > dMax) {
        dMax = d;
        worst = k;
      }
    }
    if (worst >= 0) {
      keep[worst] = 1;
      stack.push([i, worst], [worst, j]);
    }
  }
  return pts.filter((_, k) => keep[k]);
}

/**
 * Douglas–Peucker on a closed ring (3.2 step 4).
 * @param {number[][]} ring
 * @param {number} toleranceM
 */
export function simplifyRing(ring, toleranceM) {
  if (ring.length < 4) return ring;
  let far = 0;
  let dMax = -1;
  for (let k = 1; k < ring.length; k++) {
    const d = Math.hypot(ring[k][0] - ring[0][0], ring[k][1] - ring[0][1]);
    if (d > dMax) {
      dMax = d;
      far = k;
    }
  }
  const a = dpLine(ring.slice(0, far + 1), toleranceM);
  const b = dpLine([...ring.slice(far), ring[0]], toleranceM);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

const KINDS = {
  buoy_lateral: 'lateral',
  beacon_lateral: 'lateral',
  buoy_cardinal: 'cardinal',
  beacon_cardinal: 'cardinal',
  buoy_isolated_danger: 'danger',
  beacon_isolated_danger: 'danger',
  buoy_special_purpose: 'special',
  beacon_special_purpose: 'special',
  buoy_safe_water: 'safe',
  light_minor: 'light',
  light_major: 'light',
};
const CHARACTERS = ['F', 'Fl', 'LFl', 'Q', 'VQ', 'Iso', 'Oc'];

/** The light tags as the data gives them (unnumbered first, else the first sector). */
function lightTags(/** @type {Record<string, string>} */ t) {
  const pick = (/** @type {string} */ key) =>
    t[`seamark:light:${key}`] ?? t[`seamark:light:1:${key}`];
  const keys = ['colour', 'character', 'group', 'period'];
  if (!keys.some((k) => pick(k) !== undefined)) return null;
  return {
    colour: pick('colour'),
    character: pick('character'),
    group: pick('group'),
    period: pick('period'),
  };
}

/**
 * One OSM element to a sea mark, or null (table 3.4). `corrected` is set when a lateral light's colour was overruled.
 * @param {{ type: string, lat?: number, lon?: number, center?: { lat: number, lon: number }, tags?: Record<string, string> }} el
 * @param {(lat: number, lon: number) => number[]} project
 */
export function seamarkOf(el, project) {
  const t = el.tags ?? {};
  const type = t['seamark:type'];
  const group = KINDS[/** @type {keyof typeof KINDS} */ (type)];
  if (!group) return null;
  /** @type {string} */
  let kind = group;
  if (group === 'lateral' || group === 'cardinal') {
    const cat = t[`seamark:${type}:category`];
    const allowed =
      group === 'lateral' ? ['port', 'starboard'] : ['north', 'east', 'south', 'west'];
    if (!allowed.includes(cat)) return null;
    kind = cat;
  }
  const shape = group === 'light' ? 'light' : type.startsWith('beacon') ? 'beacon' : 'buoy';
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat === undefined || lon === undefined) return null;
  const [eastM, northM] = project(lat, lon);
  /** @type {{ kind: string, shape: string, eastM: number, northM: number, name?: string, light?: { colour: string, character: string, group: number, periodS: number }, corrected?: boolean }} */
  const mark = { kind, shape, eastM, northM };
  const name = t['seamark:name'] ?? t.name;
  if (name) mark.name = name;
  const lt = lightTags(t);
  if (lt) {
    const named = (lt.colour ?? '').split(/[;,]/).map((s) => s.trim());
    let colour = named.find((c) => ['red', 'green', 'white', 'yellow'].includes(c)) ?? 'white';
    let corrected = false;
    const forced = kind === 'port' ? 'red' : kind === 'starboard' ? 'green' : null;
    if (forced && colour !== forced) {
      corrected = lt.colour !== undefined;
      colour = forced;
    }
    const raw = (lt.character ?? '').split(/[(+. ]/)[0];
    const character = CHARACTERS.includes(raw) ? raw : 'Fl';
    const nums = (lt.group ?? '').match(/\d+/g);
    const groupN = nums ? nums.reduce((s, n) => s + Number(n), 0) : 1;
    const period = (lt.period ?? '').match(/\d+(\.\d+)?/);
    const periodS = period ? Number(period[0]) : character === 'Q' || character === 'VQ' ? 1 : 4;
    mark.light = { colour, character, group: groupN || 1, periodS };
    if (corrected) mark.corrected = true;
  }
  return mark;
}

/** Point in polygon by ray casting (used once per rock at build time). */
export function inRing(/** @type {number[]} */ p, /** @type {number[][]} */ ring) {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      odd = !odd;
  }
  return odd;
}

// ---- fetching -------------------------------------------------------------

async function overpass(/** @type {string} */ query) {
  let last = '';
  for (let attempt = 0; attempt < 6; attempt++) {
    const url = OVERPASS[attempt % OVERPASS.length];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: HEADERS,
        body: new URLSearchParams({ data: query }),
      });
      const text = await res.text();
      if (res.ok && text.trimStart().startsWith('{')) return JSON.parse(text);
      last = `${url}: ${res.status} ${text.slice(0, 80)}`;
    } catch (e) {
      last = `${url}: ${String(e)}`;
    }
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
  throw new Error(`Overpass failed: ${last}`);
}

async function wcs(
  /** @type {{ south: number, west: number, north: number, east: number }} */ box,
  /** @type {{ cols: number, rows: number }} */ size,
) {
  const q = `service=WCS&version=1.0.0&request=GetCoverage&coverage=emodnet:mean&crs=EPSG:4326&BBOX=${box.west},${box.south},${box.east},${box.north}&format=image/tiff&interpolation=nearest&width=${size.cols}&height=${size.rows}`;
  let last = '';
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(`${WCS}?${q}`, { headers: HEADERS });
      const buf = new Uint8Array(await res.arrayBuffer());
      if (res.ok && (buf[0] === 0x49 || buf[0] === 0x4d)) {
        const tiff = readTiffFloat32(buf);
        if (tiff.width !== size.cols || tiff.height !== size.rows) {
          throw new Error(
            `EMODnet grid is ${tiff.width} × ${tiff.height}, asked ${size.cols} × ${size.rows}`,
          );
        }
        return tiff.values;
      }
      last = `${res.status}`;
    } catch (e) {
      if (String(e).includes('EMODnet grid')) throw e;
      last = String(e);
    }
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
  throw new Error(`EMODnet failed: ${last}`);
}

function gridOut(
  /** @type {any} */ box,
  /** @type {{ cols: number, rows: number }} */ size,
  /** @type {Float32Array} */ values,
) {
  const bytes = Buffer.alloc(values.length * 2);
  for (let i = 0; i < values.length; i++) {
    const v = Number.isFinite(values[i]) ? Math.round(-values[i] * 10) : 0;
    bytes.writeInt16LE(Math.max(-32768, Math.min(32767, v)), i * 2);
  }
  return {
    south: box.south,
    west: box.west,
    north: box.north,
    east: box.east,
    cols: size.cols,
    rows: size.rows,
    depthDm: bytes.toString('base64'),
  };
}

const r1 = (/** @type {number} */ x) => Math.round(x * 10) / 10 + 0;

async function build(/** @type {string} */ id) {
  const config = JSON.parse(readFileSync(join(here, `${id}.config.json`), 'utf8'));
  const from = JSON.parse(
    readFileSync(join(root, 'content', 'areas', `${config.copyFrom}.json`), 'utf8'),
  );
  const project = projector(config.origin);
  const toBox = (/** @type {any} */ b) => {
    const [west, south] = project(b.south, b.west);
    const [east, north] = project(b.north, b.east);
    return { west, east, south, north };
  };
  const dataBoxM = toBox(config.dataBox);
  const sailBoxM = toBox(config.sailBox);
  const bbox = (/** @type {any} */ b) => `(${b.south},${b.west},${b.north},${b.east})`;

  const coast = await overpass(
    `[out:json][timeout:120];way["natural"="coastline"]${bbox(config.dataBox)};out body;>;out skel qt;`,
  );
  /** @type {Map<number, number[]>} */
  const nodes = new Map();
  for (const el of coast.elements)
    if (el.type === 'node') nodes.set(el.id, project(el.lat, el.lon));
  const ways = coast.elements.filter((/** @type {any} */ e) => e.type === 'way');
  const chains = joinChains(ways);
  const pts = (/** @type {number[]} */ ids) =>
    ids.map((n) => /** @type {number[]} */ (nodes.get(n)));
  const rawRings = closeRings(chains.open.map(pts), chains.closed.map(pts), dataBoxM);
  const rings = rawRings
    .map((r) => simplifyRing(r, config.simplifyM))
    .filter((r) => r.length >= 3 && Math.abs(signedArea(r)) >= config.minRingAreaM2);
  for (const r of rings) if (signedArea(r) <= 0) throw new Error('A coast ring is clockwise');

  const marksRaw = await overpass(
    `[out:json][timeout:120];nwr["seamark:type"]${bbox(config.dataBox)};out center tags;`,
  );
  const inSail = (/** @type {number[]} */ p) => inside(p, sailBoxM);
  /** @type {any[]} */
  const seamarks = [];
  /** @type {number[][]} */
  const rocks = [];
  let corrected = 0;
  for (const el of marksRaw.elements) {
    const t = el.tags ?? {};
    if (t['seamark:type'] === 'rock') {
      if (el.type !== 'node') continue;
      const p = project(el.lat, el.lon);
      if (inSail(p) && !rings.some((r) => inRing(p, r))) rocks.push([r1(p[0]), r1(p[1])]);
      continue;
    }
    const m = seamarkOf(el, project);
    if (!m || !inSail([m.eastM, m.northM])) continue;
    if (m.corrected) corrected++;
    delete m.corrected;
    m.eastM = r1(m.eastM);
    m.northM = r1(m.northM);
    seamarks.push(m);
  }

  const grid = gridOut(config.dataBox, config.grid, await wcs(config.dataBox, config.grid));
  const farGrid = gridOut(config.farBox, config.farGrid, await wcs(config.farBox, config.farGrid));

  const places = config.places.map((/** @type {any} */ p) => {
    const [e, n] = project(p.latitudeDeg, p.longitudeDeg);
    /** @type {any} */
    const out = { id: p.id, kind: p.kind, eastM: r1(e), northM: r1(n), headingDeg: p.headingDeg };
    if (p.sea) out.sea = p.sea;
    return out;
  });

  /** @type {string[]} */
  const inline = [];
  const tok = (/** @type {unknown} */ v) => {
    inline.push(JSON.stringify(v));
    return `__INLINE_${inline.length - 1}__`;
  };
  const data = {
    id: config.id,
    position: {
      latitudeDeg: config.origin.latitudeDeg,
      longitudeDeg: config.origin.longitudeDeg,
      source:
        'The western entrance of the Trogir channel (owner, real-area planning: Trogir is the centre and the start).',
    },
    timeZone: from.timeZone,
    sea: from.sea,
    marks: { buoys: [] },
    openDepthM: 100,
    places,
    clock: from.clock,
    localWinds: from.localWinds,
    real: {
      credits: CREDITS,
      licence: LICENCE,
      fetched: new Date().toISOString().slice(0, 10),
      sailBox: {
        west: r1(sailBoxM.west),
        east: r1(sailBoxM.east),
        south: r1(sailBoxM.south),
        north: r1(sailBoxM.north),
      },
      coast: rings.map((r) => tok(r.flatMap((p) => [r1(p[0]), r1(p[1])]))),
      grid: tok(grid),
      farGrid: tok(farGrid),
      rocks: tok(rocks),
      seamarks: seamarks.map((m) => tok(m)),
    },
  };
  const text =
    JSON.stringify(data, null, 2).replace(/"__INLINE_(\d+)__"/g, (_, i) => inline[Number(i)]) +
    '\n';
  const outPath = join(root, 'content', 'areas', `${id}.json`);
  writeFileSync(outPath, text);

  /** @type {Record<string, number>} */
  const byKind = {};
  for (const m of seamarks) byKind[m.kind] = (byKind[m.kind] ?? 0) + 1;
  const vertices = rings.reduce((s, r) => s + r.length, 0);
  const lit = seamarks.filter((m) => m.light).length;
  console.log(
    `${id}: ${rings.length} rings, ${vertices} vertices; grid ${config.grid.cols} × ${config.grid.rows}; ` +
      `${seamarks.length} sea marks (${Object.entries(byKind)
        .map(([k, n]) => `${n} ${k}`)
        .join(', ')}), ${lit} with a light, ${corrected} lateral light colours corrected; ` +
      `${rocks.length} rocks; ${Math.round(Buffer.byteLength(text) / 1024)} KB`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  if (!id) {
    console.error('Usage: npm run area:build -- <area id>');
    process.exit(1);
  }
  build(id).catch((e) => {
    console.error(String(e));
    process.exit(1);
  });
}
