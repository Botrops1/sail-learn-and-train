import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import harbourFile from '../content/areas/trogir-harbour.json';
import trogirFile from '../content/areas/trogir.json';
import { createStore, type Store } from '../src/app/store';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';
import { AREAS, useArea, type AreaData } from '../src/model/area';
import { wrap180 } from '../src/model/angles';
import { insidePolygon } from '../src/model/marina';
import { placeStart } from '../src/model/places';
import { coastIndex, realDepthAt, type RealAreaData } from '../src/model/realArea';
import { realHarbour, type RealHarbour, type RealHarbourData } from '../src/model/realHarbour';

const trogir = trogirFile as unknown as AreaData;
const real = trogir.real as RealAreaData;
let harbour: RealHarbour;

beforeAll(() => {
  real.harbour = harbourFile as unknown as RealHarbourData;
  useArea(trogir);
  harbour = realHarbour('half') as RealHarbour;
});
afterAll(() => useArea(AREAS.adriatic as AreaData));

const open = (query = '?ar=trogir&pl=aci') => createStore(parseUrlState(query));
const run = (store: Store, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += 0.05) {
    store.dispatch({ type: 'step', dt: 0.05 });
    each?.();
  }
};

describe('the real marina at Trogir', () => {
  it('has its piers on the water, each starting at the shore', () => {
    const coast = coastIndex(real);
    for (const pier of harbourFile.piers) {
      const [root, ...rest] = pier.points as [number, number][];
      const tip = rest[rest.length - 1] as [number, number];
      expect(coast.isLand(tip[0], tip[1]), pier.id).toBe(false);
      if (!['baotic-breakwater', 'baotic-8'].includes(pier.id)) {
        const near = coast.nearestCoast(...(root as [number, number]), 20);
        expect(near?.distanceM ?? 99, pier.id).toBeLessThan(8);
      }
    }
  });

  it('puts the charted green beacons on the pier ends they stand on', () => {
    for (const id of ['aci-b', 'aci-e']) {
      const pier = harbourFile.piers.find((p) => p.id === id);
      const tip = pier?.points.at(-1) as [number, number];
      const beacon = Math.min(
        ...real.seamarks
          .filter((m) => m.kind === 'starboard')
          .map((m) => Math.hypot(m.eastM - tip[0], m.northM - tip[1])),
      );
      expect(beacon, id).toBeLessThan(6);
    }
  });

  it('moors yachts clear of the land, the piers and each other; the traffic sets how many', () => {
    const coast = coastIndex(real);
    const busy = realHarbour('busy') as RealHarbour;
    const empty = realHarbour('empty') as RealHarbour;
    expect(empty.yachts).toHaveLength(0);
    expect(busy.yachts.length).toBeGreaterThan(harbour.yachts.length);
    for (const yacht of busy.yachts) {
      for (const [e, n] of yacht.outline) {
        expect(coast.isLand(e, n), yacht.id).toBe(false);
        for (const part of busy.parts) {
          expect(insidePolygon(part.polygon, e, n), `${yacht.id} ${part.id}`).toBe(false);
        }
        for (const other of busy.yachts) {
          if (other === yacht) continue;
          if (Math.hypot(other.berth.centreEastM - e, other.berth.sternNorthM - n) > 40) continue;
          expect(insidePolygon(other.outline, e, n), `${yacht.id} ${other.id}`).toBe(false);
        }
      }
    }
  });

  it('starts tied up in our berth: three lines, fenders out, sails rolled away, deep enough', () => {
    const state = open().getState();
    expect(state.lines.lines.map((l) => l.code)).toEqual(['sp', 'ss', 'll']);
    expect(state.harbour.fendersOut).toBe(true);
    expect(state.controls.ctl_main_furl).toBe(0);
    const start = placeStart(state.harbour);
    expect(state.boat.eastM).toBeCloseTo(start.eastM, 6);
    expect(realDepthAt(state.boat.eastM, state.boat.northM, trogir)).toBeGreaterThan(3.5);
  });

  it('lies quietly on her lines in 12 and 20 knots', () => {
    for (const ws of [12, 20]) {
      const store = open(`?ar=trogir&pl=aci&ws=${ws}`);
      const { eastM, northM, headingDeg } = store.getState().boat;
      run(store, 90);
      const after = store.getState();
      expect(Math.hypot(after.boat.eastM - eastM, after.boat.northM - northM)).toBeLessThan(2);
      expect(Math.abs(wrap180(after.boat.headingDeg - headingDeg))).toBeLessThan(6);
    }
  });

  it('keeps the berth in the link and an older link at the channel’s entrance', () => {
    const link = serializeUrlState(open().getState());
    expect(link).toContain('pl=aci');
    const again = parseUrlState(link);
    expect(again.lines.lines).toHaveLength(3);
    expect(parseUrlState('?ar=trogir').harbour.place).toBe('trogir');
    expect(parseUrlState('?ar=trogir').lines.lines).toHaveLength(0);
  });

  it('lets her motor out between the piers and down the channel to open water', () => {
    const store = open();
    for (const code of ['ll', 'sp', 'ss'] as const)
      store.dispatch({ type: 'line', code, command: 'letGo' });
    const route: [number, number][] = [
      [372, -115],
      [364, -60],
      [300, -42],
      [100, -45],
      [-150, -60],
      [-420, -140],
    ];
    let next = 0;
    let t = 0;
    store.dispatch({ type: 'engine', command: { leverPct: 35 } });
    run(store, 600, () => {
      t += 0.05;
      const { boat } = store.getState();
      const goal = route[next];
      if (!goal) return;
      const [de, dn] = [goal[0] - boat.eastM, goal[1] - boat.northM];
      if (Math.hypot(de, dn) < 14) {
        next += 1;
        return;
      }
      const off = wrap180((Math.atan2(de, dn) * 180) / Math.PI - boat.headingDeg);
      store.dispatch({
        type: 'setControls',
        values: { ctl_rudder: Math.max(-35, Math.min(35, off * 1.2)) },
      });
    });
    const { eastM, northM } = store.getState().boat;
    expect(realDepthAt(eastM, northM, trogir)).toBeGreaterThan(10);
    // Nothing was bumped on the way (the fenders left out are torn off at speed).
    const bumps = store.getState().contact.reports.filter((r) => r.obstacleId !== 'fender');
    expect(bumps).toEqual([]);
    expect(next).toBe(route.length);
  });
});
