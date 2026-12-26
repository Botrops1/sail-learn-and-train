import { describe, expect, it } from 'vitest';
import trogirFile from '../content/areas/trogir.json';
import { wrap180 } from '../src/model/angles';
import type { AreaData } from '../src/model/area';
import { boat } from '../src/model/boat';
import { coastIndex, type RealAreaData } from '../src/model/realArea';
import {
  areaEntries,
  areaExits,
  areaGoals,
  around,
  bearing,
  clearWay,
  distance,
  goPoint,
  legsBetween,
  waterOk,
  type Leg,
  type Point,
} from '../src/model/route';

/** PHASE_GOAL_SPEC 6.8 and 8.6: the way to a goal as geometry, in both areas. */

const trogir = trogirFile as unknown as AreaData;

function expectLegs(legs: Leg[], kind: Leg['kind'], points: Point[]): void {
  expect(legs.map((l) => l.kind)).toEqual(points.map(() => kind));
  legs.forEach((l, i) => {
    expect(distance(l.to, points[i] as Point), `leg ${i + 1} ends at ${l.to}`).toBeLessThan(1);
  });
}

/** The angle to the wind of every leg. */
function twas(from: Point, legs: Leg[], windDeg: number): number[] {
  return legs.map((l, i) =>
    Math.abs(wrap180(windDeg - bearing(i === 0 ? from : (legs[i - 1] as Leg).to, l.to))),
  );
}

describe('route: points and bearings', () => {
  it('bearing is a compass bearing and goPoint its inverse', () => {
    expect(bearing([0, 0], [0, 10])).toBeCloseTo(0, 6);
    expect(bearing([0, 0], [10, 0])).toBeCloseTo(90, 6);
    expect(bearing([0, 0], [-10, 0])).toBeCloseTo(270, 6);
    const q = goPoint([5, 7], 230, 100);
    expect(bearing([5, 7], q)).toBeCloseTo(230, 6);
    expect(distance([5, 7], q)).toBeCloseTo(100, 6);
  });
});

describe('route: the legs', () => {
  it('PT-86: to a goal upwind the way is a zigzag about 50° off the wind', () => {
    const starboard = legsBetween([0, 0], [0, 1000], 0, 1);
    expectLegs(starboard, 'beat', [
      [-596, 500],
      [0, 1000],
    ]);
    const port = legsBetween([0, 0], [0, 1000], 0, -1);
    expect(distance((port[0] as Leg).to, [596, 500])).toBeLessThan(1);
    const long = legsBetween([0, 0], [0, 3000], 0, 1);
    expect(long).toHaveLength(6);
    expect(distance((long[0] as Leg).to, [-596, 500])).toBeLessThan(1);
    for (const legs of [starboard, port, long]) {
      for (const twa of twas([0, 0], legs, 0)) {
        expect(twa).toBeGreaterThan(49);
        expect(twa).toBeLessThan(51);
      }
    }
  });

  it('upwind to one side: long and short legs in turn', () => {
    expectLegs(legsBetween([0, 0], [500, 1000], 0, 0), 'beat', [
      [423, 355],
      [250, 500],
      [673, 855],
      [500, 1000],
    ]);
  });

  it('a goal almost on the 50° line: no leg of 0 m from the goal to itself', () => {
    // PR 359 review: wind from 320°, the bay's anchor place.
    const to: Point = [-1565, 10];
    const legs = legsBetween([0, 0], to, 320, 0);
    expect(legs[legs.length - 1]?.to).toEqual(to);
    legs.forEach((l, i) => {
      const from = i === 0 ? ([0, 0] as Point) : (legs[i - 1] as Leg).to;
      expect(distance(from, l.to), `leg ${i + 1}`).toBeGreaterThan(1);
    });
  });

  it('across the wind: one straight leg', () => {
    expectLegs(legsBetween([0, 0], [1000, 0], 0, 0), 'reach', [[1000, 0]]);
  });

  it('downwind: gybing legs', () => {
    expectLegs(legsBetween([0, 0], [0, 1000], 180, 1), 'run', [
      [233, 500],
      [0, 1000],
    ]);
  });
});

describe('route: open water', () => {
  it('in the practice waters', () => {
    expect(waterOk(0, 0, 25)).toBe(true);
    expect(waterOk(-1360, 100, 25)).toBe(true);
    expect(waterOk(0, 1470, 25)).toBe(false);
    expect(waterOk(-1565, 10, 60)).toBe(true);
    expect(waterOk(-1480, -60, 25)).toBe(false);
    expect(clearWay([0, 0], [300, 1100], 40)).toBe(true);
    expect(clearWay([0, 1000], [0, 1600], 40)).toBe(false);
  });

  it('every goal of the list lies in open water, in both areas', () => {
    const { clearM } = boat.captain;
    const listed = areaGoals('trogir');
    expect(listed.map((g) => g.id)).toEqual(['saldun', 'necujam', 'channel', 'split', 'berth']);
    // A berth's place comes from its marina (tests/berth.test.ts).
    for (const g of listed.filter((goal) => goal.kind !== 'berth')) {
      expect(waterOk(g.eastM, g.northM, clearM, trogir), g.id).toBe(true);
    }
    expect(areaGoals('adriatic').map((g) => g.id)).toEqual([
      'sea',
      'offshore',
      'bay-anchor',
      'bay-buoy',
      'berth',
    ]);
    for (const g of areaGoals('adriatic').filter((goal) => goal.kind !== 'berth')) {
      expect(waterOk(g.eastM, g.northM, clearM), g.id).toBe(true);
    }
    expect(areaGoals('nowhere')).toEqual([]);
    expect(areaExits('nowhere')).toEqual({});
    expect(areaEntries('nowhere')).toEqual({});
  });

  it('off the real map is not water to sail to', () => {
    const box = (trogir.real as NonNullable<AreaData['real']>).sailBox;
    expect(waterOk(box.east + 10, -9000, 25, trogir)).toBe(false);
  });
});

describe('route: round land', () => {
  const length = (from: Point, way: Point[]): number =>
    way.reduce((sum, p, i) => sum + distance(i === 0 ? from : (way[i - 1] as Point), p), 0);
  const goal = (id: string): Point => {
    const found = areaGoals('trogir').find((g) => g.id === id);
    return [found?.eastM ?? NaN, found?.northM ?? NaN];
  };
  const mouth: Point = [-420, -140];

  it.each<[string, Point, string, number, number]>([
    ['the channel mouth', mouth, 'saldun', 1, 2120],
    ['the channel mouth', mouth, 'necujam', 5, 18693],
    ['the channel mouth', mouth, 'channel', 5, 13953],
    ['the channel mouth', mouth, 'split', 7, 21535],
    ['Nečujam', goal('necujam'), 'split', 2, 13104],
  ])('from %s %j to %s', (_name, from, id, corners, metres) => {
    const startMs = performance.now();
    const way = around(from, goal(id), trogir) as Point[];
    expect(performance.now() - startMs).toBeLessThan(1500);
    expect(Math.abs(way.length - corners), `${way.length} corners`).toBeLessThanOrEqual(1);
    expect(Math.abs(length(from, way) / metres - 1)).toBeLessThanOrEqual(0.03);
    expect(way[way.length - 1]).toEqual(goal(id));
    way.forEach((p, i) => {
      const before = i === 0 ? from : (way[i - 1] as Point);
      expect(clearWay(before, p, 25, trogir), `piece ${i + 1}`).toBe(true);
    });
  });

  it('to land there is no way', () => {
    expect(around([0, 0], [0, 1470])).toBeNull();
    expect(around(mouth, [-1000, 600], trogir)).toBeNull();
  });

  it('in the practice waters from the marina to the bay', () => {
    const way = around([-300, 1380], [-1565, 10]) as Point[];
    expect(way).toHaveLength(2);
    expect(way[1]).toEqual([-1565, 10]);
  });

  it('close to the shore it never begins or ends across a spit of land, nor crosses a pier', () => {
    // Found by trying random points near the shore: the nearest open cell lay behind the land.
    const pairs: [Point, Point][] = [
      [
        [16236, -1340],
        [1090, 129],
      ],
      [
        [-8120, -3672],
        [12889, 3425],
      ],
      [
        [17977, -1545],
        [9576, -2470],
      ],
    ];
    const coast = coastIndex(trogir.real as RealAreaData);
    for (const [from, to] of pairs) {
      let at = from;
      for (const p of around(from, to, trogir) ?? []) {
        const steps = Math.ceil(distance(at, p) / 3);
        for (let i = 1; i < steps; i += 1) {
          const [e, n] = goPoint(at, bearing(at, p), (distance(at, p) * i) / steps);
          expect(coast.isLand(e, n), `${e}, ${n}`).toBe(false);
        }
        at = p;
      }
    }
  });
});
