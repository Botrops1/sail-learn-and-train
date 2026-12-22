import * as THREE from 'three';
import type { AppState } from '../app/store';
import { area, type AreaData, bayOf } from '../model/area';
import { distanceToRect } from '../model/marina';
import { mulberry32 } from '../model/random';
import { requirePartId } from '../model/registry';
import { depthAt } from '../model/seabed';
import { addFacade, addRoofTiles, hipRoofGeometry } from './facade';
import { plantShapes } from './plantShapes';
import { SCENE } from './sceneConfig';

export interface BayPlants {
  /** Added to the world group: its position follows the boat so meshes sit at map positions. */
  object: THREE.Group;
  /** Shown at High detail and near the bay only; built the first time it is shown. */
  update(state: AppState): void;
}

/**
 * What grows and stands on the made-up bay's shores (High detail): pine woods, broad trees and
 * bushes in patches, stones along the waterline, and a hamlet on the south shore. Decoration only: a tap goes
 * through to the shore, and nothing here is in the model.
 */
export function buildBayPlants(areaData: AreaData = area): BayPlants {
  const object = new THREE.Group();
  object.name = 'bayPlants';
  object.visible = false;
  const c = SCENE.bay.plants;
  let built = false;

  const build = () => {
    built = true;
    const bay = bayOf(areaData);
    const random = mulberry32(45);
    const shapes = plantShapes(false);
    const { west, east, south, north } = SCENE.bay.terrain;
    const lists = {
      pine: [] as THREE.Matrix4[],
      broadTree: [] as THREE.Matrix4[],
      cypress: [] as THREE.Matrix4[],
      bush: [] as THREE.Matrix4[],
      stone: [] as THREE.Matrix4[],
    };
    const up = new THREE.Vector3(0, 1, 0);
    const placed = (x: number, y: number, z: number, turn: number, scale: THREE.Vector3) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromAxisAngle(up, turn),
        scale,
      );
    const heightAt = (e: number, n: number) => -depthAt(e, n, areaData);
    const nearRing = (e: number, n: number) =>
      bay.rings.some(([ringE, ringN]) => Math.hypot(e - ringE, n - ringN) < c.clearM);
    /** Metres from the coast line, on land. */
    const inland = (e: number, n: number) => {
      let nearest = Infinity;
      bay.coast.forEach(([e1, n1], i) => {
        const [e2, n2] = bay.coast[(i + 1) % bay.coast.length] ?? [e1, n1];
        const [de, dn] = [e2 - e1, n2 - n1];
        const t = Math.min(
          1,
          Math.max(0, ((e - e1) * de + (n - n1) * dn) / Math.max(1e-6, de * de + dn * dn)),
        );
        nearest = Math.min(nearest, Math.hypot(e - e1 - t * de, n - n1 - t * dn));
      });
      return nearest;
    };
    /** A random place on land, `from` … `to` metres from the water. */
    const spot = (from: number, to: number): [number, number, number] | undefined => {
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const e = west + (east - west) * random();
        // Thicker round the bay itself than along the open coast.
        const wide = random() < 0.65 ? 0.4 : 1;
        const n = ((south + north) / 2) * (1 - wide) + wide * (south + (north - south) * random());
        const height = heightAt(e, n);
        if (height <= 0) continue;
        const distance = inland(e, n);
        if (distance < from || distance > to || nearRing(e, n)) continue;
        return [e, n, height];
      }
      return undefined;
    };

    // The hamlet first: the plants leave it room.
    const houses: { e: number; n: number; y: number; turn: number; size: THREE.Vector3 }[] = [];
    const [longM, wideM, highM] = c.houseM;
    for (let k = 0; k < c.houses; k += 1) {
      const row = k % 3;
      const e = -1690 + (k / c.houses) * 300 + 6 * random();
      const n = -150 - 14 - row * 17 - 5 * random();
      const y = heightAt(e, n);
      if (y <= 0.4 || nearRing(e, n)) continue;
      houses.push({
        e,
        n,
        y,
        turn: Math.PI / 2 + 0.35 * (random() - 0.5),
        size: new THREE.Vector3(
          longM * (0.8 + 0.5 * random()),
          highM * (0.8 + 0.6 * Math.round(random())),
          wideM * (0.85 + 0.3 * random()),
        ),
      });
    }
    const nearHouse = (e: number, n: number) =>
      houses.some((h) => Math.hypot(e - h.e, n - h.n) < longM * 0.85);

    for (let k = 0; k < c.count; k += 1) {
      // Half of them line the shore, the rest stand further back.
      const place = k % 3 > 0 ? spot(9, 50) : spot(35, c.depthM);
      if (!place || nearHouse(place[0], place[1])) continue;
      const [e, n, y] = place;
      // The kinds grow in patches.
      const patch = Math.sin(e / 47 + 2 * Math.sin(n / 61)) + Math.sin(n / 38 + 1.7) * 0.7;
      const [from, to] = c.treeM;
      const size = from + (to - from) * random();
      const wide = size * (0.9 + 0.3 * random());
      const kind = patch > 0.1 ? 'pine' : random() < 0.16 ? 'cypress' : 'broadTree';
      const width = kind === 'cypress' ? size * 1.1 : kind === 'pine' ? wide * 1.15 : wide * 1.1;
      lists[kind].push(
        placed(n, y - 0.2, e, random() * 6.28, new THREE.Vector3(width, size, width)),
      );
    }
    for (let k = 0; k < c.bushes; k += 1) {
      const place = spot(6, k % 3 === 0 ? c.depthM : 40);
      if (!place || nearHouse(place[0], place[1])) continue;
      const size = 0.9 + 1.5 * random();
      lists.bush.push(
        placed(
          place[1],
          place[2] - 0.15,
          place[0],
          random() * 6.28,
          new THREE.Vector3(size * 1.3, size, size * 1.2),
        ),
      );
    }
    for (let k = 0; k < c.stones; k += 1) {
      const place = spot(0.3, 7);
      if (!place) continue;
      const size = 0.5 + 1.8 * random() * random();
      lists.stone.push(
        placed(
          place[1],
          place[2] - size * 0.3,
          place[0],
          random() * 6.28,
          new THREE.Vector3(size * 1.4, size * 0.9, size * 1.2),
        ),
      );
    }

    const add = (
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      matrices: THREE.Matrix4[],
      partId: string,
      colour: (i: number, out: THREE.Color) => THREE.Color,
    ) => {
      if (matrices.length === 0) return;
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      const tint = new THREE.Color();
      matrices.forEach((matrix, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, colour(i, tint));
      });
      mesh.computeBoundingSphere();
      mesh.userData = { partId, noPick: true };
      object.add(mesh);
    };
    const plantsId = requirePartId('env_land_plants');
    const buildingId = requirePartId('env_land_building');
    const shade = (_: number, out: THREE.Color) => {
      const v = 0.86 + 0.3 * random();
      return out.setRGB(v * (0.97 + 0.12 * random()), v, v * 0.95);
    };
    add(shapes.pine, shapes.material, lists.pine, plantsId, shade);
    add(shapes.broadTree, shapes.material, lists.broadTree, plantsId, shade);
    add(shapes.cypress, shapes.material, lists.cypress, plantsId, shade);
    add(shapes.bush, shapes.material, lists.bush, plantsId, shade);
    add(shapes.stone, shapes.material, lists.stone, requirePartId('env_shore'), shade);

    const l = SCENE.landObjects;
    const wall = new THREE.MeshStandardMaterial({ roughness: 0.95 });
    addFacade(wall, 1);
    const roof = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
    addRoofTiles(roof);
    add(
      new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      wall,
      // The walls go into the slope, so no corner hangs in the air.
      houses.map((h) =>
        placed(h.n, h.y - 1.5, h.e, h.turn, h.size.clone().add(new THREE.Vector3(0, 1.5, 0))),
      ),
      buildingId,
      (i, out) => out.set(l.walls[i % l.walls.length] ?? l.wall),
    );
    add(
      hipRoofGeometry(),
      roof,
      houses.map((h) =>
        placed(
          h.n,
          h.y + h.size.y,
          h.e,
          h.turn,
          new THREE.Vector3(
            h.size.x + 2 * l.eavesM,
            h.size.z * l.roofPitch,
            h.size.z + 2 * l.eavesM,
          ),
        ),
      ),
      buildingId,
      (_, out) => out.set(l.roof),
    );
  };

  return {
    object,
    update(state) {
      const { boat } = state;
      object.position.set(-boat.northM, 0, -boat.eastM);
      object.visible =
        state.settings.detail === 'high' &&
        distanceToRect(SCENE.bay.terrain, boat.eastM, boat.northM) <= SCENE.bay.maxDrawM;
      if (object.visible && !built) build();
    },
  };
}
