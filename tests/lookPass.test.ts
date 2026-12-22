import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { marinaGeometry, yachtOutline } from '../src/model/marina';
import { buildLivery } from '../src/render3d/boat/livery';
import { createMaterials } from '../src/render3d/boat/materials';
import { blurred, rasterise } from '../src/render3d/boat/deckShade';
import { initialState, reduce } from '../src/app/store';
import { boat } from '../src/model/boat';
import { depthAt } from '../src/model/seabed';
import { bayOf } from '../src/model/area';
import { buildBayPlants } from '../src/render3d/bayPlants';
import { cloudTexture } from '../src/render3d/environment';
import { isSoftwareRenderer, wantsFullPicture } from '../src/render3d/graphicsPower';
import { plantShapes } from '../src/render3d/plantShapes';
import { harbourTexture, metreUvs } from '../src/render3d/harbourTextures';
import { closeYachtGeometry, deckHalfWidth } from '../src/render3d/closeYacht';
import { mooredYachtGeometry } from '../src/render3d/mooredYacht';
import { paintOf } from '../src/render3d/mooredYachts';
import harbourFile from '../content/areas/trogir-harbour.json';
import landFile from '../content/areas/trogir-land.json';
import { quayDistance, type RealHarbourData } from '../src/model/realHarbour';
import { promenadePlan } from '../src/render3d/promenade';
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

  it('a yacht seen from close by is as long and as wide as the one the model collides with', () => {
    for (const [lengthM, beamM] of [
      [12, 4],
      [15.5, 4.8],
    ] as const) {
      const half = deckHalfWidth(lengthM, beamM);
      for (const [x, z] of yachtOutline(lengthM, beamM))
        expect(half(x)).toBeCloseTo(Math.abs(z), 6);
      const shape = closeYachtGeometry(lengthM, beamM);
      const position = shape.getAttribute('position');
      const role = shape.getAttribute('role');
      const box = new THREE.Box3();
      for (let i = 0; i < position.count; i += 1) {
        expect(Number.isFinite(position.getX(i) + position.getY(i) + position.getZ(i))).toBe(true);
        // The hull's own paint.
        if (role.getX(i) === 1)
          box.expandByPoint(new THREE.Vector3().fromBufferAttribute(position, i));
      }
      expect(box.min.x).toBeCloseTo(0, 5);
      expect(box.max.x).toBeCloseTo(lengthM, 5);
      expect(box.max.z - box.min.z).toBeCloseTo(beamM, 1);
      expect(position.count / 3).toBeLessThan(9000);
    }
  });

  it('neighbours have different colours, and a yacht keeps hers', () => {
    const list = marinaGeometry('medium', 'busy').yachts;
    const paints = list.map(paintOf);
    expect(new Set(paints).size).toBeGreaterThan(4);
    expect(list.map(paintOf)).toEqual(paints);
  });

  it("the waterfront's things stand on the quay's land side, outside the houses and the castle", () => {
    const data = harbourFile as unknown as RealHarbourData;
    const { buildings } = landFile as unknown as { buildings: number[][] };
    const plan = promenadePlan(data, buildings);
    const things = [plan.bollards, plan.lamps, plan.benches, plan.planters, plan.tables];
    for (const list of things) expect(list.length).toBeGreaterThan(5);
    for (const thing of things.flat()) {
      const away = quayDistance(data, thing.eastM, thing.northM);
      expect(away).toBeGreaterThan(0.3);
      expect(away).toBeLessThan(17);
      for (const m of data.landmarks) {
        expect(Math.hypot(thing.eastM - m.eastM, thing.northM - m.northM)).toBeGreaterThan(
          m.widthM / 2,
        );
      }
    }
    expect(plan.walks.length).toBeGreaterThan(5);
    // The same every time.
    expect(promenadePlan(data, buildings)).toEqual(plan);
  });

  it('stone keeps its size: texture coordinates are metres on every face', () => {
    const uv = metreUvs(new THREE.BoxGeometry(10, 2, 30)).getAttribute('uv');
    const us = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
    expect(Math.max(...us) - Math.min(...us)).toBeCloseTo(30, 5);
    expect(harbourTexture('stone')).toBe(harbourTexture('stone'));
  });
});

describe('the finished stern and the flag', () => {
  const materials = createMaterials('high');

  it('is drawn at High detail only', () => {
    expect(buildLivery(materials, 'low').objects).toHaveLength(0);
    expect(buildLivery(materials, 'high').objects.length).toBeGreaterThan(3);
  });

  it('the flag streams away from the wind and hangs in a calm', () => {
    const livery = buildLivery(materials, 'high');
    const flag = livery.objects.find((o) => o.name === 'flag') as THREE.Mesh;
    const centre = () => {
      flag.geometry.computeBoundingBox();
      return flag.geometry.boundingBox?.getCenter(new THREE.Vector3()) ?? new THREE.Vector3();
    };
    const { footX, z } = boat.modelDetail.flag;
    livery.update(90, 20, 0); // from starboard (+z): the cloth lies to port of the staff
    expect(centre().z).toBeLessThan(z - 0.2);
    livery.update(-90, 20, 0);
    expect(centre().z).toBeGreaterThan(z + 0.2);
    livery.update(0, 20, 0);
    expect(centre().x).toBeLessThan(footX - 0.3);
    const streaming = centre().y;
    livery.update(0, 0, 0);
    expect(centre().y).toBeLessThan(streaming - 0.1);
  });
});

describe('the shores', () => {
  it('every plant is 1 high or a little less and stands on the ground', () => {
    const { material, ...shapes } = plantShapes(false);
    expect(material.vertexColors).toBe(true);
    for (const shape of Object.values(shapes) as THREE.BufferGeometry[]) {
      shape.computeBoundingBox();
      const box = shape.boundingBox as THREE.Box3;
      expect(box.min.y).toBeGreaterThan(-0.2);
      expect(box.min.y).toBeLessThan(0.2);
      expect(box.max.y).toBeGreaterThan(0.8);
      expect(box.max.y).toBeLessThan(1.25);
    }
  });

  it("the bay's plants and houses stand on land, clear of the shore rings, and a tap goes through", () => {
    const plants = buildBayPlants();
    const there = reduce(initialState({}), { type: 'goToPlace', place: 'bay' });
    plants.update({ ...there, settings: { ...there.settings, detail: 'low' } });
    expect(plants.object.visible).toBe(false);
    expect(plants.object.children).toHaveLength(0);
    plants.update({ ...there, settings: { ...there.settings, detail: 'high' } });
    expect(plants.object.visible).toBe(true);
    const matrix = new THREE.Matrix4();
    const at = new THREE.Vector3();
    let count = 0;
    for (const mesh of plants.object.children as THREE.InstancedMesh[]) {
      expect(mesh.userData.noPick).toBe(true);
      for (let i = 0; i < mesh.count; i += 1) {
        mesh.getMatrixAt(i, matrix);
        at.setFromMatrixPosition(matrix);
        expect(depthAt(at.z, at.x)).toBeLessThan(0);
        for (const [east, north] of bayOf().rings) {
          expect(Math.hypot(at.z - east, at.x - north)).toBeGreaterThan(4);
        }
        count += 1;
      }
    }
    expect(count).toBeGreaterThan(1000);
  });

  it('clouds stand above the horizon and are lit from above', () => {
    const { data, width, height } = cloudTexture().image as {
      data: Uint8Array;
      width: number;
      height: number;
    };
    let below = 0;
    let cloudy = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const alpha = data[(y * width + x) * 4 + 3] ?? 0;
        if (y < height / 2) below = Math.max(below, alpha);
        else if (alpha > 200) cloudy += 1;
      }
    }
    expect(below).toBe(0);
    expect(cloudy).toBeGreaterThan(1000);
  });
});

describe('the plainer picture without a graphics chip', () => {
  it('knows a processor-drawn picture from a graphics chip, and fx=1 asks for the full picture', () => {
    expect(
      isSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)'),
    ).toBe(true);
    expect(isSoftwareRenderer('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(true);
    expect(isSoftwareRenderer('Adreno (TM) 750')).toBe(false);
    expect(isSoftwareRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)')).toBe(false);
    expect(wantsFullPicture('?detail=high&fx=1')).toBe(true);
    expect(wantsFullPicture('?detail=high')).toBe(false);
  });
});
