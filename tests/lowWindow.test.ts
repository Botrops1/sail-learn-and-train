import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { menuSpot } from '../src/ui/consoleFrame';
import { CONSOLE_MIN_HEIGHT_PX, CONSOLE_MIN_WIDTH_PX } from '../src/ui/layoutMode';

/** The left column of a view: the card ends at 147, the menu has the buttons a sailing beginner sees. */
const column = (end: number, floor: number, items = 6) =>
  menuSpot({ items, under: 147, floor, top: 8, chips: end - 52, end, buttonPx: 44 });

describe('the menu in a low window (M160)', () => {
  it('stands under the card with full buttons where there is room', () => {
    expect(column(600, 480)).toEqual({ place: 'under', itemH: 44, maxH: 333 });
  });

  it('lowers its buttons before it moves', () => {
    const spot = column(400, 320);
    expect(spot.place).toBe('under');
    expect(spot.itemH).toBe(27);
  });

  it('moves beside the card, above the chip row, when six buttons of 24 px do not fit under it', () => {
    // A window of 1280 × 500: the view is 290 px high.
    const spot = column(282, 182);
    expect(spot.place).toBe('beside');
    expect(spot.itemH).toBeGreaterThan(30);
    expect(8 + spot.itemH * 6 + 10).toBeLessThanOrEqual(282 - 52);
  });

  it('goes down to the band where even that is too low', () => {
    // 800 × 480 with Realistic ropes: the view is 182 px high.
    const spot = column(174, 74);
    expect(spot.place).toBe('beside');
    expect(8 + spot.itemH * 6 + 10).toBeLessThanOrEqual(174);
  });

  it('stays under the card with the three entries of an exercise', () => {
    expect(column(282, 240, 3).place).toBe('under');
  });
});

describe('the lowest console window (M160)', () => {
  it('shows the loading picture in exactly the windows that get the console', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain(
      `(min-width: ${CONSOLE_MIN_WIDTH_PX}px) and (min-height: ${CONSOLE_MIN_HEIGHT_PX}px)`,
    );
  });
});

describe('one spelling (M160)', () => {
  it('writes mainsheet as one word, except where a clutch says it otherwise', () => {
    for (const file of ['exercises', 'glossary', 'ui']) {
      const text = readFileSync(`content/lang/en/${file}.json`, 'utf8');
      expect(text.match(/.{0,20}(?<!“)main sheet.{0,10}/gi) ?? [], file).toEqual([]);
    }
  });
});
