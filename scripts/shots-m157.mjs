// M157 (Calm water map, PHASE_DESKTOP2_SPEC section 6): the card on the big map: first the
// question, then the colours, the winds, a tap on the water, starting the wind, sailing there, and
// where the button is missing. The sums are unit tests (tests/calmWater.test.ts).
import { lineMapFits, openLineMap } from './shots-m158.mjs';

const MAP = '?ar=trogir&pl=necujam&wd=45&ws=10&cam=map&debug=1';
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';
/** A low laptop window: the card stands beside the numbers and scrolls. */
const LOW = { name: 'low-1280x600', width: 1280, height: 600 };

export const M157_SCENES = [
  { name: 'map', query: MAP, viewports: [DESKTOP, FOLDABLE], ciSize: DESKTOP },
];

export async function liveM157Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M157 ${what}: ${detail}`);
    console.log(`live M157 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const size = (name) => viewports.find((v) => v.name === name);
  const tid = (page, id) => page.getByTestId(id);
  const text = async (page, id) => ((await tid(page, id).textContent()) ?? '').trim();
  const state = (page) => tid(page, 'calm-card').getAttribute('data-state');
  const scale = (page) => page.evaluate(() => window.__sailMap.metresPerPx());
  const at = (page, e, n) => page.evaluate(([a, b]) => window.__sailMap.toScreen(a, b), [e, n]);
  /** Until the sum for the wind that is chosen is done, in slices of the app's frames. */
  const ready = async (page, key) => {
    for (let i = 0; i < 80; i += 1) {
      if ((await tid(page, 'calm-card').getAttribute('data-ready')) === key) return true;
      await page.waitForTimeout(100);
    }
    return false;
  };
  /** The colour of the map's canvas at a map point. */
  const colour = (page, e, n) =>
    page.evaluate(
      ([a, b]) => {
        const canvas = document.querySelector('[data-testid="map-canvas"]');
        window.__sailMap.drawMs();
        const p = window.__sailMap.toScreen(a, b);
        const k = canvas.width / canvas.clientWidth;
        // Through a canvas of its own: reading the map's canvas slows it down, and the browser warns.
        const copy = document.createElement('canvas');
        [copy.width, copy.height] = [1, 1];
        const ctx = copy.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(canvas, -Math.round(p.x * k), -Math.round(p.y * k));
        return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
      },
      [e, n],
    );

  {
    const { context, page } = await openPage(size(DESKTOP), 'm157 desktop', MAP, {
      testClock: true,
    });
    await page.waitForTimeout(600);
    const before = await scale(page);
    await tid(page, 'map-calm').click();
    await page.waitForTimeout(300);
    const asked = await tid(page, 'calm-question').isVisible();
    const told = await tid(page, 'calm-legend').isVisible();
    check('1: the card asks before it tells', asked && !told, `question ${asked}, legend ${told}`);
    check('1: the map moved out to the island', (await scale(page)) > 3 * before, `${before} m/px`);
    check('1: the sum is done', await ready(page, '45/24'), 'bura');
    const sea = await colour(page, 3500, -11000);

    await tid(page, 'calm-bay-necujam').click();
    await page.waitForTimeout(800);
    const verdict = await text(page, 'calm-verdict');
    check('2: the answer', /Nečujam: 0\.4 m/.test(verdict), verdict);
    const red = await colour(page, 3500, -11000);
    const green = await colour(page, -3200, -13700);
    check(
      '2: the open sea is red, the water behind the island green',
      sea[2] > sea[0] && red[0] > red[1] + 50 && green[1] > green[0] + 40,
      JSON.stringify({ sea, red, green }),
    );

    await tid(page, 'calm-wind-jugo').click();
    check('3: another wind asks again', (await state(page)) === 'ask', await state(page));
    await ready(page, '135/28');
    const bay = await at(page, 6576, -13859);
    const box = await tid(page, 'map-canvas').boundingBox();
    await page.mouse.click(box.x + bay.x, box.y + bay.y);
    const calm = await text(page, 'calm-verdict');
    check('3: a click on the bay on the map; calm in the jugo', /Nečujam: .*calm/.test(calm), calm);
    const water = await at(page, 3500, -11000);
    await page.mouse.click(box.x + water.x, box.y + water.y);
    const spot = await text(page, 'calm-verdict');
    check('3: a click on open water tells about that place', /^Your spot: /.test(spot), spot);

    await tid(page, 'calm-blow').click();
    await page.waitForTimeout(300);
    const query = await page.evaluate(() => location.search);
    const blowing = await tid(page, 'calm-blow').isDisabled();
    check('4: the wind is started', blowing, `${await text(page, 'calm-blow')} ${query}`);

    await tid(page, 'calm-close').click();
    const after = await scale(page);
    check('5: closing gives the map back', Math.abs(after - before) < 1e-6, `${after} m/px`);

    await tid(page, 'map-calm').click();
    await tid(page, 'calm-bay-krknjasi').click();
    await tid(page, 'calm-go').click();
    await page.waitForTimeout(1500);
    const goal = await page.evaluate(() => new URLSearchParams(location.search).get('go'));
    check(
      '6: Sail here makes it the goal and closes the card',
      goal === '-5489.0,-8434.0' && !(await tid(page, 'calm-card').isVisible()),
      String(goal),
    );
    await context.close();
  }

  // In Russian, whose words are the longest; the line map (M158) uses the same two pages.
  for (const [viewport, query] of [
    [size(FOLDABLE), `${MAP}&lang=ru`],
    [LOW, `${MAP}&lang=ru`],
  ]) {
    const { context, page } = await openPage(viewport, `m157 ${viewport.name}`, query, {
      testClock: true,
    });
    await page.waitForTimeout(600);
    await tid(page, 'map-calm').click();
    await tid(page, 'calm-bay-necujam').click();
    await page.waitForTimeout(300);
    // The bays' dots and their labels above them lie clear of the card, the menu and the buttons.
    const covered = await page.evaluate(
      (points) => {
        const canvas = document.querySelector('[data-testid="map-canvas"]');
        const box = canvas.getBoundingClientRect();
        return points.filter(([e, n]) => {
          const p = window.__sailMap.toScreen(e, n);
          return [0, 30].some(
            (up) => document.elementFromPoint(box.left + p.x, box.top + p.y - up) !== canvas,
          );
        });
      },
      [
        [-2879, -12940],
        [-2355, -13463],
        [5050, -13250],
        [6576, -13859],
        [9003, -15814],
      ],
    );
    check(
      `7: ${viewport.name}: the bays are in view`,
      covered.length === 0,
      JSON.stringify(covered),
    );
    const result = await tid(page, 'calm-verdict').boundingBox();
    const card = await tid(page, 'calm-card').boundingBox();
    check(
      `7: ${viewport.name}: the answer is in view on the card`,
      result.y >= card.y && result.y + result.height <= card.y + card.height,
      JSON.stringify([result.y, card.y + card.height].map(Math.round)),
    );
    await openLineMap(page);
    await lineMapFits(page, check, viewport.name);
    await context.close();
  }

  // Where the button does not belong.
  for (const [what, viewport, query] of [
    [
      'an exercise (always in the practice waters)',
      size(DESKTOP),
      '?m=exercise&ex=points-of-sail&cam=map',
    ],
    ['the phone', viewports.find((v) => v.width < 500), MAP],
  ]) {
    const { context, page } = await openPage(viewport, `m157 ${what}`, query, { testClock: true });
    await page.waitForTimeout(300);
    const there = await page.locator('.map-calm:visible, .rope-map-open:visible').count();
    check(`8: no button for calm water or the line map: ${what}`, there === 0, String(there));
    await context.close();
  }
}
