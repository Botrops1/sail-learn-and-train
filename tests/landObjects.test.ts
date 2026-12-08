import { describe, expect, it } from 'vitest';
import landFile from '../content/areas/trogir-land.json';
import trogirFile from '../content/areas/trogir.json';
import {
  buildingHeight,
  fromGeojson,
  joinOuterWays,
  landKindOf,
  orientedBox,
} from '../scripts/area/land.mjs';
import type { AreaData } from '../src/model/area';
import {
  gridGround,
  inFlatRing,
  LAND,
  landObjectsNear,
  type RealLandData,
} from '../src/model/landObjects';
import { coastIndex, type RealAreaData } from '../src/model/realArea';
import { depthAt } from '../src/model/seabed';

/** PHASE_REAL_AREA_SPEC 7b.6: the land objects' placement (pure) and the build script's steps. */

const empty = (): RealLandData => ({
  id: 'test-land',
  credits: [],
  fetched: '2026-12-07',
  buildingsFields: [],
  buildings: [],
  areas: { wood: [], scrub: [], orchard: [], rock: [] },
  trees: [],
});
const square = (e: number, n: number, half: number) => [
  e - half,
  n - half,
  e + half,
  n - half,
  e + half,
  n + half,
  e - half,
  n + half,
];
const flatLand = (h: number) => () => h;
const centre = { eastM: 0, northM: 0 };

describe('gridGround', () => {
  // 3 × 3 vertices, 10 m apart, from (0, 0): heights row-major from the south-west corner.
  const rect = { west: 0, east: 20, south: 0, north: 20 };
  const heights = [0, 1, 2, 10, 11, 12, 20, 21, 22];
  const ground = gridGround(rect, 10, 3, heights);
  it('gives the vertex heights at the vertices', () => {
    expect(ground(0, 0)).toBeCloseTo(0);
    expect(ground(20, 0)).toBeCloseTo(2);
    expect(ground(10, 10)).toBeCloseTo(11);
    expect(ground(20, 20)).toBeCloseTo(22);
  });
  it('interpolates over the mesh triangles and holds the edge outside', () => {
    expect(ground(5, 0)).toBeCloseTo(0.5);
    expect(ground(0, 5)).toBeCloseTo(5);
    expect(ground(7.5, 7.5)).toBeCloseTo(8.25);
    expect(ground(-50, 0)).toBeCloseTo(0);
    expect(ground(99, 99)).toBeCloseTo(22);
  });
});

describe('landObjectsNear', () => {
  it('puts nothing on water or on the beach', () => {
    const o = landObjectsNear(empty(), centre, 14, flatLand(LAND.minGroundM - 0.1));
    expect(o.trees.length + o.cypresses.length + o.bushes.length + o.stones.length).toBe(0);
  });

  it('scatters sparse objects on open land, within the reach', () => {
    const o = landObjectsNear(empty(), centre, 14, flatLand(5));
    const all = [...o.trees, ...o.cypresses, ...o.bushes, ...o.stones];
    const cells = (Math.PI * LAND.reachM ** 2) / 14 ** 2;
    const odds = LAND.odds.open;
    expect(all.length / cells).toBeGreaterThan((odds.tree + odds.bush + odds.stone) * 0.85);
    expect(all.length / cells).toBeLessThan((odds.tree + odds.bush + odds.stone) * 1.15);
    for (const t of all) {
      expect(Math.hypot(t.eastM, t.northM)).toBeLessThanOrEqual(LAND.reachM);
      expect(t.baseM).toBe(5);
    }
  });

  it('is the same at a point whatever the centre (seeded by the cell)', () => {
    const a = landObjectsNear(empty(), centre, 14, flatLand(5));
    const b = landObjectsNear(empty(), { eastM: 250, northM: -250 }, 14, flatLand(5));
    const key = (t: { eastM: number; northM: number; sizeM: number }) =>
      `${t.eastM.toFixed(3)},${t.northM.toFixed(3)},${t.sizeM.toFixed(3)}`;
    const inBoth = (t: { eastM: number; northM: number }) =>
      Math.hypot(t.eastM, t.northM) < 500 && Math.hypot(t.eastM - 250, t.northM + 250) < 500;
    const ka = a.bushes.filter(inBoth).map(key).sort();
    const kb = b.bushes.filter(inBoth).map(key).sort();
    expect(ka.length).toBeGreaterThan(100);
    expect(kb).toEqual(ka);
  });

  it('follows the land kind: woods are trees, bare rock is stones', () => {
    const land = empty();
    land.areas.wood.push(square(-300, 0, 150));
    land.areas.rock.push(square(300, 0, 150));
    const o = landObjectsNear(land, centre, 14, flatLand(5));
    const inside = (ring: number[]) => (t: { eastM: number; northM: number }) =>
      inFlatRing(ring, t.eastM, t.northM);
    const wood = inside(square(-300, 0, 140));
    const rock = inside(square(300, 0, 140));
    const woodTrees =
      o.trees.filter(wood).length + o.cypresses.filter(wood).length + o.pines.filter(wood).length;
    expect(woodTrees).toBeGreaterThan(
      3 * (o.bushes.filter(wood).length + o.stones.filter(wood).length),
    );
    expect(o.stones.filter(rock).length).toBeGreaterThan(
      2.5 * (o.trees.filter(rock).length + o.bushes.filter(rock).length),
    );
    // About a sixth of the woods' trees are cypresses (LAND.cypressShare).
    const share = o.cypresses.filter(wood).length / woodTrees;
    expect(share).toBeGreaterThan(LAND.cypressShare * 0.6);
    expect(share).toBeLessThan(LAND.cypressShare * 1.4);
  });

  it('stands a building on its lowest corner and clears plants round it', () => {
    const land = empty();
    // 20 m long east–west, 10 m wide, 6 m high, at (100, 50); ground rises 0.1 m per metre east.
    land.buildings.push([100, 50, 20, 10, 0, 6], [300, 0, 30, 20, 45, 12]);
    land.areas.scrub.push(square(100, 50, 200));
    const slope = (e: number) => 5 + 0.1 * e;
    const o = landObjectsNear(land, centre, 14, (e) => slope(e));
    const b = o.buildings.find((x) => x.eastM === 100);
    expect(b).toBeDefined();
    expect(b?.baseM).toBeCloseTo(slope(90) - LAND.sinkM);
    expect(b?.topM).toBeCloseTo(slope(100) + 6);
    expect(b?.big).toBe(false);
    expect(o.buildings.find((x) => x.eastM === 300)?.big).toBe(true);
    const all = [...o.trees, ...o.cypresses, ...o.bushes, ...o.stones];
    for (const t of all) {
      const near =
        Math.abs(t.eastM - 100) < 10 + LAND.buildingClearM &&
        Math.abs(t.northM - 50) < 5 + LAND.buildingClearM;
      expect(near).toBe(false);
    }
  });

  it('lays stones along the coast, from the water’s edge onto the land', () => {
    // An island 200 m square round (0, 0); ground falls to the water at its edge.
    const ring = square(0, 0, 100);
    const ground = (e: number, n: number) => 0.3 * (100 - Math.max(Math.abs(e), Math.abs(n)));
    const o = landObjectsNear(empty(), centre, 14, () => -5, [ring]);
    expect(o.stones).toHaveLength(0); // all water: no ground for a stone
    // The coast's stones are those the same land without its coast does not have.
    const scattered = new Set(
      landObjectsNear(empty(), centre, 14, ground).stones.map((t) => `${t.eastM},${t.northM}`),
    );
    const s = landObjectsNear(empty(), centre, 14, ground, [ring]).stones.filter(
      (t) => !scattered.has(`${t.eastM},${t.northM}`),
    );
    const perimeter = 800;
    const expected = (perimeter / LAND.shore.everyM) * LAND.shore.odds;
    expect(s.length).toBeGreaterThan(expected * 0.8);
    expect(s.length).toBeLessThan(expected * 1.2);
    for (const t of s) {
      const inland = 100 - Math.max(Math.abs(t.eastM), Math.abs(t.northM));
      expect(inland).toBeGreaterThanOrEqual(LAND.shore.acrossM[0] - 1e-6);
      expect(inland).toBeLessThanOrEqual(LAND.shore.acrossM[1] + 1e-6);
    }
  });

  it('keeps the map’s single trees and drops a building in the water', () => {
    const land = empty();
    land.trees.push(40, 40, 2000, 0);
    land.buildings.push([-40, -40, 8, 8, 0, 6]);
    const o = landObjectsNear(land, centre, 14, (e, n) => (e < 0 && n < 0 ? -1 : 5));
    expect(o.trees.some((t) => t.eastM === 40 && t.northM === 40)).toBe(true);
    expect(o.trees.some((t) => t.eastM === 2000)).toBe(false);
    expect(o.buildings).toHaveLength(0);
  });
});

describe('build script steps (scripts/area/land.mjs)', () => {
  it('orientedBox finds a turned rectangle', () => {
    const a = (30 * Math.PI) / 180;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const pt = (u: number, v: number) => [100 + u * ux - v * uy, 50 + u * uy + v * ux];
    const o = orientedBox([pt(-10, -4), pt(10, -4), pt(10, 4), pt(-10, 4)]);
    expect(o?.lengthM).toBeCloseTo(20);
    expect(o?.widthM).toBeCloseTo(8);
    expect(o?.angleDeg).toBeCloseTo(30);
    expect(o?.eastM).toBeCloseTo(100);
    expect(o?.northM).toBeCloseTo(50);
  });
  it('orientedBox keeps an L-shaped footprint’s area', () => {
    const o = orientedBox([
      [0, 0],
      [20, 0],
      [20, 10],
      [10, 10],
      [10, 20],
      [0, 20],
    ]);
    expect((o?.lengthM ?? 0) * (o?.widthM ?? 0)).toBeCloseTo(300);
    expect(o?.areaM2).toBeCloseTo(300);
  });
  it('buildingHeight reads height, then levels, then the footprint', () => {
    expect(buildingHeight({ height: '14.5' }, 100)).toBe(14.5);
    expect(buildingHeight({ 'building:levels': '4' }, 100)).toBe(13);
    expect(buildingHeight({}, 100)).toBe(6);
    expect(buildingHeight({}, 400)).toBe(9);
    expect(buildingHeight({ height: '300' }, 100)).toBe(60);
  });
  it('landKindOf maps the tags', () => {
    expect(landKindOf({ natural: 'wood' })).toBe('wood');
    expect(landKindOf({ landuse: 'forest' })).toBe('wood');
    expect(landKindOf({ natural: 'heath' })).toBe('scrub');
    expect(landKindOf({ landuse: 'vineyard' })).toBe('orchard');
    expect(landKindOf({ natural: 'scree' })).toBe('rock');
    expect(landKindOf({ landuse: 'residential' })).toBeNull();
  });
  it('fromGeojson reads an osmium export as the three Overpass replies', () => {
    const square = [
      [16.24, 43.51],
      [16.241, 43.51],
      [16.241, 43.511],
      [16.24, 43.511],
      [16.24, 43.51],
    ];
    const r = fromGeojson({
      features: [
        { properties: { building: 'yes' }, geometry: { type: 'Polygon', coordinates: [square] } },
        {
          properties: { natural: 'scrub' },
          geometry: { type: 'MultiPolygon', coordinates: [[square], [square]] },
        },
        { properties: { natural: 'tree' }, geometry: { type: 'Point', coordinates: [16.2, 43.5] } },
        { properties: { highway: 'path' }, geometry: { type: 'LineString', coordinates: square } },
        { properties: { building: 'no' }, geometry: { type: 'Polygon', coordinates: [square] } },
      ],
    });
    expect(r.buildings.elements).toHaveLength(1);
    expect(r.areas.elements).toHaveLength(2);
    expect(r.trees.elements).toEqual([{ type: 'node', lon: 16.2, lat: 43.5 }]);
  });
  it('joinOuterWays joins open ways into a ring, either way round', () => {
    const rings = joinOuterWays([
      [
        [0, 0],
        [10, 0],
      ],
      [
        [10, 10],
        [10, 0],
      ],
      [
        [10, 10],
        [0, 10],
        [0, 0],
      ],
    ]);
    expect(rings).toHaveLength(1);
    expect(rings[0]).toHaveLength(4);
  });
});

describe('the committed land file', () => {
  const land = landFile as unknown as RealLandData;
  const real = (trogirFile as unknown as AreaData).real as RealAreaData;
  const coast = coastIndex(real);
  it('has its credits and fields', () => {
    expect(land.credits[0]).toContain('OpenStreetMap');
    expect(land.buildingsFields).toEqual([
      'eastM',
      'northM',
      'lengthM',
      'widthM',
      'angleDeg',
      'heightM',
    ]);
  });
  it('has every building on land and in reach of the sail box', () => {
    const box = real.sailBox;
    // One assertion over the whole list: 30,000 buildings × nine expects slowed the other test
    // files that run at the same time (the depth timing test in realArea.test.ts).
    const bad = land.buildings.filter((b) => {
      const [e = 0, n = 0, length = 0, width = 0, angle = 0, height = 0] = b;
      return !(
        coast.isLand(e, n) &&
        e > box.west - 1000 &&
        e < box.east + 1000 &&
        n > box.south - 1000 &&
        n < box.north + 1000 &&
        length >= width &&
        angle >= 0 &&
        angle < 180 &&
        height >= 3
      );
    });
    expect(bad).toEqual([]);
  });
  it('keeps depthAt untouched (the land objects are not ground)', () => {
    const area = trogirFile as unknown as AreaData;
    expect(depthAt(0, 0, area)).toBeGreaterThan(0);
  });
});
