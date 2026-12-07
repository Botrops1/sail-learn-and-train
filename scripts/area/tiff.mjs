// A minimal GeoTIFF reader for EMODnet's float32 replies (PHASE_REAL_AREA_SPEC 3.1).
// Uncompressed, one sample of 32-bit float per pixel, stripped or tiled, either byte order.

/**
 * @param {ArrayBuffer | Uint8Array} input
 * @returns {{ width: number, height: number, values: Float32Array }}
 */
export function readTiffFloat32(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const order = String.fromCharCode(bytes[0], bytes[1]);
  if (order !== 'II' && order !== 'MM') throw new Error('TIFF: unknown byte order');
  const le = order === 'II';
  if (view.getUint16(2, le) !== 42) throw new Error('TIFF: not a classic TIFF');
  const ifd = view.getUint32(4, le);
  const count = view.getUint16(ifd, le);
  /** @type {Map<number, number[]>} */
  const tags = new Map();
  for (let i = 0; i < count; i++) {
    const at = ifd + 2 + i * 12;
    const tag = view.getUint16(at, le);
    const type = view.getUint16(at + 2, le);
    const n = view.getUint32(at + 4, le);
    const size = type === 3 ? 2 : type === 4 ? 4 : type === 16 ? 8 : 1;
    const dataAt = n * size <= 4 ? at + 8 : view.getUint32(at + 8, le);
    const vals = [];
    for (let k = 0; k < n; k++) {
      const p = dataAt + k * size;
      if (type === 3) vals.push(view.getUint16(p, le));
      else if (type === 4) vals.push(view.getUint32(p, le));
      else if (type === 16) vals.push(Number(view.getBigUint64(p, le)));
      else vals.push(view.getUint8(p));
    }
    tags.set(tag, vals);
  }
  const one = (/** @type {number} */ t) => {
    const v = tags.get(t);
    if (!v) throw new Error(`TIFF: tag ${t} missing`);
    return v[0];
  };
  const width = one(256);
  const height = one(257);
  /** @type {[number, number][]} */
  const must = [
    [258, 32],
    [259, 1],
    [277, 1],
    [339, 3],
  ];
  for (const [t, v] of must) {
    const got = tags.has(t) ? one(t) : t === 259 || t === 277 ? 1 : NaN;
    if (got !== v) throw new Error(`TIFF: tag ${t} is ${got}, expected ${v}`);
  }
  const values = new Float32Array(width * height);
  const readBlock = (
    /** @type {number} */ offset,
    /** @type {number} */ bw,
    /** @type {number} */ bh,
    /** @type {number} */ x0,
    /** @type {number} */ y0,
  ) => {
    for (let r = 0; r < bh; r++) {
      const y = y0 + r;
      if (y >= height) break;
      for (let c = 0; c < bw; c++) {
        const x = x0 + c;
        if (x >= width) continue;
        values[y * width + x] = view.getFloat32(offset + (r * bw + c) * 4, le);
      }
    }
  };
  if (tags.has(322)) {
    const tw = one(322);
    const th = one(323);
    const offsets = /** @type {number[]} */ (tags.get(324));
    const across = Math.ceil(width / tw);
    offsets.forEach((off, i) =>
      readBlock(off, tw, th, (i % across) * tw, Math.floor(i / across) * th),
    );
  } else if (tags.has(273)) {
    const offsets = /** @type {number[]} */ (tags.get(273));
    const rps = tags.has(278) ? one(278) : height;
    offsets.forEach((off, i) => readBlock(off, width, Math.min(rps, height - i * rps), 0, i * rps));
  } else {
    throw new Error('TIFF: tag 273 or 322 missing');
  }
  return { width, height, values };
}
