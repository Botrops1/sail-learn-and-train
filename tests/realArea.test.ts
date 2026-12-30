import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chosenArea, linkAreaId, setChosenArea, startAreaId } from '../src/app/areaStore';
import trogirFile from '../content/areas/trogir.json';
import { AREAS, useArea, type AreaData } from '../src/model/area';
import { boat } from '../src/model/boat';
import { defaultPlace, isPlace, placeIds, placeKind } from '../src/model/places';
import {
  coastIndex,
  gridAt,
  gridValues,
  inGrid,
  REAL,
  realDepthAt,
  realHorizonProfile,
  type RealAreaData,
} from '../src/model/realArea';
import { depthAt, seabedAt } from '../src/model/seabed';

/** PHASE_REAL_AREA_SPEC 6.7: the committed real area and the model helpers of section 4.1. */

const trogir = trogirFile as unknown as AreaData;
const real = trogir.real as RealAreaData;
const adriatic = AREAS.adriatic as AreaData;

/** A small seeded random generator (mulberry32), so the sample points are the same every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ringArea(ring: number[]): number {
  let s = 0;
  const n = ring.length / 2;
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    s += (ring[2 * i] ?? 0) * (ring[2 * j + 1] ?? 0) - (ring[2 * j] ?? 0) * (ring[2 * i + 1] ?? 0);
  }
  return s / 2;
}

/** Brute force: inside any ring by ray casting. */
function bruteLand(x: number, y: number): boolean {
  let inside = false;
  for (const ring of real.coast) {
    const n = ring.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
      const ax = ring[2 * i] ?? 0;
      const ay = ring[2 * i + 1] ?? 0;
      const bx = ring[2 * j] ?? 0;
      const by = ring[2 * j + 1] ?? 0;
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
  }
  return inside;
}

/** Brute force: the distance to the nearest coast edge. */
function bruteNearest(x: number, y: number): number {
  let best = Infinity;
  for (const ring of real.coast) {
    const n = ring.length / 2;
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      const ax = ring[2 * i] ?? 0;
      const ay = ring[2 * i + 1] ?? 0;
      const sx = (ring[2 * j] ?? 0) - ax;
      const sy = (ring[2 * j + 1] ?? 0) - ay;
      const l2 = sx * sx + sy * sy;
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * sx + (y - ay) * sy) / l2));
      best = Math.min(best, Math.hypot(x - (ax + t * sx), y - (ay + t * sy)));
    }
  }
  return best;
}

const place = (id: string) => {
  const found = trogir.places.find((p) => p.id === id);
  if (!found) throw new Error(`no place ${id}`);
  return [found.eastM ?? 0, found.northM ?? 0] as const;
};

describe('the committed real area file (6.7)', () => {
  it('has counter-clockwise rings in the planned numbers', () => {
    expect(real.coast.length).toBeGreaterThanOrEqual(30);
    expect(real.coast.length).toBeLessThanOrEqual(70);
    const vertices = real.coast.reduce((s, ring) => s + ring.length / 2, 0);
    expect(vertices).toBeGreaterThanOrEqual(3500);
    expect(vertices).toBeLessThanOrEqual(9000);
    for (const ring of real.coast) expect(ringArea(ring)).toBeGreaterThan(0);
  });

  it('decodes grids of cols × rows values', () => {
    for (const g of [real.grid, real.farGrid]) {
      expect(gridValues(g).length).toBe(g.cols * g.rows);
    }
  });

  it('keeps the sail box inside the grid box', () => {
    const box = real.sailBox;
    for (const [e, n] of [
      [box.west, box.south],
      [box.east, box.south],
      [box.east, box.north],
      [box.west, box.north],
    ] as const) {
      expect(inGrid(real.grid, e, n, trogir.position)).toBe(true);
    }
  });

  it('puts every place in water, 100 m from the coast and deep enough for the boat', () => {
    const index = coastIndex(real);
    for (const p of trogir.places) {
      const e = p.eastM ?? 0;
      const n = p.northM ?? 0;
      expect(index.isLand(e, n), p.id).toBe(false);
      // 100 m, not the spec's 150 m: its own prototype puts the Nečujam place 104 m from the coast (4.5).
      expect(index.nearestCoast(e, n, 100), p.id).toBeNull();
      expect(realDepthAt(e, n, trogir), p.id).toBeGreaterThanOrEqual(boat.dimensions.draft + 1);
    }
  });
});

describe('the coast index (6.7)', () => {
  it('isLand agrees with a brute-force ray cast at 2,000 points of the sail box', () => {
    const random = seeded(125);
    const index = coastIndex(real);
    const box = real.sailBox;
    let wrong = 0;
    for (let i = 0; i < 2000; i += 1) {
      const x = box.west + random() * (box.east - box.west);
      const y = box.south + random() * (box.north - box.south);
      if (index.isLand(x, y) !== bruteLand(x, y)) wrong += 1;
    }
    expect(wrong).toBe(0);
  });

  it('nearestCoast agrees with a brute-force nearest edge within 0.01 m at 200 points', () => {
    const random = seeded(7);
    const index = coastIndex(real);
    const box = real.sailBox;
    const maxM = 2000;
    for (let i = 0; i < 200; i += 1) {
      const x = box.west + random() * (box.east - box.west);
      const y = box.south + random() * (box.north - box.south);
      const brute = bruteNearest(x, y);
      const found = index.nearestCoast(x, y, maxM);
      if (brute > maxM) expect(found).toBeNull();
      else expect(Math.abs((found?.distanceM ?? Infinity) - brute)).toBeLessThan(0.01);
    }
  });

  it('gives a unit normal from land to water', () => {
    const index = coastIndex(real);
    const [e, n] = place('trogir');
    const near = index.nearestCoast(e, n, REAL.shoreSearchM);
    expect(near).not.toBeNull();
    if (!near) return;
    expect(Math.hypot(near.normalE, near.normalN)).toBeCloseTo(1, 6);
  });
});

describe('realDepthAt (6.7, bands from 4.5)', () => {
  it('matches the prototype depths at the places', () => {
    const at = (id: string) => realDepthAt(...place(id), trogir);
    expect(at('trogir')).toBeGreaterThanOrEqual(3.4);
    expect(at('trogir')).toBeLessThanOrEqual(7);
    expect(at('channel')).toBeGreaterThanOrEqual(50);
    expect(at('channel')).toBeLessThanOrEqual(75);
    expect(at('saldun')).toBeGreaterThanOrEqual(8);
    expect(at('saldun')).toBeLessThanOrEqual(15);
    expect(at('necujam')).toBeGreaterThanOrEqual(6);
    expect(at('necujam')).toBeLessThanOrEqual(11);
  });

  it('lifts the narrow Trogir channel to the least depth', () => {
    expect(realDepthAt(693, 0, trogir)).toBe(REAL.minDepthM);
  });

  it('gives Marjan a height of 100–180 m', () => {
    const depth = realDepthAt(13959, -534, trogir);
    expect(depth).toBeGreaterThan(-180);
    expect(depth).toBeLessThan(-100);
  });

  it('is continuous walking north towards the shore', () => {
    const index = coastIndex(real);
    let last: number | null = null;
    for (let n = -8985; n < 0; n += 10) {
      if (index.isLand(5008, n)) break;
      const depth = realDepthAt(5008, n, trogir);
      if (last !== null) expect(Math.abs(depth - last)).toBeLessThanOrEqual(2);
      last = depth;
    }
    expect(last).not.toBeNull();
  });

  it('reads the grid bilinearly with clamped indices', () => {
    // Far outside the box the clamped corner value comes back, not NaN.
    expect(Number.isFinite(gridAt(real.grid, -1e6, 1e6, trogir.position))).toBe(true);
  });

  it('20,000 calls over the sail box take under 1000 ms', () => {
    const random = seeded(3);
    const box = real.sailBox;
    realDepthAt(0, 0, trogir);
    const t0 = performance.now();
    for (let i = 0; i < 20000; i += 1) {
      realDepthAt(
        box.west + random() * (box.east - box.west),
        box.south + random() * (box.north - box.south),
        trogir,
      );
    }
    // 1000 ms, not 400: GitHub's shared machines took 376 to 463 ms for the same code (owner, 2026-12-08).
    // A brute-force search would still be many times slower.
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

describe('depth and bottom by area (6.3)', () => {
  it('depthAt and seabedAt use the real area when it is given', () => {
    expect(depthAt(...place('channel'), trogir)).toBe(realDepthAt(...place('channel'), trogir));
    expect(seabedAt(...place('channel'), trogir)).toBe('sand');
    expect(seabedAt(13959, -534, trogir)).toBe('rock');
  });
});

describe('places by area (6.7)', () => {
  it('lists each area’s places and its first place', () => {
    expect(placeIds(adriatic)).toEqual(['open', 'marina', 'bay']);
    expect(defaultPlace(adriatic)).toBe('open');
    expect(placeIds(trogir)).toEqual(['trogir', 'aci', 'channel', 'saldun', 'necujam']);
    expect(defaultPlace(trogir)).toBe('trogir');
    expect(placeKind('saldun', trogir)).toBe('bay');
    expect(placeKind('channel', trogir)).toBe('open');
    expect(isPlace('marina', trogir)).toBe(false);
  });

  describe('with the real area in use', () => {
    beforeAll(() => useArea(trogir));
    afterAll(() => useArea(adriatic));
    it('reads the live area by default', () => {
      expect(defaultPlace()).toBe('trogir');
      expect(isPlace('saldun')).toBe(true);
      expect(isPlace('bay')).toBe(false);
    });
  });
});

describe('the area to start in (4.2)', () => {
  const stand = new Map<string, string>();
  const fake = {
    getItem: (k: string) => stand.get(k) ?? null,
    setItem: (k: string, v: string) => void stand.set(k, v),
  };
  beforeAll(() => {
    Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true });
  });
  afterAll(() => {
    Reflect.deleteProperty(globalThis, 'localStorage');
  });

  it('reads the link first, then the stored choice', () => {
    expect(linkAreaId('?ar=trogir')).toBe('trogir');
    expect(linkAreaId('?ar=nowhere')).toBe('adriatic');
    expect(startAreaId('?v=1')).toBe('adriatic');
    expect(startAreaId('?ar=trogir&pl=saldun')).toBe('trogir');
    setChosenArea('adriatic');
    expect(chosenArea()).toBe('adriatic');
    expect(startAreaId('')).toBe('adriatic');
    setChosenArea('trogir');
    expect(startAreaId('')).toBe('trogir');
  });

  it('opens a first visit (no link, nothing chosen) in the real area; a link without ar stays in the Adriatic', () => {
    stand.clear();
    expect(chosenArea()).toBe('trogir');
    expect(startAreaId('')).toBe('trogir');
    expect(startAreaId('?ex=points-of-sail')).toBe('adriatic');
    // M174: the bare address on an upright phone is open practice water.
    expect(startAreaId('', true)).toBe('adriatic');
    expect(startAreaId('?ar=trogir', true)).toBe('trogir');
  });

  it('imports only model/area, so main.ts can read it before the app loads', () => {
    const text = readFileSync('src/app/areaStore.ts', 'utf8');
    const imports = [...text.matchAll(/^import[^;]*?from\s+'([^']+)'/gms)].map((m) => m[1]);
    expect(imports).toEqual(['../model/area']);
  });
});

describe('M126: realHorizonProfile (PHASE_REAL_AREA_SPEC 7.3)', () => {
  const at0 = realHorizonProfile(0, 0, trogir);
  it('gives 360 values, none negative', () => {
    expect(at0).toHaveLength(360);
    expect(Math.min(...at0)).toBeGreaterThanOrEqual(0);
  });
  it('from the Trogir start: the hills to the north and north-west, open sea to the south', () => {
    expect(at0[0]).toBeGreaterThanOrEqual(6.0);
    expect(at0[0]).toBeLessThanOrEqual(9.0);
    expect(at0[300]).toBeGreaterThanOrEqual(7.0);
    expect(at0[300]).toBeLessThanOrEqual(10.0);
    expect(at0[180]).toBeLessThan(2.5);
  });
  it('from the channel: land low ahead, open water to the east', () => {
    const p = realHorizonProfile(5008, -8985, trogir);
    expect(p[0]).toBeGreaterThanOrEqual(1.0);
    expect(p[0]).toBeLessThanOrEqual(2.5);
    expect(p[90]).toBeLessThan(0.3);
  });
  it('sees Mosor, whose top lies outside the data box (the far grid)', () => {
    const p = realHorizonProfile(16000, -1800, trogir);
    expect(p[60]).toBeGreaterThanOrEqual(3.0);
    expect(p[60]).toBeLessThanOrEqual(5.5);
  });
  it('a larger step gives fewer values', () => {
    expect(realHorizonProfile(0, 0, trogir, 10)).toHaveLength(36);
  });
});
