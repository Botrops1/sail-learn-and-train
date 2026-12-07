// Reads a single-band 32-bit float GeoTIFF (strips or tiles, uncompressed) without a library.
// PHASE_REAL_AREA_SPEC 3.1.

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
  const typeSize = {
    1: 1,
    2: 1,
    3: 2,
    4: 4,
    5: 8,
    6: 1,
    7: 1,
    8: 2,
    9: 4,
    10: 8,
    11: 4,
    12: 8,
    16: 8,
  };
  for (let i = 0; i < count; i++) {
    const at = ifd + 2 + i * 12;
    const tag = view.getUint16(at, le);
    const type = view.getUint16(at + 2, le);
    const n = view.getUint32(at + 4, le);
    const size = typeSize[/** @type {keyof typeof typeSize} */ (type)] ?? 1;
    const start = size * n <= 4 ? at + 8 : view.getUint32(at + 8, le);
    /** @type {number[]} */
    const values = [];
    if (type === 3 || type === 4) {
      for (let k = 0; k < n; k++) {
        values.push(
          type === 3 ? view.getUint16(start + k * 2, le) : view.getUint32(start + k * 4, le),
        );
      }
    }
    tags.set(tag, values);
  }
  const one = (/** @type {number} */ tag) => {
    const v = tags.get(tag);
    if (!v || v.length === 0) throw new Error(`TIFF: tag ${tag} missing`);
    return v[0];
  };
  const width = one(256);
  const height = one(257);
  const must = (/** @type {number} */ tag, /** @type {number} */ value) => {
    const v = tags.get(tag);
    if (!v || v.some((x) => x !== value)) throw new Error(`TIFF: tag ${tag} unsupported`);
  };
  must(258, 32);
  must(259, 1);
  must(277, 1);
  must(339, 3);
  const values = new Float32Array(width * height);
  const put = (
    /** @type {number} */ offset,
    /** @type {number} */ x0,
    /** @type {number} */ y0,
    /** @type {number} */ w,
    /** @type {number} */ h,
  ) => {
    for (let y = 0; y < h; y++) {
      const row = y0 + y;
      if (row >= height) break;
      for (let x = 0; x < w; x++) {
        const col = x0 + x;
        if (col >= width) continue;
        values[row * width + col] = view.getFloat32(offset + (y * w + x) * 4, le);
      }
    }
  };
  if (tags.has(322)) {
    const tw = one(322);
    const th = one(323);
    const offsets = tags.get(324) ?? [];
    const across = Math.ceil(width / tw);
    offsets.forEach((off, i) => put(off, (i % across) * tw, Math.floor(i / across) * th, tw, th));
  } else if (tags.has(273)) {
    const offsets = tags.get(273) ?? [];
    const rowsPerStrip = tags.has(278) ? one(278) : height;
    offsets.forEach((off, i) => put(off, 0, i * rowsPerStrip, width, rowsPerStrip));
  } else {
    throw new Error('TIFF: tag 273 or 322 missing');
  }
  return { width, height, values };
}
