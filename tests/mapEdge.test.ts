import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import trogirFile from '../content/areas/trogir.json';
import { initialState, reduce, type AppState } from '../src/app/store';
import { ALERT_INFO, EMPTY_ALERTS, alertTag, recordAlerts } from '../src/model/alerts';
import { AREAS, useArea, type AreaData } from '../src/model/area';
import { distanceInside, keepOnMap, MAP_EDGE_START, nextNearArmed } from '../src/model/mapEdge';
import { initialBoat } from '../src/model/motion';
import { REAL } from '../src/model/realArea';

/** PHASE_REAL_AREA_SPEC 10.4: the edge of the real map. */

const box = { west: 0, east: 1000, south: 0, north: 2000 };

describe('distanceInside', () => {
  it('inside, on the edge and outside', () => {
    expect(distanceInside(box, 500, 1000)).toBe(500);
    expect(distanceInside(box, 900, 1000)).toBe(100);
    expect(distanceInside(box, 1000, 1000)).toBe(0);
    expect(distanceInside(box, 500, 0)).toBe(0);
    expect(distanceInside(box, 1010, 1000)).toBe(-10);
    expect(distanceInside(box, 500, -30)).toBe(-30);
  });
});

describe('keepOnMap', () => {
  it('inside: unchanged, not clamped', () => {
    const boat = initialBoat({ eastM: 500, northM: 1000, headingDeg: 90, speedMps: 3 });
    const kept = keepOnMap(boat, box);
    expect(kept.clamped).toBe(false);
    expect(kept.boat).toBe(boat);
  });
  it('outside heading out: clamped 0.5 m inside, speed and sway 0, heading and turn kept', () => {
    const boat = initialBoat({
      eastM: 1003,
      northM: 1000,
      headingDeg: 90,
      speedMps: 3,
      swayMps: 0.4,
      yawRateDegS: 2,
    });
    const kept = keepOnMap(boat, box);
    expect(kept.clamped).toBe(true);
    expect(kept.boat.eastM).toBeCloseTo(1000 - REAL.edgeInsetM, 9);
    expect(kept.boat.northM).toBe(1000);
    expect(kept.boat.speedMps).toBe(0);
    expect(kept.boat.swayMps).toBe(0);
    expect(kept.boat.headingDeg).toBe(90);
    expect(kept.boat.yawRateDegS).toBe(2);
  });
  it('outside heading in: clamped, speed kept', () => {
    const boat = initialBoat({ eastM: 1003, northM: 1000, headingDeg: 270, speedMps: 3 });
    const kept = keepOnMap(boat, box);
    expect(kept.clamped).toBe(true);
    expect(kept.boat.eastM).toBeCloseTo(999.5, 9);
    expect(kept.boat.speedMps).toBe(3);
  });
  it('within the inset, sideways out: the sway alone counts', () => {
    // Heading north, sliding to starboard (east) through the east edge.
    const boat = initialBoat({
      eastM: 999.8,
      northM: 1000,
      headingDeg: 0,
      speedMps: 0,
      swayMps: 1,
    });
    const kept = keepOnMap(boat, box);
    expect(kept.clamped).toBe(true);
    expect(kept.boat.eastM).toBeCloseTo(999.5, 9);
    expect(kept.boat.swayMps).toBe(0);
  });
  it('in a corner heading out of both edges', () => {
    const boat = initialBoat({ eastM: 1004, northM: 2006, headingDeg: 45, speedMps: 2 });
    const kept = keepOnMap(boat, box);
    expect(kept.clamped).toBe(true);
    expect(kept.boat.eastM).toBeCloseTo(999.5, 9);
    expect(kept.boat.northM).toBeCloseTo(1999.5, 9);
    expect(kept.boat.speedMps).toBe(0);
  });
});

describe('the near notice', () => {
  it('falls below 500 m, stays between 500 and 700, re-arms above 700', () => {
    let armed = true;
    armed = nextNearArmed(armed, 600);
    expect(armed).toBe(true);
    armed = nextNearArmed(armed, 499);
    expect(armed).toBe(false);
    armed = nextNearArmed(armed, 600);
    expect(armed).toBe(false);
    armed = nextNearArmed(armed, 700);
    expect(armed).toBe(false);
    armed = nextNearArmed(armed, 701);
    expect(armed).toBe(true);
  });

  it('two alert kinds, tagged steering, opening env_map_edge', () => {
    expect(ALERT_INFO.mapEdgeNear).toEqual({ learnId: 'env_map_edge', severity: 'info' });
    expect(ALERT_INFO.mapEdge).toEqual({ learnId: 'env_map_edge', severity: 'warning' });
    const entry = { n: 1, atS: 0, severity: 'info' as const };
    expect(alertTag({ ...entry, kind: 'mapEdgeNear' })).toBe('steering');
    expect(alertTag({ ...entry, kind: 'mapEdge' })).toBe('steering');
  });

  it('records each alert once as it starts', () => {
    const s = initialState();
    const at = (mapEdge: AppState['mapEdge']) => ({ ...s, mapEdge });
    let log = recordAlerts(EMPTY_ALERTS, at(MAP_EDGE_START), at(MAP_EDGE_START));
    expect(log.entries).toHaveLength(0);
    log = recordAlerts(log, at(MAP_EDGE_START), at({ clamped: false, nearArmed: false }));
    log = recordAlerts(
      log,
      at({ clamped: false, nearArmed: false }),
      at({ clamped: true, nearArmed: false }),
    );
    log = recordAlerts(
      log,
      at({ clamped: true, nearArmed: false }),
      at({ clamped: true, nearArmed: false }),
    );
    expect(log.entries.map((e) => [e.kind, e.severity])).toEqual([
      ['mapEdgeNear', 'info'],
      ['mapEdge', 'warning'],
    ]);
  });
});

describe('the step in the real area', () => {
  const trogir = trogirFile as unknown as AreaData;
  beforeAll(() => useArea(trogir));
  afterAll(() => useArea(AREAS.adriatic as AreaData));

  it('starts near the edge: the notice at the first step; the boat stops at the edge', () => {
    const east = trogir.real?.sailBox.east ?? 0;
    let state = initialState({
      boat: { mode: 'sailing', eastM: east - 5, northM: -5000, headingDeg: 90, speedMps: 4 },
    });
    expect(state.mapEdge).toEqual(MAP_EDGE_START);
    state = reduce(state, { type: 'step', dt: 0.1 });
    expect(state.alerts.entries.map((e) => e.kind)).toContain('mapEdgeNear');
    for (let i = 0; i < 40; i += 1) state = reduce(state, { type: 'step', dt: 0.1 });
    expect(state.boat.eastM).toBeLessThanOrEqual(east - REAL.edgeInsetM + 1e-9);
    expect(state.mapEdge.clamped).toBe(true);
    expect(state.alerts.entries.filter((e) => e.kind === 'mapEdge')).toHaveLength(1);
    expect(state.alerts.entries.filter((e) => e.kind === 'mapEdgeNear')).toHaveLength(1);
  });
});

describe('the made-up area', () => {
  it('never clamps or warns', () => {
    let state = initialState({
      boat: { mode: 'sailing', eastM: 60000, northM: 0, headingDeg: 90, speedMps: 4 },
    });
    for (let i = 0; i < 10; i += 1) state = reduce(state, { type: 'step', dt: 0.1 });
    expect(state.mapEdge).toEqual(MAP_EDGE_START);
    expect(state.boat.eastM).toBeGreaterThan(60000);
  });
});
