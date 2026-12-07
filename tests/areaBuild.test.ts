import { describe, expect, it } from 'vitest';
import {
  closeRings as close,
  joinChains,
  ringArea as area,
  seamarkOf as of,
  simplifyRing as simplify,
} from '../scripts/area/build.mjs';
import { readTiffFloat32 as readTiff } from '../scripts/area/tiff.mjs';

/** PHASE_REAL_AREA_SPEC 6.7: the build script's pure steps. */

type Pt = [number, number];
type Ring = Pt[];

/** A TIFF of float32 values: one IFD with the given SHORT/LONG tags, then the data blocks. */
function tiff(le: boolean, tags: [number, number[]][], blocks: number[][]): Uint8Array {
  const entries = tags.length;
  const ifdSize = 2 + entries * 12 + 4;
  let at = 8 + ifdSize;
  // Arrays longer than one LONG go after the IFD.
  const extra: { tag: number; offset: number }[] = [];
  for (const [tag, vals] of tags) {
    if (vals.length > 1) {
      extra.push({ tag, offset: at });
      at += vals.length * 4;
    }
  }
  const blockOffsets: number[] = [];
  for (const b of blocks) {
    blockOffsets.push(at);
    at += b.length * 4;
  }
  const buf = new ArrayBuffer(at);
  const v = new DataView(buf);
  v.setUint8(0, le ? 0x49 : 0x4d);
  v.setUint8(1, le ? 0x49 : 0x4d);
  v.setUint16(2, 42, le);
  v.setUint32(4, 8, le);
  v.setUint16(8, entries, le);
  tags.forEach(([tag, raw], i) => {
    const vals = raw.map((x) =>
      x === -1 ? (blockOffsets[0] ?? 0) : x === -2 ? (blockOffsets[1] ?? 0) : x,
    );
    const p = 10 + i * 12;
    v.setUint16(p, tag, le);
    v.setUint16(p + 2, 4, le);
    v.setUint32(p + 4, vals.length, le);
    const ex = extra.find((e) => e.tag === tag);
    if (ex) {
      v.setUint32(p + 8, ex.offset, le);
      vals.forEach((x, k) => v.setUint32(ex.offset + k * 4, x, le));
    } else v.setUint32(p + 8, vals[0] ?? 0, le);
  });
  blocks.forEach((b, i) =>
    b.forEach((x, k) => v.setFloat32((blockOffsets[i] ?? 0) + k * 4, x, le)),
  );
  return new Uint8Array(buf);
}

describe('readTiffFloat32', () => {
  it('reads a big-endian 3 × 2 strip image', () => {
    const t = tiff(
      false,
      [
        [256, [3]],
        [257, [2]],
        [258, [32]],
        [259, [1]],
        [273, [-1]],
        [277, [1]],
        [278, [2]],
        [279, [24]],
        [339, [3]],
      ],
      [[1, 2, 3, 4, 5, 6]],
    );
    const r = readTiff(t);
    expect([r.width, r.height]).toEqual([3, 2]);
    expect([...r.values]).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('reads a little-endian tiled image whose second tile runs past the edge', () => {
    const t = tiff(
      true,
      [
        [256, [3]],
        [257, [2]],
        [258, [32]],
        [259, [1]],
        [277, [1]],
        [322, [2]],
        [323, [2]],
        [324, [-1, -2]],
        [325, [16, 16]],
        [339, [3]],
      ],
      [
        [1, 2, 4, 5],
        [3, 99, 6, 99],
      ],
    );
    const r = readTiff(t);
    expect([...r.values]).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('refuses a compressed image, naming the tag', () => {
    const t = tiff(
      false,
      [
        [256, [1]],
        [257, [1]],
        [258, [32]],
        [259, [5]],
        [273, [-1]],
        [277, [1]],
        [279, [4]],
        [339, [3]],
      ],
      [[1]],
    );
    expect(() => readTiff(t)).toThrow(/259/);
  });
});

const BOX = { west: 0, east: 100, south: 0, north: 100 };

describe('joinChains and closeRings', () => {
  it('joins ways through shared end nodes into an island and an open chain', () => {
    const nodes = new Map<number, Pt>([
      [1, [0, 0]],
      [2, [1, 0]],
      [3, [1, 1]],
      [4, [5, 5]],
      [5, [6, 5]],
      [6, [7, 5]],
    ]);
    const { closed, open } = joinChains(
      [
        { id: 10, nodes: [2, 3, 1] },
        { id: 11, nodes: [1, 2] },
        { id: 12, nodes: [5, 6] },
        { id: 13, nodes: [4, 5] },
      ],
      nodes,
    );
    expect(closed).toHaveLength(1);
    expect(closed[0]).toHaveLength(3);
    expect(open).toEqual([
      [
        [5, 5],
        [6, 5],
        [7, 5],
      ],
    ]);
  });

  it('closes a chain along the box with the corner on the land side, counter-clockwise', () => {
    // The land is on the left of travel (OSM): in from the east edge, out through the south edge,
    // so the land is the south-east corner. (Decided in the M125 PR: with the land on the left,
    // a ring holding the south-east corner enters at the east edge and leaves at the south edge.)
    const rings = close(
      [
        [
          [110, 50],
          [50, 50],
          [50, -10],
        ],
      ],
      [],
      BOX,
    );
    expect(rings).toHaveLength(1);
    const ring = rings[0] ?? [];
    expect(ring).toContainEqual([100, 0]);
    expect(ring).not.toContainEqual([0, 0]);
    expect(ring).not.toContainEqual([100, 100]);
    expect(area(ring)).toBeGreaterThan(0);
  });

  it('adds no corner when the chain leaves and comes back in at the same boundary point', () => {
    const rings = close(
      [
        [
          [70, -10],
          [70, 50],
          [50, 50],
          [50, 10],
          [60, -10],
          [50, 10],
          [40, 10],
          [40, -10],
        ],
      ],
      [],
      BOX,
    );
    expect(rings).toHaveLength(1);
    const ring = rings[0] ?? [];
    for (const corner of [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ]) {
      expect(ring).not.toContainEqual(corner);
    }
    expect(area(ring)).toBeGreaterThan(0);
  });

  it('refuses a chain that ends inside the box', () => {
    expect(() =>
      close(
        [
          [
            [50, 50],
            [150, 50],
          ],
        ],
        [],
        BOX,
      ),
    ).toThrow(/widen the data box/);
  });

  it('drops islands wholly outside the box and keeps the ones crossing it', () => {
    const outside: Ring = [
      [200, 200],
      [210, 200],
      [210, 210],
    ];
    const crossing: Ring = [
      [90, 90],
      [120, 90],
      [120, 120],
    ];
    expect(close([], [outside, crossing], BOX)).toEqual([crossing]);
  });
});

describe('simplifyRing', () => {
  it('keeps a 1,000-vertex circle counter-clockwise and within 5 m', () => {
    const r = 500;
    const circle: Ring = Array.from({ length: 1000 }, (_, i) => {
      const a = (i / 1000) * 2 * Math.PI;
      return [r * Math.cos(a), r * Math.sin(a)];
    });
    const s = simplify(circle, 5);
    expect(s.length).toBeLessThan(200);
    expect(s.length).toBeGreaterThan(10);
    expect(area(s)).toBeGreaterThan(0);
    // Every original vertex lies within 5 m of the simplified ring.
    for (const p of circle) {
      let best = Infinity;
      for (let i = 0; i < s.length; i += 1) {
        const a = s[i] as Pt;
        const b = s[(i + 1) % s.length] as Pt;
        const ex = b[0] - a[0];
        const ey = b[1] - a[1];
        const t = Math.max(
          0,
          Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey)),
        );
        best = Math.min(best, Math.hypot(p[0] - a[0] - t * ex, p[1] - a[1] - t * ey));
      }
      expect(best).toBeLessThanOrEqual(5 + 1e-9);
    }
  });
});

describe('seamarkOf (table 3.4)', () => {
  const o = { latitudeDeg: 43.5, longitudeDeg: 16.2 };
  it('reads a lateral buoy and forces its light to the IALA A colour', () => {
    const m = of(
      {
        type: 'node',
        lat: 43.5,
        lon: 16.2,
        tags: {
          'seamark:type': 'buoy_lateral',
          'seamark:buoy_lateral:category': 'starboard',
          'seamark:light:colour': 'red',
          'seamark:light:character': 'Fl',
          'seamark:light:period': '3',
          'seamark:name': 'X',
        },
      },
      o,
    );
    expect(m).toEqual({
      kind: 'starboard',
      shape: 'buoy',
      eastM: 0,
      northM: 0,
      name: 'X',
      light: { colour: 'green', character: 'Fl', group: 1, periodS: 3 },
    });
  });

  it('takes the first sector, sums the group and cuts the character', () => {
    const m = of(
      {
        type: 'way',
        center: { lat: 43.5, lon: 16.2 },
        tags: {
          'seamark:type': 'light_minor',
          'seamark:light:1:colour': 'white;red',
          'seamark:light:1:character': 'Q(6)+LFl',
          'seamark:light:1:group': '2+1',
        },
      },
      o,
    );
    expect(m?.light).toEqual({ colour: 'white', character: 'Q', group: 3, periodS: 1 });
  });

  it('skips a lateral mark without a category, a rock and an unlisted type', () => {
    expect(
      of({ type: 'node', lat: 43.5, lon: 16.2, tags: { 'seamark:type': 'buoy_lateral' } }, o),
    ).toBeNull();
    expect(
      of({ type: 'node', lat: 43.5, lon: 16.2, tags: { 'seamark:type': 'rock' } }, o),
    ).toBeNull();
    expect(
      of({ type: 'node', lat: 43.5, lon: 16.2, tags: { 'seamark:type': 'mooring' } }, o),
    ).toBeNull();
  });
});
