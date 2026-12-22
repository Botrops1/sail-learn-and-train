import * as THREE from 'three';
import { seededRandom } from './boat/textures';
import { SCENE } from './sceneConfig';

/**
 * Drawn-by-code patterns of the harbour's flat surfaces: stone blocks for the quay and the moles,
 * paving for the land behind it, planks for the pontoon. White with darker joints, so a material's
 * own colour tints them. Made from typed arrays (no image files), once each.
 */

interface Pattern {
  /** One tile, metres: along u and along v. */
  tileM: readonly [number, number];
  /** Blocks in a tile along u and along v; every other row is shifted by half a block. */
  blocks: readonly [number, number];
  /** Joint width, texels, and its shade (0 … 1). */
  jointTexels: number;
  jointShade: number;
  /** How much the blocks differ from each other, and the grain within one. */
  spread: number;
  grain: number;
}

const made = new Map<string, THREE.DataTexture>();

export function harbourTexture(name: keyof typeof SCENE.harbourTextures): THREE.DataTexture {
  const found = made.get(name);
  if (found) return found;
  const p: Pattern = SCENE.harbourTextures[name];
  const size = 128;
  const random = seededRandom(name.length * 977);
  const [columns, rows] = p.blocks;
  const shades = Array.from({ length: columns * rows }, () => 1 - p.spread * random());
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const row = Math.floor((y / size) * rows);
    const inRow = y - Math.floor((row * size) / rows);
    const shift = row % 2 === 0 ? 0 : 0.5;
    for (let x = 0; x < size; x += 1) {
      const across = ((x / size) * columns + shift) % columns;
      const column = Math.floor(across);
      const inColumn = (across - column) * (size / columns);
      const joint = inRow < p.jointTexels || (columns > 1 && inColumn < p.jointTexels);
      const block = shades[row * columns + column] ?? 1;
      const shade = joint ? p.jointShade : block * (1 - p.grain * random());
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(255 * shade);
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(1 / p.tileM[0], 1 / p.tileM[1]);
  texture.needsUpdate = true;
  made.set(name, texture);
  return texture;
}

/**
 * Texture coordinates in metres for a box-shaped geometry (positions in metres, flat normals):
 * each face takes the two axes it lies in, so blocks keep their size whatever the box's.
 */
export function metreUvs<T extends THREE.BufferGeometry>(geometry: T): T {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i))];
    uv[i * 2] = nx > 0.5 || ny > 0.5 ? z : x;
    uv[i * 2 + 1] = ny > 0.5 ? x : y;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}
