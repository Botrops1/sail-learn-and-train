// Builds a real sailing area from open map data (PHASE_REAL_AREA_SPEC section 3).
// Run: npm run area:build -- trogir. Writes content/areas/<id>.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readTiffFloat32 } from './tiff.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OVERPASS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const WCS = 'https://ows.emodnet-bathymetry.eu/wcs';
const CREDITS = [
  '© OpenStreetMap contributors (ODbL 1.0)',
  'EMODnet Bathymetry Consortium: EMODnet Digital Bathymetry (DTM), CC BY 4.0',
];
const LICENCE =
  'The coast, rocks and sea marks are derived from OpenStreetMap and are available under the Open Database License 1.0; the depths are derived from EMODnet Bathymetry (CC BY 4.0).';
const K = (Math.PI / 180) * 6371008.8;

/** Local equirectangular projection at the origin (spec section 2). */
export function project(
  /** @type {{latitudeDeg:number,longitudeDeg:number}} */ o,
  /** @type {number} */ lat,
  /** @type {number} */ lon,
) {
  return [
    (lon - o.longitudeDeg) * K * Math.cos((o.latitudeDeg * Math.PI) / 180),
    (lat - o.latitudeDeg) * K,
  ];
}

/**
 * Joins coastline ways into chains through shared end nodes (3.2 step 1).
 * @param {{ id: number, nodes: number[] }[]} ways
 * @param {Map<number, number[]>} nodes node id → [e, n]
 * @returns {{ closed: number[][][], open: number[][][] }} point lists; a closed ring does not repeat its first point
 */
export function joinChains(ways, nodes) {
  /** @type {Map<number, number[]>} */
  const byFirst = new Map();
  for (const w of ways) byFirst.set(w.nodes[0], w.nodes.slice());
  /** @type {Set<number>} */
  const lasts = new Set(ways.map((w) => w.nodes[w.nodes.length - 1]));
  const used = new Set();
  const closed = [];
  const open = [];
  // Open chains start at a way whose first node is no way's last node.
  const starts = [...byFirst.keys()].filter((f) => !lasts.has(f));
  const follow = (/** @type {number} */ first) => {
    const chain = [];
    let at = first;
    for (;;) {
      const w = byFirst.get(at);
      if (!w || used.has(at)) break;
      used.add(at);
      if (chain.length) chain.pop();
      chain.push(...w);
      at = w[w.length - 1];
    }
    return chain;
  };
  for (const s of starts) open.push(follow(s));
  for (const f of byFirst.keys()) {
    if (used.has(f)) continue;
    const ring = follow(f);
    if (ring[0] !== ring[ring.length - 1]) open.push(ring);
    else closed.push(ring.slice(0, -1));
  }
  const pts = (/** @type {number[]} */ ids) =>
    ids.map((n) => /** @type {number[]} */ (nodes.get(n)));
  return { closed: closed.map(pts), open: open.map(pts) };
}

/** Liang–Barsky: the parameter range of segment a→b inside the box, or null. */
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
      if (p[i] < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
    }
  }
  return t0 <= t1 ? [t0, t1] : null;
}

/** @typedef {{ west: number, east: number, south: number, north: number }} Box */

function inside(/** @type {number[]} */ p, /** @type {Box} */ box) {
  return p[0] >= box.west && p[0] <= box.east && p[1] >= box.south && p[1] <= box.north;
}

/** Position counter-clockwise along the box's boundary from the south-west corner. */
function boundaryPos(/** @type {number[]} */ p, /** @type {Box} */ box) {
  const w = box.east - box.west;
  const h = box.north - box.south;
  const d = [
    Math.abs(p[1] - box.south),
    Math.abs(p[0] - box.east),
    Math.abs(p[1] - box.north),
    Math.abs(p[0] - box.west),
  ];
  const edge = d.indexOf(Math.min(...d));
  if (edge === 0) return p[0] - box.west;
  if (edge === 1) return w + (p[1] - box.south);
  if (edge === 2) return w + h + (box.east - p[0]);
  return 2 * w + h + (box.north - p[1]);
}

const lerp = (/** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number} */ t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/**
 * Closes the open chains along the box into land rings (3.2 step 3).
 * @param {number[][][]} openChains chains of [e, n] points
 * @param {number[][][]} closedRings islands
 * @param {Box} box
 * @returns {number[][][]} rings (islands first, then the closed open chains)
 */
export function closeRings(openChains, closedRings, box) {
  /** @type {{ pts: number[][], entry: number, exit: number }[]} */
  const pieces = [];
  for (const chain of openChains) {
    if (inside(chain[0], box) || inside(chain[chain.length - 1], box)) {
      throw new Error('A coast chain ends inside the data box: widen the data box');
    }
    /** @type {number[][] | null} */
    let cur = null;
    for (let i = 0; i + 1 < chain.length; i++) {
      const a = chain[i];
      const b = chain[i + 1];
      const c = clip(a, b, box);
      if (!c) continue;
      const [t0, t1] = c;
      if (!cur) cur = [lerp(a, b, t0)];
      if (t1 < 1) {
        cur.push(lerp(a, b, t1));
        pieces.push({ pts: cur, entry: 0, exit: 0 });
        cur = null;
      } else cur.push(b);
    }
  }
  for (const p of pieces) {
    p.entry = boundaryPos(p.pts[0], box);
    p.exit = boundaryPos(p.pts[p.pts.length - 1], box);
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
  const rings = [];
  const used = new Set();
  for (const first of pieces) {
    if (used.has(first)) continue;
    used.add(first);
    const ring = first.pts.slice();
    let cur = first;
    for (let guard = 0; guard <= pieces.length; guard++) {
      let best = null;
      let bestD = Infinity;
      for (const p of pieces) {
        if (used.has(p) && p !== first) continue;
        const d = mod(p.entry - cur.exit);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (!best) throw new Error('closeRings: no next piece');
      const between = corners
        .map((c) => ({ ...c, d: mod(c.p - cur.exit) }))
        .filter((c) => c.d > 0 && c.d < bestD)
        .sort((x, y) => x.d - y.d);
      for (const c of between) ring.push(c.pt);
      if (best === first) break;
      used.add(best);
      ring.push(...best.pts);
      cur = best;
    }
    rings.push(dedupe(ring));
  }
  const kept = closedRings.filter((r) => {
    let w0 = Infinity,
      e0 = -Infinity,
      s0 = Infinity,
      n0 = -Infinity;
    for (const [e, n] of r) {
      w0 = Math.min(w0, e);
      e0 = Math.max(e0, e);
      s0 = Math.min(s0, n);
      n0 = Math.max(n0, n);
    }
    return !(e0 < box.west || w0 > box.east || n0 < box.south || s0 > box.north);
  });
  return [...kept, ...rings];
}

function dedupe(/** @type {number[][]} */ ring) {
  const out = ring.filter((p, i) => {
    const q = ring[(i + ring.length - 1) % ring.length];
    return i === 0
      ? !(p[0] === ring[ring.length - 1][0] && p[1] === ring[ring.length - 1][1])
      : !(p[0] === q[0] && p[1] === q[1]);
  });
  return out;
}

/** Signed area (positive counter-clockwise). */
export function ringArea(/** @type {number[][]} */ ring) {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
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
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = /** @type {number[]} */ (stack.pop());
    let best = -1;
    let bestD = tol;
    for (let k = i + 1; k < j; k++) {
      const d = segDist(pts[k], pts[i], pts[j]);
      if (d > bestD) {
        bestD = d;
        best = k;
      }
    }
    if (best >= 0) {
      keep[best] = 1;
      stack.push([i, best], [best, j]);
    }
  }
  return pts.filter((_, k) => keep[k]);
}

/** Douglas–Peucker on a closed ring (3.2 step 4). */
export function simplifyRing(/** @type {number[][]} */ ring, /** @type {number} */ tol) {
  if (ring.length < 4) return ring.slice();
  let far = 0;
  let farD = -1;
  for (let k = 1; k < ring.length; k++) {
    const d = Math.hypot(ring[k][0] - ring[0][0], ring[k][1] - ring[0][1]);
    if (d > farD) {
      farD = d;
      far = k;
    }
  }
  const a = dpLine(ring.slice(0, far + 1), tol);
  const b = dpLine([...ring.slice(far), ring[0]], tol);
  return [...a, ...b.slice(1, -1)];
}

const CHARACTERS = ['F', 'Fl', 'LFl', 'Q', 'VQ', 'Iso', 'Oc'];

/** The light of an OSM element's tags, uncorrected; null without light tags. */
export function lightOf(/** @type {Record<string,string>} */ t) {
  const get = (/** @type {string} */ k) => t[`seamark:light:${k}`] ?? t[`seamark:light:1:${k}`];
  const colourTag = get('colour');
  const charTag = get('character');
  if (colourTag === undefined && charTag === undefined && get('period') === undefined) return null;
  const named = (colourTag ?? '').split(/[;,]/).map((s) => s.trim());
  const colour = named.find((c) => ['red', 'green', 'white', 'yellow'].includes(c)) ?? 'white';
  const raw = (charTag ?? '').split(/[(+. ]/)[0];
  const character = CHARACTERS.includes(raw) ? raw : 'Fl';
  const groupNums = (get('group') ?? '').match(/\d+/g);
  const group = groupNums ? groupNums.reduce((s, x) => s + Number(x), 0) : 1;
  const periodNum = (get('period') ?? '').match(/\d+(\.\d+)?/);
  const periodS = periodNum
    ? Number(periodNum[0])
    : character === 'Q' || character === 'VQ'
      ? 1
      : 4;
  return { colour, character, group, periodS };
}

/**
 * One OSM element to a sea mark (table 3.4), or null.
 * @param {{ type: string, lat?: number, lon?: number, center?: { lat: number, lon: number }, tags?: Record<string,string> }} el
 * @param {{ latitudeDeg: number, longitudeDeg: number }} origin
 */
export function seamarkOf(el, origin) {
  const t = el.tags ?? {};
  const type = t['seamark:type'];
  if (!type) return null;
  const m = /^(buoy|beacon)_(lateral|cardinal|isolated_danger|special_purpose|safe_water)$/.exec(
    type,
  );
  /** @type {string | null} */
  let kind = null;
  /** @type {string} */
  let shape = 'light';
  if (type === 'light_minor' || type === 'light_major') kind = 'light';
  else if (m) {
    shape = m[1];
    const cat = t[`seamark:${type}:category`];
    if (m[2] === 'lateral') kind = cat === 'port' || cat === 'starboard' ? cat : null;
    else if (m[2] === 'cardinal')
      kind = ['north', 'east', 'south', 'west'].includes(cat) ? cat : null;
    else if (m[2] === 'isolated_danger') kind = 'danger';
    else if (m[2] === 'special_purpose') kind = 'special';
    else if (m[2] === 'safe_water') kind = shape === 'buoy' ? 'safe' : null;
  }
  if (!kind) return null;
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat === undefined || lon === undefined) return null;
  const [eastM, northM] = project(origin, lat, lon);
  /** @type {Record<string, unknown>} */
  const mark = { kind, shape, eastM: r1(eastM), northM: r1(northM) };
  const name = t['seamark:name'] ?? t.name;
  if (name) mark.name = name;
  const light = lightOf(t);
  if (light) {
    if (kind === 'port') light.colour = 'red';
    if (kind === 'starboard') light.colour = 'green';
    mark.light = light;
  }
  return mark;
}

const r1 = (/** @type {number} */ x) => Math.round(x * 10) / 10 || 0;

function pointInRing(/** @type {number[]} */ p, /** @type {number[][]} */ ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      inside = !inside;
  }
  return inside;
}

const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

async function overpass(/** @type {string} */ query) {
  for (let i = 0; i < 6; i++) {
    const url = OVERPASS[i % 2];
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }) });
      const text = await res.text();
      if (res.ok && text.trimStart().startsWith('{')) return JSON.parse(text);
      console.warn(`Overpass ${url}: status ${res.status}, retrying`);
    } catch (e) {
      console.warn(`Overpass ${url}: ${String(e)}, retrying`);
    }
    await sleep(15000 * (i + 1));
  }
  throw new Error('Overpass failed 6 times');
}

async function grid(/** @type {Box & {}} */ box, /** @type {{cols:number,rows:number}} */ size) {
  const q = `service=WCS&version=1.0.0&request=GetCoverage&coverage=emodnet:mean&crs=EPSG:4326&BBOX=${box.west},${box.south},${box.east},${box.north}&format=image/tiff&interpolation=nearest&width=${size.cols}&height=${size.rows}`;
  let last = '';
  for (let i = 0; i < 6; i++) {
    try {
      const res = await fetch(`${WCS}?${q}`);
      if (res.ok) {
        const tif = readTiffFloat32(new Uint8Array(await res.arrayBuffer()));
        if (tif.width !== size.cols || tif.height !== size.rows) {
          throw new Error(
            `EMODnet grid is ${tif.width} × ${tif.height}, expected ${size.cols} × ${size.rows}`,
          );
        }
        const bytes = Buffer.alloc(tif.values.length * 2);
        tif.values.forEach((v, k) => {
          bytes.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(-v * 10))), k * 2);
        });
        return { ...box, ...size, depthDm: bytes.toString('base64') };
      }
      last = `status ${res.status}`;
    } catch (e) {
      if (String(e).includes('expected')) throw e;
      last = String(e);
    }
    console.warn(`EMODnet: ${last}, retrying`);
    await sleep(15000 * (i + 1));
  }
  throw new Error(`EMODnet failed 6 times: ${last}`);
}

async function build(/** @type {string} */ id) {
  const cfg = JSON.parse(readFileSync(join(ROOT, 'scripts', 'area', `${id}.config.json`), 'utf8'));
  const base = JSON.parse(
    readFileSync(join(ROOT, 'content', 'areas', `${cfg.copyFrom}.json`), 'utf8'),
  );
  const o = cfg.origin;
  const P = (/** @type {number} */ lat, /** @type {number} */ lon) => project(o, lat, lon);
  const metresBox = (/** @type {{south:number,west:number,north:number,east:number}} */ b) => {
    const [west, south] = P(b.south, b.west);
    const [east, north] = P(b.north, b.east);
    return { west, east, south, north };
  };
  const db = cfg.dataBox;
  const bbox = `(${db.south},${db.west},${db.north},${db.east})`;

  const coast = await overpass(
    `[out:json][timeout:120];way["natural"="coastline"]${bbox};out body;>;out skel qt;`,
  );
  /** @type {Map<number, number[]>} */
  const nodes = new Map();
  const ways = [];
  for (const el of coast.elements) {
    if (el.type === 'node') nodes.set(el.id, P(el.lat, el.lon));
    else if (el.type === 'way') ways.push({ id: el.id, nodes: el.nodes });
  }
  const chains = joinChains(ways, nodes);
  const rings = closeRings(chains.open, chains.closed, metresBox(db))
    .map((r) => simplifyRing(r, cfg.simplifyM))
    .filter((r) => r.length >= 3 && Math.abs(ringArea(r)) >= cfg.minRingAreaM2);
  for (const r of rings) {
    if (ringArea(r) <= 0) throw new Error('A coast ring is clockwise');
  }

  const marksData = await overpass(
    `[out:json][timeout:120];nwr["seamark:type"]${bbox};out center tags;`,
  );
  const sb = metresBox(cfg.sailBox);
  const inSail = (/** @type {number} */ e, /** @type {number} */ n) =>
    e >= sb.west && e <= sb.east && n >= sb.south && n <= sb.north;
  const seamarks = [];
  const rocks = [];
  let corrected = 0;
  for (const el of marksData.elements) {
    const t = el.tags ?? {};
    if (t['seamark:type'] === 'rock' && el.type === 'node') {
      const p = P(el.lat, el.lon);
      if (inSail(p[0], p[1]) && !rings.some((r) => pointInRing(p, r)))
        rocks.push([r1(p[0]), r1(p[1])]);
      continue;
    }
    const m = seamarkOf(el, o);
    if (!m || !inSail(/** @type {number} */ (m.eastM), /** @type {number} */ (m.northM))) continue;
    const raw = lightOf(t);
    if (raw && m.light && raw.colour !== /** @type {{colour:string}} */ (m.light).colour)
      corrected++;
    seamarks.push(m);
  }

  const gridData = await grid(cfg.dataBox, cfg.grid);
  const farData = await grid(cfg.farBox, cfg.farGrid);

  const places = cfg.places.map((/** @type {any} */ p) => {
    const [e, n] = P(p.latitudeDeg, p.longitudeDeg);
    return {
      id: p.id,
      kind: p.kind,
      eastM: r1(e),
      northM: r1(n),
      headingDeg: p.headingDeg,
      ...(p.sea ? { sea: p.sea } : {}),
    };
  });

  const coastFlat = rings.map((r) => r.flatMap(([e, n]) => [r1(e), r1(n)]));
  const out = {
    id: cfg.id,
    position: {
      latitudeDeg: o.latitudeDeg,
      longitudeDeg: o.longitudeDeg,
      source:
        'The western entrance of the Trogir channel (owner, real-area planning: Trogir is the centre and the start).',
    },
    timeZone: base.timeZone,
    sea: base.sea,
    marks: { buoys: [] },
    openDepthM: 100,
    places,
    clock: base.clock,
    localWinds: base.localWinds,
    real: {
      credits: CREDITS,
      licence: LICENCE,
      fetched: new Date().toISOString().slice(0, 10),
      sailBox: { west: r1(sb.west), east: r1(sb.east), south: r1(sb.south), north: r1(sb.north) },
      coast: coastFlat,
      grid: gridData,
      farGrid: farData,
      rocks,
      seamarks,
    },
  };
  // Two-space indent, but each coast ring, grid, rock and sea mark on one line.
  /** @type {string[]} */
  const inline = [];
  const mark = (/** @type {unknown} */ v) => `@@INLINE${inline.push(JSON.stringify(v)) - 1}@@`;
  const shaped = {
    ...out,
    real: {
      ...out.real,
      coast: coastFlat.map(mark),
      grid: mark(gridData),
      farGrid: mark(farData),
      rocks: rocks.map(mark),
      seamarks: seamarks.map(mark),
    },
  };
  const text =
    JSON.stringify(shaped, null, 2).replace(/"@@INLINE(\d+)@@"/g, (_, i) => inline[Number(i)]) +
    '\n';
  writeFileSync(join(ROOT, 'content', 'areas', `${id}.json`), text);

  const byKind = /** @type {Record<string, number>} */ ({});
  for (const m of seamarks)
    byKind[/** @type {string} */ (m.kind)] = (byKind[/** @type {string} */ (m.kind)] ?? 0) + 1;
  const vertices = rings.reduce((s, r) => s + r.length, 0);
  console.log(
    `${id}: ${rings.length} rings, ${vertices} vertices; grid ${cfg.grid.cols} × ${cfg.grid.rows}; sea marks ${seamarks.length} (${Object.entries(
      byKind,
    )
      .map(([k, v]) => `${v} ${k}`)
      .join(
        ', ',
      )}), ${seamarks.filter((m) => m.light).length} with a light, ${corrected} lateral colours corrected; ${rocks.length} rocks; ${Math.round(text.length / 1024)} KB`,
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
