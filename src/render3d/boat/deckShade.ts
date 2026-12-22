import * as THREE from 'three';
import { SCENE } from '../sceneConfig';

/**
 * Soft shade in the corners of the boat (ambient occlusion), without a second drawing pass, so it
 * also runs on a phone. The deck, the coachroof, the cockpit and what stands on them are drawn
 * once into a small height map seen from above; the map is blurred over a short and a long
 * distance. A point that lies lower than the blurred height in front of it has something standing
 * round it, and gets less light from the sky: floors darken towards the walls, and it is dim under
 * the sprayhood. The materials read the map through `DECK_SHADE_UNIFORMS` (see `shading.ts`).
 */

/** Parts drawn into the height map: solid things that stand on or form the deck. */
const CASTERS =
  /^(part_deck|part_coachroof|part_cockpit|part_companionway|fit_sprayhood|fit_line_channels|fit_rope_bin|fit_helm_pedestal|winch_|clutch_)/;

export interface DeckShade {
  uniforms: {
    uShadeMap: { value: THREE.Texture | null };
    /** Low corner (x, z) and 1 / size (x, z) of the map in the boat frame, metres. */
    uShadeBox: { value: THREE.Vector4 };
    /** Height of the lowest floor on board: nothing is shaded below it. */
    uShadeFloor: { value: number };
    /** World to boat frame. */
    uBoatInverse: { value: THREE.Matrix4 };
  };
  /** Draws the height map from the finished boat (its root at rest). */
  bake(root: THREE.Object3D): void;
  /** Once a frame, after the boat has been moved. */
  follow(root: THREE.Object3D): void;
  dispose(): void;
}

/** One pass of a box blur over `radius` cells, along x (`stride` 1) or z (`stride` columns). */
function blurPass(
  from: Float32Array,
  to: Float32Array,
  columns: number,
  rows: number,
  radius: number,
  alongX: boolean,
): void {
  const lines = alongX ? rows : columns;
  const length = alongX ? columns : rows;
  const at = (line: number, k: number) => {
    const i = Math.min(length - 1, Math.max(0, k));
    return alongX ? line * columns + i : i * columns + line;
  };
  for (let line = 0; line < lines; line += 1) {
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) sum += from[at(line, k)] ?? 0;
    for (let k = 0; k < length; k += 1) {
      to[at(line, k)] = sum / (2 * radius + 1);
      sum += (from[at(line, k + radius + 1)] ?? 0) - (from[at(line, k - radius)] ?? 0);
    }
  }
}

/** Two box blurs in each direction: close to a round, soft blur. */
export function blurred(
  heights: Float32Array,
  columns: number,
  rows: number,
  radius: number,
): Float32Array {
  let a = Float32Array.from(heights);
  let b = new Float32Array(heights.length);
  for (const alongX of [true, false, true, false]) {
    blurPass(a, b, columns, rows, radius, alongX);
    [a, b] = [b, a];
  }
  return a;
}

/** Writes the highest point of a triangle into every cell of the grid whose centre it covers. */
export function rasterise(
  heights: Float32Array,
  columns: number,
  rows: number,
  cellM: number,
  origin: readonly [number, number],
  p: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3],
): void {
  const [a, b, c] = p;
  const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
  // A wall seen from above has no width: the surface on top of it is drawn by its own triangles.
  if (Math.abs(area) < 1e-9) return;
  const column = (x: number) => (x - origin[0]) / cellM - 0.5;
  const row = (z: number) => (z - origin[1]) / cellM - 0.5;
  const i0 = Math.max(0, Math.ceil(column(Math.min(a.x, b.x, c.x))));
  const i1 = Math.min(columns - 1, Math.floor(column(Math.max(a.x, b.x, c.x))));
  const j0 = Math.max(0, Math.ceil(row(Math.min(a.z, b.z, c.z))));
  const j1 = Math.min(rows - 1, Math.floor(row(Math.max(a.z, b.z, c.z))));
  for (let j = j0; j <= j1; j += 1) {
    const z = origin[1] + (j + 0.5) * cellM;
    for (let i = i0; i <= i1; i += 1) {
      const x = origin[0] + (i + 0.5) * cellM;
      const v = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area;
      const w = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
      if (v < 0 || w < 0 || v + w > 1) continue;
      const y = a.y + v * (b.y - a.y) + w * (c.y - a.y);
      const k = j * columns + i;
      if (y > (heights[k] ?? 0)) heights[k] = y;
    }
  }
}

export function createDeckShade(floorY: number): DeckShade {
  const s = SCENE.deckShade;
  const uniforms: DeckShade['uniforms'] = {
    uShadeMap: { value: null },
    uShadeBox: { value: new THREE.Vector4(0, 0, 1, 1) },
    uShadeFloor: { value: floorY },
    uBoatInverse: { value: new THREE.Matrix4() },
  };
  return {
    uniforms,
    bake(root) {
      root.updateMatrixWorld(true);
      const toBoat = root.matrixWorld.clone().invert();
      const meshes: THREE.Mesh[] = [];
      root.traverse((object) => {
        const id = (object.userData as { partId?: string }).partId ?? '';
        if (object instanceof THREE.Mesh && CASTERS.test(id)) meshes.push(object);
      });
      const box = new THREE.Box3();
      const own = new THREE.Box3();
      for (const mesh of meshes) box.union(own.setFromObject(mesh));
      if (box.isEmpty()) return;
      const columns = Math.ceil((box.max.x - box.min.x) / s.cellM) + 2 * s.borderCells;
      const rows = Math.ceil((box.max.z - box.min.z) / s.cellM) + 2 * s.borderCells;
      const origin = [
        box.min.x - s.borderCells * s.cellM,
        box.min.z - s.borderCells * s.cellM,
      ] as const;
      const heights = new Float32Array(columns * rows);
      const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
      const matrix = new THREE.Matrix4();
      for (const mesh of meshes) {
        matrix.multiplyMatrices(toBoat, mesh.matrixWorld);
        const position = mesh.geometry.getAttribute('position');
        const index = mesh.geometry.index;
        const count = index ? index.count : position.count;
        for (let i = 0; i + 2 < count; i += 3) {
          for (let k = 0; k < 3; k += 1) {
            const corner = p[k] as THREE.Vector3;
            corner
              .fromBufferAttribute(position, index ? index.getX(i + k) : i + k)
              .applyMatrix4(matrix);
          }
          rasterise(heights, columns, rows, s.cellM, origin, p);
        }
      }
      const near = blurred(heights, columns, rows, Math.round(s.nearM / s.cellM / 2));
      const far = blurred(heights, columns, rows, Math.round(s.farM / s.cellM / 2));
      const data = new Uint16Array(columns * rows * 4);
      for (let k = 0; k < columns * rows; k += 1) {
        data[k * 4] = THREE.DataUtils.toHalfFloat(near[k] ?? 0);
        data[k * 4 + 1] = THREE.DataUtils.toHalfFloat(far[k] ?? 0);
        data[k * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
      }
      const texture = new THREE.DataTexture(
        data,
        columns,
        rows,
        THREE.RGBAFormat,
        THREE.HalfFloatType,
      );
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
      uniforms.uShadeMap.value?.dispose();
      uniforms.uShadeMap.value = texture;
      uniforms.uShadeBox.value.set(
        origin[0],
        origin[1],
        1 / (columns * s.cellM),
        1 / (rows * s.cellM),
      );
      uniforms.uBoatInverse.value.copy(toBoat);
    },
    follow(root) {
      root.updateWorldMatrix(true, false);
      uniforms.uBoatInverse.value.copy(root.matrixWorld).invert();
    },
    dispose() {
      uniforms.uShadeMap.value?.dispose();
      uniforms.uShadeMap.value = null;
    },
  };
}
