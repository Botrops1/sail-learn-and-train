import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import trogirFile from '../content/areas/trogir.json';
import { AREAS, useArea, type AreaData } from '../src/model/area';
import { boat as boatData } from '../src/model/boat';
import { hullContactPoints } from '../src/model/contact';
import { engineThrustN, initialEngine, stepEngine } from '../src/model/engine';
import { harbourForces } from '../src/model/harbourForces';
import { NO_FORCES, pointToMap, type ContactHit } from '../src/model/lowSpeed';
import { stepBoat, type BoatState } from '../src/model/motion';
import { coastIndex, type RealAreaData } from '../src/model/realArea';
import { coastContactForces } from '../src/model/realCoast';
import { depthAt, seabedAt } from '../src/model/seabed';
import { THRUSTERS_OFF } from '../src/model/thrusters';
import { harbourStart, run } from './motionHelpers';

/** PHASE_REAL_AREA_SPEC 8.4: contact with the real coast, grounding near it and on its rocks. */

const trogir = trogirFile as unknown as AreaData;
const real = trogir.real as RealAreaData;
const NO_FENDERS = { out: false, lost: [] as number[] };

/** Little-endian Int16 base64 of `count` cells all of `value` decimetres. */
function flatGrid(count: number, value: number): string {
  const view = new DataView(new ArrayBuffer(count * 2));
  for (let i = 0; i < count; i += 1) view.setInt16(i * 2, value, true);
  let text = '';
  for (const byte of new Uint8Array(view.buffer)) text += String.fromCharCode(byte);
  return btoa(text);
}

/** A square island 200 m a side, its south edge along north = 0, in water 20 m deep. */
function islandArea(): AreaData {
  const grid = {
    south: 43.4,
    west: 16.1,
    north: 43.6,
    east: 16.3,
    cols: 8,
    rows: 8,
    depthDm: flatGrid(64, 200),
  };
  const { marina: _m, bay: _b, horizonLand: _h, ...rest } = AREAS.adriatic as AreaData;
  void _m;
  void _b;
  void _h;
  return {
    ...rest,
    position: { latitudeDeg: 43.5, longitudeDeg: 16.2, source: 'test' },
    openDepthM: 100,
    real: {
      credits: [],
      licence: '',
      fetched: '2026-12-08',
      sailBox: { west: -5000, east: 5000, south: -5000, north: 5000 },
      coast: [[-100, 0, 100, 0, 100, 200, -100, 200]],
      grid,
      farGrid: grid,
      rocks: [],
      seamarks: [],
    },
  } as AreaData;
}

const island = islandArea();
const start = harbourStart({});
const bowTipX = boatData.hull.bowFittingTipX;

function inputs(engineN: number, external: ReturnType<typeof harbourForces>) {
  return {
    windDirDeg: 0,
    twsKn: 0,
    rudderDeg: 0,
    rig: start.rig,
    controls: start.controls,
    engineThrustN: engineN,
    external,
  };
}

const forcesFor = (areaData: AreaData) =>
  harbourForces(
    { thrusters: THRUSTERS_OFF, obstacles: [], fenders: NO_FENDERS, real: true },
    boatData,
    areaData,
  );

describe('M127 contact with the coast (hand-made island)', () => {
  it('the bow 1 m inside the island is pushed back; 2 m outside nothing', () => {
    const inside: BoatState = { ...start.boat, eastM: 0, northM: 1 - bowTipX, headingDeg: 0 };
    const f = coastContactForces(inside, NO_FENDERS, island, boatData);
    expect(f.surgeN).toBeLessThan(0);
    expect(f.contacts?.some((c) => c.obstacleId === 'land' && c.partId === 'env_shore')).toBe(true);
    const outside: BoatState = { ...inside, northM: -2 - bowTipX };
    expect(coastContactForces(outside, NO_FENDERS, island, boatData)).toEqual(NO_FORCES);
  });

  it('grounds a keel deeper than the shore slope, parallel to the coast', () => {
    let boat: BoatState = { ...start.boat, eastM: 0, northM: -13.3, headingDeg: 90, speedMps: 0 };
    const external = forcesFor(island);
    const hits: ContactHit[] = [];
    for (let i = 0; i < 5 * 60; i += 1) {
      const moved = stepBoat(boat, inputs(0, external), 1 / 60);
      boat = moved.boat;
      hits.push(...(moved.report.contacts ?? []));
    }
    expect(hits.some((h) => h.obstacleId === 'bottom')).toBe(true);
  });
});

describe('M127 the committed area', () => {
  it('from the Trogir start at full ahead northwards: aground before the bow reaches land', () => {
    const index = coastIndex(real);
    const external = forcesFor(trogir);
    let engine = initialEngine({ running: true, leverPct: 100 });
    let boat: BoatState = { ...start.boat, eastM: 0, northM: 0, headingDeg: 0, speedMps: 0 };
    let bottom = false;
    let deepest = 0;
    const speeds: number[] = [];
    const dt = 1 / 60;
    for (let i = 0; i < 120 * 60; i += 1) {
      engine = stepEngine(engine, dt);
      const moved = stepBoat(boat, inputs(engineThrustN(engine), external), dt);
      boat = moved.boat;
      if (moved.report.contacts?.some((c) => c.obstacleId === 'bottom')) bottom = true;
      if (i % 60 === 59) {
        speeds.push(Math.hypot(boat.speedMps, boat.swayMps));
        for (const p of hullContactPoints(boatData)) {
          const [e, n] = pointToMap(boat, p.x, p.z);
          if (!index.isLand(e, n)) continue;
          deepest = Math.max(deepest, index.nearestCoast(e, n, 50)?.distanceM ?? 50);
        }
      }
    }
    expect(bottom).toBe(true);
    expect(Math.max(...speeds.slice(-10))).toBeLessThan(0.2);
    expect(deepest).toBeLessThanOrEqual(1.5);
  });

  it('the first rock: depth at most 0.5 m over it, a rocky bottom', () => {
    const [e, n] = real.rocks[0] as [number, number];
    expect(depthAt(e, n, trogir)).toBeLessThanOrEqual(0.5);
    expect(seabedAt(e, n, trogir)).toBe('rock');
  });

  it('the anchor at Saldun finds sand 8–15 m deep', () => {
    const saldun = trogir.places.find((p) => p.id === 'saldun');
    expect(saldun).toBeDefined();
    const { eastM, northM } = saldun as { eastM: number; northM: number };
    expect(seabedAt(eastM, northM, trogir)).toBe('sand');
    const depth = depthAt(eastM, northM, trogir);
    expect(depth).toBeGreaterThanOrEqual(8);
    expect(depth).toBeLessThanOrEqual(15);
  });

  it('10 s of model time 20 m from the coast runs under 300 ms', () => {
    const index = coastIndex(real);
    let northM = 0;
    while (index.nearestCoast(0, northM, 20) === null) northM += 1;
    const external = forcesFor(trogir);
    let boat: BoatState = { ...start.boat, eastM: 0, northM, headingDeg: 90, speedMps: 0 };
    const t0 = performance.now();
    for (let i = 0; i < 10 * 60; i += 1) {
      boat = stepBoat(boat, inputs(0, external), 1 / 60).boat;
    }
    expect(performance.now() - t0).toBeLessThan(300);
  });
});

describe('M127 in the store', () => {
  beforeAll(() => useArea(trogir));
  afterAll(() => useArea(AREAS.adriatic as AreaData));

  it('motoring north 100 m from the Trogir start, the store reports the keel or rudder on the bottom within 60 s', () => {
    const state = harbourStart({ engine: { running: true, leverPct: 100 }, headingDeg: 0 });
    const from = { ...state, boat: { ...state.boat, eastM: 0, northM: 100 } };
    const after = run(from, 60, 20);
    expect(after.contact.reports.some((r) => r.obstacleId === 'bottom')).toBe(true);
  });
});
