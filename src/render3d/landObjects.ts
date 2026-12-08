import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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
 * with a hipped tile roof, big ones flat-roofed), broad trees, umbrella pines, cypresses, bushes
 * and stones (also along the waterline), as instanced low-poly meshes standing on the terrain as drawn. Built round the terrain's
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
  // Plants and stones: each one merged shape, 1 high, its own colours in a vertex colour
  // (lighter towards the top of a crown, as the sky lights it); the instance colour only shades it.
  const plantMaterial = new THREE.MeshStandardMaterial({
    roughness: 1,
    metalness: 0,
    flatShading: true,
    vertexColors: true,
  });
  /** A small fixed wobble of a vertex by its position, the same for shared corners (no cracks). */
  const wobble = (x: number, y: number, z: number, k: number) => {
    const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 19.3) * 43758.5453;
    return h - Math.floor(h) - 0.5;
  };
  /** Paints a shape: `hex` darkened at `from` and lightened at `to` (heights within the shape). */
  const painted = (g: THREE.BufferGeometry, hex: string, from: number, to: number, lumpy = 0) => {
    const geometry = g.index ? g.toNonIndexed() : g;
    const pos = geometry.getAttribute('position');
    const colours = new Float32Array(pos.count * 3);
    const base = new THREE.Color(hex);
    const col = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (lumpy > 0) {
        pos.setXYZ(
          i,
          x + lumpy * wobble(x, y, z, 1),
          y + lumpy * wobble(x, y, z, 2),
          z + lumpy * wobble(x, y, z, 3),
        );
      }
      const t = to > from ? Math.min(Math.max((y - from) / (to - from), 0), 1) : 0.5;
      col.copy(base).multiplyScalar(c.shadeBottom + (c.shadeTop - c.shadeBottom) * t);
      colours.set([col.r, col.g, col.b], i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geometry.deleteAttribute('uv');
    geometry.computeVertexNormals();
    return geometry;
  };
  type Blob = [x: number, y: number, z: number, r: number, flat?: number];
  /** A crown or bush of round lumps, each `[x, y, z, radius, height share]`. */
  const lumps = (list: Blob[], hex: string, from: number, to: number) =>
    list.map(([x, y, z, r, flat = 1]) =>
      painted(
        new THREE.IcosahedronGeometry(r, 1).scale(1, flat, 1).translate(x, y, z),
        hex,
        from,
        to,
        r * 0.18,
      ),
    );
  const trunkOf = (top: number, radius: number) =>
    painted(
      new THREE.CylinderGeometry(radius * 0.7, radius, top, 5, 1, true).translate(0, top / 2, 0),
      c.trunk,
      0,
      top,
    );
  const merged = (parts: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(parts, false);
    if (!g) throw new Error('land objects: shapes could not be merged');
    return g;
  };
  /** A broad tree: a short trunk and a crown of five lumps. */
  const broadTree = merged([
    trunkOf(0.5, 0.035),
    ...lumps(
      [
        [0, 0.6, 0, 0.27],
        [0.17, 0.5, 0.08, 0.2],
        [-0.15, 0.53, -0.1, 0.21],
        [0.04, 0.79, -0.04, 0.18],
        [-0.09, 0.69, 0.15, 0.18],
      ],
      c.crown,
      0.3,
      0.97,
    ),
  ]);
  /** An umbrella pine: a tall trunk and a wide, flat crown. */
  const pine = merged([
    trunkOf(0.82, 0.03),
    ...lumps(
      [
        [0, 0.86, 0, 0.32, 0.4],
        [0.24, 0.8, 0.1, 0.22, 0.45],
        [-0.22, 0.82, -0.12, 0.24, 0.45],
        [0.06, 0.8, 0.24, 0.2, 0.45],
        [-0.05, 0.93, -0.02, 0.2, 0.4],
      ],
      c.pine,
      0.7,
      1,
    ),
  ]);
  /** A cypress: a narrow flame of dark green. */
  const cypressShape = painted(
    new THREE.LatheGeometry(
      [
        [0, 0],
        [0.06, 0.02],
        [0.1, 0.15],
        [0.115, 0.35],
        [0.1, 0.58],
        [0.065, 0.8],
        [0.025, 0.95],
        [0, 1],
      ].map(([r = 0, y = 0]) => new THREE.Vector2(r, y)),
      8,
    ),
    c.cypress,
    0,
    1,
    0.012,
  );
  /** A bush: four lumps, about 1 high and 1.6 wide. */
  const bushShape = merged(
    lumps(
      [
        [0, 0.48, 0, 0.5],
        [0.42, 0.34, 0.12, 0.36],
        [-0.38, 0.36, -0.14, 0.38],
        [0.06, 0.62, 0.3, 0.32],
      ],
      c.bush,
      0,
      1,
    ),
  );
  const stoneShape = painted(
    new THREE.DodecahedronGeometry(0.5, 0).translate(0, 0.5, 0),
    c.stone,
    0,
    1,
    0.14,
  );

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
    );
    const { buildings, trees, cypresses, pines, bushes, stones } = objects;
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
