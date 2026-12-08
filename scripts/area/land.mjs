// Builds a real area's land-objects file from OpenStreetMap: buildings (as oriented boxes),
// woods, scrub, orchards and bare rock (as simplified rings) and single trees.
// PHASE_REAL_AREA_SPEC section 7b. Run: npm run area:land -- trogir
// (reads scripts/area/<id>.config.json and content/areas/<id>.json, writes content/areas/<id>-land.json)
// Offline, when the Overpass servers are down or full: from a Geofabrik extract cut with osmium,
//   osmium extract -b <west>,<south>,<east>,<north> croatia-latest.osm.pbf -o area.pbf
//   osmium tags-filter area.pbf nwr/building nwr/natural=wood,scrub,heath,bare_rock,scree,tree \
//     nwr/landuse=forest,orchard,vineyard -o land.pbf
//   osmium export land.pbf -o land.geojson
//   npm run area:land -- trogir --geojson land.geojson

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inRing, projector, signedArea, simplifyRing } from './build.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

const OVERPASS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];
const HEADERS = { 'User-Agent': 'area-build-script/1.0 (open map data for a training app)' };

/** The land kinds kept, from the OSM tags (7b.2). */
export const LAND_KINDS = /** @type {const} */ (['wood', 'scrub', 'orchard', 'rock']);

/**
 * The land kind of an OSM area's tags, or null when it is not kept (7b.2).
 * @param {Record<string, string>} t
 * @returns {'wood' | 'scrub' | 'orchard' | 'rock' | null}
 */
export function landKindOf(t) {
  if (t.natural === 'wood' || t.landuse === 'forest') return 'wood';
  if (t.natural === 'scrub' || t.natural === 'heath') return 'scrub';
  if (t.landuse === 'orchard' || t.landuse === 'vineyard') return 'orchard';
  if (t.natural === 'bare_rock' || t.natural === 'scree') return 'rock';
  return null;
}

/** Convex hull (monotone chain), counter-clockwise, without repeating the first point. */
function hull(/** @type {number[][]} */ pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (/** @type {number[]} */ o, /** @type {number[]} */ a, /** @type {number[]} */ b) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  /** @type {number[][]} */
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0)
      lower.pop();
    lower.push(q);
  }
  /** @type {number[][]} */
  const upper = [];
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0)
      upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/**
 * A building's footprint as one oriented box (7b.2): the minimum-area rectangle round the
 * footprint's convex hull, its sides scaled by √(footprint area ÷ rectangle area) so that an L-shaped
 * house keeps its floor area. `angleDeg` is the long side's direction, counter-clockwise from east,
 * in [0, 180).
 * @param {number[][]} ring [east, north] points, either winding, without repeating the first
 * @returns {{ eastM: number, northM: number, lengthM: number, widthM: number, angleDeg: number, areaM2: number } | null}
 */
export function orientedBox(ring) {
  if (ring.length < 3) return null;
  const areaM2 = Math.abs(signedArea(ring));
  if (!(areaM2 > 0)) return null;
  const h = hull(ring);
  let best = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i];
    const b = h[(i + 1) % h.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len === 0) continue;
    const ux = (b[0] - a[0]) / len;
    const uy = (b[1] - a[1]) / len;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const p of h) {
      const u = p[0] * ux + p[1] * uy;
      const v = -p[0] * uy + p[1] * ux;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    const area = (maxU - minU) * (maxV - minV);
    if (!best || area < best.area) best = { area, ux, uy, minU, maxU, minV, maxV };
  }
  if (!best || best.area <= 0) return null;
  const cu = (best.minU + best.maxU) / 2;
  const cv = (best.minV + best.maxV) / 2;
  const s = Math.sqrt(Math.min(1, areaM2 / best.area));
  let lengthM = (best.maxU - best.minU) * s;
  let widthM = (best.maxV - best.minV) * s;
  let angle = Math.atan2(best.uy, best.ux);
  if (widthM > lengthM) {
    [lengthM, widthM] = [widthM, lengthM];
    angle += Math.PI / 2;
  }
  let angleDeg = (angle * 180) / Math.PI;
  angleDeg = ((angleDeg % 180) + 180) % 180;
  return {
    eastM: cu * best.ux - cv * best.uy,
    northM: cu * best.uy + cv * best.ux,
    lengthM,
    widthM,
    angleDeg,
    areaM2,
  };
}

/**
 * A building's height in metres (7b.2): the `height` tag, else `building:levels` × 3 + 1, else 6
 * for a footprint under 250 m² and 9 above; clamped to [3, 60].
 * @param {Record<string, string>} t
 * @param {number} areaM2
 */
export function buildingHeight(t, areaM2) {
  const num = (/** @type {string | undefined} */ s) => {
    const m = /^\s*(\d+(\.\d+)?)/.exec(s ?? '');
    return m ? Number(m[1]) : null;
  };
  const tagged = num(t.height);
  const levels = num(t['building:levels']);
  const h = tagged ?? (levels !== null ? levels * 3 + 1 : areaM2 < 250 ? 6 : 9);
  return Math.max(3, Math.min(60, h));
}

/**
 * Joins the outer ways of a multipolygon into closed rings by their end points (coordinates, since
 * `out geom` gives no node ids). Open leftovers are dropped.
 * @param {number[][][]} ways [east, north] point lists
 * @returns {number[][][]} rings without the repeated first point
 */
export function joinOuterWays(ways) {
  const key = (/** @type {number[]} */ p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  const left = ways.filter((w) => w.length >= 2).map((w) => [...w]);
  /** @type {number[][][]} */
  const rings = [];
  while (left.length) {
    const chain = /** @type {number[][]} */ (left.shift());
    let grown = true;
    while (key(chain[0]) !== key(chain[chain.length - 1]) && grown) {
      grown = false;
      const end = key(chain[chain.length - 1]);
      for (let i = 0; i < left.length; i++) {
        const w = left[i];
        if (key(w[0]) === end) chain.push(...w.slice(1));
        else if (key(w[w.length - 1]) === end) chain.push(...[...w].reverse().slice(1));
        else continue;
        left.splice(i, 1);
        grown = true;
        break;
      }
    }
    if (chain.length >= 4 && key(chain[0]) === key(chain[chain.length - 1]))
      rings.push(chain.slice(0, -1));
  }
  return rings;
}

/** Distance from a point to the nearest edge of any ring (brute force over a bucket list). */
function coastBuckets(/** @type {number[][]} */ coast, /** @type {number} */ cellM) {
  /** @type {Map<string, number[][]>} */
  const buckets = new Map();
  for (const flat of coast) {
    for (let i = 0; i < flat.length; i += 2) {
      const k = `${Math.floor(flat[i] / cellM)},${Math.floor(flat[i + 1] / cellM)}`;
      const list = buckets.get(k) ?? [];
      list.push([flat[i], flat[i + 1]]);
      buckets.set(k, list);
    }
  }
  return (/** @type {number} */ e, /** @type {number} */ n, /** @type {number} */ maxM) => {
    const ce = Math.floor(e / cellM);
    const cn = Math.floor(n / cellM);
    const r = Math.ceil(maxM / cellM);
    for (let de = -r; de <= r; de++)
      for (let dn = -r; dn <= r; dn++)
        for (const p of buckets.get(`${ce + de},${cn + dn}`) ?? [])
          if (Math.hypot(p[0] - e, p[1] - n) <= maxM) return true;
    return false;
  };
}

/**
 * Reads an `osmium export` GeoJSON file (the offline way, 7b.2) into the same shape as the three
 * Overpass replies: buildings and land areas as closed ways with `geometry` (each outer ring of a
 * multipolygon its own way; holes ignored), single trees as nodes.
 * @param {{ features: { geometry: { type: string, coordinates: any } | null, properties: Record<string, string> | null }[] }} geojson
 */
export function fromGeojson(geojson) {
  /** @type {any[]} */
  const buildings = [];
  /** @type {any[]} */
  const areas = [];
  /** @type {any[]} */
  const trees = [];
  for (const f of geojson.features ?? []) {
    const tags = f.properties ?? {};
    const g = f.geometry;
    if (!g) continue;
    if (g.type === 'Point') {
      if (tags.natural === 'tree')
        trees.push({ type: 'node', lon: g.coordinates[0], lat: g.coordinates[1] });
      continue;
    }
    /** @type {number[][][]} */
    const outers =
      g.type === 'Polygon'
        ? [g.coordinates[0]]
        : g.type === 'MultiPolygon'
          ? g.coordinates.map((/** @type {number[][][]} */ poly) => poly[0])
          : [];
    for (const outer of outers) {
      const way = {
        type: 'way',
        tags,
        geometry: outer.map((/** @type {number[]} */ c) => ({ lon: c[0], lat: c[1] })),
      };
      if (tags.building && tags.building !== 'no') buildings.push(way);
      else if (landKindOf(tags)) areas.push(way);
    }
  }
  return {
    buildings: { elements: buildings },
    areas: { elements: areas },
    trees: { elements: trees },
  };
}

// ---- fetching -------------------------------------------------------------

async function overpass(/** @type {string} */ query) {
  let last = '';
  // The public mirrors come and go: up to 30 tries, at most a minute apart (about half an hour).
  for (let attempt = 0; attempt < 30; attempt++) {
    const url = OVERPASS[attempt % OVERPASS.length];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: HEADERS,
        body: new URLSearchParams({ data: query }),
      });
      const text = await res.text();
      if (res.ok && text.trimStart().startsWith('{')) return JSON.parse(text);
      last = `${url}: ${res.status} ${text
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .slice(0, 160)}`;
    } catch (e) {
      last = `${url}: ${String(e)}`;
    }
    if (attempt % 3 === 2) console.log(`retrying: ${last}`);
    await new Promise((r) => setTimeout(r, Math.min(60000, 2000 * (attempt + 1))));
  }
  throw new Error(`Overpass failed: ${last}`);
}

const r0 = (/** @type {number} */ x) => Math.round(x) + 0;

async function buildLand(/** @type {string} */ id, /** @type {string | undefined} */ geojsonPath) {
  const offline = geojsonPath ? fromGeojson(JSON.parse(readFileSync(geojsonPath, 'utf8'))) : null;
  const config = JSON.parse(readFileSync(join(here, `${id}.config.json`), 'utf8'));
  const areaFile = JSON.parse(readFileSync(join(root, 'content', 'areas', `${id}.json`), 'utf8'));
  const land = config.land;
  const project = projector(config.origin);
  const b = config.dataBox;
  const box = `(${b.south},${b.west},${b.north},${b.east})`;
  /** @type {number[][]} */
  const coast = areaFile.real.coast;
  const rings = coast.map((flat) => {
    /** @type {number[][]} */
    const r = [];
    for (let i = 0; i < flat.length; i += 2) r.push([flat[i], flat[i + 1]]);
    return r;
  });
  const sail = areaFile.real.sailBox;
  const reach = land.reachM;
  const nearCoast = coastBuckets(coast, reach);
  const keep = (/** @type {number} */ e, /** @type {number} */ n) =>
    e >= sail.west - reach &&
    e <= sail.east + reach &&
    n >= sail.south - reach &&
    n <= sail.north + reach &&
    nearCoast(e, n, reach) &&
    rings.some((r) => inRing([e, n], r));

  // Buildings.
  const bRaw =
    offline?.buildings ??
    (await overpass(`[out:json][timeout:240];way["building"]${box};out tags geom;`));
  /** @type {number[][]} */
  const buildings = [];
  for (const el of bRaw.elements) {
    if (el.type !== 'way' || !el.geometry) continue;
    const t = el.tags ?? {};
    if (t.building === 'roof' || t.building === 'ruins' || t.layer?.startsWith('-')) continue;
    const ring = el.geometry.map((/** @type {any} */ g) => project(g.lat, g.lon));
    if (ring.length > 1 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1])
      ring.pop();
    const o = orientedBox(ring);
    if (!o || o.areaM2 < land.minBuildingM2 || o.lengthM > land.maxBuildingM) continue;
    if (!keep(o.eastM, o.northM)) continue;
    buildings.push([
      r0(o.eastM),
      r0(o.northM),
      Math.max(2, r0(o.lengthM)),
      Math.max(2, r0(o.widthM)),
      r0(o.angleDeg) % 180,
      r0(buildingHeight(t, o.areaM2)),
    ]);
  }

  // Land areas (ways and multipolygon relations).
  const aRaw =
    offline?.areas ??
    (await overpass(
      `[out:json][timeout:240];(` +
        `way["natural"~"^(wood|scrub|heath|bare_rock|scree)$"]${box};` +
        `way["landuse"~"^(forest|orchard|vineyard)$"]${box};` +
        `relation["natural"~"^(wood|scrub|heath|bare_rock|scree)$"]${box};` +
        `relation["landuse"~"^(forest|orchard|vineyard)$"]${box};` +
        `);out tags geom;`,
    ));
  /** @type {Record<string, number[][]>} */
  const areas = { wood: [], scrub: [], orchard: [], rock: [] };
  const inReach = (/** @type {number[][]} */ ring) =>
    ring.some(
      (p) =>
        p[0] >= sail.west - reach &&
        p[0] <= sail.east + reach &&
        p[1] >= sail.south - reach &&
        p[1] <= sail.north + reach,
    );
  for (const el of aRaw.elements) {
    const kind = landKindOf(el.tags ?? {});
    if (!kind) continue;
    /** @type {number[][][]} */
    let found = [];
    if (el.type === 'way' && el.geometry) {
      const ring = el.geometry.map((/** @type {any} */ g) => project(g.lat, g.lon));
      const closed =
        ring.length >= 4 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1];
      if (closed) found = [ring.slice(0, -1)];
    } else if (el.type === 'relation' && el.members) {
      const outers = el.members
        .filter((/** @type {any} */ m) => m.type === 'way' && m.role !== 'inner' && m.geometry)
        .map((/** @type {any} */ m) =>
          m.geometry.map((/** @type {any} */ g) => project(g.lat, g.lon)),
        );
      found = joinOuterWays(outers);
    }
    for (const raw of found) {
      let ring = simplifyRing(raw, land.simplifyM);
      if (ring.length < 3 || Math.abs(signedArea(ring)) < land.minAreaM2 || !inReach(ring))
        continue;
      if (signedArea(ring) < 0) ring = [...ring].reverse();
      areas[kind].push(ring.flatMap((p) => [r0(p[0]), r0(p[1])]));
    }
  }

  // Single trees.
  const tRaw =
    offline?.trees ??
    (await overpass(`[out:json][timeout:120];node["natural"="tree"]${box};out skel qt;`));
  /** @type {number[]} */
  const trees = [];
  for (const el of tRaw.elements) {
    const [e, n] = project(el.lat, el.lon);
    if (keep(e, n)) trees.push(r0(e), r0(n));
  }

  const out = {
    id: `${id}-land`,
    credits: ['© OpenStreetMap contributors (ODbL 1.0)'],
    fetched: new Date().toISOString().slice(0, 10),
    buildingsFields: ['eastM', 'northM', 'lengthM', 'widthM', 'angleDeg', 'heightM'],
    buildings: '__B__',
    areas: '__A__',
    trees: '__T__',
  };
  const areaText =
    '{\n' +
    Object.entries(areas)
      .map(
        ([k, list]) =>
          `    "${k}": [\n${list.map((r) => `      ${JSON.stringify(r)}`).join(',\n')}\n    ]`,
      )
      .join(',\n') +
    '\n  }';
  const text =
    JSON.stringify(out, null, 2)
      .replace('"__B__"', JSON.stringify(buildings))
      .replace('"__A__"', areaText)
      .replace('"__T__"', JSON.stringify(trees)) + '\n';
  writeFileSync(join(root, 'content', 'areas', `${id}-land.json`), text);
  const verts = Object.values(areas).reduce(
    (s, list) => s + list.reduce((t, r) => t + r.length / 2, 0),
    0,
  );
  console.log(
    `${id}-land: ${buildings.length} buildings; areas ${Object.entries(areas)
      .map(([k, l]) => `${l.length} ${k}`)
      .join(', ')} (${verts} vertices); ${trees.length / 2} trees; ` +
      `${Math.round(Buffer.byteLength(text) / 1024)} KB`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  // Offline: `--geojson <file>`, an `osmium export` of the area (when Overpass is down or full).
  const at = process.argv.indexOf('--geojson');
  const geojsonPath = at > 0 ? process.argv[at + 1] : undefined;
  if (!id) {
    console.error('Usage: npm run area:land -- <area id> [--geojson <osmium export>]');
    process.exit(1);
  }
  buildLand(id, geojsonPath).catch((e) => {
    console.error(String(e));
    process.exit(1);
  });
}
