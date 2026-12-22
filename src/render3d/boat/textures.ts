import * as THREE from 'three';
import { SCENE } from '../sceneConfig';

/**
 * Procedural textures for the boat (M3b): teak planking, non-slip deck pattern, sailcloth
 * seams. Made from typed arrays (no canvas, no image files), so they also build in tests and
 * carry no licence questions. Each is made once and shared.
 */

/** Small deterministic random generator (mulberry32), so every build looks the same. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dataTexture(
  data: Uint8Array,
  width: number,
  height: number,
  colorSpace: THREE.ColorSpace,
): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, width, height);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.colorSpace = colorSpace;
  texture.needsUpdate = true;
  return texture;
}

let teak: THREE.DataTexture | undefined;

/**
 * Teak planks with black caulking. u runs along the planks (fore and aft), v across them; one
 * tile is `SCENE.textures.teak.tileLengthM` long and `planksPerTile` planks wide.
 */
export function teakTexture(): THREE.DataTexture {
  if (teak) return teak;
  const t = SCENE.textures.teak;
  const width = 512;
  const height = 128;
  const random = seededRandom(508);
  const base = new THREE.Color(t.color);
  const caulk = new THREE.Color(t.caulkColor);
  const plankTexels = height / t.planksPerTile;
  const planks = Array.from({ length: t.planksPerTile }, () => ({
    shade: 1 + (random() - 0.5) * t.plankShadeVariation,
    joint: Math.floor(random() * width),
    grain: random() * 100,
  }));
  const data = new Uint8Array(width * height * 4);
  const colour = new THREE.Color();
  const srgb = { r: 0, g: 0, b: 0 };
  for (let y = 0; y < height; y += 1) {
    const plank = planks[Math.floor(y / plankTexels)] ?? planks[0];
    const inPlank = y % plankTexels;
    for (let x = 0; x < width; x += 1) {
      const atJoint = plank && Math.abs(x - plank.joint) < 2;
      const seam = inPlank < t.caulkTexels || atJoint;
      if (seam) colour.copy(caulk);
      else {
        // Grain: thin streaks along the plank.
        const g = plank?.grain ?? 0;
        const streak =
          0.5 * Math.sin((inPlank + g) * 1.7 + Math.sin(x * 0.02 + g) * 1.5) +
          0.5 * Math.sin((inPlank * 0.6 + g) * 3.1 + x * 0.004);
        const shade = (plank?.shade ?? 1) * (1 + t.grainStrength * streak);
        colour.copy(base).multiplyScalar(shade);
      }
      const i = (y * width + x) * 4;
      colour.getRGB(srgb, THREE.SRGBColorSpace);
      data[i] = Math.round(Math.min(1, srgb.r) * 255);
      data[i + 1] = Math.round(Math.min(1, srgb.g) * 255);
      data[i + 2] = Math.round(Math.min(1, srgb.b) * 255);
      data[i + 3] = 255;
    }
  }
  teak = dataTexture(data, width, height, THREE.SRGBColorSpace);
  return teak;
}

let nonSlip: THREE.DataTexture | undefined;

/** Non-slip deck: a grid of small raised dots, as a bump map. One tile = `tileM` square. */
export function nonSlipTexture(): THREE.DataTexture {
  if (nonSlip) return nonSlip;
  const size = 64;
  const dots = SCENE.textures.nonSlip.dotsPerTile;
  const cell = size / dots;
  const radius = cell * 0.32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x % cell) - cell / 2 + 0.5;
      const dy = (y % cell) - cell / 2 + 0.5;
      const d = Math.hypot(dx, dy);
      const value = d < radius ? 255 : Math.max(0, 255 * (1 - (d - radius) / 1.5));
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(value);
      data[i + 3] = 255;
    }
  }
  nonSlip = dataTexture(data, size, size, THREE.NoColorSpace);
  return nonSlip;
}

let seams: THREE.DataTexture | undefined;

/**
 * Sailcloth: white with a faint double-stitched seam at the bottom of each tile (v) and a
 * very slight weave. The sail mesh's v runs up the sail, so seams are horizontal panels.
 */
export function sailSeamTexture(): THREE.DataTexture {
  if (seams) return seams;
  const width = 4;
  const height = 64;
  const s = SCENE.textures.sail;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const seam = y < 2 || y === 4;
    const value = seam ? s.seamShade : 1;
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(255 * value);
      data[i + 3] = 255;
    }
  }
  seams = dataTexture(data, width, height, THREE.SRGBColorSpace);
  return seams;
}

interface Plait {
  /** 0 deep between two strands … 1 on top of one. */
  height: number;
  /** On one of the dark strands that wind round the rope. */
  marked: boolean;
}

/**
 * The plaited surface of a rope: two sets of strands that wind round it to the left and to the
 * right and pass over and under each other. `u` along (0 … 1: `stripePeriodM`), `v` round it.
 */
function plait(u: number, v: number): Plait {
  const { along, around, marked } = SCENE.ropes.plait;
  const a = along * u + around * v;
  const b = along * u - around * v;
  const across = (x: number) => Math.sin(Math.PI * (x - Math.floor(x)));
  // The strands take turns on top, as in a chequerboard.
  const first = (Math.floor(a) + Math.floor(b)) % 2 === 0;
  const [over, length] = first ? [across(a), across(b)] : [across(b), across(a)];
  const strand = ((Math.floor(a) % around) + around) % around;
  return { height: over * (0.5 + 0.5 * length), marked: first && strand < marked };
}

const ropeTextures: { colour?: THREE.DataTexture; normal?: THREE.DataTexture } = {};

/** A light rope, darker between its strands, with dark strands that wind round it (times the rope's colour). */
export function ropeColourTexture(): THREE.DataTexture {
  const c = SCENE.ropes.plait;
  const [width, height] = c.texels;
  const data = new Uint8Array(width * height * 4);
  for (let k = 0; k < height; k += 1) {
    for (let i = 0; i < width; i += 1) {
      const p = plait((i + 0.5) / width, (k + 0.5) / height);
      const value = (1 - c.shade * (1 - p.height)) * (p.marked ? c.markedShade : 1);
      data.fill(Math.round(255 * value), (k * width + i) * 4, (k * width + i) * 4 + 3);
      data[(k * width + i) * 4 + 3] = 255;
    }
  }
  return (ropeTextures.colour ??= dataTexture(data, width, height, THREE.NoColorSpace));
}

/** M60: the same plait as a normal map (High only). */
export function braidNormalTexture(): THREE.DataTexture {
  const { texels, strength } = SCENE.ropes.plait;
  const [width, height] = texels;
  const at = (i: number, k: number) => plait((i + 0.5) / width, (k + 0.5) / height).height;
  const data = new Uint8Array(width * height * 4);
  const n = new THREE.Vector3();
  for (let k = 0; k < height; k += 1) {
    for (let i = 0; i < width; i += 1) {
      n.set(
        (-strength * (at(i + 1, k) - at(i - 1, k))) / 2,
        (-strength * (at(i, k + 1) - at(i, k - 1))) / 2,
        1,
      ).normalize();
      const o = (k * width + i) * 4;
      data[o] = Math.round((n.x + 1) * 127.5);
      data[o + 1] = Math.round((n.y + 1) * 127.5);
      data[o + 2] = Math.round((n.z + 1) * 127.5);
      data[o + 3] = 255;
    }
  }
  return (ropeTextures.normal ??= dataTexture(data, width, height, THREE.NoColorSpace));
}
