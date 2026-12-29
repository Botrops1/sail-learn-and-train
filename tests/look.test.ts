import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** The colours of the dark look (PHASE_LOOK_SPEC 2), read from the stylesheet. */
const css = readFileSync('src/style.css', 'utf8');
const root = css.slice(css.indexOf(':root {'), css.indexOf('\n}', css.indexOf(':root {')));

function colour(name: string): number[] {
  const value = new RegExp(`--${name}: ([^;]+);`).exec(root)?.[1] ?? '';
  if (value.startsWith('#')) {
    return [1, 3, 5].map((at) => Number.parseInt(value.slice(at, at + 2), 16));
  }
  const [r = 0, g = 0, b = 0, alpha = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
  // What lies under a see-through ground is the picture: white is the worst for light text.
  return [r, g, b].map((v) => v * alpha + 255 * (1 - alpha));
}

function light(rgb: number[]): number {
  const [r = 0, g = 0, b = 0] = rgb.map((v) => {
    const part = v / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(text: string, ground: string): number {
  const a = light(colour(text));
  const b = light(colour(ground));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe('the dark look', () => {
  it.each([
    ...['bg', 'surface', 'card', 'chip'].flatMap((ground) => [
      ['text', ground],
      ['muted', ground],
      ['accent', ground],
      ['warn-text', ground],
      ['danger-text', ground],
      ['good-text', ground],
    ]),
    ['warn-text', 'warn-bg'],
    ['text', 'warn-bg'],
    ['danger-text', 'danger-bg'],
    ['good-text', 'good-bg'],
    // The step card flashes green when a step is done.
    ['text', 'good-bg'],
    ['accent', 'good-bg'],
    ['muted', 'good-bg'],
    ['on-accent', 'accent'],
  ])('--%s stands out from --%s', (text, ground) => {
    expect(contrast(text as string, ground as string)).toBeGreaterThanOrEqual(4.5);
  });

  it('writes on the soft blue ground in the lighter blue', () => {
    const blocks = css.match(/\{[^{}]*\}/g) ?? [];
    const soft = blocks.filter((block) => block.includes('background: var(--accent-soft)'));
    expect(soft.length).toBeGreaterThan(10);
    expect(soft.filter((block) => /\s color: var\(--accent\);/.test(block))).toEqual([]);
    const [r = 0, g = 0, b = 0, alpha = 1] = (
      /--accent-soft: ([^;]+);/.exec(root)?.[1]?.match(/[\d.]+/g) ?? []
    ).map(Number);
    const under = colour('card');
    const ground = [r, g, b].map((v, i) => v * alpha + (under[i] ?? 0) * (1 - alpha));
    const text = light(colour('accent-text'));
    expect((text + 0.05) / (light(ground) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });

  it('prints the line map on white', () => {
    const sheet = css.slice(css.indexOf('\n.rope-sheet {'));
    expect(sheet.slice(0, sheet.indexOf('}'))).toMatch(/background: #ffffff;/);
  });
});
