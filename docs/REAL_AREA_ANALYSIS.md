# A real sailing area from open map data (study)

Study for a later `/plan` (owner's question, 2026-12-06): can open map data, OpenStreetMap for example, give the app a real coastline, water depth and sea marks for one specific region? Short answer: **yes for the coastline, harbours and sea marks (OpenStreetMap); water depth has to come from a different open source (EMODnet Bathymetry), because OpenStreetMap has almost none.** The data is turned into one area file by a script before the app is built. The app itself never calls a map service.

## 1. What the app has today

- One area, `content/areas/adriatic.json` (about 9 KB), with Split as the reference point (PHASE3_SPEC 4) for the sun, the clock and the time zone.
- The geography is **made up**, in metres around the open-water start: a marina 1.5 km north (rectangles: quay, pontoon, breakwater), a bay 1.35 km west (a straight north–south coast with a rectangular notch, depth from a fixed slope, three hidden rocks), and distant land round the horizon laid out to fit them (PHASE_HORIZON_SPEC 1.12). Beyond the bay the water is 40 m deep everywhere (`openDepthM`).
- The model already works with polygons (`insidePolygon`, the distance to a polygon's edges in `src/model/seabed.ts`), and the area is data loaded by id. ROADMAP "Later" already plans "other sailing areas, each one data file, with an area chooser". A real area fits that plan.

## 2. Which open data gives what

| Need | Source | Quality for this app | Licence |
|---|---|---|---|
| Coastline (land and sea) | OpenStreetMap `natural=coastline`, ready-made as *land polygons* (osmdata.openstreetmap.de) or cut from a country extract (Geofabrik) | Very good in Croatia: islands, bays, small coves, to a few metres | ODbL: credit "© OpenStreetMap contributors"; the derived area file stays open (the app is GPL, so it already is) |
| Harbours, marinas, piers, breakwaters, buildings | OpenStreetMap `leisure=marina`, `man_made=pier` / `breakwater`, `building` | The outlines are good. **Berths and mooring lines are rarely mapped**, so a marina's berths still have to be placed by hand on the real pontoons | ODbL |
| Sea marks: buoys, beacons, lights, anchorages, restricted areas | OpenStreetMap `seamark:*` tags (the data behind OpenSeaMap) | Good along the Croatian coast: position, kind, colour, light character | ODbL |
| **Water depth** | **EMODnet Bathymetry** (European Commission), a depth grid of the whole Adriatic | About 115 m between points: good for bays and channels (how deep, where it shoals), **too coarse for a marina or a rock close to shore** | CC BY 4.0 (credit EMODnet) |
| Water depth, coarser | GEBCO (world grid) | About 460 m between points: open water only | free, credit GEBCO |
| Water depth in OpenStreetMap | `depth` tags, OpenSeaMap's crowd-sourced soundings | Sparse and patchy; not enough on its own | ODbL |
| Land height (hills behind the coast) | Copernicus DEM (30 m) or the free AWS "Terrarium" elevation tiles | Good | free, credit the source |
| Official nautical charts (Croatian Hydrographic Institute, Navionics, …) | n/a | Best depth, but **copyrighted: not allowed in the repo** | proprietary |

## 3. What was tried in this session

- **Blocked:** this cloud session's network policy refuses OpenStreetMap / Overpass, Geofabrik, osmdata, EMODnet, GEBCO and OpenSeaMap (the proxy answers 403). To run a build script in a cloud session, the environment needs those hosts allowed. That is a one-line environment change, made when a milestone needs it.
- **Reachable:** the AWS Terrarium elevation tiles. A throwaway script read a 26 × 18 km box round Split at 28 m per point:
  - The **coastline and land heights are right**: Split harbour, the Marjan peninsula, Kaštela bay, Čiovo and Trogir all come out in the right places. The highest point in the box is 1,293 m (the Mosor ridge; the horizon study uses 1,339 m).
  - The **sea depth is not there**: zoomed in, every sea point reads 0 m. Zoomed out it reads about −9 m in the middle of the channel south of Split, which is really about 60–80 m deep. So these tiles are for land, never for depth. This confirms that depth must come from EMODnet.

### 3.1 Later findings (2026-12-07, while planning)

- **OpenSeaMap** (owner's link): its buoys and lights are OpenStreetMap's `seamark:*` data, which the plan uses. Its *water depth* layer is sailors' logged echo-sounder tracks: around Split only a few single tracks, served as pictures only (its data service is switched off), so it is not used. Its 25 m / 50 m contour lines are GEBCO's, coarser than EMODnet.
- **EMODnet works** from the cloud sessions and gives real depths (about 50 m in the middle of the Brač channel, 92 m at the deepest point of the box) and land heights.
- **Overpass**: the main server cannot be reached from the cloud sessions; the public mirrors `overpass.kumi.systems` and `overpass.private.coffee` can, with retries.
- The plan: [PHASE_REAL_AREA_SPEC](PHASE_REAL_AREA_SPEC.md) (M125–M129), Trogir as the centre.

## 4. How it would work (a sketch for `/plan`)

1. **A build script, run once per area, not in the app** (`scripts/area/…`): it downloads the OSM extract and the EMODnet grid for a box, cuts them to the box, converts latitude and longitude to metres east and north of the area's reference point (the app's map frame), simplifies the coast to about 5 m, and writes `content/areas/<id>.json` with the sources and licences inside. The result is committed. The app stays offline and fast on a phone, and the data is reviewed in a PR like any other content.
2. **Size:** a 20 × 15 km box is about 175 × 130 depth points (about 23,000 numbers) plus the coast. That is roughly 100–300 KB of JSON before compression, a small fraction of the app.
3. **Depth near the shore:** the 115 m grid cannot see a 5 m rock or a beach slope. The script forces depth to 0 on the coastline and blends towards the grid over the first ~100 m. Hand-placed details (rocks, shallows, mooring buoys) stay in the area file, as the made-up bay has them today, each marked as an assumption.
4. **In the app:** the depth (`seabed.ts`) reads the grid instead of the slope; land contact uses the real coast polygons; the 3D terrain is built from the coast and land heights; sea marks become buoys and lights on the water and the mini-map; the area chooser switches areas.
5. **Credit:** a "Map data" line in Settings → About ("© OpenStreetMap contributors, EMODnet Bathymetry, Copernicus"), which ODbL and CC BY require.
6. **Not a chart:** the app must say the area is for training, not navigation. The depths are approximate.

## 5. What is hard

- **The made-up world is built in.** The exercises, the marina layout, the bay with rings for shore lines and the horizon land all assume today's geography. A real area should be **a second place next to it** ("Split channel"), not a replacement; the exercises keep the made-up marina and bay until each one is checked in the real area.
- **A real marina needs hand work:** OSM gives the pontoons' outlines but not the berths, the lazy lines (the mooring lines from the bottom), the rings or the moored boats.
- **Contact with a long real coast** (thousands of points instead of eight) needs a quicker search than checking every edge every frame (a coarse grid of which coast pieces are near).
- **Wind near land:** real hills shelter and bend the wind (the bura, the maestral). The app's local winds are scripted per area; real shelter is a later topic.

## 6. Which region

**Recommended: the Split channel**, a box of about 20 × 15 km from Split to the north coast of Brač and the east of Šolta. It keeps Split as the reference point, so the sun, clock and time zone need no change; it has a large marina (ACI Split), typical anchorage bays (Nečujam on Šolta, Milna and Bobovišća on Brač) and a narrow passage between islands (Splitska vrata). The alternatives are Kaštela bay (smaller and sheltered, but fewer bays) or the Pakleni islands off Hvar (classic anchorages, but a new reference point).

## 7. Questions for the owner

1. Real area as a new place next to the made-up marina and bay, or instead of them? Recommended: next to them, because every exercise is built on the made-up layout and would have to be checked again.
2. Which region? Recommended: the Split channel (section 6), because Split is already the app's reference point.
3. Depth from EMODnet (about 115 m between points) with hand-added rocks and shallows near the shore, accepting that it is approximate? Recommended: yes, because it is the best open depth data and official charts cannot be used.
4. A real marina's berths placed by hand (one marina), or the real area with anchoring and sailing only at first? Recommended: anchoring and sailing first, a real marina in a later milestone, because berths are the most hand work and OSM does not have them.

Next step: `/plan issue <N>` on an issue that links this study.
