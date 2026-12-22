import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AppState } from '../app/store';
import { area, type AreaData } from '../model/area';
import { gridGround, LAND, landObjectsNear, type PlacedThing } from '../model/landObjects';
import { quayDistance } from '../model/realHarbour';
import { requirePartId } from '../model/registry';
import type { RealGround } from './seabed';
import { addFacade, addRoofTiles, hipRoofGeometry } from './facade';
import { painted } from './mooredYacht';
import { plantShapes } from './plantShapes';
import { SCENE } from './sceneConfig';

export interface LandObjectsView {
  /** Added to the world group; its position follows the boat as the seabed's does. */
  object: THREE.Group;
  /** Rebuilds when the terrain was rebuilt (a new centre or detail), then follows the boat. */
  update(state: AppState, ground: RealGround | null): void;
  /** How many of each were drawn; null in the made-up area or before the first build. */
  counts(): { buildings: number; trees: number; bushes: number; stones: number } | null;
}

/** A low thicket, one unit across and high: two lumps, dark at the foot. Drawn by the thousand, so very plain. */
function scrubClump(): THREE.BufferGeometry {
  const lump = (r: number, x: number, z: number, high: number) => {
    const g = new THREE.IcosahedronGeometry(r, 0).scale(1, high, 1).rotateY(x * 9);
    return g.translate(x, r * high * 0.62, z);
  };
  const merged = mergeGeometries([lump(0.36, -0.12, 0.06, 1.3), lump(0.26, 0.24, -0.1, 1.15)]);
  const p = merged.getAttribute('position');
  const light = Float32Array.from({ length: p.count * 3 }, (_, i) => {
    return 0.5 + 0.7 * Math.min(1, Math.max(0, p.getY(Math.floor(i / 3)) / 0.7));
  });
  merged.setAttribute('color', new THREE.BufferAttribute(light, 3));
  return merged;
}

/**
 * The real area's land objects in 3D (PHASE_REAL_AREA_SPEC 7b.4): buildings as boxes (small ones
 * with a hipped tile roof, big ones flat-roofed), broad trees, umbrella pines, cypresses, bushes
 * and stones (also along the waterline), as instanced low-poly meshes standing on the terrain as drawn. Built round the terrain's
 * centre each time the terrain is rebuilt. The world group's local x is north and z is east.
 */
export function buildLandObjects(areaData: AreaData = area): LandObjectsView {
  const object = new THREE.Group();
  object.name = 'landObjects';
  const harbour = areaData.real?.harbour;
  // The landmarks have shapes of their own (`realShore.ts`): the map's plain boxes give way.
  const allLand = areaData.real?.land;
  const land = allLand && {
    ...allLand,
    buildings: allLand.buildings.filter(
      ([e = 0, n = 0]) =>
        !harbour?.landmarks.some((m) => Math.hypot(e - m.eastM, n - m.northM) < m.clearM),
    ),
  };
  const c = SCENE.landObjects;
  const material = new THREE.MeshStandardMaterial({
    roughness: 1,
    metalness: 0,
    flatShading: true,
  });

  const wallMaterial = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  addFacade(wallMaterial, 1);
  const tileMaterial = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
  addRoofTiles(tileMaterial);

  // Unit shapes, each standing on y = 0.
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const hipRoof = hipRoofGeometry();
  const {
    material: plantMaterial,
    broadTree,
    pine,
    cypress: cypressShape,
    bush: bushShape,
    stone: stoneShape,
  } = plantShapes(true);

  const scrubShape = scrubClump();
  const halfTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const part = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const chimney = mergeGeometries([
    part(0.55, 1.7, 0.7, 0, 0.5, 0),
    part(0.75, 0.12, 0.9, 0, 1.38, 0),
    part(0.4, 0.3, 0.5, 0, 1.55, 0),
  ]);
  /** A slab with a dark railing, sticking out of the wall towards +z. */
  const balcony = mergeGeometries([
    painted(part(3.2, 0.16, 1.15, 0, 0, 0.57), c.balconyColour),
    painted(part(3.2, 0.07, 0.07, 0, 1, 1.1), c.railColour),
    painted(part(0.07, 0.07, 1.1, -1.56, 1, 0.55), c.railColour),
    painted(part(0.07, 0.07, 1.1, 1.56, 1, 0.55), c.railColour),
    ...[-1.56, -1.04, -0.52, 0, 0.52, 1.04, 1.56].map((x) =>
      painted(part(0.05, 0.95, 0.05, x, 0.5, 1.1), c.railColour),
    ),
  ]);
  const balconyMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const scrubMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    flatShading: true,
  });

  const ids = {
    building: requirePartId('env_land_building'),
    plants: requirePartId('env_land_plants'),
    stones: requirePartId('env_shore'),
  };

  let meshes: THREE.InstancedMesh[] = [];
  let builtFrom = -1;
  let drawn: { buildings: number; trees: number; bushes: number; stones: number } | null = null;

  const clear = () => {
    for (const m of meshes) {
      object.remove(m);
      m.dispose();
    }
    meshes = [];
  };

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const colour = new THREE.Color();

  const instanced = (
    geometry: THREE.BufferGeometry,
    count: number,
    partId: string,
    place: (i: number, m: THREE.Matrix4, col: THREE.Color) => void,
    shapeMaterial: THREE.Material = material,
  ) => {
    if (count === 0) return;
    const mesh = new THREE.InstancedMesh(geometry, shapeMaterial, count);
    for (let i = 0; i < count; i += 1) {
      place(i, matrix, colour);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, colour);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.userData = { partId };
    object.add(mesh);
    meshes.push(mesh);
  };
  /** The instance colour of a painted shape: white, shaded by the variant and tinted a little warmer or cooler. */
  const shade = (variant: number, out: THREE.Color) => {
    const v = 1 - c.shadeSpread / 2 + c.shadeSpread * variant;
    const warm = ((variant * 7.31) % 1) - 0.5;
    return out.setRGB(v * (1 + warm * 0.08), v, v * (1 - warm * 0.08));
  };
  /** The width's stretch of a plant, from its variant: 0.85–1.15. */
  const stretch = (variant: number, k: number) => 0.85 + 0.3 * ((variant * k) % 1);
  /** A thing at its map point, turned by its variant about the vertical. */
  const at = (
    t: PlacedThing,
    lift: number,
    sx: number,
    sy: number,
    sz: number,
    m: THREE.Matrix4,
  ) => {
    quaternion.setFromAxisAngle(up, t.variant * Math.PI * 2);
    position.set(t.northM, t.baseM + lift, t.eastM);
    m.compose(position, quaternion, scale.set(sx, sy, sz));
  };

  const build = (ground: RealGround) => {
    clear();
    if (!land) return;
    const objects = landObjectsNear(
      land,
      { eastM: ground.centreE, northM: ground.centreN },
      ground.detail === 'high' ? LAND.cellM.high : LAND.cellM.low,
      gridGround(ground.rect, ground.stepM, ground.columns, ground.heights),
      areaData.real?.coast,
      ground.detail === 'high',
    );
    const { buildings, trees, cypresses, pines } = objects;
    // No loose stones or bushes on a quay.
    const offQuay = (t: PlacedThing) =>
      !harbour || quayDistance(harbour, t.eastM, t.northM) > SCENE.realShore.clearM;
    const bushes = objects.bushes.filter(offQuay);
    const stones = objects.stones.filter(offQuay);
    const scrub = objects.scrub.filter(offQuay);
    // Buildings: the long side along (cos a east, sin a north), i.e. local (x = sin a, z = cos a).
    const turn = (b: (typeof buildings)[number]) => {
      quaternion.setFromAxisAngle(up, (b.angleDeg * Math.PI) / 180 - Math.PI / 2);
    };
    instanced(
      box,
      buildings.length,
      ids.building,
      (i, m, col) => {
        const b = buildings[i];
        if (!b) return;
        turn(b);
        position.set(b.northM, b.baseM, b.eastM);
        m.compose(position, quaternion, scale.set(b.lengthM, b.topM - b.baseM, b.widthM));
        // Each house keeps its own colour of plaster, whatever is built round the boat.
        const pick = Math.abs(Math.round(b.eastM * 3 + b.northM * 7)) % c.walls.length;
        col.set(b.big ? c.bigWall : (c.walls[pick] ?? c.wall));
      },
      wallMaterial,
    );
    const small = buildings.filter((b) => !b.big);
    const big = buildings.filter((b) => b.big);
    instanced(
      hipRoof,
      small.length,
      ids.building,
      (i, m, col) => {
        const b = small[i];
        if (!b) return;
        turn(b);
        position.set(b.northM, b.topM, b.eastM);
        m.compose(
          position,
          quaternion,
          scale.set(b.lengthM + 2 * c.eavesM, b.widthM * c.roofPitch, b.widthM + 2 * c.eavesM),
        );
        col.set(c.roof);
      },
      tileMaterial,
    );
    if (ground.detail === 'high') {
      const local = new THREE.Vector3();
      /** Puts a thing on a house: x along it, z across, y above the foot of the roof. */
      const onHouse = (
        b: (typeof small)[number],
        x: number,
        y: number,
        z: number,
        half: boolean,
      ) => {
        turn(b);
        local.set(x, 0, z).applyQuaternion(quaternion);
        position.set(b.northM + local.x, b.topM + y, b.eastM + local.z);
        if (half) quaternion.multiply(halfTurn);
        matrix.compose(position, quaternion, scale.set(1, 1, 1));
      };
      const pick = (b: (typeof small)[number], k: number) => {
        const v = Math.sin(b.eastM * 12.9 + b.northM * 78.2 + k * 37.7) * 43758.5;
        return v - Math.floor(v);
      };
      const smoking = small.filter((b) => pick(b, 1) < c.chimneyShare);
      instanced(
        chimney,
        smoking.length,
        ids.building,
        (i, _m, col) => {
          const b = smoking[i];
          if (!b) return;
          const side = pick(b, 2) < 0.5 ? -1 : 1;
          const up = b.widthM * c.roofPitch;
          onHouse(b, side * b.lengthM * 0.24, up * 0.45, b.widthM * 0.14, false);
          col.set(c.walls[Math.floor(pick(b, 3) * c.walls.length)] ?? c.wall);
        },
        material,
      );
      const withBalcony = small.filter((b) => b.topM - b.baseM > 5 && pick(b, 4) < c.balconyShare);
      instanced(
        balcony,
        withBalcony.length,
        ids.building,
        (i, _m, col) => {
          const b = withBalcony[i];
          if (!b) return;
          const side = pick(b, 5) < 0.5 ? -1 : 1;
          onHouse(b, 0, -2.75, (side * b.widthM) / 2, side < 0);
          col.set('#ffffff');
        },
        balconyMaterial,
      );
    }
    instanced(box, big.length, ids.building, (i, m, col) => {
      const b = big[i];
      if (!b) return;
      turn(b);
      position.set(b.northM, b.topM, b.eastM);
      m.compose(position, quaternion, scale.set(b.lengthM * 0.98, 0.3, b.widthM * 0.98));
      col.set(c.flatRoof);
    });
    const plant = (
      list: PlacedThing[],
      shape: THREE.BufferGeometry,
      width = 1,
      partId = ids.plants,
    ) =>
      instanced(
        shape,
        list.length,
        partId,
        (i, m, col) => {
          const t = list[i];
          if (!t) return;
          const w = t.sizeM * width;
          at(t, -0.15, w * stretch(t.variant, 3.7), t.sizeM, w * stretch(t.variant, 5.3), m);
          shade(t.variant, col);
        },
        plantMaterial,
      );
    plant(trees, broadTree, c.crownWidth);
    plant(pines, pine, c.pineWidth);
    plant(cypresses, cypressShape, c.cypressWidth / 0.23);
    plant(bushes, bushShape, 1.2);
    instanced(
      scrubShape,
      scrub.length,
      ids.plants,
      (i, m, col) => {
        const t = scrub[i];
        if (!t) return;
        at(t, -0.2, t.sizeM * stretch(t.variant, 3.7) * 1.5, t.sizeM * 0.62, t.sizeM * 1.25, m);
        // Holm oak, juniper, heather, dry broom: a few greens mixed at random.
        const pick = c.scrub[Math.floor(((t.variant * 13.7) % 1) * c.scrub.length)];
        col.set(pick ?? c.bush);
      },
      scrubMaterial,
    );
    instanced(
      stoneShape,
      stones.length,
      ids.stones,
      (i, m, col) => {
        const t = stones[i];
        if (!t) return;
        at(t, -t.sizeM * 0.3, t.sizeM * 1.3, t.sizeM * 0.8, t.sizeM * 1.1, m);
        shade(t.variant, col);
      },
      plantMaterial,
    );
    drawn = {
      buildings: buildings.length,
      trees: trees.length + cypresses.length + pines.length,
      bushes: bushes.length,
      stones: stones.length,
    };
  };

  return {
    object,
    counts: () => drawn,
    update(state, ground) {
      const { boat } = state;
      object.position.set(-boat.northM, 0, -boat.eastM);
      if (!ground || ground.build === builtFrom) return;
      builtFrom = ground.build;
      build(ground);
    },
  };
}
