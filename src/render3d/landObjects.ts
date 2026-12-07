import * as THREE from 'three';
import type { AppState } from '../app/store';
import { area, type AreaData } from '../model/area';
import { gridGround, LAND, landObjectsNear, type PlacedThing } from '../model/landObjects';
import { requirePartId } from '../model/registry';
import type { RealGround } from './seabed';
import { SCENE } from './sceneConfig';

export interface LandObjectsView {
  /** Added to the world group; its position follows the boat as the seabed's does. */
  object: THREE.Group;
  /** Rebuilds when the terrain was rebuilt (a new centre or detail), then follows the boat. */
  update(state: AppState, ground: RealGround | null): void;
  /** How many of each were drawn; null in the made-up area or before the first build. */
  counts(): { buildings: number; trees: number; bushes: number; stones: number } | null;
}

/**
 * The real area's land objects in 3D (PHASE_REAL_AREA_SPEC 7b.4): buildings as boxes (small ones
 * with a hipped tile roof, big ones flat-roofed), trees with a round crown, cypresses, bushes and
 * stones, as instanced low-poly meshes standing on the terrain as drawn. Built round the terrain's
 * centre each time the terrain is rebuilt. The world group's local x is north and z is east.
 */
export function buildLandObjects(areaData: AreaData = area): LandObjectsView {
  const object = new THREE.Group();
  object.name = 'landObjects';
  const land = areaData.real?.land;
  const c = SCENE.landObjects;
  const material = new THREE.MeshStandardMaterial({
    roughness: 1,
    metalness: 0,
    flatShading: true,
  });

  // Unit shapes, each standing on y = 0.
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  /** A hipped roof over a 1 × 1 base, 1 high, its ridge along x. */
  const hipRoof = (() => {
    const g = new THREE.BufferGeometry();
    const r = 0.3;
    const p = [
      [-0.5, 0, -0.5],
      [0.5, 0, -0.5],
      [0.5, 0, 0.5],
      [-0.5, 0, 0.5],
      [-r, 1, 0],
      [r, 1, 0],
    ];
    const faces = [
      [0, 4, 5, 1],
      [2, 5, 4, 3],
      [1, 5, 2],
      [3, 4, 0],
    ];
    const pos: number[] = [];
    for (const f of faces) {
      const tri = f.length === 4 ? [f[0], f[1], f[2], f[0], f[2], f[3]] : f;
      for (const i of tri) pos.push(...(p[i ?? 0] ?? [0, 0, 0]));
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  })();
  const trunk = new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1, true).translate(0, 0.5, 0);
  const crown = new THREE.IcosahedronGeometry(0.5, 0).translate(0, 0.5, 0);
  const cone = new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0);
  const bushShape = new THREE.IcosahedronGeometry(0.5, 0).translate(0, 0.5, 0);
  const stoneShape = new THREE.DodecahedronGeometry(0.5, 0).translate(0, 0.5, 0);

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
  ) => {
    if (count === 0) return;
    const mesh = new THREE.InstancedMesh(geometry, material, count);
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
  const shade = (hex: string, variant: number, out: THREE.Color) =>
    out.set(hex).multiplyScalar(1 - c.shadeSpread / 2 + c.shadeSpread * variant);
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
    );
    const { buildings, trees, cypresses, bushes, stones } = objects;
    // Buildings: the long side along (cos a east, sin a north), i.e. local (x = sin a, z = cos a).
    const turn = (b: (typeof buildings)[number]) => {
      quaternion.setFromAxisAngle(up, (b.angleDeg * Math.PI) / 180 - Math.PI / 2);
    };
    instanced(box, buildings.length, ids.building, (i, m, col) => {
      const b = buildings[i];
      if (!b) return;
      turn(b);
      position.set(b.northM, b.baseM, b.eastM);
      m.compose(position, quaternion, scale.set(b.lengthM, b.topM - b.baseM, b.widthM));
      col.set(b.big ? c.bigWall : c.wall);
    });
    const small = buildings.filter((b) => !b.big);
    const big = buildings.filter((b) => b.big);
    instanced(hipRoof, small.length, ids.building, (i, m, col) => {
      const b = small[i];
      if (!b) return;
      turn(b);
      position.set(b.northM, b.topM, b.eastM);
      m.compose(position, quaternion, scale.set(b.lengthM, b.widthM * c.roofPitch, b.widthM));
      col.set(c.roof);
    });
    instanced(box, big.length, ids.building, (i, m, col) => {
      const b = big[i];
      if (!b) return;
      turn(b);
      position.set(b.northM, b.topM, b.eastM);
      m.compose(position, quaternion, scale.set(b.lengthM * 0.98, 0.3, b.widthM * 0.98));
      col.set(c.flatRoof);
    });
    instanced(trunk, trees.length, ids.plants, (i, m, col) => {
      const t = trees[i];
      if (!t) return;
      const w = t.sizeM * 0.05;
      at(t, -0.3, w, t.sizeM * c.trunkShare + 0.6, w, m);
      shade(c.trunk, t.variant, col);
    });
    instanced(crown, trees.length, ids.plants, (i, m, col) => {
      const t = trees[i];
      if (!t) return;
      const h = t.sizeM * (1 - c.trunkShare);
      const w = t.sizeM * c.crownWidth;
      at(t, t.sizeM * c.trunkShare, w, h, w, m);
      shade(c.crown, t.variant, col);
    });
    instanced(cone, cypresses.length, ids.plants, (i, m, col) => {
      const t = cypresses[i];
      if (!t) return;
      const w = t.sizeM * c.cypressWidth;
      at(t, -0.2, w, t.sizeM, w, m);
      shade(c.cypress, t.variant, col);
    });
    instanced(bushShape, bushes.length, ids.plants, (i, m, col) => {
      const t = bushes[i];
      if (!t) return;
      at(t, -t.sizeM * 0.25, t.sizeM * 1.4, t.sizeM * 1.2, t.sizeM * 1.3, m);
      shade(c.bush, t.variant, col);
    });
    instanced(stoneShape, stones.length, ids.stones, (i, m, col) => {
      const t = stones[i];
      if (!t) return;
      at(t, -t.sizeM * 0.3, t.sizeM * 1.3, t.sizeM, t.sizeM * 1.1, m);
      shade(c.stone, t.variant, col);
    });
    drawn = {
      buildings: buildings.length,
      trees: trees.length + cypresses.length,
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
