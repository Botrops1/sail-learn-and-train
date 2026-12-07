import { afterEach, describe, expect, it } from 'vitest';
import trogirFile from '../content/areas/trogir.json';
import { AREAS, isRealArea, useArea, type AreaData } from '../src/model/area';
import { defaultPlace, isPlace, placeIds, placeKind, placeStart } from '../src/model/places';
import { coastIndex, gridAt, gridValues, REAL, realDepthAt } from '../src/model/realArea';
import { depthAt, landObstacles, seabedAt } from '../src/model/seabed';
import { DEFAULT_HARBOUR } from '../src/model/harbour';
import { modesForBoat } from '../src/app/appMode';
import { boat, boatId } from '../src/model/boat';

/** M125 (PHASE_REAL_AREA_SPEC 6.7): the committed real area, its depth, coast and places. */

const trogir = trogirFile as unknown as AreaData;
const adriatic = AREAS.adriatic as AreaData;
const real = trogir.real ?? (() => {
  throw new Error('trogir.json has no real block');
})();
const at = (id: string) => {
  const p = trogir.places.find((place) => place.id === id);
  return [p?.eastM ?? NaN, p?.northM ?? NaN] as const;
};

/** Ring r as [e, n] points. */
const ringPoints = (r: number[]): [number, number][] =>
  Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i] ?? 0, r[2 * i + 1] ?? 0]);

function signedArea(pts: [number, number][]): number {
  let a = 0;
  pts.forEach(([x0, y0], i) => {
    const [x1, y1] = pts[(i + 1) % pts.length] as [number, number];
    a += x0 * y1 - x1 * y0;
  });
  return a / 2;
}

/** A seeded pseudo-random number in [0, 1). */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function bruteLand(e: number, n: number): boolean {
  let inside = false;
  for (const ring of real.coast) {
    const pts = ringPoints(ring);
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
      const [ax, ay] = pts[i] as [number, number];
      const [bx, by] = pts[j] as [number, number];
      if (ay > n !== by > n && e < ((bx - ax) * (n - ay)) / (by - ay) + ax) inside = !inside;
    }
  }
  return inside;
}

function bruteNearest(e: number, n: number): number {
  let best = Infinity;
  for (const ring of real.coast) {
    const pts = ringPoints(ring);
    for (let i = 0; i < pts.length; i += 1) {
      const [ax, ay] = pts[i] as [number, number];
      const [bx, by] = pts[(i + 1) % pts.length] as [number, number];
      const ex = bx - ax;
      const ey = by - ay;
      const l2 = ex * ex + ey * ey;
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((e - ax) * ex + (n - ay) * ey) / l2));
      best = Math.min(best, Math.hypot(e - ax - t * ex, n - ay - t * ey));
    }
  }
  return best;
}

const box = real.sailBox;
const randomPoint = (rnd: () => number): [number, number] => [
  box.west + rnd() * (box.east - box.west),
  box.south + rnd() * (box.north - box.south),
];

describe('M125 the committed file', () => {
  it('has 30–70 counter-clockwise rings with 3,500–9,000 vertices', () => {
    expect(real.coast.length).toBeGreaterThanOrEqual(30);
    expect(real.coast.length).toBeLessThanOrEqual(70);
    const vertices = real.coast.reduce((s, r) => s + r.length / 2, 0);
    expect(vertices).toBeGreaterThanOrEqual(3500);
    expect(vertices).toBeLessThanOrEqual(9000);
    for (const ring of real.coast) expect(signedArea(ringPoints(ring))).toBeGreaterThan(0);
  });

  it('decodes grids of cols × rows values, and the sail box lies inside the grid', () => {
    for (const g of [real.grid, real.farGrid]) {
      expect(gridValues(g).length).toBe(g.cols * g.rows);
    }
    const g = real.grid;
    const o = trogir.position;
    const k = (Math.PI / 180) * 6371008.8;
    const west = (g.west - o.longitudeDeg) * k * Math.cos((o.latitudeDeg * Math.PI) / 180);
    const east = (g.east - o.longitudeDeg) * k * Math.cos((o.latitudeDeg * Math.PI) / 180);
    const south = (g.south - o.latitudeDeg) * k;
    const north = (g.north - o.latitudeDeg) * k;
    expect(box.west).toBeGreaterThan(west);
    expect(box.east).toBeLessThan(east);
    expect(box.south).toBeGreaterThan(south);
    expect(box.north).toBeLessThan(north);
  });

  it('puts every place in water, at least 150 m from the coast and at least 3.4 m deep', () => {
    const index = coastIndex(real);
    for (const p of trogir.places) {
      const e = p.eastM ?? NaN;
      const n = p.northM ?? NaN;
      expect(index.isLand(e, n), p.id).toBe(false);
      expect(index.nearestCoast(e, n, 150), p.id).toBeNull();
      expect(realDepthAt(e, n, trogir), p.id).toBeGreaterThanOrEqual(3.4);
    }
  });
});

describe('M125 coastIndex', () => {
  it('isLand agrees with a brute-force ray cast at 2,000 random points', () => {
    const rnd = random(125);
    const index = coastIndex(real);
    let disagree = 0;
    for (let i = 0; i < 2000; i += 1) {
      const [e, n] = randomPoint(rnd);
      if (index.isLand(e, n) !== bruteLand(e, n)) disagree += 1;
    }
    expect(disagree).toBe(0);
  });

  it('nearestCoast agrees with a brute-force nearest edge within 0.01 m at 200 points', () => {
    const rnd = random(508);
    const index = coastIndex(real);
    for (let i = 0; i < 200; i += 1) {
      const [e, n] = randomPoint(rnd);
      const brute = bruteNearest(e, n);
      const found = index.nearestCoast(e, n, 5000);
      if (brute > 5000) expect(found).toBeNull();
      else expect(found?.distanceM ?? NaN).toBeCloseTo(brute, 2);
    }
  });

  it('gives an outward normal that points into the water', () => {
    const index = coastIndex(real);
    const [e, n] = at('trogir');
    const near = index.nearestCoast(e, n, 700);
    expect(near).not.toBeNull();
    if (!near) return;
    const step = near.distanceM + 5;
    expect(index.isLand(e - near.normalE * step, n - near.normalN * step)).toBe(true);
  });
});

describe('M125 realDepthAt (bands of 4.5)', () => {
  it('matches the prototype at the places, in the channel and on Marjan', () => {
    const d = (e: number, n: number) => realDepthAt(e, n, trogir);
    const band = (v: number, lo: number, hi: number) => {
      expect(v).toBeGreaterThanOrEqual(lo);
      expect(v).toBeLessThanOrEqual(hi);
    };
    band(d(0, 0), 3.4, 7);
    band(d(...at('channel')), 50, 75);
    band(d(...at('saldun')), 8, 15);
    band(d(...at('necujam')), 6, 11);
    expect(d(693, 0)).toBe(REAL.minDepthM);
    band(d(13959, -534), -180, -100);
  });

  it('is continuous walking north from (5008, −8985) to the shore', () => {
    let previous = realDepthAt(5008, -8985, trogir);
    for (let n = -8975; n < 5000; n += 10) {
      const now = realDepthAt(5008, n, trogir);
      if (now <= 0) break;
      expect(Math.abs(now - previous)).toBeLessThanOrEqual(2);
      previous = now;
    }
  });

  it('reads the grid between the cell centres (bilinear)', () => {
    const g = real.grid;
    const v = gridAt(g, 0, 0, trogir.position);
    expect(Number.isFinite(v)).toBe(true);
  });

  it('20,000 calls over the sail box take under 400 ms', () => {
    const rnd = random(7);
    const points = Array.from({ length: 20000 }, () => randomPoint(rnd));
    realDepthAt(0, 0, trogir);
    const t0 = performance.now();
    for (const [e, n] of points) realDepthAt(e, n, trogir);
    expect(performance.now() - t0).toBeLessThan(400);
  });
});

describe('M125 depthAt, seabedAt and the obstacles in each area', () => {
  it('reads the real depth through depthAt, and no land obstacles', () => {
    expect(depthAt(0, 0, trogir)).toBe(realDepthAt(0, 0, trogir));
    expect(landObstacles(trogir)).toEqual([]);
  });

  it('the real bottom is rock on land and near the coast, sand elsewhere', () => {
    expect(seabedAt(...at('channel'), trogir)).toBe('sand');
    expect(seabedAt(13959, -534, trogir)).toBe('rock');
  });

  it('the Adriatic keeps its worked depths', () => {
    expect(depthAt(0, 0, adriatic)).toBeCloseTo(40, 6);
    expect(depthAt(-1650, 0, adriatic)).toBeCloseTo(5.0, 6);
  });
});

describe('M125 places by area', () => {
  afterEach(() => useArea(adriatic));

  it('lists each area`s places, its first place and their kinds', () => {
    expect(placeIds()).toEqual(['open', 'marina', 'bay']);
    expect(defaultPlace()).toBe('open');
    useArea(trogir);
    expect(isRealArea()).toBe(true);
    expect(placeIds()).toEqual(['trogir', 'channel', 'saldun', 'necujam']);
    expect(defaultPlace()).toBe('trogir');
    expect(placeKind('saldun')).toBe('bay');
    expect(placeKind('channel')).toBe('open');
    expect(isPlace('marina')).toBe(false);
  });

  it('starts a place from its data, with its sea', () => {
    const start = placeStart({ ...DEFAULT_HARBOUR, place: 'saldun' }, trogir);
    const [e, n] = at('saldun');
    expect(start).toEqual({ eastM: e, northM: n, headingDeg: 180, sea: 'sheltered' });
  });

  it('offers no Exercise in the real area', () => {
    expect(modesForBoat(boat, boatId)).toContain('exercise');
    useArea(trogir);
    expect(modesForBoat(boat, boatId)).not.toContain('exercise');
  });
});
