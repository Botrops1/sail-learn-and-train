import { calmBand, type CalmBand, type FetchField } from '../model/calmWater';
import { seaSize } from '../model/waves';

/**
 * The colours of the calm water map (PHASE_DESKTOP2_SPEC 6): the wave heights of a finished fetch
 * field, spread a little over the shore so that the coast line cuts them, and painted as bands.
 */

/** Pixels of the picture per cell, and how many cells the water's value is spread over the land. */
const FINE = 3;
const SPREAD = 4;

/** The wave height in every cell (m); a cell on land has the mean of the water beside it, or 0 further in. */
export function heightField(field: FetchField, windKn: number): Float32Array {
  const { cols, rows, km } = field;
  let heights = Float32Array.from(km, (v) => (v < 0 ? -1 : seaSize(windKn, v).heightM));
  for (let pass = 0; pass < SPREAD; pass += 1) {
    const next = heights.slice();
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const i = row * cols + col;
        if ((heights[i] ?? 0) >= 0) continue;
        let sum = 0;
        let count = 0;
        for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r += 1) {
          for (let c = Math.max(0, col - 1); c <= Math.min(cols - 1, col + 1); c += 1) {
            const v = heights[r * cols + c] ?? -1;
            if (v < 0) continue;
            sum += v;
            count += 1;
          }
        }
        if (count > 0) next[i] = sum / count;
      }
    }
    heights = next;
  }
  return heights.map((v) => Math.max(0, v));
}

/** The picture of a field, row 0 in the south (it is drawn with north up by the map's own turn). */
export function paintCalm(
  field: FetchField,
  windKn: number,
  colours: Readonly<Record<CalmBand, readonly [number, number, number]>>,
): HTMLCanvasElement | null {
  const { cols, rows } = field;
  const heights = heightField(field, windKn);
  const canvas = document.createElement('canvas');
  canvas.width = cols * FINE;
  canvas.height = rows * FINE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(canvas.width, canvas.height);
  let at = 0;
  for (let y = 0; y < canvas.height; y += 1) {
    const v = Math.max(0, Math.min(rows - 1, (y + 0.5) / FINE - 0.5));
    const r0 = Math.min(rows - 2, Math.floor(v));
    const fr = v - r0;
    for (let x = 0; x < canvas.width; x += 1) {
      const u = Math.max(0, Math.min(cols - 1, (x + 0.5) / FINE - 0.5));
      const c0 = Math.min(cols - 2, Math.floor(u));
      const fc = u - c0;
      const i = r0 * cols + c0;
      const low = (heights[i] ?? 0) * (1 - fc) + (heights[i + 1] ?? 0) * fc;
      const high = (heights[i + cols] ?? 0) * (1 - fc) + (heights[i + cols + 1] ?? 0) * fc;
      const [r, g, b] = colours[calmBand(low * (1 - fr) + high * fr)];
      image.data[at] = r;
      image.data[at + 1] = g;
      image.data[at + 2] = b;
      image.data[at + 3] = 255;
      at += 4;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
