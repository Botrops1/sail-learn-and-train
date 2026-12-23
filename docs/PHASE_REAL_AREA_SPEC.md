# Real waters: Trogir and Split (M125–M129)

A second sailing area built from open map data: the real coast, depths, hills, rocks, buoys and lights between Trogir, Split and the islands of Čiovo, Šolta and Drvenik Veli. It sits next to the made-up practice waters, which stay as they are. Planned with `/plan` on 2026-12-07 from [REAL_AREA_ANALYSIS](REAL_AREA_ANALYSIS.md); the owner answered "accept all" and asked for **Trogir as the centre and the starting point** (section 11).

## 0. How to use this spec

- One milestone per PR, built in order: M125, M126, M126b, M127, M128, M129 (M126b was added by the owner after M126: "objects on the ground so it does not look that empty"). PR title `M<N>: <name>` (section 5's table). Each PR says `Closes #<its milestone issue>` (section 5).
- Read sections 0–5, then your milestone's section only. Names (files, functions, fields, keys, `data-testid`s, string keys, ids) are required. Numbers are final unless marked **tunable**.
- **Data comes from the build script, never by hand.** `content/areas/trogir.json` is written by `npm run area:build -- trogir` (M125). Do not edit it by hand; change the script or its config and run it again. A later milestone that needs different data changes the script and commits the regenerated file in its own PR.
- **Text is data.** The English strings here are final. German, Norwegian and Russian strings are AI drafts the builder writes, `textStatus: "draft"`; run `npm run review-doc -- de`, `-- no` and `-- ru` after changing them. New registry ids get `status: "draft"`.
- **The made-up area does not change.** With no `ar` key and no stored choice the app opens the Adriatic practice waters exactly as before; every exercise, link and test of it keeps working. A check that fails there is a bug of the milestone, not a reason to change the check.
- If a band fails: read section 4.4 ("common mistakes") first, then tune only keys marked **tunable** and report before and after values in the PR. Never widen a band. The bands come from a prototype run on the OSM and EMODnet data of 2026-12-07 (section 4.5); if the downloaded data has changed so much that a band about the real world fails (a depth, a horizon height), say so in the PR with the measured value and leave the band for the owner.
- **No PHYSICS_TRUTHS rule** belongs to this phase: it adds data and the model's existing rules apply to it. The Phase 1 rule tests keep passing.
- **Each PR** adds its ROADMAP decisions-log row and its "Decided in the M<N> PR" list (marked "recommended; merging accepts it"), as CLAUDE.md says. The phone checklists are already in `docs/WORKFLOW.md` ("Real waters: Trogir and Split"); a PR that changes what a check shows updates its line.
- **Test hooks.** `__sailMap`, `__sailWater` and `__sailDebug` exist only with `debug=1` in the link: a check that calls one adds `debug=1` (as `scripts/shots-m59.mjs` does).
- **Browser-check time.** All five milestones share one group (section 5). If a milestone's local run of the group passes 150 s, move a check into a unit test or shorten it; never raise the budget without the owner.

## 1. Goal and scope

**Goal.** Settings → Area offers two areas: *Adriatic (Split)*, today's made-up practice waters, and *Trogir and Split (real map)*. In the real area the boat starts at the western entrance of the Trogir channel. The map, mini-map and depth sounder show real depths. The 3D view shows the real shore, hills and sea bottom, and the real horizon. The boat can run aground near the shore and on a charted rock, and bump the coast. Real buoys, beacons and lights stand on the water, light up at night and open a Learn entry when tapped. Four start places are offered. A notice warns near the edge of the map, and the boat stops at the edge.

**In scope:** the build script and the committed area file; area switching (Settings, link key `ar`, remembered on the device); places as area data; real depth, coast, seabed kind and rocks in the model; map, mini-map and depth sounder; 3D terrain near the boat and the real horizon; contact with the coast and the bottom; sea marks and their lights; map credits; the edge of the map.

**Out of scope** (owner, section 11): a real marina with berths, mooring lines or moored boats (OSM has no berths); exercises in the real area (the Exercise activity is not offered there); wind sheltered or bent by the hills (the Adriatic's wind patterns apply unchanged); other regions and an area editor; bridges (none is drawn or solid; the Trogir bridges lie east of the start, at the end of the channel); OpenSeaMap's crowd-sourced depth tracks (picture-only service, sparse coverage: REAL_AREA_ANALYSIS); navigation lights' sectors and ranges (each light shows all round in one colour, and only within the 1 km the 3D view builds); shoals under 4 m that the 115 m depth grid cannot see (section 4.1).

## 2. Conventions

- **Map frame.** As everywhere in the app: metres east (`eastM`) and north (`northM`) of the area's origin. For the real area the origin is the area's `position` (latitude 43.5145, longitude 16.2396). Latitude and longitude turn into metres with the **local equirectangular projection** at the origin: `eastM = (lon − lon0) · k · cos(lat0)`, `northM = (lat − lat0) · k`, `k = π / 180 · 6,371,008.8` m per degree. Its error inside the map is under 10 m; nothing needs a better one. The build script uses it; the app converts latitude and longitude only in `gridAt` (section 4.1), with `areaData.position` as the origin.
- **Depth sign.** `depthAt(east, north)` returns metres of water, positive; land is negative, its height. The grids store the same sign (`depthDm`: decimetres of water, negative on land).
- **Compass.** Bearings in degrees clockwise from north, [0, 360). East is +x of the map, north is +y.
- **Rings.** OSM draws a coastline with the land on its left. A coast ring is a closed polygon of land, counter-clockwise (land on the left of travel), stored without repeating the first vertex. The ring's outward normal at an edge from A to B is `(ey, −ex) / |e|` with `e = B − A`: it points from land to water.
- **Area ids.** `adriatic` (made-up, default) and `trogir` (real). Place ids are unique within an area. **Place kinds** (`open`, `marina`, `bay`) say how a place behaves; the Adriatic's three place ids equal their kinds.

## 3. The real area's data

### 3.1 The build script and its config

- `scripts/area/build.mjs` (Node 22, ES module, no new dependency). Run with `npm run area:build -- trogir` (new `package.json` script `"area:build": "NODE_USE_ENV_PROXY=1 node scripts/area/build.mjs"`; Node's `fetch` reads the session's proxy only with `NODE_USE_ENV_PROXY=1`). It exports its pure steps for the unit tests, `joinChains`, `closeRings`, `simplifyRing`, `seamarkOf` (one OSM element to a sea mark or null, table 3.4) and, from `scripts/area/tiff.mjs`, `readTiffFloat32`; it runs the build only when executed directly (`import.meta.url === pathToFileURL(process.argv[1]).href`). It is plain JavaScript and cannot import the app's TypeScript: the checks of the result in the app's terms (places in water and deep enough) are unit tests (6.7).
- `scripts/area/trogir.config.json`: what the script fetches and keeps (verbatim):

```json
{
  "id": "trogir",
  "origin": { "latitudeDeg": 43.5145, "longitudeDeg": 16.2396 },
  "sailBox": { "south": 43.37, "west": 16.12, "north": 43.55, "east": 16.48 },
  "dataBox": { "south": 43.35, "west": 16.10, "north": 43.57, "east": 16.50 },
  "farBox": { "south": 43.10, "west": 15.80, "north": 43.80, "east": 16.90 },
  "grid": { "cols": 384, "rows": 211 },
  "farGrid": { "cols": 132, "rows": 84 },
  "simplifyM": 5,
  "minRingAreaM2": 200,
  "places": [
    { "id": "trogir", "kind": "bay", "latitudeDeg": 43.5145, "longitudeDeg": 16.2396, "headingDeg": 90, "sea": "sheltered" },
    { "id": "channel", "kind": "open", "latitudeDeg": 43.4337, "longitudeDeg": 16.3017, "headingDeg": 0 },
    { "id": "saldun", "kind": "bay", "latitudeDeg": 43.49629, "longitudeDeg": 16.24642, "headingDeg": 180, "sea": "sheltered" },
    { "id": "necujam", "kind": "bay", "latitudeDeg": 43.38761, "longitudeDeg": 16.31774, "headingDeg": 180, "sea": "sheltered" }
  ],
  "copyFrom": "adriatic"
}
```

  `copyFrom`: the area whose `timeZone`, `sea`, `clock` and `localWinds` blocks are copied unchanged (same coast, same climate). The grids' sizes are about 115 m (data) and 925 m (far) per cell.
- **Sources the script fetches** (each request retried up to 6 times, alternating the two Overpass hosts; a reply that does not start with `{` counts as a failure, since a broken server answers with an HTML page and status 200):
  1. Overpass (`https://overpass.private.coffee/api/interpreter`, then `https://overpass.kumi.systems/api/interpreter`; POST, form field `data`), with the data box as `(south,west,north,east)`:
     - coast: `[out:json][timeout:120];way["natural"="coastline"](<box>);out body;>;out skel qt;`
     - sea marks and rocks: `[out:json][timeout:120];nwr["seamark:type"](<box>);out center tags;`
  2. EMODnet Bathymetry WCS (`https://ows.emodnet-bathymetry.eu/wcs`), twice: `service=WCS&version=1.0.0&request=GetCoverage&coverage=emodnet:mean&crs=EPSG:4326&BBOX=<west>,<south>,<east>,<north>&format=image/tiff&interpolation=nearest&width=<cols>&height=<rows>`, once for the data box with `grid`, once for the far box with `farGrid`. The reply is a GeoTIFF of 32-bit floats (2026-12-07: big-endian, uncompressed, tiled): metres of **elevation** (negative under water), rows from north to south, columns from west to east. A reply whose size differs from the requested `cols × rows` is an error. Cell size = the box's width ÷ `cols` and height ÷ `rows`.
- **Reading the TIFF** without a library (`readTiffFloat32(buffer): { width, height, values: Float32Array }` in `scripts/area/tiff.mjs`): byte order from the first two bytes (`II` little, `MM` big); the first IFD; tags 256 (width), 257 (height), 258 (must be 32), 259 (must be 1, no compression), 277 (must be 1), 339 (must be 3, float), and either 273/279 (strip offsets and byte counts) or 322/323/324/325 (tile width, height, offsets, byte counts). Copy strips or tiles into one `Float32Array` of `width × height`, row-major from the north-west corner; a tile that runs past the image's right or bottom edge is cut. Any other value: throw with the tag's number.
- **Credits** (written into the file verbatim): `"© OpenStreetMap contributors (ODbL 1.0)"` and `"EMODnet Bathymetry Consortium: EMODnet Digital Bathymetry (DTM), CC BY 4.0"`; `licence`: `"The coast, rocks and sea marks are derived from OpenStreetMap and are available under the Open Database License 1.0; the depths are derived from EMODnet Bathymetry (CC BY 4.0)."`

### 3.2 What the script does

1. **Coast chains** (`joinChains(ways, nodes)`). Join the coastline ways into chains through their shared end nodes (a way's last node id equals the next way's first). A chain whose first and last node are the same is a closed ring (an island). The others are open (the mainland, which runs out of the box).
2. **Project** every node to the map frame (section 2).
3. **Close the open chains along the data box** (`closeRings(openChains, closedRings, box)`, all in metres).
   - **Pieces.** Walk each open chain's segments. A point is inside the box when `west ≤ e ≤ east` and `south ≤ n ≤ north` (edges count as inside). For a segment whose ends are on different sides, find the crossing point with Liang–Barsky clipping of that one segment against the box and add it as a vertex. A *piece* is a run of the chain from an entry point to the next exit point. A chain whose first or last vertex is inside the box is an error ("widen the data box").
   - **Rings.** Measure a boundary point's position `p` counter-clockwise from the south-west corner (south edge eastwards, east edge northwards, north edge westwards, west edge southwards; total = the perimeter). Take a piece; from its exit point find the piece whose entry point is next counter-clockwise: the smallest `(p_entry − p_exit) mod perimeter`, where 0 counts (an entry at the exit point itself) and the piece may be the ring's own first piece. Add every box corner whose position lies strictly between the two, in order, then that piece's vertices. Repeat until the ring returns to its first piece.
   - Islands wholly outside the data box are dropped; islands crossing its edge are kept whole.
4. **Simplify** each ring (`simplifyRing(ring, toleranceM)`) with Douglas–Peucker at `simplifyM`: split the closed ring at the vertex farthest from its first vertex, simplify the two halves as open lines, join them. Drop rings with fewer than 3 vertices or an area under `minRingAreaM2`. Check every ring is counter-clockwise (signed area > 0); a clockwise one is an error.
5. **Grids.** `depthDm[i] = round(−elevation · 10)` clamped to [−32768, 32767], as little-endian Int16 bytes, base64. Same for the far grid.
6. **Sea marks** (`seamarkOf`, table 3.4) and **rocks**: a `seamark:type=rock` node whose position is not inside a coast ring becomes a rock. Every other element whose `seamark:type` the table does not list is skipped. Positions are the node's position or, for a way, its `center`. Only marks and rocks inside the sail box are kept.
7. **Places**: each config place becomes `{ id, kind, eastM, northM, headingDeg, sea? }`, metres rounded to 0.1. (That each is in water, far enough from the coast and deep enough is a unit test, 6.7.)
8. Write `content/areas/trogir.json` (section 3.3), numbers rounded to 0.1 m, keys in the section's order, two-space indent except the coast rings, grids and sea marks, which are one line each. Print one summary line: rings, vertices, grid size, sea marks by kind, marks with a light, lateral lights whose colour was corrected (3.4), rocks, file size in KB.

Prototype on 2026-12-07 (section 4.5): 46 rings, 5,546 vertices; grid 384 × 211; 62 marks in the sail box (6 port, 6 starboard, 4 danger, 3 special, 43 lights), 53 of them with a light; 49 rocks before the land test; about 340 KB.

### 3.3 `content/areas/trogir.json`

```jsonc
{
  "id": "trogir",
  "position": { "latitudeDeg": 43.5145, "longitudeDeg": 16.2396, "source": "The western entrance of the Trogir channel (owner, real-area planning: Trogir is the centre and the start)." },
  "timeZone": { … copied from adriatic … },
  "sea": { … copied … },
  "marks": { "buoys": [] },
  "openDepthM": 100,
  "places": [ { "id": "trogir", "kind": "bay", "eastM": 0, "northM": 0, "headingDeg": 90, "sea": "sheltered" }, … ],
  "clock": { … copied … },
  "localWinds": { … copied … },
  "real": {
    "credits": [ "© OpenStreetMap contributors (ODbL 1.0)", "EMODnet Bathymetry Consortium: EMODnet Digital Bathymetry (DTM), CC BY 4.0" ],
    "licence": "…",
    "fetched": "2026-12-07",
    "sailBox": { "west": -9644.0, "east": 19386.0, "south": -16068.0, "north": 3947.0 },
    "coast": [ [e0, n0, e1, n1, …], … ],
    "grid": { "south": 43.35, "west": 16.10, "north": 43.57, "east": 16.50, "cols": 384, "rows": 211, "depthDm": "<base64>" },
    "farGrid": { "south": 43.10, "west": 15.80, "north": 43.80, "east": 16.90, "cols": 132, "rows": 84, "depthDm": "<base64>" },
    "rocks": [ [e, n], … ],
    "seamarks": [ { "kind": "port", "shape": "buoy", "eastM": …, "northM": …, "name": "…", "light": { "colour": "red", "character": "Fl", "group": 1, "periodS": 2 } }, … ]
  }
}
```

The `sailBox` numbers are the config's sail box in metres (the values shown are the prototype's). `marina`, `bay` and `horizonLand` are absent. `openDepthM` is not used by the real area's depth (section 4.1); 100 keeps any reader that compares against it harmless.

### 3.4 Sea mark kinds (from the OSM tags)

| `seamark:type` | `kind` | `shape` |
|---|---|---|
| `buoy_lateral`, `beacon_lateral` with `seamark:<type>:category` = `port` / `starboard` | `port` / `starboard` | `buoy` / `beacon` |
| `buoy_cardinal`, `beacon_cardinal` with category `north` / `east` / `south` / `west` | `north` / `east` / `south` / `west` | `buoy` / `beacon` |
| `buoy_isolated_danger`, `beacon_isolated_danger` | `danger` | `buoy` / `beacon` |
| `buoy_special_purpose`, `beacon_special_purpose` | `special` | `buoy` / `beacon` |
| `buoy_safe_water` | `safe` | `buoy` |
| `light_minor`, `light_major` | `light` | `light` |

A lateral or cardinal mark without a category is skipped. **Light**: from `seamark:light:colour`, `:character`, `:group`, `:period`, or, when those are missing, from `seamark:light:1:…` (the first sector).

- `colour`: the first of `red`, `green`, `white`, `yellow` named (a list like `white;red` gives `white`). A **port** mark's light is always `red` and a **starboard** mark's `green` (IALA region A), whatever the tag says; the summary line counts the corrections (2026-12-07: two starboard marks tagged red).
- `character`: the tag's text up to the first `(`, `+`, `.` or space (`Q(6)+LFl` gives `Q`); one of `F`, `Fl`, `LFl`, `Q`, `VQ`, `Iso`, `Oc`; anything else (`Mo`, `Al`, …) gives `Fl`. The 2026-12-07 data has only `Fl` (50), `F` (2) and `LFl` (1).
- `group`: the sum of the numbers in `seamark:light:group` (`2+1` gives 3), else 1.
- `periodS`: the number in `:period`, else 1 for `Q` and `VQ`, 4 for the rest.
- No light tags: no `light` key. `name`: `seamark:name` or `name`, else absent. The range (`:range`) is not kept.

## 4. Architecture

### 4.1 Model helpers (`src/model/realArea.ts`, pure; built in M125, used by every later milestone)

```ts
export interface RealGrid { south: number; west: number; north: number; east: number; cols: number; rows: number; depthDm: string }
export interface RealLight { colour: 'red' | 'green' | 'white' | 'yellow'; character: 'F' | 'Fl' | 'LFl' | 'Q' | 'VQ' | 'Iso' | 'Oc'; group: number; periodS: number }
export type SeamarkKind = 'port' | 'starboard' | 'north' | 'east' | 'south' | 'west' | 'danger' | 'special' | 'safe' | 'light';
export interface RealSeamark { kind: SeamarkKind; shape: 'buoy' | 'beacon' | 'light'; eastM: number; northM: number; name?: string; light?: RealLight }
export interface RealAreaData { credits: string[]; licence: string; fetched: string; sailBox: { west: number; east: number; south: number; north: number }; coast: number[][]; grid: RealGrid; farGrid: RealGrid; rocks: [number, number][]; seamarks: RealSeamark[] }

/** The decoded grid: Int16 decimetres of water (negative on land), row 0 = north. Cached per RealGrid object (WeakMap). */
export function gridValues(g: RealGrid): Int16Array;
/** Bilinear depth (m, + water) from the grid at a map point; cell centres at (west + (c + 0.5)·cellLon, north − (r + 0.5)·cellLat) with cellLon = (east − west) / cols, cellLat = (north − south) / rows; indices clamped to the grid. `origin` is the area's `position`. */
export function gridAt(g: RealGrid, eastM: number, northM: number, origin: { latitudeDeg: number; longitudeDeg: number }): number;
/** True when the map point lies inside the grid's box. */
export function inGrid(g: RealGrid, eastM: number, northM: number, origin: { latitudeDeg: number; longitudeDeg: number }): boolean;

export interface CoastIndex {
  /** True on land. Exact for the stored rings. */
  isLand(eastM: number, northM: number): boolean;
  /** The nearest coast edge within maxM: distance and the outward normal (land → water); null if none. */
  nearestCoast(eastM: number, northM: number, maxM: number): { distanceM: number; normalE: number; normalN: number } | null;
  /** The coast vertices within maxM (for the corner-in-hull contact test, M127). */
  verticesNear(eastM: number, northM: number, maxM: number): [number, number][];
}
/** Built once per RealAreaData and cached (WeakMap). */
export function coastIndex(real: RealAreaData): CoastIndex;

/** Depth at a map point in the real area (m, + water, − land height). */
export function realDepthAt(eastM: number, northM: number, areaData: AreaData): number;
```

**The coast index.** Buckets of `REAL.bucketM` over the rings' bounding box. Each edge is listed in every bucket its own bounding box overlaps. Each bucket's centre is classed land or water once, by a scanline per bucket row: for the row's centre line y, list the x of every edge crossing (an edge from A to B crosses when `(A.y > y) !== (B.y > y)`), sort them, and a centre is land when an odd number of crossings lie left of it. `isLand(p)`: the bucket's centre class, flipped once for each of the bucket's edges that crosses the segment from the bucket centre to p (proper segment intersection). Outside the buckets' box: water. `nearestCoast`: visit buckets in square rings around p's bucket, keep the nearest edge (point-to-segment distance), and stop when the next ring's nearest possible distance exceeds the best so far or `maxM`.

**Depth** (`realDepthAt`):

```
g    = gridAt(grid, e, n, areaData.position)                 // m of water, − on land
near = nearestCoast(e, n, REAL.shoreSearchM)
s    = near ? near.distanceM : Infinity
water:  depth = min(max(g, REAL.minDepthM), REAL.shoreSlope · s)
land:   depth = −min(max(−g, REAL.minLandM), REAL.landSlope · s)
rocks (M127): depth = min(depth, rockMound(…)) for each rock within REAL.rockRadiusM (section 8.3)
```

**`REAL`**: one exported constant in `src/model/realArea.ts` (rules of the model, not boat geometry; assumptions in BOAT_REFERENCE section 5). Each milestone adds its own keys; all are **tunable** except where marked.

| Key | Value | Added in | Meaning |
|---|---|---|---|
| `bucketM` | 100 | M125 | coast index bucket size (not tunable) |
| `shoreSearchM` | 700 | M125 | how far the depth looks for the coast |
| `minDepthM` | 4.0 | M125 | the least depth of water away from the shore |
| `shoreSlope` | 0.15 | M125 | metres of depth per metre from the coast |
| `minLandM` | 1.0 | M125 | the least height of land |
| `landSlope` | 0.3 | M125 | metres of height per metre from the coast |
| `rockShoreM` | 15 | M125 | bottom is rock this close to the coast |
| `horizonFromM`, `horizonToM`, `horizonStepM` | 400, 25,000, 100 | M126 | the horizon's samples |
| `eyeM` | 2.5 | M126 | the eye's height for the horizon |
| `refraction` | 0.87 | M126 | the curvature drop's factor (not tunable) |
| `earthRadiusM` | 6,371,008.8 | M126 | (not tunable) |
| `horizonRecomputeM` | 300 | M126 | the boat's move before the horizon is computed again |
| `rockRadiusM`, `rockTopM` | 6, 0.5 | M127 | a charted rock's mound |
| `edgeWarnM`, `edgeRearmM`, `edgeInsetM` | 500, 700, 0.5 | M129 | the edge of the map |

`shoreSearchM` 700 makes the shore cap (0.15 × 700 = 105 m) deeper than any water in the box (92 m), so the depth is continuous where the search ends. `minDepthM`: water the 115 m grid cannot see, such as the Trogir channel (the grid reads 1.6 m there), is at least 4 m deep: an **assumption**, deeper than the draft plus 1 m, so that the sounder does not show *shallow* in every narrow channel. A real shoal under 4 m that the grid shows is lifted to 4 m as well: the boat runs aground in the real area only near the shore (the shore slope) and on charted rocks.

### 4.2 The area in use, and switching

- `src/model/area.ts`: `AreaData` gets `real?: RealAreaData`; `marina`, `bay` and `horizonLand` become optional; `PlaceData` gets `kind: PlaceKind` (`'open' | 'marina' | 'bay'`; the Adriatic's file gets `kind` on each place, equal to its id). `export let area: AreaData` (the Adriatic unless `useArea` ran) and `export function useArea(data: AreaData): void`, as `boat.ts` does for the boat (read `area` at call time, never copy it). `isRealArea(a = area): boolean` is `a.real !== undefined`. `AREA_IDS = ['adriatic', 'trogir'] as const`. `AREAS` stays (Adriatic only: the real file is not imported statically).
- `src/app/areaStore.ts` (new, imports only `model/area`): `AREA_KEY = 'sail-learn.area'`; `chosenArea()`, `setChosenArea(id)`, `linkAreaId(search)` (the link's `ar` if it is an area id, else `'adriatic'`), `startAreaId(search)` (with a query: the link's area; without: the stored choice, else `'adriatic'`), as `boatStore.ts` does for the boat.
- `src/main.ts`: before importing the app, `const areaId = startAreaId(location.search)`; if it is `trogir`, `useArea((await import('../content/areas/trogir.json')).default as unknown as AreaData)`. A failed import shows the existing "could not load" text. Vite puts the file into its own chunk, loaded only in the real area.
- **URL key `ar`**: `trogir` or absent. Written first in the link (after `v=1`), only when the area is not `adriatic`. `startOnBoat` and every other reload keeps `ar`.
- **Places by area** (`src/model/places.ts`): `PlaceId` is `string`; `placeIds(a = area)` lists the area's place ids in file order; `isPlace(id, a = area)`; `placeKind(id, a = area): PlaceKind`; `defaultPlace(a = area)` is the first place (`open` in the Adriatic, `trogir` in the real area). `DEFAULT_HARBOUR.place` is read through `defaultPlace()`.
- **Tests of a place by name** (`place === 'open'`, `!== 'open'`, `=== 'bay'`, `=== 'marina'`, `PLACE_IDS`; about 70 lines in 21 files: `grep -rn "place === '\|place !== '\|PLACE_IDS\|'open'\|'marina'\|'bay'" src`). The rule: a test of how a place **behaves** (open water or not, has the marina's layout, has the bay's land) becomes a test of `placeKind(place)`; a test that means the Adriatic's own marina or bay (its geometry, its exercises) stays as it is, since its ids equal their kinds and the real area has no place with those ids. A list of all places becomes `placeIds()`. The second `PLACE_IDS` in `src/model/exercises.ts` (screen places for text marks) is a different thing and stays.
- **The link's place keys** (`placeParams` in `urlState.ts`): `pl` is written when the place is not `defaultPlace()`; `ba`, `pe`, `pn`, `ln` and the anchor's keys when `placeKind(place) !== 'open'` (as today for "not open water"); `ml` and `tr` only when `placeKind(place) === 'marina'`. Parsing: `pl` against `placeIds()`, unknown → `defaultPlace()`; a link with `ar=trogir` and no `pl` is read as `pl=trogir`. `POSITION_M` accepts five digits before the point (`/^-?\d{1,5}(\.\d)?$/`: the real area is 29 km wide). In the real area a `pe`/`pn` outside `sailBox` falls back to the place's start.
- **Place names**: `placeName(id)` reads `place.<areaId>.<id>` when that string exists, else `place.<id>` (the Adriatic's keys stay).

### 4.3 Order of work in the step

No new step phase. M127 adds the real coast's contact and grounding inside `harbourForces` (the existing external-force hook of `stepBoat`). M129 adds `keepOnMap` in the store's step reducer right after the boat's motion step and before the alerts are recorded.

### 4.4 Common mistakes

- Latitude grows north, but grid rows grow south: row index = `(north − lat) / cellLat − 0.5`.
- Elevation versus depth: EMODnet's value is negative under water; `depthDm` is its negative times 10.
- The ring's outward normal is `(ey, −ex)` for a counter-clockwise ring; `(−ey, ex)` points into the land.
- `area` is a live binding: a module that copies it into a constant at load time keeps the Adriatic in the real area.
- Bucket edges: an edge longer than a bucket (the data box's closing edges are kilometres long) is listed in every bucket it passes, not only at its ends. Those closing edges lie at least 1.6 km outside the sail box, so the boat never meets them.
- Base64 Int16 is little-endian; `new Int16Array(bytes.buffer)` is only right on a little-endian machine. Decode with a `DataView` and `getInt16(i * 2, true)`.
- The real area has no `marina`, `bay` or `horizonLand`: a reader that assumes them crashes there. Let `tsc` list them; each returns early (nothing drawn, no obstacles, no land) when the block is absent.
- The made-up area's behaviour must not change: run its groups.

### 4.5 Prototype values (2026-12-07; used for the bands)

Data box grid 384 × 211; 46 rings, 5,546 vertices at 5 m; ring areas include Čiovo 28.3 km² and Drvenik Veli 11.6 km²; land/sea agreement between the rings and the grid's sign 98.0 % of sampled cells. Depths by section 4.1's formula: Trogir start 4.6 m (198 m from the coast); the Split channel place 62.0 m; Saldun place 11.6 m (214 m from the coast); Nečujam place 8.1 m (104 m); the Trogir channel by ACI Marina Trogir (693, 0) 4.0 m (grid 1.6 m, 72 m from the coast, so `minDepthM`); (300, −45) 4.4 m in the middle of the channel; (19200, −5000) off Split 22.6 m, 3.4 km from the coast. Land: Marjan's top (13959, −534) 139 m by the grid (the real summit is 178 m: the 115 m grid smooths it). Horizon (section 7.3, samples from 400 m, with the far grid): from the Trogir start bearing 0° 7.5°, 300° 8.4°, 240° 0.0°, 180° 1.3°; from the channel place 0° 1.7°, 90° 0.0°; from (16000, −1800) 60° 4.3°. The mainland is 240 m north of the Trogir start. Sea marks within 1 km of (500, 0): 4 port, 3 starboard, 2 lights, 1 special. Coast JSON 94 KB; data grid base64 211 KB.

### 4.6 Sources

- OpenStreetMap coastline, `seamark:*` tagging (OpenSeaMap), ODbL 1.0: https://www.openstreetmap.org/copyright
- EMODnet Bathymetry DTM, CC BY 4.0: https://emodnet.ec.europa.eu/en/bathymetry
- IALA Maritime Buoyage System, region A (Europe): https://en.wikipedia.org/wiki/IALA_Maritime_Buoyage_System (M128's Learn texts; registry source key `wiki:iala`, added to `sourceKeys` in M128).
- Light characteristics: https://en.wikipedia.org/wiki/Light_characteristic (M128's `lightOn`; source key `wiki:light-characteristic`).

## 5. Milestones

| Milestone | What the owner sees | Depends on | Independent review | Issue |
|---|---|---|---|---|
| M125: Choose the area, real map | Settings → Area; the real area's map, mini-map, depth sounder, four places, credits | — | **required** (shared state, URL keys, places, a new data pipeline) | #324 |
| M126: Real land and sea bottom in 3D | The real shore, hills and bottom round the boat; the real horizon | M125 | not needed (3D and a pure tested helper) | #325 |
| M126b: Buildings, trees and stones on land | Houses with tile roofs, bigger flat-roofed buildings, woods, bushes and stones on the real shore, from the map | M126 | not needed (3D drawing and pure placement with unit tests; no state, URL or step change) | — |
| M127: Touching land and the bottom | Aground near the shore and on rocks, bumps on the coast, the anchor by real depth and bottom | M125 | **required** (contact and ground forces) | #326 |
| M128: Buoys, beacons and lights | Real sea marks on the water and the maps, lit at night, with Learn entries | M126 | **required** (teaches buoyage: wrong text teaches wrong sailing) | #327 |
| M129: Edge of the map, sign-off | A notice near the map's edge and a stop at it; the owner's check of the whole area | M127 | **required** (changes the step) | #328 |

**Browser checks.** One new live group, `m125`, for everything of the real area, registered in `scripts/shots.mjs` (import, `SCENES`, `liveGroups`); M126–M129 join it (`GROUP_ALIASES` in `scripts/ci-plan.mjs`: `m126`, `m127`, `m128`, `m129` → `m125`, each added by its milestone; M126b's title runs `m126`, which already points there). Each milestone refreshes the group's line in `.github/ci-times.json`. The group's time stays at most 120 s while it can; the first milestone whose measured time passes 120 s adds the group to `.github/ci-budget.json` with 150 s and the reason "five milestones of one area share one group". Unit tests carry the formulas; the browser checks only what needs a browser.

## 6. M125: Choose the area, real map

**Independent review: required** (shared state, the URL, places for every area and a new data pipeline).

PR title `M125: Choose the area, real map`; `Closes #324`. CI groups: all (it changes the URL state and the store).

### 6.1 Files

- New: `scripts/area/build.mjs`, `scripts/area/tiff.mjs`, `scripts/area/trogir.config.json`, `content/areas/trogir.json` (generated), `src/model/realArea.ts`, `src/app/areaStore.ts`, `tests/realArea.test.ts`, `tests/areaBuild.test.ts`, `scripts/shots-m125.mjs`.
- Changed: `package.json` (script `area:build`), `content/areas/adriatic.json` (`kind` on each place), `src/model/area.ts`, `src/model/places.ts`, `src/model/seabed.ts`, `src/model/harbour.ts`, `src/model/harbourForces.ts`, `src/main.ts`, `src/app/urlState.ts`, `src/app/store.ts`, `src/app/appMode.ts`, `src/ui/settingsMenu.ts`, `src/ui/placePanel.ts`, `src/ui/instrumentStrip.ts`, `src/ui/mapView.ts`, every file that tests a place by name (4.2) or that `tsc` names once `marina`, `bay` and `horizonLand` are optional, `content/lang/{en,de,no,ru}/ui.json`, `scripts/shots.mjs`, `.github/ci-times.json`. `content/` is already in `.prettierignore`.
- Docs: `docs/CODE_MAP.md` (rows for each new file; `area.ts`, `places.ts`, `seabed.ts`, `mapView.ts` rows updated; the `main.ts` line says it puts the area in place too), `docs/BOAT_REFERENCE.md` (section 5 rows of 6.8), `README.md` (one line under the licence: the real area's data licences, the `licence` text of 3.1).

### 6.2 Data

The script and file of section 3. Run it and commit the file. The PR's Tests section quotes the script's summary line.

### 6.3 Model

- `src/model/realArea.ts`: section 4.1 (all of it but the rock mounds, which come in M127), with the M125 keys of `REAL`.
- `src/model/seabed.ts`: `depthAt(e, n, areaData = area)` returns `realDepthAt(e, n, areaData)` when `areaData.real` is set; else today's code. `seabedAt` in the real area: `'rock'` on land or within `REAL.rockShoreM` of the coast (`nearestCoast(e, n, REAL.rockShoreM)`), else `'sand'` (M127 adds the rocks; the real area has no mud or weed). `landObstacles(areaData)` returns `[]` in the real area (contact comes in M127). `depthGradient` and `groundForces` work unchanged through `depthAt`.
- `src/model/places.ts`, `src/model/harbour.ts`: section 4.2. `placeStart(h, areaData)` reads the place `h.place` and dispatches on its kind: the Adriatic's `marina` keeps today's computed start; every other place (any kind, both areas) takes `eastM`, `northM`, `headingDeg` and `sea` from its data, with the start state of its kind (a `bay`-kind place: sails furled, engine running in neutral, as the Adriatic's bay). `solidAround` returns `{ marina: false, bay: false }` at once in the real area.
- `src/model/harbourForces.ts`: the bay fallback `inputs.place === 'bay'` becomes `placeKind(place) === 'bay' && !isRealArea(areaData)` (the bay's land and bottom model is the Adriatic's; the real area's comes in M127).
- `src/app/appMode.ts`: `modesForBoat` also leaves out `exercise` when `isRealArea()`. A link with an exercise in the real area falls back the same way as on a boat without exercises.

### 6.4 Store and URL

Section 4.2: `ar`, `pl` by area, the place kinds, the link's place keys. `goToPlace` takes any id of the area's places. An old link (no `ar`) opens the Adriatic exactly as before. `?ar=trogir` with no other key opens the real area at `trogir` with the start of a `bay`-kind place (sails furled, engine running in neutral, sheltered sea). `?ar=nowhere` opens the Adriatic. Tests in `tests/urlState.test.ts`: the round trip of `ar=trogir&pl=saldun`; `ar` absent writes no `ar`; `pl=open` in the real area falls back to `trogir`; `ar=trogir&pe=12000.5&pn=-8000` keeps the position; `ar=trogir&pe=40000&pn=0` starts at the place's start; `pl=channel` writes no `pe`/`pn` (an `open`-kind place); an Adriatic link with `pl=marina&ml=…&tr=…` round-trips unchanged.

### 6.5 UI

- **Settings → Area** (moved to the Location section after the phase, section 12) (`settingsMenu.ts`, new `buildAreaField`, directly above Boat, built like `buildBoatField`): a heading `Area`, a `select` (`data-testid="area-select"`, `aria-label` "Sailing area") with the two areas by name (`area.adriatic`, `area.trogir`) and, under it, a hint (`data-testid="area-hint"`) with the chosen area's description (`area.adriatic.desc`, `area.trogir.desc`). A change stores the choice (`setChosenArea`) and calls `startOnArea(id)`, built like `startOnBoat`: it reloads at `?v=1&ar=trogir` (no `ar` for the Adriatic) plus the boat and language keys, with Settings opened after the reload (`openAfterReload('settings')`).
- **The depth sounder** (`instrumentStrip.ts`) shows when `isRealArea() || placeKind(place) !== 'open'` (today only outside open water).
- **The Place section** (`placePanel.ts`) lists `placeIds()` with `placeName()`; the marina's layout and traffic rows show only for a `marina`-kind place.
- **Map and mini-map** (`mapView.ts`): in the real area `chartRegions()` returns `[real.sailBox]`; the depth cells come from `depthAt` as now. New `drawCoast(ctx, view, mini)`, drawn as the step `'coast'` right after `'seabed'`: every ring as a closed path, `COLOURS.coastLine` (new: `#5b5340`), 1 px (map) or 0.75 px (mini-map). `drawHarbour` and the bay's symbols draw nothing where `marina` or `bay` is absent. The practice buoys are absent (`marks.buoys` is empty).
- **About** (`settingsMenu.ts`, About): in the real area, after the maker note, a paragraph `data-testid="area-credits"`: `area.credits` with `{credits}` = the file's credits joined by "; ", then `area.notForNavigation`.

### 6.6 Strings (`content/lang/en/ui.json`; de, no, ru drafts)

| Key | English |
|---|---|
| `settings.area` | Area |
| `area.label` | Sailing area |
| `area.trogir` | Trogir and Split (real map) |
| `area.adriatic.desc` | Practice waters: a made-up marina and bay, used by every exercise. |
| `area.trogir.desc` | The real coast, depths, buoys and lights between Trogir, Split and the islands, from open map data. Sailing freely only, no exercises. |
| `area.credits` | Map data: {credits}. |
| `area.notForNavigation` | For training only, not for navigation: the depths and marks are approximate. |
| `place.trogir.trogir` | Trogir |
| `place.trogir.channel` | Split channel |
| `place.trogir.saldun` | Saldun bay (Čiovo) |
| `place.trogir.necujam` | Nečujam bay (Šolta) |

`area.adriatic` exists. `tests/languages.test.ts` checks `area.<id>` for each id of `AREAS`; it also checks `area.trogir` (add it to the test's list, since `AREAS` keeps the Adriatic only).

### 6.7 Tests (`tests/realArea.test.ts`, `tests/areaBuild.test.ts`, Vitest)

- `readTiffFloat32` on a hand-made 3 × 2 big-endian strip TIFF and a little-endian tiled one with a 2 × 2 tile that runs past the edge (built in the test): the six values in order.
- `closeRings` on a hand-made box 0–100 × 0–100 with one open chain entering at the south edge and leaving at the east edge: one ring holding the box's south-east corner, counter-clockwise. A second case whose chain leaves and re-enters at the same boundary point: no corner added. `simplifyRing` on a 1,000-vertex circle keeps a counter-clockwise ring within 5 m of the original.
- The committed file: every ring counter-clockwise; ring count 30–70; vertices 3,500–9,000; grid `cols × rows` equals the decoded length; `sailBox` inside the grid's box; every place in water (`isLand` false), at least 150 m from the coast and at least 3.4 m deep by `realDepthAt` (the draft 2.4 m + 1 m).
- `coastIndex.isLand` agrees with a brute-force ray cast over all rings at 2,000 random points of the sail box (seeded); `nearestCoast` agrees with a brute-force nearest edge within 0.01 m at 200 points.
- `realDepthAt`, bands from 4.5: Trogir start (0, 0) 3.4–7 m; channel place 50–75 m; Saldun place 8–15 m; Nečujam place 6–11 m; (693, 0) 4.0 m exactly (`minDepthM`); Marjan (13959, −534) between −180 and −100. Continuity: from (5008, −8985) walking north in 10 m steps until the first land point, no two consecutive water points differ by more than 2 m.
- `depthAt` in the Adriatic: today's worked values unchanged (the existing `tests/seabed.test.ts` passes untouched).
- Places: `placeIds()` in each area; `defaultPlace()`; `placeKind('saldun')` is `bay` in the real area; `isPlace('marina')` is false there.
- Speed: 20,000 `realDepthAt` calls over the sail box take under 1,000 ms in the test (a guard against a brute-force search). It was 400 ms until GitHub's shared machines took up to 463 ms for unchanged code and blocked the deploy of `/next/` and the v1.2.0 release; decided by the owner on 2026-12-08.

### 6.8 BOAT_REFERENCE section 5 rows

`Real area (M125)`: origin, sail box and sources (section 3), **from data**. `Real depth near the shore`: `minDepthM` 4 m, `shoreSlope` 0.15, `landSlope` 0.3, `minLandM` 1 m: **assumption** (the 115 m grid cannot see the shore; 4 m keeps narrow channels navigable for the Hanse 508). `Real seabed`: rock within 15 m of the coast, sand elsewhere: **assumption**.

### 6.9 Browser checks (`scripts/shots-m125.mjs`, new group `m125`)

- Scene `m125-map`: `?ar=trogir&cam=map&debug=1`: the map shows land and the coast line round the start (`__sailMap.drawOrder()` contains `'coast'`).
- Live (phone size, touch): open Settings, the area select shows *Adriatic (Split)* selected; choose *Trogir and Split (real map)*; after the reload the link has `ar=trogir`, the depth sounder cell shows a number between 3.4 and 7, and the Place section lists four places; tap *Split channel*: the sounder shows more than 50. Then choose the Adriatic again: no `ar` in the link.
- Live: `?ar=trogir`: the mode chip offers no Exercise; About shows `area-credits`.
- Expected group time: about 60 s.

### 6.10 Older checks and tests this milestone changes

`grep -rn "PLACE_IDS\|'open', 'marina', 'bay'\|place === '" tests scripts/shots-m*.mjs`: `tests/modes.test.ts:189` loops over `['open','marina','bay']` → `placeIds()`; `tests/exercises.test.ts:227` keeps its list (exercise links are Adriatic links). `tests/languages.test.ts` (6.6). Run locally: `SHOTS_ONLY=m125,m44,m40,m47,m58,general`. CI groups: all.

### 6.11 Done when / not in this milestone

Done when the real area can be chosen, linked and left; its map, mini-map, sounder, four places and credits work; the Adriatic is unchanged; `npm run check` passes. **Not in M125:** 3D land (M126), contact and grounding (M127: until then the boat sails through land without contact), sea marks (M128), the map's edge (M129).

### 6.12 Decided in the M125 PR (recommended; merging accepts it)

1. **Code that draws or makes solid the made-up marina, bay and horizon land** is kept out of the real area: `scene.ts` builds those objects but adds them neither to the scene nor to the picker there, and the map's `marinaScreen`, `bayPoints` and `chartRegions` return nothing without the blocks. Pure geometry that only acts in the Adriatic's marina or bay (berths, rings, buoys, exercises) reads `marinaOf(area)` / `bayOf(area)` in `src/model/area.ts`, which give the Adriatic's block when the area has none, instead of returning early in about 80 places.
2. **The Place section's status line** (one sentence about each made-up place) is hidden in the real area: its sentences name the practice buoys and the bay's rocks.
3. **An open-water place of the real area** (`channel`) puts the boat at its own position, also from a link; the link writes `pl=channel` but no `pe`/`pn` (6.4), so a link from there opens back at the place's start.
4. **Mooring lines in a link** are read only in the Adriatic's marina and bay; in a real-area place they are dropped (the real area has no rings or buoys for them).
5. **The sound's marina and bird levels** are read by the place's kind (`content/audio/sounds.json` keys `open`, `marina`, `bay`), so a real bay sounds like the made-up bay and the Split channel like open water.
6. **The `closeRings` test of 6.7** describes a chain "entering at the south edge and leaving at the east edge" that holds the south-east corner; with the land on the left (section 2) that chain holds the other three corners. The test checks both directions: a chain from the east edge to the south edge holds the south-east corner only, and the chain from south to east holds the other three.
7. **Overpass asks for a User-Agent** (it answers 429 without one): the script sends a generic one.
8. **`tests/seabed.test.ts`** reads the bay through `bayOf(area)`, because `bay` is optional now; its values are unchanged.

9. **The Nečujam place lies 104 m from the coast** (section 4.5), so 6.7's "at least 150 m from the coast" could not hold for it; the test asks for 100 m. The depth bands of 6.7 are unchanged.
10. **A third Overpass server.** The build script also tries `overpass-api.de` after the two mirrors of 3.1 (both mirrors were down for hours on 2026-12-07 and the main server cannot be reached from a cloud session); the committed file was built on the owner's PC in Docker with the same script.
11. **59 sea marks have a light, not the prototype's 53**: the six extra are all `Fl` and come from marks that carry at least one `seamark:light:*` tag, which table 3.4 turns into a light (a white `Fl` where colour and period are missing). M128 should check them against the map before it draws them.
12. **The check of 6.9 is a live check, not a scene**: the map's start view is 10 m wide, with no coast in it, so the check zooms out and reads `__sailMap.coastRings()` (the rings the last frame traced); the `coast` step appears in the draw order only in the real area. A second check shows the Adriatic's draw order has none.
13. **Exercise links in the real area** (`ex=`, `m=exercise`) open as plain links, and the welcome screen's "Watch the first exercise" is left out there.
14. **Group `m125` is recorded at 15 s** (measured locally; it was estimated at 60 s) and is in the H2 baseline of `tests/ciPlan.test.ts` like the groups of M119 and M121; the set now has 78 groups.


## 7. M126: Real land and sea bottom in 3D

**Independent review: not needed** (3D drawing and one pure helper with unit tests; no state, URL or step change).

PR title `M126: Real land and sea bottom in 3D`; `Closes #325`. CI groups: m44, m18 (the seabed and horizon renderers they draw).

### 7.1 Files

`src/model/realArea.ts` (`realHorizonProfile`, the M126 keys of `REAL`), `src/render3d/seabed.ts`, `src/render3d/horizonLand.ts`, `src/render3d/scene.ts`, `src/render3d/sceneConfig.ts`, `tests/realArea.test.ts`, the existing horizon-land tests (if a signature they call changes), `scripts/shots-m126.mjs`, `scripts/shots.mjs`, `scripts/ci-plan.mjs` (`m126: 'm125'`), `.github/ci-times.json`, `docs/CODE_MAP.md`, `docs/BOAT_REFERENCE.md` (the terrain and horizon keys, assumptions).

### 7.2 Terrain near the boat

- `SCENE.realTerrain = { sizeM: 2000, stepM: { high: 10, low: 20 }, recentreM: 250, highLandM: 60 }` in `sceneConfig.ts` (**tunable**).
- In the real area, `buildSeabed(areaData, detail, rect)` (new optional `rect` parameter; the Adriatic keeps `SCENE.bay.terrain`) builds the same land and bottom meshes over the square `sizeM` wide centred on the *terrain centre*: the boat's position rounded to a multiple of `recentreM` on each axis. Vertex heights and colours as today (`−depthAt`, `seabedAt`, high land above `SCENE.realTerrain.highLandM`). Grid: `sizeM / stepM + 1` vertices a side (201² = 40,401 at High, 101² = 10,201 at Low).
- The scene's `seabed.update(state)` (the `Seabed` interface grows `update` and `realTerrain()`): in the real area, when the boat is more than `recentreM` from the terrain centre (straight-line distance), it disposes the meshes and builds them again round the new centre, synchronously in that frame. The first build happens in the first `update`; a change of the detail setting rebuilds. The 1,000 m hide rule does not apply in the real area. The marina basin's flat plane is not built there (it reads `marina`, which is absent).
- Debug hook `__sailDebug.realTerrain(): { centreE: number; centreN: number; vertices: number } | null` (null in the Adriatic).

### 7.3 The real horizon

```ts
/** Elevation angle (deg ≥ 0) of the highest land on each bearing (i · stepDeg, i = 0 … 360/stepDeg − 1) seen from (e, n): samples from REAL.horizonFromM to REAL.horizonToM every REAL.horizonStepM; height −gridAt(…) from the data grid where inGrid, else the far grid (the raw grids, not realDepthAt); angle = atan2(h − drop − REAL.eyeM, d), drop = REAL.refraction · d² / (2 · REAL.earthRadiusM). Water (h ≤ 0) is skipped; a bearing with no land, or only land below the horizon, gives 0. stepDeg defaults to 1. */
export function realHorizonProfile(eastM: number, northM: number, areaData: AreaData, stepDeg?: number): number[];
```

- `horizonFromM` is 400 m, inside the terrain's reach: the profile is computed where the boat was up to 300 m ago, and the terrain always reaches at least 750 m from the boat, so no land falls between the two.
- `buildHorizonLand(areaData)` in the real area builds both layers as today; the near layer gets `visible = false` and a zero profile, the far layer the profile `realHorizonProfile(boat position)`. New `HorizonLand.setProfile(layer: 'near' | 'far', profile: number[])` replaces a layer's heights and rebuilds its geometry. `scene.ts` calls it for the far layer when the boat is more than `REAL.horizonRecomputeM` from where the profile was last computed. Colours, radius and fog as today.
- Tests: bands from 4.5 with the far grid in use: at (0, 0), bearing 0° in 6.0–9.0°, 300° in 7.0–10.0°, 180° under 2.5°; every value ≥ 0; 360 values for step 1; from (5008, −8985) bearing 0° in 1.0–2.5° and bearing 90° under 0.3° (open water down the channel); from (16000, −1800) bearing 60° in 3.0–5.5° (Mosor, whose top lies outside the data box: the far grid; prototype 4.3°).

### 7.4 Browser checks (join `m125`)

Scenes at phone and desktop size, at noon (`clk=202606011200`): `m126-trogir` (`?ar=trogir&clk=202606011200&cam=side-port`), `m126-channel` (`?ar=trogir&pl=channel&clk=202606011200&cam=side-port`). Live: `__sailDebug.realTerrain()` is not null, with `vertices` 40,401 (High) or 10,201 (with `detail=low`); `?ar=trogir&pe=400&pn=0` gives the centre (500, 0). Look at the PNGs: shore and hills round Trogir, the bottom visible through shallow water. Group time after M126: about 90 s.

### 7.5 Done when / not

Done when the real shore, hills, bottom and horizon show and follow the boat, and the Adriatic's land and horizon are unchanged. **Not:** buildings, trees, the town (land is coloured ground only); land in the water reflections.

### 7.6 Decided in the M126 PR (recommended; merging accepts it)

1. **The real area's far horizon layer is added to the scene** (the made-up one was kept out in M125); the near layer is built but hidden, with a zero profile.
2. **The terrain meshes are tappable** in the real area (`seabed.object` is in the picker): a tap names the shore or the bottom.
3. **Debug hook `realTerrain`** sits beside the other `__sailDebug` hooks and reads the seabed's own state; null until the first frame builds the terrain.
4. **The m126 scenes and live checks run inside group `m125`** (`liveM126Checks` is called from it).
5. **Low shore between 750 m and 840 m from the boat may pop into view**: the terrain reaches 750 m at worst and the horizon strip stands at 840 m. Accepted as the spec's numbers; high land is covered by the strip.
6. **The browser checks of the older renderers run in CI** through the PR's `CI groups: m44, m18` line; the m126 part joins group `m125` at 32 s.

## 7b. M126b: Buildings, trees and stones on land

**Independent review: not needed** (3D drawing, a data script and a pure placement helper with unit tests; no state, URL or step change).

PR title `M126b: Buildings, trees and stones on land`. Asked by the owner in chat after M126 (2026-12-07): "plan and implement basic objects on ground so it does not look that empty: stones, bushes, trees, small and big buildings based on map data". CI groups: m44 (the seabed renderer it reads).

### 7b.1 Files

- New: `scripts/area/land.mjs` (the land data step), `content/areas/trogir-land.json` (generated), `src/model/landObjects.ts`, `src/render3d/landObjects.ts`, `tests/landObjects.test.ts`, `scripts/shots-m126b.mjs`.
- Changed: `package.json` (script `area:land`), `scripts/area/trogir.config.json` (`land` block), `src/main.ts` (loads the land file beside the area file), `src/model/realArea.ts` (`RealAreaData.land?`), `src/render3d/seabed.ts` (`realGround()`), `src/render3d/scene.ts`, `src/render3d/sceneConfig.ts` (`SCENE.landObjects`), `content/registry/parts.json` and every `content/lang/<code>/glossary.json` (two ids), `scripts/shots.mjs`, `docs/CODE_MAP.md`, `docs/BOAT_REFERENCE.md` (one assumption row).

### 7b.2 Data: `npm run area:land -- trogir`

A separate step from `area:build`, so the coast, depths and marks that M125–M126 tested are not fetched again. It reads `scripts/area/trogir.config.json` (its `dataBox`, `origin` and the new `land` block) and the committed `content/areas/trogir.json` (its coast rings and `sailBox`), queries Overpass (same hosts and retries as `area:build`) and writes `content/areas/trogir-land.json`.

Config, verbatim: `"land": { "reachM": 1000, "minBuildingM2": 12, "maxBuildingM": 250, "simplifyM": 8, "minAreaM2": 400 }`.

- **Buildings**: `way["building"](<data box>);out tags geom;`. Skipped: `building=roof` and `ruins`, a negative `layer`, a footprint under `minBuildingM2`, a side over `maxBuildingM`, a centre not on land (inside a coast ring) or farther than `reachM` from the coast's vertices or the sail box. Each kept footprint becomes one **oriented box** (`orientedBox`): the minimum-area rectangle round the convex hull, its sides scaled by √(footprint area ÷ rectangle area) so an L-shaped house keeps its floor area; `angleDeg` is the long side's direction counter-clockwise from east, in [0, 180). **Height** (`buildingHeight`): the `height` tag, else `building:levels` × 3 + 1, else 6 m under 250 m² and 9 m above; clamped to [3, 60]. Stored as `[eastM, northM, lengthM, widthM, angleDeg, heightM]`, whole metres.
- **Land areas** (`landKindOf`): `natural=wood` or `landuse=forest` → `wood`; `natural=scrub` or `heath` → `scrub`; `landuse=orchard` or `vineyard` → `orchard`; `natural=bare_rock` or `scree` → `rock`. Ways and multipolygon relations (outer ways joined by their end points, `joinOuterWays`; inner rings ignored). Rings simplified at `simplifyM`, dropped under `minAreaM2` or wholly outside the sail box widened by `reachM`, turned counter-clockwise, whole metres.
- **Single trees**: `node["natural"="tree"]`, kept by the buildings' rule.
- The file: `id`, `credits` (`"© OpenStreetMap contributors (ODbL 1.0)"`), `fetched`, `buildingsFields`, `buildings`, `areas` (`wood`, `scrub`, `orchard`, `rock`: lists of flat rings), `trees` (flat `[e0, n0, …]`). One summary line is printed.

**Offline** (decided in the M126b PR: the Overpass servers were down or full for hours on 2026-12-07): `npm run area:land -- trogir --geojson <file>` reads the same features from an `osmium export` of a Geofabrik extract (`fromGeojson`; commands in the script's header), with the same rules; run in Docker on the owner's PC.

`main.ts` loads it beside `trogir.json` (both are chunks of their own, loaded only in the real area) and sets `real.land`. The Adriatic loads neither.

### 7b.3 Model (`src/model/landObjects.ts`, pure)

`RealLandData` (the file), `LAND` (the rules, all **tunable**), `gridGround`, `landObjectsNear`, `inFlatRing`, `cellSeed`.

- `gridGround(rect, stepM, columns, heights)` gives the height of the terrain **as drawn** (the M126 mesh's own vertices and triangles), so nothing floats or sinks between vertices.
- `landObjectsNear(land, centre, cellM, ground)`: everything within `LAND.reachM` (950 m) of the terrain's centre.
  - **Buildings**: walls from the lowest corner's ground minus `sinkM` (0.5 m) to the centre's ground plus the height; **big** (flat roof) from `bigAreaM2` (300 m²) or `bigHeightM` (10 m), else small (a hipped tile roof). A building whose centre's ground is under `minGroundM` (0.6 m) is not drawn.
  - **Scatter**: the map is cut into square cells of `cellM` (14 m at High, 22 m at Low) aligned to the map's origin. Each cell is seeded by its indices (`cellSeed`), so a place shows the same objects every time and after the terrain moves. A cell gets at most one object at a random point inside it, by its land kind's odds (`LAND.odds`: wood mostly trees, scrub mostly bushes, orchard small trees, rock mostly stones, the rest of the land a sparse mix); `cypressShare` (15 %) of the scattered trees are cypresses and `pineShare` (35 %) umbrella pines. Nothing on ground under `minGroundM` (the water and the beach) or within `buildingClearM` (1.5 m) of a building.
  - The map's single trees are always placed (same rules).
  - **Stones along the coast** (owner, during the build: "some random stones at a shore"): along each coast edge near the centre, one chance every `shore.everyM` (4 m) with `shore.odds` (60 %), at a random point from 1.5 m out in the water to 5 m onto the land (`shore.acrossM`), wherever the drawn ground is above `shore.lowM` (−1.2 m, so some stand in the shallows); 0.4–1.8 m. Seeded by the ring and the edge, so they never move.

### 7b.4 3D (`src/render3d/landObjects.ts`)

`buildLandObjects(areaData)` → `{ object, update(state, ground), counts() }`, added to the world group in the real area only, and to the picker. `seabed.realGround()` gives the terrain's heights, centre, detail and a build counter; the land objects are rebuilt (synchronously) when that counter changes, i.e. whenever the terrain is. Low-poly instanced meshes with flat shading and per-instance shade (`SCENE.landObjects`): walls (white stone; big buildings grey), hipped terracotta roofs, flat grey roofs. Plants and stones are each one merged shape with vertex colours, darker at the foot and lighter at the top (`shadeBottom`, `shadeTop`), slightly lumpy: broad trees (a trunk and a crown of five lumps), umbrella pines (a tall trunk under a wide, flat crown), cypresses (a narrow flame), bushes (four lumps), stones; each instance is turned, stretched and shaded a little by its variant. No shadows. Taps: buildings `env_land_building`, trees and bushes `env_land_plants` (new ids, `status: "draft"`, group `sea`, no Show me), stones `env_shore`.

Debug hook `__sailDebug.landObjects(): { buildings, trees, bushes, stones } | null` (null in the Adriatic and before the first build).

### 7b.5 Browser checks (`scripts/shots-m126b.mjs`, joins `m125`)

Scenes at noon: `m126b-trogir-town` (`?ar=trogir&clk=202606011200&pe=600&pn=-60&hdg=90&cam=side-port`, the old town and Čiovo's houses), `m126b-saldun` (`?ar=trogir&pe=605&pn=-2193&hdg=77&clk=202606011200&cam=side-port`, woods, scrub and shore stones on Čiovo by Saldun bay). Live: in the real area `landObjects()` counts buildings, trees, bushes and stones, all above zero, and fewer at `detail=low` than at High; the Adriatic gives null.

### 7b.6 Tests (`tests/landObjects.test.ts`)

`gridGround` at vertices and inside triangles; nothing on water; open land's density within 15 % of its odds; the same objects at a point whatever the centre; woods are mostly trees and bare rock mostly stones; stones along a coast ring at the expected rate, within 1.5 m of water to 5 m of land; a building stands on its lowest corner and clears plants round it; the map's single trees kept, a building in the water dropped; the build script's `orientedBox`, `buildingHeight`, `landKindOf`, `joinOuterWays`; the committed file's buildings all on land and within reach.

### 7b.7 Done when / not

Done when the real shore shows houses, bigger buildings, trees, bushes and stones where the map has them, following the boat, and the Adriatic is unchanged. **Not:** each real tree (most woods have none mapped), building shapes other than boxes, windows, towers, roads, walls, lights at night, land objects in the far horizon layer, or contact with them (the boat meets the coast first).

### 7b.8 Decided in the M126b PR (recommended; merging accepts it)

1. **The land objects come from a separate file and step** (`area:land`), so the area file the earlier milestones tested stays byte for byte the same.
2. **Buildings are boxes of the right size and turn** with a tile roof (small) or a flat roof (big); the height comes from the map where it has one.
3. **Trees, bushes and stones are scattered by the kind of land the map shows**, with a sparse mix on the rest of the land, seeded by place so they never jump.
4. **Two new Learn entries** (buildings; trees and bushes), drafts; stones name the shore.
5. **Three kinds of tree** (broad trees, umbrella pines, cypresses) and **stones along the waterline**, asked by the owner while the map data was downloading.
6. **An offline way for the land data** (7b.2), because Overpass could not answer the buildings query.
7. **The land file is kept whole** (1.2 MB, about 450 KB compressed, loaded only in the real area): buildings up to 1 km from the coast stay, so the hills behind the shore are not bare.
8. **The two Learn entries stay drafts** until a sailor checks them.

## 8. M127: Touching land and the bottom

**Independent review: required** (contact and ground forces).

PR title `M127: Touching land and the bottom`; `Closes #326`. CI groups: m44, m40.

### 8.1 Files

`src/model/contact.ts`, `src/model/realCoast.ts` (new), `src/model/realArea.ts`, `src/model/seabed.ts`, `src/model/harbourForces.ts`, `src/app/store.ts`, `src/ui/mapView.ts`, `tests/realCoast.test.ts` (new), `tests/seabed.test.ts` (the extracted mound), `scripts/shots-m127.mjs`, `scripts/shots.mjs`, `scripts/ci-plan.mjs` (`m127: 'm125'`), `.github/ci-times.json`, `docs/CODE_MAP.md`, `docs/BOAT_REFERENCE.md` (the rock rows), `docs/WORKFLOW.md` (only if a check's wording changes).

### 8.2 Contact with the coast

- **Refactor of `contact.ts`** (no change of results): export `hullOf` (its `points`, `polygon`, `ccw`, `reachM`, `box`), `partOf`, `nearestEdge`'s result type `{ d: number; nx: number; ny: number }` as `EdgeHit`, and `MAX_DEPTH_M`. Move the force of one hull point (the body of `contactForces`'s first loop, from `pointVelocity` to `contacts.push`) into an exported `pushOut(boat, point, east, north, edge: EdgeHit, fendered, obstacleId, partId, acc, data)`, where `edge.d` is already capped at `MAX_DEPTH_M` by the caller as today, and the corner test's force into `pushIn(boat, xv, zv, edge: EdgeHit, obstacleId, partId, acc, data)` (`xv`, `zv` the obstacle vertex in the boat's frame; `edge` the hull edge it is nearest to). `acc = { surgeN, sideN, momentNm, contacts }` is mutated. `contactForces` keeps its loops and their order and calls the helpers; its results and `contacts` order do not change (its tests pass untouched).
- **`src/model/realCoast.ts`**: `coastContactForces(boat: BoatState, fenders: FenderSet, areaData: AreaData, data: BoatData): ExternalForces`. If `nearestCoast(boat, hull.reachM)` is null: `NO_FORCES`. Else for each hull point (fender offset as in `contactForces`), in map coordinates: if `isLand(point)`, `near = nearestCoast(point, 50)` (null: skip the point; a hull point 50 m inside land cannot happen at the boat's speeds) and `pushOut` with `edge = { d: min(near.distanceM, MAX_DEPTH_M), nx: near.normalE, ny: near.normalN }`, `obstacleId 'land'`, `partId 'env_shore'`. Then each coast vertex from `verticesNear(boat, hull.reachM)` that lies inside the hull polygon: `pushIn` as the corner test does. Same constants as today (`physics.contact`). The capped depth also bounds the force where the nearest edge is not the one the point crossed (a thin spit).
- **`harbourForces`**: `HarbourInputs` gets `real?: boolean` (the store passes `isRealArea()`). When set, the returned function adds `coastContactForces` and `groundForces` in each substep only while the boat is **near the shore**: `nearestCoast(boat, hull.reachM + (data.dimensions.draft + 1) / REAL.shoreSlope) !== null` (the shore cap is shallower than draft + 1 m only within that distance; ≈ 31 m for the Hanse 508), or a rock lies within `hull.reachM + REAL.rockRadiusM`, or `data.dimensions.draft + 1 > REAL.minDepthM` (a boat that could ground anywhere). The anchor's chain forces work as today. One `nearestCoast` call per substep in open water costs little (the search stops at the first empty ring of buckets).
- **`store.ts`**: the condition that builds `harbourForces` (`solid.marina || solid.bay || thrusters || anchor …`) also holds when `isRealArea()`; `bay` stays false there.

### 8.3 Rocks and bottom

- Extract today's mound from the bay's `depthAt` into `rockMound(natural: number, eastM: number, northM: number, rock: { eastM: number; northM: number; radiusM: number; topDepthM: number }): number` in `seabed.ts` (the mound's depth at the point, `natural` beyond the radius); the bay keeps `depth = min(depth, rockMound(natural, …))`. `realDepthAt` applies it after the shore rule for each rock within `REAL.rockRadiusM`, with `natural` = the depth before the rocks and every rock `{ radiusM: REAL.rockRadiusM, topDepthM: REAL.rockTopM }` (**assumption**: OSM gives no depth; a charted rock is treated as hidden just below the surface).
- Rocks are found through `rocksNear(real, e, n, maxM)` in `realArea.ts`: a 100 m bucket list built once per `RealAreaData` (WeakMap), searching the point's bucket and its 8 neighbours.
- `seabedAt` in the real area, in this order: `'rock'` within a rock's radius, `'rock'` on land or within `REAL.rockShoreM` of the coast, else `'sand'`. As in the bay, the anchor does not hold on rock.
- Map: `drawRocks(ctx, view, mini)`, the step `'rocks'` after `'coast'`, draws each rock inside the view with the bay's rock symbol (extract the cross with four dots from `drawBaySymbols` into `drawRockSymbol(ctx, x, y)`, used by both); not on the mini-map.

### 8.4 Tests (`tests/realCoast.test.ts`)

- Refactor: the existing contact tests pass untouched.
- A hand-made area: an `AreaData` with any `position`, `openDepthM` 100, no `bay`, and a `real` block with one square island ring, 200 m a side, its south edge along north = 0, and a flat grid 20 m deep (`depthDm` 200 in every cell, written as little-endian Int16 base64 by a `DataView` helper in the test); it is passed as the `areaData` argument everywhere (`coastContactForces`, `harbourForces(inputs, data, areaData)`), never through the live `area`: a boat heading 0° with its bow 1 m inside the island: `coastContactForces` gives surge < 0 and at least one contact with `obstacleId 'land'`; the same boat 2 m outside gives `NO_FORCES`'s values.
- The same area, grounding: the boat placed heading 90° (parallel to the coast) at north = −13.3 (shore depth 0.15 × 13.3 = 2.0 m, under the 2.4 m keel) and stepped with `stepBoat` and `harbourForces({ …, real: true })` for 5 s as the bay's grounding tests in `tests/seabed.test.ts` do: a `'bottom'` contact is reported.
- The committed area: from the Trogir start heading 0° (north, at the mainland about 240 m away) under engine at full ahead, a 120 s run of `stepBoat` with `harbourForces` at the store's substep: the boat stops (speed under 0.2 m/s for the last 10 s) with a `'bottom'` contact (the shore slope grounds the keel about 16 m from the coast, before the bow reaches land), and no hull point is ever more than 1.5 m inside land (checked every second).
- The first rock in the file: `depthAt` at its centre ≤ 0.5 m; `seabedAt` is `'rock'`.
- The anchor at the Saldun place: `seabedAt` is `'sand'` and the depth 8–15 m (the anchor's model reads both through `depthAt` and `seabedAt`).
- Speed: 10 s of model time with the boat 20 m from the coast (inside the near-shore gate) runs under 300 ms.

### 8.5 Browser checks (join `m125`)

Live, test clock, phone size: `?ar=trogir&hdg=0&eng=1&lv=100&ws=0` (engine at full ahead, no wind; the autopilot holds 0°); step the test clock in 10 s steps up to 120 s of app time, until an alert of kind `contact` is listed; read the alerts as the anchor-alarm checks do (`scripts/shots-m36.mjs`, `scripts/shots-m38.mjs`). Group time after M127: about 110 s.

### 8.6 Done when / not

Done when the boat runs aground near the real shore and on rocks and bumps the coast with today's reports, the anchor uses the real depth and bottom, and the Adriatic's contacts are unchanged. **Not:** damage to the hull beyond today's reports; tides (the Adriatic's are under 0.5 m); shoals the depth grid shows under 4 m (section 4.1).

### 8.7 Decided in the M127 PR (recommended; merging accepts it)

1. **A hull point on land finds its way out within 50 m** of the coast (`LAND_SEARCH_M`); a point deeper than that is skipped, as the spec says it cannot happen at the boat's speeds.
2. **No new browser check.** The browser-check set already fills its 14 parts (`tests/ciPlan.test.ts`: another 25 s in group `m125` fails it), and the store's wiring is a store rule, so it is a unit test (`tests/realCoast.test.ts`, "in the store": from 100 m north of the Trogir start at full ahead, the store reports the bottom within 60 s). Section 8.5's live check is not built; `m127` still runs group `m125` from a PR title.
3. **The "Rocks" phone check opens the map at the south-east shore of Čiovo** (`pe=12500&pn=-900`), because all 47 charted rocks lie between 12 km and 15 km east of the start.

## 9. M128: Buoys, beacons and lights

**Independent review: required** (the Learn texts teach buoyage; a wrong text teaches wrong sailing).

PR title `M128: Buoys, beacons and lights`; `Closes #327`.

### 9.1 Files

`src/model/seamarks.ts` (new, pure), `src/render3d/seamarks.ts` (new), `src/render3d/scene.ts` (build, update, the picker's `extraRoots`, the test hook), `src/render3d/sceneConfig.ts`, `src/ui/mapView.ts`, `content/registry/parts.json` (ids and the source keys `wiki:iala`, `wiki:light-characteristic`), `content/lang/{en,de,no,ru}/glossary.json`, `tests/seamarks.test.ts`, `tests/glossary.test.ts` (its list of ids), `scripts/shots-m128.mjs`, `scripts/shots.mjs`, `scripts/ci-plan.mjs` (`m128: 'm125'`), `.github/ci-times.json`, `docs/CODE_MAP.md`.

### 9.2 Model (`src/model/seamarks.ts`)

- `lightOn(light: RealLight, timeS: number): boolean`, with `t = timeS mod P`. `g` = `group`. `P` = `periodS`, raised to the minimum in the table when it is shorter (a group must fit its period):

  | Character | On | Minimum `P` |
  |---|---|---|
  | `F` | always | — |
  | `Fl` | 0.5 s flashes starting at `k · 1.5` s, k = 0 … g − 1 | 1 for g = 1, else `1.5 g + 1.5` |
  | `LFl` | 2.0 s flashes starting at `k · 3` s | 3 for g = 1, else `3 g + 2` |
  | `Q` | g = 1: on while `timeS mod 1 < 0.3` (continuous, `P` unused); g > 1: 0.3 s flashes at `k · 1` s | `g + 1` |
  | `VQ` | as `Q` with 0.5 s for 1 s and 0.15 s for 0.3 s | `0.5 g + 0.5` |
  | `Iso` | while `t < P / 2` | 2 |
  | `Oc` | off for 1 s starting at `k · 2` s, on the rest | 2 for g = 1, else `2 g + 1` |

- `lightsLit(sunElevationDeg: number): boolean` is `sunElevationDeg < 0`. The scene passes the sun elevation it already computes for the sky (`sunPosition(state.clock.utcMs, area.position…)`, `scene.ts`); `timeS` is `state.rig.timeS` (the app's time: it stops when paused and follows the test clock; at the clock's fast speeds the flashes follow it and may look irregular, which is accepted).
- `markLightColour(mark)`: the light's colour (3.4 already corrected the lateral marks').
- `marksNear(areaData, e, n, maxM)`: the sea marks within `maxM`, through a 250 m bucket list built once per `RealAreaData` (WeakMap). The 3D layer calls it; the maps loop over all marks (62).
- `markPartId(kind)`: `port` → `env_mark_port`, `starboard` → `env_mark_starboard`, the four cardinals → `env_mark_cardinal`, `danger` → `env_mark_danger`, `special` → `env_mark_special`, `safe` → `env_mark_safe`, `light` → `env_light`. A buoy or beacon that carries a light is tapped as its mark (its entry's `related` lists `env_light`).

### 9.3 3D (`src/render3d/seamarks.ts`)

- **Which marks.** `createSeamarks(scene)` with `update(state)`: every time the boat has moved more than 100 m since the last check (and at the first update), marks within 1,000 m of the boat (`marksNear`) are built and marks farther than 1,200 m are removed. Geometries and materials are shared per shape and colour, made once and disposed only with the scene.
- **Shapes** (IALA region A; sizes in `SCENE.seamarks`, **tunable**; band heights equal):

  | Mark | `shape: buoy` | `shape: beacon` |
  |---|---|---|
  | port | red can: cylinder 1.2 m high, 0.8 m across; red can topmark 0.3 × 0.3 m | red pole 4 m above the water, 0.25 m across, with the can topmark |
  | starboard | green cone 1.2 m high, 0.8 m base; green cone topmark 0.35 m | green pole with the cone topmark |
  | cardinal | pillar 2.0 m high, 0.6 m across, on a float 1.0 m across, 0.5 m high; two black cones (0.35 m base, 0.3 m high, 0.1 m apart; north both up, south both down, east base to base, west point to point); bands: north black over yellow, south yellow over black, east black-yellow-black, west yellow-black-yellow | pole 4 m with the same bands and cones |
  | danger | pillar as the cardinal's, black-red-black, two black balls 0.3 m across | pole 4 m, black-red-black, two balls |
  | special | yellow can as the port's, yellow X topmark (two bars 0.5 × 0.08 × 0.08 m) | yellow pole 4 m with the X |
  | safe | pillar as the cardinal's, red and white vertical stripes (four), red ball | — |
  | light | — | white tower 5 m high, 1.2 m across, with a lantern (cylinder 0.6 m) on top |

- **Height.** Buoys float on the drawn water (`heightAt`). A beacon's or tower's foot is at `y = min(0, −depthAt(e, n))` when the point is water and at the land's height `−depthAt(e, n)` on land, as the M126 terrain is drawn from the same `depthAt`; its height is measured from there.
- **Light.** A mark with a light carries a sphere 0.4 m across at its top (above the topmark; the tower's lantern), unlit material in `markLightColour(mark)`, shown while `lightsLit(…)` and `lightOn(light, state.rig.timeS)`; with it a glow sprite: a radial-gradient canvas texture (64 px, made once), `SCENE.seamarks.glowM` = 3 m wide, additive blending, depth test on, depth write off.
- **Taps.** Each mark's root gets `userData = { partId: markPartId(kind), hitPoints: [[0, top, 0]] }` (top = the light's or topmark's height) and the marks' group joins the picker's `extraRoots`, as the practice buoys do (`marks.ts`): a tap within the picker's fingertip radius of a mark selects its entry, which opens Learn. Test hook: `__sailWater.seamarkScreen(kind: SeamarkKind)`: the screen position of the built mark of that kind nearest the boat that is in front of the camera, or null (built like `buoyScreen`).

### 9.4 Map and mini-map

`drawSeamarks(ctx, view, mini)`, the step `'seamarks'` after `'rocks'` and before `'boat'`, at every zoom, for every mark inside the view. Symbols (map size; halved on the mini-map), each with a 1 px dark outline: port a red square 6 px; starboard a green triangle 7 px pointing up; cardinal a yellow diamond 8 px whose half on the mark's side is black (north: the upper half; south: the lower; east: the right; west: the left); danger a black circle 6 px with a red ring; special a yellow X 7 px; safe a circle 6 px, left half red and right half white; light a magenta star 8 px (the chart colour for lights). A buoy or beacon with a light also gets a magenta dot 2 px on its upper right. A map tap within the existing fingertip distance of a mark (`pickMap`, as the practice buoys, M16) selects its `markPartId`, which opens its Learn entry as a buoy tap does.

### 9.5 Learn entries

Registry (`parts.json`): each id `{ "kind": "environment", "phase": 128, "group": "sea", "status": "draft", "sources": ["wiki:iala"], "related": […], "showMe": "?ar=trogir&pe=300&pn=-45&hdg=90" }`; `env_light`'s sources add `wiki:light-characteristic`. `related`: the lateral pair list each other and `env_light`; the others list `env_mark_port`, `env_mark_starboard` and `env_light`; `env_light` lists the lateral pair. Glossary (each language): `name`, `short` (the text's first sentence), `what` (the whole text), `alternatives` (below), `showMe` "In the Trogir channel the red and green marks line both sides; tap one to see it.", `textStatus: "draft"`. Add the seven ids to `tests/glossary.test.ts`'s list.

| Id | English name | Alternatives | English text |
|---|---|---|---|
| `env_mark_port` | Port-hand mark | Red buoy, Red beacon | A red can-shaped buoy or a red pole (beacon) at the side of a channel. In Europe (IALA region A), going in the direction of buoyage you keep it on your left (port side); going the other way, on your right. The direction of buoyage is the way in from the open sea towards a harbour or up a river; along a coast the chart shows it with an arrow. At night its light, if it has one, is red. |
| `env_mark_starboard` | Starboard-hand mark | Green buoy, Green beacon | A green cone-shaped buoy or a green pole (beacon) at the side of a channel. Going in the direction of buoyage you keep it on your right (starboard side); going the other way, on your left. At night its light, if it has one, is green. |
| `env_mark_cardinal` | Cardinal mark | North mark, South mark, East mark, West mark | A yellow and black mark that says on which side of a danger the safe water is: pass north of a north mark, east of an east mark, south of a south mark, west of a west mark. Its two black cones show which: both up is north, both down is south, bases together is east, points together is west. The black bands are where the cones point: at the top for north, at the bottom for south, top and bottom for east, in the middle for west. |
| `env_mark_danger` | Isolated danger mark | Danger mark | Black with a red band and two black balls on top: it stands on a small danger, such as a rock, with safe water all round. Keep well clear of it. |
| `env_mark_special` | Special mark | Yellow buoy | Yellow, often with a yellow X on top: it marks something special, such as a swimming area, a pipe or a cable, not a channel or a danger to steer by. The chart says what it means. |
| `env_mark_safe` | Safe water mark | Fairway buoy | Red and white stripes with a red ball on top: safe water all round, often at the start of a channel. |
| `env_light` | Light | Lighthouse, Navigation light | A light on a tower, beacon or buoy that helps find the way at night. Each light has its own colour and rhythm, written on the chart: "Fl.R.2s" flashes red every 2 seconds, "Fl(3)G.10s" flashes green three times every 10 seconds, "F" stays on. A sailor knows which light it is by counting its flashes. |

### 9.6 Tests and checks

`tests/seamarks.test.ts`:
- `lightOn`: `Fl` g 1, P 2 (on at 0.2, off at 0.6 and 1.9); `Fl` g 3, P 10 (on at 0.1, 1.6, 3.1; off at 0.7, 4.5); `Fl` g 3, P 2 (raised to 6: on at 3.1, off at 4.0 and 5.9); `LFl` g 1, P 10 (on at 1.9, off at 2.1); `Q` g 1 (on at 0.1 and 5.2, off at 0.5); `Iso` P 4 (on at 1.9, off at 2.1); `Oc` g 1, P 4 (off at 0.5, on at 1.5); `F` always.
- `lightsLit(−1)` true, `lightsLit(1)` false; `markPartId` for every kind.
- The build script's `seamarkOf`: a starboard buoy tagged with a red light gets `green`; `Q(6)+LFl` gives `Q`; group `2+1` gives 3; `Mo(U)` gives `Fl`.
- The committed file: at least 5 port and 5 starboard marks, and at least 40 marks with a `light` key, of any kind (2026-12-07: 6, 6 and 53); every lateral mark's light in its own colour.

Browser (join `m125`): scene `m128-night`, `?ar=trogir&pe=300&pn=-45&hdg=90&clk=202606012200&cam=bow` (phone and desktop; `clk` is local time: 22:00 on 1 June, after sunset; the boat in the middle of the Trogir channel with four port and three starboard marks within 1 km). Look: red and green lights visible. Live, phone size, touch: `?ar=trogir&pe=300&pn=-45&hdg=90&clk=202606011200&cam=bow&debug=1`: `seamarkScreen('port')` is not null; tap there: the Learn entry `env_mark_port` opens. Group time after M128: about 130 s.

### 9.7 Done when / not

Done when the real marks stand on the water and on the maps, light up at night in their pattern and open their Learn entries. **Not:** light sectors and ranges, fog signals, lights over 1 km away (the marks are built within 1 km), moorings and anchorage areas (79 mooring and 6 anchorage features stay unused).

### 9.8 Decided in the M128 PR (recommended; merging accepts it)

1. **A beacon or tower in water stands 4 m (5 m) above the water**, its pole reaching down to the bottom, not 4 m above the bottom: 10 of the 12 beacons lie in water deeper than 4 m, so the spec's "foot at the bottom" would sink them.
2. **The phone check and the checklist links look ahead (`cam=bow`)**: the marks lie east of the start and the side camera looks north, so no mark showed.
3. **A light's glow is at least 3 % of its distance wide** (3 m at most distances up to 100 m), so a light 120 m away still shows as more than a dot.
4. **A scene in another area reloads the app** (`openScene`, Back), in both directions: the sea marks' "Show me" opens the real area, and another entry's "Show me" (no `ar`) from the real area opens the Adriatic, since those links name Adriatic positions. The reload adds its own history step.
5. **Light characters (`Fl`, `F`, `R`, `G`, `s`) are allowed in the Russian text** (`content/lang/latin-words.json`): the chart's own notation.
6. **A tower's light sphere sits on top of its lantern**, not inside it (an opaque lantern would hide it). The night scene's picture may catch the flashing lights off; the live check counts the lights showing.
7. **Test hooks**: `__sailDebug.seamarkCount()` and `seamarkLights()` (marks built, lights showing); the group's recorded time goes from 32 s to 34 s (an estimate: the part packing is full, 36 s would need a 15th part; the first CI run shows the real time).

## 10. M129: Edge of the map, sign-off

**Independent review: required** (adds a step to the store's step and two alert kinds).

PR title `M129: Edge of the map, sign-off`; `Closes #328`. CI groups: all (the step reducer).

### 10.1 Files

`src/model/mapEdge.ts` (new), `src/model/realArea.ts` (the M129 keys of `REAL`), `src/model/alerts.ts`, `src/app/store.ts`, `src/ui/alertCentre.ts` (if it lists the kinds), `src/ui/mapView.ts`, `content/registry/parts.json`, `content/lang/{en,de,no,ru}/ui.json` and `glossary.json`, `tests/mapEdge.test.ts`, the tests that count or list alert kinds (`grep -rn "ALERT_KINDS" tests`), `scripts/shots-m129.mjs`, `scripts/shots.mjs`, `scripts/ci-plan.mjs` (`m129: 'm125'`), `.github/ci-times.json`, `docs/CODE_MAP.md`, `docs/WORKFLOW.md` (move M125–M128's checklists to `docs/archive/CHECKLISTS.md`), `docs/ROADMAP.md` (the phases table's "Real area" row: status Done).

### 10.2 Model (`src/model/mapEdge.ts`)

- `distanceInside(box: RealAreaData['sailBox'], e: number, n: number): number`: metres from the point to the nearest box edge (negative outside).
- `keepOnMap(boat: BoatState, box: RealAreaData['sailBox']): { boat: BoatState; clamped: boolean }`: unchanged (`clamped` false) when the boat is at least `REAL.edgeInsetM` inside. Else the position clamped to `REAL.edgeInsetM` inside the box. The ground velocity is `speedMps · (sin h, cos h) + swayMps · (cos h, −sin h)` (east, north; h the heading); for each box edge the boat was clamped at, when the velocity's dot product with that edge's outward normal is > 0, `speedMps` and `swayMps` are set to 0. The heading and turn rate are unchanged; `clamped` true.
- **The step.** In the store's step reducer, in the real area and the sailing mode only, `keepOnMap` is applied to `moving.boat` right after the motion step (section 4.3).
- **State.** `AppState.mapEdge: { clamped: boolean; nearArmed: boolean }`, not in the link; `initialState` gives `{ clamped: false, nearArmed: true }` (and so does a reload or a place change). Each step: `clamped` from `keepOnMap`; `nearArmed` becomes false when `distanceInside < REAL.edgeWarnM` and true again when it is above `REAL.edgeRearmM`, else stays.
- **Alerts** (`alerts.ts`, two new `ALERT_KINDS` with `ALERT_INFO`, learn id `env_map_edge`; `alertTag` returns `'steering'` for both): `AlertSource` gets `mapEdge?: { clamped: boolean; nearArmed: boolean }` (the store passes it); `recordAlerts` adds `mapEdgeNear` (severity `info`) when `nearArmed` goes from true to false, and `mapEdge` (severity `warning`) when `clamped` goes from false to true. A boat that starts within 500 m of the edge gets `mapEdgeNear` at its first step.
- **Map.** `drawMapEdge(ctx, view, mini)`, the step `'mapEdge'` after `'coast'`: the sail box as a dashed line, `COLOURS.mapEdge` `#8a2b2b`, 2 px with dash [8, 6] on the map, 1 px with [4, 3] on the mini-map.
- A link with a position outside the box falls back to the place's start (M125, 4.2).

### 10.3 Strings and registry

`env_map_edge` (registry `{ "kind": "environment", "phase": 129, "group": "sea", "status": "draft", "sources": [], "related": ["term_heading"] }`, as `env_distant_land`): name "Edge of the map", short "The real map covers the waters from Drvenik Veli to Split and from Kaštela to Šolta.", what "The real map covers the waters from Drvenik Veli to Split and from Kaštela to Šolta. The boat cannot sail past its edge: turn back towards Trogir.", `textStatus: "draft"`. Alert strings (keys `alert.mapEdgeNear` and `alert.mapEdge` in the `alertCentre.ts` map and in all four `ui.json` files): `mapEdgeNear` "Near the edge of the map."; `mapEdge` "Edge of the map: the boat stops here. Turn back."

### 10.4 Tests and checks

`tests/mapEdge.test.ts`: `distanceInside` inside, on the edge and outside; `keepOnMap` inside (unchanged, not clamped), outside heading out (clamped 0.5 m inside, speed and sway 0), outside heading in (clamped, speed kept), in a corner heading out of both edges; `nearArmed` falls below 500 m, stays false between 500 and 700, re-arms above 700; the two alerts are recorded once each.

Browser (join `m125`): live, test clock: `?ar=trogir&pe=19200&pn=-5000&hdg=90&eng=1&lv=100&ws=0` (engine at full ahead, no wind; the point is 22.6 m deep, 186 m from the east edge at 19,386, open water all the way): `mapEdgeNear` is listed at once; stepping the test clock in 10 s steps, within 120 s of app time `mapEdge` appears, and the boat's east position never exceeds the sail box's east edge (read the alerts as in 8.5). Group time after M129: at most 150 s (section 5).

### 10.5 Sign-off

The PR's phone checklist covers the whole area (WORKFLOW). Its description says `Closes #328` and asks the owner, as a numbered question, to sign off the real-area phase ("Recommended: yes, because …").

### 10.6 Done when / not

Done when the boat cannot leave the map, the notices show, and the owner signs off. **Not:** a second real area.

### 10.7 Decided in the M129 PR (recommended; merging accepts it)

1. **No new browser check.** The browser-check set's 14 parts are full (M128, decision 7), so 10.4's live check is not built, as in M127; the edge in the store is a unit test (`tests/mapEdge.test.ts`, "the step in the real area": 5 m from the east edge at 4 m/s the store writes `mapEdgeNear` at the first step, `mapEdge` once, and the boat stays 0.5 m inside). There is no `m129` alias (`tests/ciPlan.test.ts` accepts an alias only with a `scripts/shots-m129.mjs`); the PR runs group `m125` through its description line `CI groups: all`.
2. **Two short labels over the 3D view** (`windIndicator.ts`, with the other rig alerts), because the phone check asks to see the notices: "Near the edge of the map." for 5 s after it is written; "Edge of the map: the boat stops here. Turn back." while the boat is held at the edge.
3. **Only while Sailing.** In Held still nothing moves, so `keepOnMap` and the notices do not run; `mapEdge` keeps its last value.

## 11. Decided (owner in the planning chat, 2026-12-06 and 2026-12-07: "Accept all. Make Trogir the center starting point.")

1. A second area next to the made-up one, not instead of it.
2. The region: Trogir, Čiovo, Kaštela bay, Split and the north of Šolta and Drvenik Veli (section 3.1's boxes); widened west after the owner's OpenSeaMap link of the Trogir channel, so Trogir is well inside.
3. Switching in Settings like the boat, with a reload; kept in links (`ar`).
4. Depth from EMODnet with the near-shore rule of 4.1 and a "not for navigation" note.
5. Sea marks with Learn entries (M128), draft until a sailor checks them.
6. No real marina in this part.
7. No exercises in the real area.
8. The Adriatic's wind patterns unchanged.
9. A notice before the edge of the map and a stop at it (M129).
10. Trogir is the area's origin and its first place (`trogir`): the western entrance of the Trogir channel, 200 m north of the owner's link point (which lies 18 m from the shore by the shipyard's headland), facing east up the channel towards the old town.

### Planning choices (recommended; merging accepts them)

- The real area's data is downloaded and committed once, by a script, in M125 (coast, depths, rocks, sea marks); later milestones only use it.
- Places are area data with a kind (`open`, `marina`, `bay`) in M125, because links in the real area need them; M129 keeps only the edge and the sign-off.
- Four places: Trogir, the Split channel, Saldun bay on Čiovo and Nečujam bay on Šolta (the bays' places sit where the water is about 10 m deep, good for anchoring practice).
- OSM charted rocks are treated as hidden rocks 0.5 m under the surface (OSM gives no depth for them).
- Water the depth grid shows shallower than 4 m away from the shore is treated as 4 m (the grid's 115 m cells cannot be trusted there); the boat runs aground near the shore and on charted rocks.
- A port mark's light is always red and a starboard mark's green, whatever the map data says (two marks in the data are tagged the wrong colour; a wrong colour would teach the wrong rule).
- Overpass through two public mirrors (the main server cannot be reached from the cloud sessions).

## 12. After the phase (owner in chat, 2026-12-08)

"Move Area from the gear menu to the Places menu, rename it to Location or some other relevant name, and make Trogir the default starting point, being a showcase of what is built." Built in one PR after M129, before the release:

1. **Location section.** The Place section and its console menu button are called *Location* (`section.location`, `menu.place`; de *Standort*, no *Posisjon*, ru *Локация*, drafts). The Area field (`buildAreaField`, `startOnArea` in `placePanel.ts`) is its first row, above the places; Settings no longer has it. The places' own row keeps its label *Place*. On a boat without harbour gear (the dinghy) the section still shows, with the area only. During an exercise the section is hidden as before. After a change of area the page reloads with the Location section open (`openAfterReload('place')`).
2. **First visit opens Trogir.** With no link and no area chosen on this device, the app opens the real area (`FIRST_VISIT_AREA_ID` in `areaStore.ts`). A link without `ar` still means the Adriatic practice waters, so every older link, exercise link, checklist link and browser check opens as before. A device that has chosen an area keeps it.
3. **The welcome's "Watch the first exercise"** shows in the real area too: it reloads into the practice waters (no area stored) and starts the watch there, because the exercises exist only there (decision 7).
4. **Questions of PR #336** (recommended; merging accepts them): the name *Location*; a device that never chose an area opens Trogir too; the welcome's Watch does not change the remembered area.

## 13. The real marina (owner in chat, 2026-12-22)

"I want to make better starting in marina, it should be based on real map data we collected and be interesting to navigate from." The first build of a real marina (section 1 left it out because the map has no berths).

1. **Data.** `content/areas/trogir-harbour.json`: the centre lines of the ACI marina's piers (A to G, K, L), Marina Baotić's piers and breakwater, and Soline's, from the shore outwards. The area's build script never asked OpenStreetMap for piers; the servers did not answer on the day, so the lines were measured from an OpenStreetMap map view the owner supplied, laid over the stored coast. Check: the two charted green beacons stand within 6 m of the ends of piers B and E (`tests/realHarbour.test.ts`). Widths and heights are assumptions, marked in the file. To do when the servers answer: compare with the map's own `man_made=pier` lines.
2. **Yachts and berths are made up.** They lie stern-to on both sides of a pier, 5.4 m a berth, by a fixed rule; *Other yachts* sets how many. Our berth: pier B, west side, 44 m out.
3. **Start.** Place `aci` (kind `marina`): tied up by the two stern lines and the lazy line, fenders out, sails rolled away, engine in neutral, seen from over the pier. With no link the real area opens there, and so does a change of area; a link without `pl` still opens at the channel's entrance (4.2). The dinghy keeps the old start (she has no harbour gear).
4. **The way out** (a test motors it): north between piers B and C, then west down the channel with the red buoys to starboard and the green beacons to port, about 5½ minutes to open water.
5. **What people know Trogir by**: stone quays round the old town and along the marina, Kamerlengo castle in place of the map's plain building, and the cathedral's 47 m bell tower (Wikipedia, sources in the data file; shapes are cartoons).
6. **Drawing.** Yachts further than 110 m (Low detail: 55 m) are plain shapes.

## 14. Waves from the map (owner in chat, 2026-12-22)

"The next thing we should check is big waves, how those are linked with weather conditions and how yacht behave on it."

1. **Automatic** (`sea=auto`, only in the real area, where every place starts with it): the fetch of PT-39 is measured on the map (`src/model/fetch.ts`): the distance to the first land upwind, a mean over a fan of five directions within 40° of the wind, weighted by the cosine squared (assumption). The exact coast is used inside the data box, the coarse depth grid beyond it, and past its edge the area's open-sea fetch. The wave size follows from the same growth formula as before.
2. It eases in over about 20 s (`waves.fetchLagS`, assumption). The status line under the Waves buttons says how many kilometres of water the wind has.
3. A link that names a fixed setting keeps it. A real-area link without `sea` now opens with Automatic instead of the place's old fixed setting.
4. Not in it: piers and breakwaters as shelter, waves that bend round headlands, shallow water, and swell from a wind elsewhere.

## 15. A chart instead of a plain map (owner in chat, 2026-12-23)

The owner: the map looks very basic, has no scroll zoom and is not very useful. All of it is drawing and taps; the sailing model is unchanged. Where this section differs from 6.5, 9.4, PHASE2_SPEC 7.4 or PHASE7_SPEC 11.5, this section holds.

1. **Zoom.** The wheel and the trackpad zoom to the pointer, two fingers zoom and slide at once; + and − still go from level to level (10 levels, 0.1 to 64 m/px). A zoom about any place but the boat slides the map, so *Back to the boat* appears. The wheel over the mini-map zooms the mini-map (1 to 40 m/px, not remembered).
2. **Opening scale.** The practice waters open on the boat (0.1 m/px, as decided in M7); the real area opens at 2 m/px, with the coast round her in the picture.
3. **The chart** (`src/ui/mapChart.ts`), both areas, map and mini-map: water shaded smoothly from pale (shallow) to blue (deep), with lines at 5, 10, 20 and 50 m and, up to about 5 m/px, a red band where it is too shallow for the boat; land with its hills lit from the north-west, woods, scrub, orchards and bare rock, and houses up to 4 m/px (all from the files the 3D view uses). Outside the waters one can sail in it is veiled, outside the data plain grey. It is painted into tiles, at most a few per frame.
4. **Words on it.** Depth numbers (what the sounder reads there), and names from `content/areas/names.json`, written as on Croatian charts in every language; the practice waters name their marina and bay. A word that would lie on another is left out.
5. **Diagram and chart.** Up to 1 m/px the map is the sailing diagram of M7 (points of sail in words, the big no-go wedge). Further out the words go and the wedge is small, so that the map can be read.
6. **Taps.** The goals of *Sail to* are pins. A tap on a pin, or on a place with nothing to learn about, opens a bubble: the depth (or land, or too shallow), the distance and the bearing, and *Sail here* where a goal is allowed. *Sail here…* stands under the wind box, no longer over the boat.
