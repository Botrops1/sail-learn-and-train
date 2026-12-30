import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import adriatic from '../content/areas/adriatic.json';
import trogir from '../content/areas/trogir.json';
import { useArea, type AreaData } from '../src/model/area';
import { boat } from '../src/model/boat';
import {
  CALM,
  calmBand,
  calmBays,
  calmReason,
  calmWinds,
  growFetchField,
  newFetchField,
  startSizeKn,
  wavesAt,
  type CalmWindId,
  type FetchField,
} from '../src/model/calmWater';
import { localWindMean } from '../src/model/localWinds';
import { mapFetchKm } from '../src/model/fetch';
import { coastIndex } from '../src/model/realArea';
import { depthAt } from '../src/model/seabed';
import { seaSize } from '../src/model/waves';
import { heightField } from '../src/ui/calmPaint';
import { waveText } from '../src/ui/calmWater';

/** PHASE_DESKTOP2_SPEC 6: the calm water map says what the app's own waves will be. */
const REAL_AREA = trogir as unknown as AreaData;
beforeAll(() => useArea(REAL_AREA));
afterAll(() => useArea(adriatic as unknown as AreaData));

const wind = (id: CalmWindId) => {
  const found = calmWinds().find((w) => w.id === id);
  if (!found) throw new Error(id);
  return found;
};
const bandIn = (bayId: string, id: CalmWindId) => {
  const bay = calmBays().find((b) => b.id === bayId);
  if (!bay) throw new Error(bayId);
  return wavesAt(bay.eastM, bay.northM, wind(id)).band;
};
const whole = (fromDeg: number): FetchField => {
  const field = newFetchField(fromDeg);
  if (!field) throw new Error('no real map');
  while (!growFetchField(field, 50));
  return field;
};

describe('the calm water map', () => {
  it('has the winds of the area at their strongest', () => {
    expect(calmWinds()).toEqual([
      { id: 'bura', fromDeg: 45, kn: 24 },
      { id: 'jugo', fromDeg: 135, kn: 28 },
      { id: 'summer', fromDeg: -45, kn: 22 },
    ]);
  });

  it('puts a wave height into its band, the limit into the higher one', () => {
    expect([0, 0.199, 0.2, 0.399, 0.4, 0.699, 0.7, 3].map(calmBand)).toEqual([
      'calm',
      'calm',
      'some',
      'some',
      'rolling',
      'rolling',
      'rough',
      'rough',
    ]);
  });

  it('has bays in deep enough water inside the map, and none in the practice waters', () => {
    const box = REAL_AREA.real?.sailBox;
    if (!box) throw new Error('no box');
    for (const bay of calmBays()) {
      expect(depthAt(bay.eastM, bay.northM), bay.id).toBeGreaterThan(boat.dimensions.draft);
      expect(bay.eastM > box.west && bay.eastM < box.east, bay.id).toBe(true);
      expect(bay.northM > box.south && bay.northM < box.north, bay.id).toBe(true);
    }
    expect(calmBays().filter((bay) => bay.inView).length).toBe(5);
    expect(calmBays(adriatic as unknown as AreaData)).toEqual([]);
    expect(newFetchField(45, adriatic as unknown as AreaData)).toBeNull();
  });

  for (const id of ['bura', 'jugo', 'summer'] as const) {
    it(`shows the waves the boat will get (${id}): within 2 cm at 95 of 100 places`, () => {
      const { fromDeg, kn } = wind(id);
      const field = whole(fromDeg);
      const off: number[] = [];
      for (let row = 3; row < field.rows; row += 9) {
        for (let col = 2; col < field.cols; col += 11) {
          const km = field.km[row * field.cols + col] ?? -1;
          if (km < 0) continue;
          const e = field.west + (col + 0.5) * field.cellM;
          const n = field.south + (row + 0.5) * field.cellM;
          const real = seaSize(kn, mapFetchKm(e, n, fromDeg)).heightM;
          off.push(Math.abs(seaSize(kn, km).heightM - real));
        }
      }
      expect(off.length).toBeGreaterThan(1000);
      expect(off.filter((m) => m <= 0.02).length / off.length).toBeGreaterThanOrEqual(0.95);
    });
  }

  it('leaves the land out, and works in slices', () => {
    const field = newFetchField(45);
    if (!field || !REAL_AREA.real) throw new Error('no real map');
    expect(growFetchField(field, 10)).toBe(false);
    expect(field.done).toBe(10);
    const land = coastIndex(REAL_AREA.real);
    for (let col = 0; col < field.cols; col += 7) {
      const at = (row: number) => field.km[row * field.cols + col] ?? 0;
      const isLand = land.isLand(
        field.west + (col + 0.5) * CALM.cellM,
        field.south + 5.5 * CALM.cellM,
      );
      expect(at(5) < 0).toBe(isLand);
      expect(at(20)).toBe(-1);
    }
  });

  it('spreads the heights over the shore, so that the coast line cuts the colour', () => {
    const km = new Float32Array(49).fill(-1);
    for (let row = 0; row < 7; row += 1) km[row * 7] = 10;
    const field = { west: 0, south: 0, cellM: 50, cols: 7, rows: 7, fromDeg: 0, km, done: 7 };
    const heights = heightField(field, 20);
    const open = seaSize(20, 10).heightM;
    const row = Array.from(heights.slice(21, 28));
    expect(row.slice(0, 5).every((m) => Math.abs(m - open) < 1e-6)).toBe(true);
    expect(row.slice(5)).toEqual([0, 0]);
  });
});

describe('the words on the card', () => {
  it('never contradicts the scale: two decimals where one would cross a limit', () => {
    const cases = [0.03, 0.175, 0.198, 0.233, 0.382, 0.426, 0.66, 0.7, 1.16].map(waveText);
    expect(cases.map((text) => text.replace(' m', ''))).toEqual([
      '0.1',
      '0.17',
      '0.19',
      '0.2',
      '0.38',
      '0.4',
      '0.66',
      '0.7',
      '1.2',
    ]);
    for (let h = 0.1; h < 1; h += 0.007) {
      expect(calmBand(Number.parseFloat(waveText(h))), String(h)).toBe(calmBand(h));
    }
  });

  it('names the land only where land is near', () => {
    const stomorska = calmBays().find((bay) => bay.id === 'stomorska');
    const maslinica = calmBays().find((bay) => bay.id === 'maslinica');
    if (!stomorska || !maslinica) throw new Error('no bay');
    const why = (bay: typeof stomorska, kn: number) =>
      calmReason(wavesAt(bay.eastM, bay.northM, { fromDeg: 45, kn }), kn);
    expect([why(maslinica, 24), why(stomorska, 24)]).toEqual(['land', 'open']);
    expect([why(maslinica, 10), why(stomorska, 10)]).toEqual(['land', 'small']);
    expect([why(maslinica, 3), why(stomorska, 3)]).toEqual(['light', 'light']);
  });
});

describe('“Let this wind blow” blows no harder than the card says', () => {
  it('at any hour, although a bura is stronger after dark', () => {
    for (const { id, kn } of calmWinds()) {
      for (let hour = 0; hour < 24; hour += 3) {
        const utcMs = Date.UTC(2026, 6, 1, hour);
        const size = startSizeKn({ id, kn }, utcMs);
        const { twsKn } = localWindMean(id, size, utcMs, 3600);
        expect(twsKn, `${id} at ${hour}`).toBeLessThanOrEqual(kn + 1);
      }
    }
    const bura = calmWinds().find(({ id }) => id === 'bura');
    if (!bura) throw new Error('no bura');
    expect(startSizeKn(bura, Date.UTC(2026, 6, 1, 0))).toBeLessThan(bura.kn);
    expect(startSizeKn(bura, Date.UTC(2026, 6, 1, 12))).toBe(bura.kn);
  });
});

describe('PT-88 the calm bay changes with the wind', () => {
  it('in a bura the west end of Šolta is calm, the bays open to the north-east are not', () => {
    expect([bandIn('maslinica', 'bura'), bandIn('sesula', 'bura')]).toEqual(['calm', 'calm']);
    for (const id of ['rogac', 'necujam', 'stomorska'])
      expect(bandIn(id, 'bura'), id).toBe('rolling');
  });
  it('in a jugo the same bays are calm, and Krknjaši, open to the south, is not', () => {
    for (const id of ['rogac', 'necujam', 'stomorska']) expect(bandIn(id, 'jugo'), id).toBe('calm');
    expect(bandIn('krknjasi', 'bura')).toBe('calm');
    expect(bandIn('krknjasi', 'jugo')).toBe('some');
  });
  it('Maslinica, calm in a bura, is rough when the wind comes from the open west', () => {
    const bay = calmBays().find((b) => b.id === 'maslinica');
    if (!bay) throw new Error('no bay maslinica');
    expect(wavesAt(bay.eastM, bay.northM, { fromDeg: 270, kn: 20 }).band).toBe('rough');
  });
  it('the open water is rougher than every bay', () => {
    const open = wavesAt(2000, -9000, wind('bura')).heightM;
    for (const bay of calmBays()) {
      expect(wavesAt(bay.eastM, bay.northM, wind('bura')).heightM, bay.id).toBeLessThan(open);
    }
    expect(calmBand(open)).toBe('rough');
  });
});
