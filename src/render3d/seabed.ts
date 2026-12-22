import * as THREE from 'three';
import { quayPieces } from './promenade';
import { addWildGround } from './wildGround';
import type { AppState } from '../app/store';
import { quayDistance, type RealHarbourData } from '../model/realHarbour';
import { area, type AreaData, isRealArea, marinaOf } from '../model/area';
import { distanceToRect, type Rect } from '../model/marina';
import { requirePartId } from '../model/registry';
import { depthAt, seabedAt } from '../model/seabed';
import type { Detail } from '../model/settings';
import { SCENE } from './sceneConfig';

export interface RealGround {
  rect: Rect;
  stepM: number;
  columns: number;
  heights: Float32Array;
  centreE: number;
  centreN: number;
  detail: Detail;
  /** Goes up by one at each build. */
  build: number;
}

export interface Seabed {
  /** Added to the world group: its position follows the boat so meshes sit at map positions (as the marina). */
  object: THREE.Group;
  update(state: AppState): void;
  /** The real area's terrain (M126): its centre and vertex count; null in the made-up area. */
  realTerrain(): { centreE: number; centreN: number; vertices: number } | null;
  /** The real terrain's heights as drawn (m, + up; row-major from the south-west corner) and the build count; null in the made-up area or before the first build. */
  realGround(): RealGround | null;
  /** Detail Low has fewer, bigger cells. */
  setDetail(detail: Detail): void;
}

/** The direction of the longest quay (radians, from north towards east): the paving is laid along it. */
function longestQuayTurn(harbour: RealHarbourData | undefined): number {
  const pieces = harbour ? quayPieces(harbour, 0) : [];
  const longest = pieces.sort((a, b) => b.lengthM - a.lengthM)[0];
  return longest ? Math.atan2(longest.along[0], longest.along[1]) : 0;
}

/** Slow, soft unevenness of a colour over the ground, about −0.5 … 0.5 (it never repeats in view). */
function patchiness(x: number, y: number): number {
  return (
    0.22 * Math.sin(x * 1.9 + 1.3 * Math.sin(y * 1.1)) +
    0.18 * Math.sin(y * 2.7 + 1.7 * Math.sin(x * 0.8 + 2)) +
    0.1 * Math.sin((x + y) * 6.1)
  );
}

/**
 * The bay's land and bottom in 3D (M45, PHASE7_SPEC 11.5): one terrain mesh whose height is
 * `−depthAt` (land above the water, the bottom below it) with vertex colours for the sand, weed,
 * rock and land, and the marina basin's bottom as a flat plane. The world group's local x is
 * north and z is east, so a map point (east, north) is at (x = north, z = east). The terrain is
 * two meshes sharing their vertices (the land is `env_shore`, the bottom `env_seabed`) so a tap
 * names what it hits. Each mesh hides itself when its rectangle is more than 1,000 m away.
 */
export function buildSeabed(
  areaData: AreaData = area,
  detail: Detail = 'low',
  rect?: Rect,
): Seabed {
  const real = isRealArea(areaData);
  const rt = SCENE.realTerrain;
  const c = real ? { ...SCENE.bay, highLandM: rt.highLandM } : SCENE.bay;
  const object = new THREE.Group();
  object.name = 'seabed';
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0,
  });
  if (real) addWildGround(material, longestQuayTurn(areaData.real?.harbour));
  const basinMaterial = new THREE.MeshStandardMaterial({ color: c.mudColour, roughness: 1 });

  // The real area's square follows the boat (rebuilt round a new centre); the bay's is fixed.
  let terrainRect: Rect = rect ?? c.terrain;
  let centre: { e: number; n: number } | null = null;
  const squareAround = (e: number, n: number): Rect => ({
    west: e - rt.sizeM / 2,
    east: e + rt.sizeM / 2,
    south: n - rt.sizeM / 2,
    north: n + rt.sizeM / 2,
  });
  const basin = real ? null : marinaOf(areaData).basin;
  const basinPlane = new THREE.Mesh(
    basin
      ? new THREE.PlaneGeometry(basin.north - basin.south, basin.east - basin.west)
      : new THREE.BufferGeometry(),
    basinMaterial,
  );
  // PlaneGeometry lies in x–y facing +z: turn it flat, facing up, with x = north and y(plane) = east.
  basinPlane.rotation.x = -Math.PI / 2;
  basinPlane.rotation.z = -Math.PI / 2;
  if (basin) {
    basinPlane.position.set(
      (basin.north + basin.south) / 2,
      -marinaOf(areaData).depthM,
      (basin.east + basin.west) / 2,
    );
    basinPlane.userData = { partId: requirePartId('env_seabed') };
    object.add(basinPlane);
  }

  const q = SCENE.realShore.ground;
  const harbour = areaData.real?.harbour;
  const colours = {
    sand: new THREE.Color(c.sandColour),
    paved: new THREE.Color(q.pavedColour),
    mud: new THREE.Color(c.mudColour),
    weed: new THREE.Color(c.weedColour),
    rock: new THREE.Color(c.rockColour),
    beach: new THREE.Color(c.beachColour),
    land: new THREE.Color(c.landColour),
    highLand: new THREE.Color(c.highLandColour),
  };

  let land: THREE.Mesh | null = null;
  let bottom: THREE.Mesh | null = null;
  let builtDetail: Detail | null = null;
  let ground: Omit<RealGround, 'centreE' | 'centreN'> | null = null;
  let builds = 0;

  const dispose = () => {
    for (const mesh of [land, bottom]) {
      if (!mesh) continue;
      object.remove(mesh);
      mesh.geometry.dispose();
    }
    land = null;
    bottom = null;
  };

  const build = (next: Detail) => {
    dispose();
    builtDetail = next;
    const step = real
      ? next === 'high'
        ? rt.stepM.high
        : rt.stepM.low
      : next === 'high'
        ? c.cellM.high
        : c.cellM.low;
    const columns = Math.round((terrainRect.east - terrainRect.west) / step) + 1;
    const rows = Math.round((terrainRect.north - terrainRect.south) / step) + 1;
    const positions = new Float32Array(columns * rows * 3);
    const colourData = new Float32Array(columns * rows * 3);
    const heights = new Float32Array(columns * rows);
    // Where the ground is wild (1) and not paved or under water (0).
    const wild = new Float32Array(columns * rows);
    // Metres from a stone quay, on the paved land behind it.
    const inland = new Float32Array(columns * rows);
    for (let row = 0; row < rows; row += 1) {
      const north = terrainRect.south + row * step;
      for (let col = 0; col < columns; col += 1) {
        const east = terrainRect.west + col * step;
        let depth = depthAt(east, north, areaData);
        const index = row * columns + col;
        // Behind a stone quay the ground is level with it and paved, not a beach.
        const fromQuay = depth <= 0 && harbour ? quayDistance(harbour, east, north) : Infinity;
        const paved = fromQuay < q.pavedM;
        if (paved && harbour) {
          const { heightM, inlandM } = harbour.quays;
          const top = heightM - q.belowTopM + q.rise * Math.max(0, fromQuay - inlandM);
          depth = Math.max(depth, -top);
        }
        heights[index] = -depth;
        positions.set([north, -depth, east], index * 3);
        let colour: THREE.Color;
        if (depth <= 0) colour = -depth > c.highLandM ? colours.highLand : colours.land;
        else colour = colours[seabedAt(east, north, areaData)];
        if (depth <= 0 && -depth < c.beachM) colour = colours.beach;
        if (paved) colour = colours.paved;
        wild[index] = depth <= 0 && !paved ? 1 : 0;
        inland[index] = Math.min(fromQuay, 999);
        const v = 1 + c.patch * patchiness(east / c.patchM, north / c.patchM);
        // Seen through the water, pale sand turns turquoise and then blue.
        const [r, g, b] = SCENE.bay.throughWater.map((left) => Math.pow(left, Math.max(0, depth)));
        colourData.set(
          [colour.r * v * (r ?? 1), colour.g * v * (g ?? 1), colour.b * v * (b ?? 1)],
          index * 3,
        );
      }
    }
    const landIndex: number[] = [];
    const bottomIndex: number[] = [];
    for (let row = 0; row + 1 < rows; row += 1) {
      for (let col = 0; col + 1 < columns; col += 1) {
        const p00 = row * columns + col;
        const p01 = p00 + 1;
        const p10 = p00 + columns;
        const p11 = p10 + 1;
        const average =
          ((heights[p00] ?? 0) + (heights[p01] ?? 0) + (heights[p10] ?? 0) + (heights[p11] ?? 0)) /
          4;
        const into = average > 0 ? landIndex : bottomIndex;
        // Counter-clockwise seen from above (x = north, z = east).
        into.push(p00, p01, p10, p01, p11, p10);
      }
    }
    builds += 1;
    ground = { rect: terrainRect, stepM: step, columns, heights, detail: next, build: builds };
    const positionAttribute = new THREE.BufferAttribute(positions, 3);
    const colourAttribute = new THREE.BufferAttribute(colourData, 3);
    const wildAttribute = new THREE.BufferAttribute(wild, 1);
    const inlandAttribute = new THREE.BufferAttribute(inland, 1);
    const make = (index: number[], partId: string) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', positionAttribute);
      geometry.setAttribute('color', colourAttribute);
      if (real) {
        geometry.setAttribute('wild', wildAttribute);
        geometry.setAttribute('inland', inlandAttribute);
      }
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData = { partId };
      object.add(mesh);
      return mesh;
    };
    land = make(landIndex, requirePartId('env_shore'));
    bottom = make(bottomIndex, requirePartId('env_seabed'));
  };
  let vertices = 0;
  let wantedDetail = detail;
  const buildCounted = (next: Detail) => {
    build(next);
    const position = (land ?? bottom)?.geometry.getAttribute('position');
    vertices = position ? position.count : 0;
  };
  if (!real) buildCounted(detail);

  /** The boat's position rounded to a multiple of `recentreM` on each axis. */
  const snap = (v: number) => Math.round(v / rt.recentreM) * rt.recentreM;

  return {
    object,
    realTerrain: () => (real && centre ? { centreE: centre.e, centreN: centre.n, vertices } : null),
    realGround: () =>
      real && centre && ground ? { ...ground, centreE: centre.e, centreN: centre.n } : null,
    setDetail(next) {
      wantedDetail = next;
      if (next === builtDetail || (real && !centre)) return;
      buildCounted(next);
    },
    update(state) {
      const { boat } = state;
      object.position.set(-boat.northM, 0, -boat.eastM);
      if (real) {
        const wanted = wantedDetail;
        if (!centre) {
          centre = { e: snap(boat.eastM), n: snap(boat.northM) };
          terrainRect = squareAround(centre.e, centre.n);
          buildCounted(wanted);
        } else if (Math.hypot(boat.eastM - centre.e, boat.northM - centre.n) > rt.recentreM) {
          centre = { e: snap(boat.eastM), n: snap(boat.northM) };
          terrainRect = squareAround(centre.e, centre.n);
          buildCounted(wanted);
        }
        return;
      }
      const terrainNear = distanceToRect(terrainRect, boat.eastM, boat.northM) <= c.maxDrawM;
      if (land) land.visible = terrainNear;
      if (bottom) bottom.visible = terrainNear;
      if (basin) basinPlane.visible = distanceToRect(basin, boat.eastM, boat.northM) <= c.maxDrawM;
    },
  };
}
