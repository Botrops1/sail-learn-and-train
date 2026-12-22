import * as THREE from 'three';
import { seededRandom } from './boat/textures';
import { SCENE } from './sceneConfig';

/**
 * Clouds and water ripples (M3b, M18), procedural: no image files. The cloud texture is drawn
 * by the sky dome; the water gets a tiling ripple normal map.
 */

/**
 * The clouds (M18; puffy since the look pass): an equirectangular RGBA texture. Alpha is the cloud
 * amount (0 below the horizon), red how brightly it is lit (white tops, shaded flat bases). Each
 * cloud is a heap of round puffs on a level base; far ones lie low and small. The sky dome
 * (`skyDome.ts`) colours and places it.
 */
export function cloudTexture(): THREE.DataTexture {
  const { width, height, clouds } = SCENE.sky;
  const random = seededRandom(2018);
  const alpha = new Float32Array(width * height);
  const light = new Float32Array(width * height);
  /** How far the nearest puff so far stands out of the sky, per pixel (the front one is drawn). */
  const front = new Float32Array(width * height).fill(-1);
  const perRad = width / (2 * Math.PI);
  for (let n = 0; n < clouds.count; n += 1) {
    // Low clouds are far away: smaller and flatter; a few big ones stand higher up.
    const high = Math.pow(random(), 1.8);
    const baseEl = clouds.lowestRad + high * clouds.spreadRad;
    const size = clouds.sizeRad * (0.35 + 0.9 * high) * (0.7 + 0.6 * random());
    const azimuth = ((n + 0.7 * random()) / clouds.count) * 2 * Math.PI;
    const puffs = 7 + Math.floor(random() * 8);
    const cosEl = Math.cos(baseEl);
    for (let k = 0; k < puffs; k += 1) {
      // Along the base −1 … 1; the heap is highest near its middle.
      const along = -1 + (2 * (k + 0.2 + 0.6 * random())) / puffs;
      const heap = Math.sqrt(Math.max(0, 1 - along * along));
      const radius = size * (0.16 + 0.3 * heap * (0.6 + 0.4 * random()));
      const el = baseEl + radius * 0.35 + size * 0.42 * heap * random();
      const az = azimuth + (along * size) / cosEl;
      const cx = az * perRad;
      const cy = (el / Math.PI + 0.5) * height;
      const ry = radius * perRad;
      const rx = ry / cosEl;
      const baseY = (baseEl / Math.PI + 0.5) * height;
      const depth = random() * 0.35;
      for (let y = Math.max(Math.ceil(height / 2), Math.floor(cy - ry)); y <= cy + ry; y += 1) {
        if (y >= height) break;
        for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) {
          const dx = (x + 0.5 - cx) / rx;
          const dy = (y + 0.5 - cy) / ry;
          const d2 = dx * dx + dy * dy;
          if (d2 >= 1) continue;
          const stand = Math.sqrt(1 - d2);
          // A level, soft base.
          const base = THREE.MathUtils.smoothstep(y - baseY, -0.5, Math.max(2, ry * 0.35));
          const amount = THREE.MathUtils.smoothstep(stand, 0.05, 0.75) * base;
          const i = y * width + (((x % width) + width) % width);
          alpha[i] = 1 - (1 - (alpha[i] ?? 0)) * (1 - amount);
          if (amount > 0.02 && stand + depth > (front[i] ?? -1)) {
            const lit = 0.6 + 0.34 * dy + 0.14 * stand + 0.16 * Math.min(1, (y - baseY) / (3 * ry));
            const blend = front[i] === -1 ? 1 : THREE.MathUtils.smoothstep(amount, 0, 0.6);
            light[i] = (light[i] ?? 0) * (1 - blend) + Math.min(1, lit) * blend;
            front[i] = stand + depth;
          }
        }
      }
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const value = Math.round(255 * Math.min(1, Math.max(0, light[i] ?? 0)));
    data[i * 4] = value;
    data[i * 4 + 1] = value;
    data[i * 4 + 2] = value;
    data[i * 4 + 3] = Math.round(255 * (alpha[i] ?? 0));
  }
  const texture = new THREE.DataTexture(data, width, height);
  texture.colorSpace = THREE.NoColorSpace;
  texture.flipY = false;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** Ripples: a tileable normal map from a few crossing wave trains. */
export function rippleNormalMap(): THREE.DataTexture {
  const size = 256;
  const random = seededRandom(73);
  // Integer wave numbers keep the pattern tileable.
  const waves = Array.from({ length: 9 }, () => {
    const kx = Math.round((random() - 0.5) * 16);
    const ky = Math.round((random() - 0.5) * 16) || 3;
    return { kx, ky, amplitude: 1 / Math.hypot(kx, ky), phase: random() * 2 * Math.PI };
  });
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let dx = 0;
      let dy = 0;
      for (const w of waves) {
        const arg = (2 * Math.PI * (w.kx * x + w.ky * y)) / size + w.phase;
        const slope = w.amplitude * Math.cos(arg);
        dx += slope * w.kx;
        dy += slope * w.ky;
      }
      const normal = new THREE.Vector3(-dx * 0.08, -dy * 0.08, 1).normalize();
      const i = (y * size + x) * 4;
      data[i] = Math.round((normal.x * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((normal.y * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((normal.z * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}
