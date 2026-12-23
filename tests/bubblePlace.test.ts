import { describe, expect, it } from 'vitest';
import {
  createBubblePlacer,
  placeBubble,
  RETURN_MS,
  type BubbleInput,
} from '../src/ui/bubblePlace';

/** PHASE_GOAL_SPEC 7.5: where the captain's bubble stands. */

const base: BubbleInput = {
  last: null,
  size: { width: 260, height: 100 },
  view: { width: 390, height: 844 },
  blocked: [],
  top: 100,
  bottom: 500,
  head: { x: 120, y: 350, midX: 200 },
};
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe('placeBubble', () => {
  it('above his head, leaning away from the sails, the tail at his head', () => {
    // 120 − 130 − 102 is outside the view: clamped to the edge.
    expect(placeBubble(base)).toEqual({
      kind: 'above',
      x: 8,
      y: 230,
      tail: 'bottom',
      tailAt: 112,
      fits: true,
    });
    const wide = { ...base, view: { width: 1440, height: 900 } };
    const left = placeBubble({ ...wide, head: { x: 600, y: 350, midX: 700 } });
    expect(left).toMatchObject({ kind: 'above', x: 368, tailAt: 232 });
    const right = placeBubble({ ...wide, head: { x: 800, y: 350, midX: 700 } });
    expect(right).toMatchObject({ kind: 'above', x: 772, tailAt: 28 });
  });

  it('beside him when there is no room above, away from the sails first', () => {
    const wide = {
      ...base,
      view: { width: 1440, height: 900 },
      head: { x: 800, y: 180, midX: 700 },
    };
    const right = placeBubble(wide);
    expect(right).toEqual({ kind: 'right', x: 820, y: 130, tail: 'left', tailAt: 50, fits: true });
    const other = placeBubble({ ...wide, blocked: [box(1000, 100, 100, 200)] });
    expect(other).toMatchObject({ kind: 'left', x: 520, tail: 'right' });
  });

  it('keeps 6 px from a blocked rectangle', () => {
    const beside = (gap: number) =>
      placeBubble({ ...base, blocked: [box(0, 230 - gap - 40, 390, 40)] }).kind;
    expect(beside(6)).toBe('above');
    expect(beside(5)).not.toBe('above');
  });

  it('docked at the top, without a tail, when he is out of sight or there is no room', () => {
    const docked = { kind: 'docked', x: 65, y: 100, tail: null, tailAt: 0, fits: true };
    expect(placeBubble({ ...base, head: null })).toEqual(docked);
    const under = placeBubble({ ...base, head: null, blocked: [box(300, 90, 82, 60)] });
    expect(under).toEqual({ ...docked, y: 156 });
    expect(placeBubble({ ...base, head: null, blocked: [box(0, 0, 390, 844)] })).toEqual({
      ...docked,
      fits: false,
    });
  });

  it('docked at a side when the middle is taken all the way down', () => {
    const column = { ...base, head: null, blocked: [box(300, 90, 82, 420)] };
    expect(placeBubble(column)).toMatchObject({ kind: 'docked', x: 8, y: 100, fits: true });
    const left = { ...base, head: null, blocked: [box(8, 90, 100, 420)] };
    expect(placeBubble(left)).toMatchObject({ kind: 'docked', x: 122, y: 100, fits: true });
  });

  it('the tail stays within the bubble', () => {
    for (let x = 0; x <= 390; x += 10) {
      for (let y = 0; y <= 844; y += 20) {
        const place = placeBubble({ ...base, head: { x, y, midX: 195 } });
        if (place.tail === null) continue;
        const side = place.tail === 'bottom' ? 260 : 100;
        expect(place.tailAt).toBeGreaterThanOrEqual(18);
        expect(place.tailAt).toBeLessThanOrEqual(side - 18);
      }
    }
  });

  it('does not jump: the kind chosen last stays while it fits', () => {
    const wide = { ...base, view: { width: 1440, height: 900 } };
    // Just too high for the place above, then 5 px lower, where it would fit.
    const first = placeBubble({ ...wide, head: { x: 800, y: 217, midX: 700 } });
    expect(first.kind).toBe('right');
    const head = { x: 800, y: 222, midX: 700 };
    expect(placeBubble({ ...wide, head }).kind).toBe('above');
    const second = placeBubble({ ...wide, last: first.kind, head });
    expect(second.kind).toBe('right');
    expect(Math.abs(second.y - first.y)).toBeLessThanOrEqual(5);
  });
});

describe('createBubblePlacer', () => {
  const sizes = {
    wide: { width: 260, height: 100 },
    narrow: { width: 224, height: 120 },
    short: { width: 224, height: 60 },
  };
  const { view, top, bottom, head } = base;
  const free = { view, top, bottom, head, blocked: [] };
  /** The "Heeling a lot" alert: across the view, where the bubble stands above him. */
  const alert = { ...free, blocked: [box(0, 200, 390, 60)] };
  const measure = (size: keyof typeof sizes) => sizes[size];

  it('an alert that comes and goes every 3 s moves it once', () => {
    const placer = createBubblePlacer();
    expect(placer.place(0, measure, free).kind).toBe('above');
    const seen: string[] = [];
    for (let now = 300; now <= 18_000; now += 300) {
      const { kind, size, x, y } = placer.place(now, measure, now % 3000 < 600 ? alert : free);
      const at = [kind, size, x, y].join(' ');
      if (seen.at(-1) !== at) seen.push(at);
    }
    expect(seen).toHaveLength(1);
    expect(seen[0]).toContain('docked');
  });

  it('goes back to him once the place has been free long enough', () => {
    const placer = createBubblePlacer();
    placer.place(0, measure, alert);
    expect(placer.place(300, measure, free).kind).toBe('docked');
    expect(placer.due(300 + RETURN_MS - 1)).toBe(false);
    expect(placer.due(300 + RETURN_MS)).toBe(true);
    expect(placer.place(300 + RETURN_MS, measure, free).kind).toBe('above');
  });

  it('gets smaller at once, and larger again only after the same wait', () => {
    const placer = createBubblePlacer();
    const low = { ...free, head: null, bottom: 170 };
    expect(placer.place(0, measure, { ...free, head: null }).size).toBe('wide');
    expect(placer.place(300, measure, low).size).toBe('short');
    expect(placer.place(600, measure, { ...free, head: null }).size).toBe('short');
    expect(placer.place(600 + RETURN_MS, measure, { ...free, head: null }).size).toBe('wide');
  });

  it('a reset (another camera, a tap) chooses afresh', () => {
    const placer = createBubblePlacer();
    placer.place(0, measure, alert);
    placer.reset();
    expect(placer.place(300, measure, free).kind).toBe('above');
  });
});
