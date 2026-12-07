import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript build script without type declarations
import { closeRings, signedArea, simplifyRing } from '../scripts/area/build.mjs';
// @ts-expect-error plain JavaScript build script without type declarations
import { readTiffFloat32 } from '../scripts/area/tiff.mjs';

/**
 * PHASE_REAL_AREA_SPEC 6.7: the build script's pure steps (the TIFF reader, closing the open coast
 * along the data box, simplifying a ring), on hand-made input.
 */

type Entry = { tag: number; type: number; values: number[] };

/** A minimal one-IFD TIFF of 32-bit floats: strips (`tile` null) or tiles of `tile` × `tile`. */
function tiff(
  little: boolean,
  width: number,
  height: number,
  blocks: number[][],
  tile: number | null,
): Uint8Array {
  const dataStart = 8;
  const blockBytes = blocks.map((b) => b.length * 4);
  const offsets: number[] = [];
  let at = dataStart;
  for (const size of blockBytes) {
    offsets.push(at);
    at += size;
  }
  const entries: Entry[] = [
    { tag: 256, type: 3, values: [width] },
    { tag: 257, type: 3, values: [height] },
    { tag: 258, type: 3, values: [32] },
    { tag: 259, type: 3, values: [1] },
    { tag: 277, type: 3, values: [1] },
    { tag: 339, type: 3, values: [3] },
  ];
  if (tile === null) {
    entries.push(
      { tag: 273, type: 4, values: offsets },
      { tag: 278, type: 3, values: [Math.ceil(height / blocks.length)] },
      { tag: 279, type: 4, values: blockBytes },
    );
  } else {
    entries.push(
      { tag: 322, type: 3, values: [tile] },
      { tag: 323, type: 3, values: [tile] },
      { tag: 324, type: 4, values: offsets },
      { tag: 325, type: 4, values: blockBytes },
    );
  }
  entries.sort((a, b) => a.tag - b.tag);
  const ifd = at;
  const extraStart = ifd + 2 + entries.length * 12 + 4;
  const extra: { at: number; entry: Entry }[] = [];
  let extraAt = extraStart;
  for (const entry of entries) {
    const size = (entry.type === 3 ? 2 : 4) * entry.values.length;
    if (size > 4) {
      extra.push({ at: extraAt, entry });
      extraAt += size;
    }
  }
  const buffer = new ArrayBuffer(extraAt);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  bytes[0] = bytes[1] = little ? 0x49 : 0x4d;
  view.setUint16(2, 42, little);
  view.setUint32(4, ifd, little);
  blocks.forEach((block, i) =>
    block.forEach((v, k) => view.setFloat32((offsets[i] ?? 0) + k * 4, v, little)),
  );
  view.setUint16(ifd, entries.length, little);
  entries.forEach((entry, i) => {
    const p = ifd + 2 + i * 12;
    view.setUint16(p, entry.tag, little);
    view.setUint16(p + 2, entry.type, little);
    view.setUint32(p + 4, entry.values.length, little);
    const outside = extra.find((x) => x.entry === entry);
    const write = (base: number) =>
      entry.values.forEach((v, k) =>
        entry.type === 3
          ? view.setUint16(base + k * 2, v, little)
          : view.setUint32(base + k * 4, v, little),
      );
    if (outside) {
      view.setUint32(p + 8, outside.at, little);
      write(outside.at);
    } else write(p + 8);
  });
  return bytes;
}

describe('readTiffFloat32 (6.7)', () => {
  it('reads a big-endian 3 × 2 strip TIFF', () => {
    const file = tiff(
      false,
      3,
      2,
      [
        [1.5, -2, 3],
        [4, 5, -6.25],
      ],
      null,
    );
    const { width, height, values } = readTiffFloat32(file);
    expect([width, height]).toEqual([3, 2]);
    expect([...values]).toEqual([1.5, -2, 3, 4, 5, -6.25]);
  });

  it('reads a little-endian tiled TIFF whose 2 × 2 tile runs past the edge', () => {
    // Tile 0 covers columns 0–1, tile 1 columns 2–3 (column 3 is past the edge and cut).
    const file = tiff(
      true,
      3,
      2,
      [
        [1, 2, 4, 5],
        [3, 99, 6, 99],
      ],
      2,
    );
    const { width, height, values } = readTiffFloat32(file);
    expect([width, height]).toEqual([3, 2]);
    expect([...values]).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

const BOX = { west: 0, east: 100, south: 0, north: 100 };

describe('closeRings (6.7)', () => {
  it('closes a chain round the south-east corner when the land lies there', () => {
    // Land on the left of travel (section 2): a chain that comes in from the east edge at y = 50
    // and leaves at the south edge at x = 50 has the south-east corner on its land side.
    const chain = [
      [110, 50],
      [50, 50],
      [50, -10],
    ];
    const rings = closeRings([chain], [], BOX) as number[][][];
    expect(rings).toHaveLength(1);
    const ring = rings[0] ?? [];
    expect(ring).toContainEqual([100, 0]);
    expect(ring).not.toContainEqual([0, 0]);
    expect(ring).not.toContainEqual([100, 100]);
    expect(ring).not.toContainEqual([0, 100]);
    expect(signedArea(ring)).toBeGreaterThan(0);
  });

  it('a chain from the south edge to the east edge holds the other three corners', () => {
    const chain = [
      [50, -10],
      [50, 50],
      [110, 50],
    ];
    const rings = closeRings([chain], [], BOX) as number[][][];
    expect(rings).toHaveLength(1);
    const ring = rings[0] ?? [];
    expect(ring).not.toContainEqual([100, 0]);
    for (const corner of [
      [100, 100],
      [0, 100],
      [0, 0],
    ]) {
      expect(ring).toContainEqual(corner);
    }
    expect(signedArea(ring)).toBeGreaterThan(0);
  });

  it('adds no corner where the chain leaves and re-enters at the same boundary point', () => {
    // In from the west edge, out through the south edge at (50, 0), back in through the same
    // point, out at the east edge: the two pieces join at (50, 0) with no corner between them.
    const chain = [
      [-10, 50],
      [50, 50],
      [50, -10],
      [50, 40],
      [110, 40],
    ];
    const rings = closeRings([chain], [], BOX) as number[][][];
    expect(rings).toHaveLength(1);
    const ring = rings[0] ?? [];
    expect(ring).toContainEqual([50, 0]);
    expect(ring).not.toContainEqual([0, 0]);
    expect(ring).not.toContainEqual([100, 0]);
    expect(ring).toContainEqual([100, 100]);
    expect(ring).toContainEqual([0, 100]);
    expect(signedArea(ring)).toBeGreaterThan(0);
  });

  it('keeps an island that crosses the box and drops one wholly outside', () => {
    const crossing = [
      [90, 40],
      [120, 40],
      [120, 60],
      [90, 60],
    ];
    const outside = [
      [200, 200],
      [210, 200],
      [210, 210],
    ];
    expect(closeRings([], [crossing, outside], BOX)).toEqual([crossing]);
  });
});

describe('simplifyRing (6.7)', () => {
  it('keeps a 1,000-vertex circle counter-clockwise and within 5 m', () => {
    const radius = 500;
    const ring = Array.from({ length: 1000 }, (_, i) => {
      const a = (i / 1000) * 2 * Math.PI;
      return [radius * Math.cos(a), radius * Math.sin(a)];
    });
    const simple = simplifyRing(ring, 5) as number[][];
    expect(simple.length).toBeLessThan(ring.length);
    expect(simple.length).toBeGreaterThan(3);
    expect(signedArea(simple)).toBeGreaterThan(0);
    // Every original vertex lies within 5 m of the simplified outline.
    const dist = (p: number[], a: number[], b: number[]) => {
      const dx = (b[0] ?? 0) - (a[0] ?? 0);
      const dy = (b[1] ?? 0) - (a[1] ?? 0);
      const l2 = dx * dx + dy * dy;
      const t = Math.max(
        0,
        Math.min(1, (((p[0] ?? 0) - (a[0] ?? 0)) * dx + ((p[1] ?? 0) - (a[1] ?? 0)) * dy) / l2),
      );
      return Math.hypot((p[0] ?? 0) - (a[0] ?? 0) - t * dx, (p[1] ?? 0) - (a[1] ?? 0) - t * dy);
    };
    for (const p of ring) {
      let best = Infinity;
      for (let i = 0; i < simple.length; i += 1) {
        best = Math.min(
          best,
          dist(p, simple[i] ?? [0, 0], simple[(i + 1) % simple.length] ?? [0, 0]),
        );
      }
      expect(best).toBeLessThanOrEqual(5 + 1e-9);
    }
  });
});
