/**
 * A drawing that is scaled to its card with words on it that are not: the words are HTML, placed by
 * their spot in the drawing (`run-map` and `speed-map` in style.css).
 */
const SVG_NS = 'http://www.w3.org/2000/svg';

export function svg(tag: string, attributes: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

export type Spot = readonly [x: number, y: number];
export interface DrawingSize {
  width: number;
  height: number;
}

/** Puts words at a spot of a drawing of that size. */
export function placeAt(node: HTMLElement, [x, y]: Spot, size: DrawingSize): HTMLElement {
  node.style.left = `${(100 * x) / size.width}%`;
  node.style.top = `${(100 * y) / size.height}%`;
  return node;
}
