import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { marinaGeometry, yachtOutline } from '../src/model/marina';
import { blurred, rasterise } from '../src/render3d/boat/deckShade';
import { harbourTexture, metreUvs } from '../src/render3d/harbourTextures';
import { mooredYachtGeometry } from '../src/render3d/mooredYacht';
import { SCENE } from '../src/render3d/sceneConfig';
import { foamTexture, waterUniforms } from '../src/render3d/waterShading';

describe('deck shade: the height map', () => {
  it('writes the highest surface into the cells a triangle covers and leaves the others', () => {
    const heights = new Float32Array(16);
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    rasterise(heights, 4, 4, 1, [0, 0], [v(0, 2, 0), v(4, 2, 0), v(0, 2, 4)]);
    rasterise(heights, 4, 4, 1, [0, 0], [v(0, 1, 0), v(4, 1, 0), v(0, 1, 4)]);
    expect(heights[0]).toBeCloseTo(2, 6);
    expect(heights[15]).toBe(0);
  });

  it('blurs without changing a flat floor or making a step higher', () => {
    const flat = new Float32Array(64).fill(1.5);
    for (const h of blurred(flat, 8, 8, 2)) expect(h).toBeCloseTo(1.5, 5);
    const step = Float32Array.from({ length: 64 }, (_, i) => (i % 8 < 4 ? 0 : 1));
    const soft = blurred(step, 8, 8, 1);
    expect(Math.max(...soft)).toBeLessThanOrEqual(1 + 1e-6);
    expect(soft[3]).toBeGreaterThan(0);
    expect(soft[4]).toBeLessThan(1);
  });
});

describe('water foam', () => {
  it('the foam has both holes and walls', () => {
    const data = foamTexture().image.data as Uint8Array;
    const web = Array.from({ length: data.length / 4 }, (_, i) => data[i * 4] ?? 0);
    const mean = web.reduce((sum, a) => sum + a, 0) / web.length;
    expect(Math.min(...web.slice(0, 5000))).toBeLessThan(60);
    expect(Math.max(...web.slice(0, 5000))).toBeGreaterThan(170);
    expect(mean).toBeGreaterThan(40);
    expect(mean).toBeLessThan(200);
  });

  it('the map round the hull is negative in the middle of the boat and positive at its edge', () => {
    const map = waterUniforms(new THREE.Texture()).uHullMap?.value as THREE.DataTexture;
    const { width } = map.image as { width: number };
    const data = map.image.data as unknown as Uint16Array;
    const at = (i: number, j: number) =>
      THREE.DataUtils.fromHalfFloat(data[(j * width + i) * 4] ?? 0);
    expect(at(Math.floor(width / 2), 0)).toBeLessThan(0);
    expect(at(0, 0)).toBeGreaterThan(0);
    expect(at(Math.floor(width / 2), 47)).toBeGreaterThan(0);
  });
});

describe('moored yachts and the harbour', () => {
  it('every hull keeps the length and the beam the model collides with, in every paint', () => {
    for (const { lengthM, beamM } of marinaGeometry('medium', 'busy').yachts) {
      for (const paint of SCENE.harbour.yacht.paints) {
        const position = mooredYachtGeometry(lengthM, beamM, paint).getAttribute('position');
        const box = new THREE.Box3();
        for (let i = 0; i < position.count; i += 1) {
          if (position.getY(i) > SCENE.harbour.hullAboveM + 1e-6) continue;
          box.expandByPoint(new THREE.Vector3().fromBufferAttribute(position, i));
        }
        const z = yachtOutline(lengthM, beamM).map((p) => p[1]);
        expect(box.min.x).toBeCloseTo(0, 5);
        expect(box.max.x).toBeCloseTo(lengthM, 5);
        expect(box.min.z).toBeCloseTo(Math.min(...z), 5);
        expect(box.max.z).toBeCloseTo(Math.max(...z), 5);
      }
    }
  });

  it('stone keeps its size: texture coordinates are metres on every face', () => {
    const uv = metreUvs(new THREE.BoxGeometry(10, 2, 30)).getAttribute('uv');
    const us = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
    expect(Math.max(...us) - Math.min(...us)).toBeCloseTo(30, 5);
    expect(harbourTexture('stone')).toBe(harbourTexture('stone'));
  });
});
