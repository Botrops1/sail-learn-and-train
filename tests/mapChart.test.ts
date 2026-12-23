import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import NAMES from '../content/areas/names.json';
import { initialState } from '../src/app/store';
import { AREAS, area, useArea, type AreaData } from '../src/model/area';
import { boat } from '../src/model/boat';
import { gridAt, gridBox } from '../src/model/realArea';
import { areaGoals } from '../src/model/route';
import { depthAt } from '../src/model/seabed';
import {
  contourLines,
  depthField,
  depthNumbers,
  depthText,
  landColour,
  shallowShare,
  tileLevel,
  waterColour,
} from '../src/ui/mapChart';
import { mapToScreen, wheelFactor, zoomAbout, zoomedScale } from '../src/ui/mapGeometry';
import { areaNames } from '../src/ui/mapNames';
import {
  ZOOM_LEVELS,
  mapLayout,
  pickMap,
  spotAt,
  spotWords,
  type MapViewport,
} from '../src/ui/mapView';

const trogir = JSON.parse(readFileSync('content/areas/trogir.json', 'utf8')) as AreaData;
const width = (text: string) => text.length * 7;
const view = (overrides: Partial<MapViewport> = {}): MapViewport => ({
  centreEastM: 0,
  centreNorthM: 0,
  upDeg: 0,
  metresPerPx: 1,
  widthPx: 800,
  heightPx: 600,
  centreXPx: 400,
  centreYPx: 300,
  boatXPx: 400,
  boatYPx: 300,
  ...overrides,
});
const sum = (c: readonly number[]) => c.reduce((a, b) => a + b, 0);

afterEach(() => useArea(AREAS.adriatic as AreaData));

describe('zooming the map', () => {
  it('the place under the pointer stays there, north up and boat up', () => {
    for (const upDeg of [0, 135]) {
      const before = view({ upDeg, centreEastM: 40, centreNorthM: -70 });
      const under = [310, 95] as const;
      const [centreEastM, centreNorthM] = zoomAbout(before, ...under, 3.7);
      const after = { ...before, centreEastM, centreNorthM, metresPerPx: 3.7 };
      for (const [e, n] of [zoomAbout(before, ...under, 0)]) {
        const at = mapToScreen(e, n, after);
        expect(at.x).toBeCloseTo(under[0], 6);
        expect(at.y).toBeCloseTo(under[1], 6);
      }
    }
  });

  it('the wheel zooms out downwards and in upwards, a pinch faster, and never by a leap', () => {
    const wheel = (deltaY: number, ctrlKey = false, deltaMode = 0) =>
      wheelFactor({ deltaY, deltaMode, ctrlKey });
    expect(wheel(100)).toBeGreaterThan(1.1);
    expect(wheel(-100)).toBeCloseTo(1 / wheel(100), 9);
    expect(wheel(10, true)).toBeGreaterThan(wheel(10));
    expect(wheel(3, false, 1)).toBeGreaterThan(wheel(3));
    expect(wheel(100_000)).toBeLessThan(1.5);
  });

  it('stays between the closest and the widest button level', () => {
    expect(zoomedScale(0.12, 0.5)).toBe(ZOOM_LEVELS[0]);
    expect(zoomedScale(60, 4)).toBe(ZOOM_LEVELS.at(-1));
  });
});

describe('the chart', () => {
  it('water gets darker with the depth, and red where she would touch', () => {
    const depths = [0, 3, 5, 10, 20, 40, 100].map((d) => sum(waterColour(d, 0)));
    expect(depths).toEqual([...depths].sort((a, b) => b - a));
    const [red, , blue] = waterColour(boat.dimensions.draft - 0.1);
    expect(red).toBeGreaterThan(blue);
    expect(waterColour(boat.dimensions.draft + 0.1)).toEqual(
      waterColour(boat.dimensions.draft + 0.1, 0),
    );
    expect(shallowShare(1)).toBe(1);
    expect(shallowShare(16)).toBe(0);
  });

  it('a slope that faces the north-west light is brighter than one that turns away', () => {
    expect(sum(landColour(100, 0.2, -0.2))).toBeGreaterThan(sum(landColour(100, -0.2, 0.2)));
  });

  it('a tile is never drawn much larger than it was painted', () => {
    for (let scale = 0.1; scale <= 64; scale *= 1.07) {
      const tile = tileLevel(scale);
      expect(tile.metresPerPx / scale).toBeLessThanOrEqual(1.3);
      expect(scale / tile.metresPerPx).toBeLessThanOrEqual(2);
    }
  });

  it('a contour runs where the depth is reached, and leaves the land out unless asked', () => {
    // Three columns: 0, 10, 20 m deep.
    const field = [0, 10, 20, 0, 10, 20, 0, 10, 20];
    expect(contourLines(field, 3, 5)).toEqual([0.5, 0, 0.5, 1, 0.5, 1, 0.5, 2]);
    const shore = field.map((d) => (d === 0 ? -10 : d));
    expect(contourLines(shore, 3, 5)).toEqual([]);
    expect(contourLines(shore, 3, 0, true)).toHaveLength(8);
  });

  it('the shortcut for the depths far from the coast agrees with the sounder', () => {
    const size = 33;
    for (const [west, north, step] of [
      [-700, 300, 8],
      [4000, -8500, 16],
      [-4500, -3500, 16],
    ] as const) {
      const field = depthField(west, north, step, size, trogir);
      for (let i = 0; i < size * size; i += 7) {
        const real = depthAt(west + (i % size) * step, north - Math.floor(i / size) * step, trogir);
        if (real > 0) expect(field[i]).toBeCloseTo(real, 1);
        else expect(field[i]).toBeLessThanOrEqual(0);
      }
    }
  });

  it('the grid box is the data the depths come from', () => {
    const grid = trogir.real?.grid;
    if (!grid) throw new Error('no grid');
    const box = gridBox(grid, trogir.position);
    const sail = trogir.real?.sailBox;
    expect(box.west).toBeLessThan(sail?.west ?? 0);
    expect(box.north).toBeGreaterThan(sail?.north ?? 0);
    // Beyond the box the grid only repeats its edge.
    const edge = gridAt(grid, box.east, 0, trogir.position);
    expect(gridAt(grid, box.east + 5000, 0, trogir.position)).toBe(edge);
  });

  it('depth numbers stand in the water of the map only, as the sounder reads there', () => {
    expect(depthText(4.52)).toBe('4.5');
    expect(depthText(23.6)).toBe('24');
    useArea(trogir);
    const numbers = depthNumbers(view({ metresPerPx: 16 }));
    expect(numbers.length).toBeGreaterThan(10);
    for (const { eastM, northM, text } of numbers) {
      expect(text).toBe(depthText(depthAt(eastM, northM)));
      expect(eastM).toBeGreaterThan(trogir.real?.sailBox.west ?? 0);
    }
    useArea(AREAS.adriatic as AreaData);
    // The practice waters' open sea is 40 m everywhere: nothing to read there.
    expect(depthNumbers(view())).toEqual([]);
  });
});

describe('names on the chart', () => {
  it('towns and villages stand on land, waters in the water, all of them on the map', () => {
    const { west, east, south, north } = gridBox(
      trogir.real?.grid as NonNullable<AreaData['real']>['grid'],
      trogir.position,
    );
    expect(NAMES.trogir.names.length).toBeGreaterThan(10);
    for (const name of areaNames('trogir')) {
      const { eastM, northM } = name;
      expect(eastM > west && eastM < east && northM > south && northM < north, name.name).toBe(
        true,
      );
      expect(depthAt(eastM, northM, trogir) > 0, name.name).toBe(name.kind === 'water');
    }
  });

  it('the practice waters name their marina and bay', () => {
    expect(area.id).toBe('adriatic');
    expect(areaNames().map((n) => n.name)).toEqual(['Marina', 'Bay']);
  });
});

describe('zoomed out the map is a chart', () => {
  it('no words of the sailing diagram, a small no-go wedge, and taps that agree with it', () => {
    const state = initialState();
    const close = mapLayout(state, view(), width);
    const wide = mapLayout(state, view({ metresPerPx: 4 }), width);
    expect(close.labels.length).toBeGreaterThan(5);
    expect(wide.labels).toEqual([]);
    expect(wide.wedgeRadiusPx).toBeLessThan(close.wedgeRadiusPx);
    // 80 px from the boat, a little off the wind (the blue arrow lies on the other side).
    const a = ((close.windFromScreenDeg + 30) * Math.PI) / 180;
    const [x, y] = [400 + 80 * Math.sin(a), 300 - 80 * Math.cos(a)];
    expect(pickMap(state, view(), width, x, y)).toBe('term_no_go_zone');
    expect(pickMap(state, view({ metresPerPx: 4 }), width, x, y)).toBeNull();
  });
});

describe('a tap on the map', () => {
  const state = initialState();

  it('on the water says how deep, how far and which way', () => {
    const spot = spotAt(state, view(), 400, 100);
    expect(spot).toEqual({ goalId: null, eastM: 0, northM: 200 });
    expect(spotWords(state, spot as NonNullable<typeof spot>)).toEqual({
      title: '40 m deep',
      where: '200 m away, bearing 000°',
    });
  });

  it('on land and in the shallows says so', () => {
    const at = (eastM: number, northM: number) =>
      spotWords(state, { goalId: null, eastM, northM }).title;
    expect(at(-2000, 1000)).toBe('Land');
    expect(at(-1345, 1000)).toMatch(/^Too shallow for her: \d\.\d m$/);
  });

  it('near a goal’s pin takes the goal, unless she sails there already', () => {
    const goal = areaGoals().find((g) => g.id === 'sea');
    if (!goal) throw new Error('no goal');
    const at = mapToScreen(goal.eastM, goal.northM, view({ metresPerPx: 8 }));
    const spot = spotAt(state, view({ metresPerPx: 8 }), at.x + 9, at.y);
    expect(spot?.goalId).toBe('sea');
    expect(spotWords(state, spot as NonNullable<typeof spot>).title).toBe('Out at sea, north');
  });

  it('beyond the edge of the real map there is nothing to say', () => {
    useArea(trogir);
    expect(spotAt(state, view({ metresPerPx: 64 }), 2, 300)).toBeNull();
  });
});
