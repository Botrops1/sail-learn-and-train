import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addSway } from './motionTime';
import { SCENE } from './sceneConfig';

export interface PlantShapes {
  material: THREE.MeshStandardMaterial;
  broadTree: THREE.BufferGeometry;
  /** An umbrella pine. */
  pine: THREE.BufferGeometry;
  cypress: THREE.BufferGeometry;
  palm: THREE.BufferGeometry;
  bush: THREE.BufferGeometry;
  stone: THREE.BufferGeometry;
}

/**
 * The low-poly plants and stones of the shores, each 1 high and standing on y = 0. `fine` crowns
 * are rounder (for plants near the boat); the others take a quarter of the triangles.
 */
export function plantShapes(fine: boolean): PlantShapes {
  const c = SCENE.landObjects;
  // Plants and stones: each one merged shape, 1 high, its own colours in a vertex colour
  // (lighter towards the top of a crown, as the sky lights it); the instance colour only shades it.
  const plantMaterial = new THREE.MeshStandardMaterial({
    roughness: 1,
    metalness: 0,
    flatShading: true,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  addSway(plantMaterial);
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
        new THREE.IcosahedronGeometry(r, fine ? 1 : 0).scale(1, flat, 1).translate(x, y, z),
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
  /** A palm: a slim trunk that leans a little and a crown of arching leaves. */
  const palmShape = (() => {
    const lean = (y: number) => 0.05 * y * y;
    const trunk = new THREE.CylinderGeometry(0.022, 0.036, 0.8, 7, 5, true).translate(0, 0.4, 0);
    const p = trunk.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) p.setX(i, p.getX(i) + lean(p.getY(i)));
    const leaves: number[] = [];
    const count = 13;
    for (let n = 0; n < count; n += 1) {
      const a = (n / count) * 2 * Math.PI * 2 + 0.3 * wobble(n, 1, 2, 3);
      const rise = n % 2 === 0 ? 0.16 : 0.05;
      const long = 0.4 + 0.06 * wobble(n, 4, 5, 6);
      const steps = 4;
      const at = (t: number, side: number): [number, number, number] => {
        const out = long * t;
        const half = 0.055 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * t)) + 0.004;
        const y = 0.8 + rise * 4 * t * (1 - t) - 0.3 * t * t - Math.abs(side) * half * 0.55;
        const along = side * half;
        return [
          lean(0.8) + out * Math.cos(a) - along * Math.sin(a),
          y,
          out * Math.sin(a) + along * Math.cos(a),
        ];
      };
      for (let k = 0; k < steps; k += 1) {
        const [t, u] = [k / steps, (k + 1) / steps];
        for (const side of [-1, 1]) {
          const q = [at(t, 0), at(t, side), at(u, side), at(u, 0)];
          const order = side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
          for (const o of order) leaves.push(...(q[o] ?? [0, 0, 0]));
        }
      }
    }
    const crown = new THREE.BufferGeometry();
    crown.setAttribute('position', new THREE.Float32BufferAttribute(leaves, 3));
    crown.computeVertexNormals();
    return merged([painted(trunk, c.trunk, 0, 0.8), painted(crown, c.palm, 0.5, 0.95)]);
  })();
  const stoneShape = painted(
    new THREE.DodecahedronGeometry(0.5, 0).translate(0, 0.5, 0),
    c.stone,
    0,
    1,
    0.14,
  );
  return {
    material: plantMaterial,
    broadTree,
    pine,
    cypress: cypressShape,
    palm: palmShape,
    bush: bushShape,
    stone: stoneShape,
  };
}
