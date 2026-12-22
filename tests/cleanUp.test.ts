import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { boat } from '../src/model/boat';
import { initialBoat } from '../src/model/motion';
import { ropeBinBox } from '../src/model/ropeBin';
import { buildBoat } from '../src/render3d/boat';
import { SCENE } from '../src/render3d/sceneConfig';
import { useSmoothShadows } from '../src/render3d/shadowFilter';
import { buildWake } from '../src/render3d/wake';

describe('small flaws seen close up', () => {
  it('shadow edges are softened without a dot pattern (fails if three.js changes that code)', () => {
    expect(useSmoothShadows()).toBe(true);
    const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
    expect(chunk).toContain('shadow /= 144.0;');
    // The sun's shadow only: the code for lamps with shadows (none here) keeps its own.
    const from = chunk.indexOf('float getShadow( sampler2DShadow');
    const sun = chunk.slice(from, chunk.indexOf('#elif', from));
    expect(sun).toContain('shadow /= 144.0;');
    expect(sun).not.toContain('interleavedGradientNoise(');
    // Asked for twice, it is put in once.
    expect(useSmoothShadows()).toBe(true);
    expect(THREE.ShaderChunk.shadowmap_pars_fragment).toBe(chunk);
  });

  it('the foam behind her thins out at both ends of its trail', () => {
    const wake = buildWake();
    const state = initialBoat();
    for (let i = 0; i <= 20; i += 1) {
      wake.update(
        { boat: { ...state, mode: 'sailing', speedMps: 3, northM: 0.75 * i, headingDeg: 0 } },
        0.25 * i,
        () => 0,
      );
    }
    const toEnd = wake.object.geometry.getAttribute('toEnd');
    // The transom itself, then the 21 kept positions.
    const ends = Array.from({ length: 22 }, (_, i) => toEnd.getX(i * 2));
    expect(ends[0]).toBe(0);
    expect(ends.at(-1)).toBeCloseTo(0, 6);
    expect(Math.max(...ends)).toBeGreaterThan(SCENE.wake.endM);
  });

  it('the side deck begins under the rope boxes, not flush with their inner face', () => {
    const bin = ropeBinBox(1);
    buildBoat().root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.partId !== 'part_deck') return;
      const p = o.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i += 1) {
        if (p.getX(i) < bin.frontX - 0.01 && p.getX(i) > boat.hull.transomX - 0.01) {
          expect(Math.abs(p.getZ(i))).toBeGreaterThan(Math.abs(bin.innerZ) + 0.1);
        }
      }
    });
  });
});
