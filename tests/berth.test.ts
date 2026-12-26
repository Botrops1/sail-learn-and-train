import { afterEach, describe, expect, it } from 'vitest';
import harbourFile from '../content/areas/trogir-harbour.json';
import trogirFile from '../content/areas/trogir.json';
import { goalsHere } from '../src/app/berthAdvice';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';
import { AREAS, useArea, type AreaData } from '../src/model/area';
import { berthOf, berthView, nextOfWay, type Berth } from '../src/model/berth';
import { boat } from '../src/model/boat';
import type { RealAreaData } from '../src/model/realArea';
import type { RealHarbourData } from '../src/model/realHarbour';
import { bearing, distance, waterOk, type Point } from '../src/model/route';
import { depthAt } from '../src/model/seabed';

/** PHASE_GOAL_B_SPEC 3 and 4: our berth as geometry, in the made-up marina and the real one. */

const trogir = trogirFile as unknown as AreaData;
(trogir.real as RealAreaData).harbour = harbourFile as unknown as RealHarbourData;
afterEach(() => useArea(AREAS.adriatic as AreaData));

const C = boat.captain;
const MARINAS: [string, AreaData, string, string][] = [
  ['the made-up marina', AREAS.adriatic as AreaData, 'marina', '?pl=marina'],
  ['the Trogir marina', trogir, 'aci', '?ar=trogir&pl=aci'],
];
const inBerth = (b: Berth, gapM: number, turnDeg = 0) => {
  const h = (b.headingDeg * Math.PI) / 180;
  const s = parseUrlState('');
  const m = gapM - boat.hull.transomX;
  return {
    ...s.boat,
    eastM: b.quay[0] + m * Math.sin(h),
    northM: b.quay[1] + m * Math.cos(h),
    headingDeg: b.headingDeg + turnDeg,
  };
};

describe.each(MARINAS)('our berth in %s', (_name, data, place, link) => {
  const open = () => {
    useArea(data);
    const s = parseUrlState(link);
    return { s, b: berthOf(place, s.harbour) as Berth };
  };

  it('the way in ends on the berth’s axis, `spotM` or the fairway’s middle in front of it', () => {
    const { b } = open();
    expect(b.way[b.way.length - 1]).toEqual(b.spot);
    expect(Math.abs(bearing(b.quay, b.spot) - b.headingDeg)).toBeLessThan(0.01);
    expect(distance(b.quay, b.spot)).toBeGreaterThan((boat.hull.stemX - boat.hull.transomX) * 1.8);
    expect(distance(b.quay, b.spot)).toBeLessThan(C.berth.spotM + 3);
  });

  it('it starts in open water, and it is deep enough all along', () => {
    const { b } = open();
    const [first] = b.way as [Point];
    expect(waterOk(first[0], first[1], C.tightClearM)).toBe(true);
    b.way.slice(1).forEach((to, i) => {
      const from = b.way[i] as Point;
      for (let k = 0; k <= 1; k += 0.05) {
        const depth = depthAt(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k);
        expect(depth, `piece ${i + 1}`).toBeGreaterThan(3);
      }
    });
  });

  it('straight in the berth nothing is left to turn or to move; turned and aside is seen', () => {
    const { b } = open();
    const straight = berthView(b, inBerth(b, 2));
    expect(straight.gapM).toBeCloseTo(2, 5);
    for (const zero of [straight.asideM, straight.middleM, straight.turnDeg]) {
      expect(zero).toBeCloseTo(0, 5);
    }
    // The bow 10° too far to starboard: turn it back to port, and the stern stands to port of the axis.
    const turned = berthView(b, inBerth(b, 2, 10));
    expect(turned.turnDeg).toBeCloseTo(-10, 5);
    expect(turned.asideM).toBeGreaterThan(1);
    expect(turned.middleM).toBeCloseTo(0, 5);
  });

  it('the next point of the way: before it, in the marina, and past the berth', () => {
    const { b } = open();
    const last = b.way.length - 1;
    expect(nextOfWay(b, b.way[0] as Point, C.berth.beyondM).index).toBeLessThanOrEqual(1);
    expect(nextOfWay(b, b.spot, C.berth.beyondM)).toMatchObject({ index: last });
    const before = b.way[last - 1] as Point;
    const mid: Point = [(before[0] + b.spot[0]) / 2, (before[1] + b.spot[1]) / 2];
    const found = nextOfWay(b, mid, C.berth.beyondM);
    expect(found.index).toBe(last);
    expect(found.d).toBeLessThan(0.5);
  });

  it('the goal of the list lies in the berth, and a link keeps it', () => {
    const { s, b } = open();
    const goal = goalsHere(s).find((g) => g.kind === 'berth');
    expect(distance([goal?.eastM ?? NaN, goal?.northM ?? NaN], b.quay)).toBeCloseTo(
      C.berth.stopGapM - boat.hull.transomX,
      5,
    );
    const at = `pe=${b.way[0]?.[0]}&pn=${b.way[0]?.[1]}&bs=0`;
    const set = parseUrlState(`${link}&${at}&go=berth`);
    expect(set.goal).toMatchObject({ done: false, target: { id: 'berth', kind: 'berth' } });
    const params = new URLSearchParams(serializeUrlState(set));
    expect(params.get('go')).toBe('berth');
    const again = parseUrlState(`?${params.toString()}`);
    expect(again.goal?.target).toEqual(set.goal?.target);
  });
});

it('no berth where the place is no marina', () => {
  const { harbour } = parseUrlState('?pl=bay');
  expect(berthOf('bay', harbour)).toBeNull();
});
it('the made-up berth moves with the marina’s layout, and the goal with it', () => {
  const at = (layout: string) =>
    goalsHere(parseUrlState(`?pl=marina&ml=${layout}`)).find((g) => g.kind === 'berth');
  expect(at('tight')).not.toEqual(at('wide'));
});
