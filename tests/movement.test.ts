import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/app/store';
import { parseUrlState } from '../src/app/urlState';
import { marinaOf } from '../src/model/area';
import { buildGulls } from '../src/render3d/gulls';
import { SCENE } from '../src/render3d/sceneConfig';
import { buildSpray, sprayRate } from '../src/render3d/spray';
import { strollerGeometry, strolls } from '../src/render3d/strollers';

describe('spray at the bow', () => {
  it('none when slow, more with speed, most when the bow falls', () => {
    expect(sprayRate(2, 1)).toBe(0);
    expect(sprayRate(6, 0)).toBeGreaterThan(0);
    expect(sprayRate(8, 0)).toBeGreaterThan(sprayRate(6, 0));
    expect(sprayRate(8, 0.8)).toBeGreaterThan(3 * sprayRate(8, 0));
    // A rising bow throws no more than her speed does.
    expect(sprayRate(8, -1)).toBe(sprayRate(8, 0));
  });

  it('flies while she sails fast, stands still on Pause and is gone after a jump in time', () => {
    const store = createStore(parseUrlState('?wd=60&ws=22&sea=coastal'));
    const spray = buildSpray();
    const holder = new THREE.Group();
    const draw = () => spray.update(store.getState(), holder, () => 0, 1);
    for (let i = 0; i < 20; i += 1) {
      store.dispatch({ type: 'step', dt: 0.1 });
      draw();
    }
    expect(spray.object.visible).toBe(true);
    const seen = () => [
      spray.object.geometry.drawRange.count,
      ...(spray.object.geometry.getAttribute('position').array as Float32Array).slice(0, 30),
    ];
    const before = seen();
    draw();
    expect(seen()).toEqual(before);
    const state = store.getState();
    spray.update({ ...state, rig: { ...state.rig, timeS: 0 } }, holder, () => 0, 1);
    expect(spray.object.visible).toBe(false);
  });
});

describe('gulls', () => {
  it('circle clear of the deck, keep to the compass and are gone at night', () => {
    const gulls = buildGulls();
    const matrix = new THREE.Matrix4();
    const at = new THREE.Vector3();
    for (const timeS of [0, 13, 200]) {
      gulls.update(timeS, 90, 0);
      expect(gulls.object.rotation.y).toBeCloseTo(Math.PI / 2, 9);
      for (let i = 0; i < gulls.object.count; i += 1) {
        gulls.object.getMatrixAt(i, matrix);
        expect(at.setFromMatrixPosition(matrix).y).toBeGreaterThan(4);
      }
    }
    gulls.update(0, 0, 1);
    expect(gulls.object.visible).toBe(false);
  });
});

describe('people on the quay', () => {
  const m = marinaOf();
  const list = strolls(m.quayFaceNorthM, m.westEndEastM, m.eastEndEastM);

  it('stay on the quay and the paving, clear of the edge, the houses, the lamps and the benches', () => {
    const c = SCENE.motion.strollers;
    expect(list).toHaveLength(c.walkers + 2 * c.pairs);
    const south = Math.min(...m.buildings.map(([, north, , depth]) => north - depth / 2));
    for (const s of list) {
      const inset = s.northM - m.quayFaceNorthM;
      expect(inset).toBeGreaterThan(4);
      expect(s.northM).toBeLessThan(south - 1);
      expect(s.startEastM).toBeGreaterThan(m.westEndEastM);
      expect(s.startEastM + s.lengthM).toBeLessThan(m.eastEndEastM);
      if (s.speedMps > 0) {
        expect(Math.abs(inset - SCENE.harbour.lamp.insetM)).toBeGreaterThan(0.6);
        expect(Math.abs(inset - SCENE.harbour.furniture.bench.insetM)).toBeGreaterThan(0.8);
      }
    }
  });

  it('a person is 1 high, stands on the ground and costs few triangles', () => {
    const geometry = strollerGeometry();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox as THREE.Box3;
    expect(box.min.y).toBeCloseTo(0, 2);
    expect(box.max.y).toBeGreaterThan(0.97);
    expect(box.max.y).toBeLessThan(1.05);
    expect(geometry.getAttribute('position').count / 3).toBeLessThan(700);
  });
});
