import { describe, expect, it } from 'vitest';
import { placeWord, type Box } from '../src/ui/whyPicture';

const VIEW = { w: 1152, h: 500 };
const SIZE = { w: 200, h: 30 };
const box = (left: number, top: number, right: number, bottom: number): Box => ({
  left,
  top,
  right,
  bottom,
});
const meet = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

describe('M142: where the words of the arrows stand', () => {
  it('beyond the tip, on the side of the picture it is on, and never off the view', () => {
    const left = placeWord({ x: 400, y: 200 }, SIZE, VIEW, [], []);
    expect(left.right).toBeLessThan(400);
    expect((left.top + left.bottom) / 2).toBe(200);
    const right = placeWord({ x: 700, y: 200 }, SIZE, VIEW, [], []);
    expect(right.left).toBeGreaterThan(700);
    const corner = placeWord({ x: 1140, y: 2 }, SIZE, VIEW, [], []);
    expect(corner.right).toBeLessThan(VIEW.w);
    expect(corner.top).toBeGreaterThan(0);
  });

  it('beside the menu, not on it', () => {
    const menu = box(0, 0, 350, 190);
    expect(placeWord({ x: 400, y: 100 }, SIZE, VIEW, [menu], []).left).toBeGreaterThan(menu.right);
    expect(placeWord({ x: 400, y: 300 }, SIZE, VIEW, [menu], []).left).toBeLessThan(menu.right);
  });

  it('goes to the nearest free place where something stands at its tip', () => {
    const card = box(350, 145, 800, 196);
    const chips = box(350, 8, 700, 54);
    const word = placeWord({ x: 600, y: 160 }, SIZE, VIEW, [], [card, chips]);
    expect(word.bottom).toBeLessThan(card.top);
    const second = placeWord({ x: 600, y: 130 }, SIZE, VIEW, [], [card, chips, word]);
    for (const other of [card, chips, word]) expect(meet(second, other)).toBe(false);
  });

  it('goes to the side where there is no room above or below', () => {
    const low = { w: 1152, h: 100 };
    const card = box(350, 0, 800, 100);
    const word = placeWord({ x: 560, y: 50 }, SIZE, low, [], [card]);
    expect(meet(word, card)).toBe(false);
    expect(word.right).toBeLessThan(low.w);
  });

  it('stays at its tip where nothing is free', () => {
    const all = box(0, 0, VIEW.w, VIEW.h);
    const word = placeWord({ x: 600, y: 200 }, SIZE, VIEW, [], [all]);
    expect((word.top + word.bottom) / 2).toBe(200);
  });
});
