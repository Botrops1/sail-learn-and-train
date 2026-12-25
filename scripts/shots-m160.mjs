// M160 (Fits every laptop window, PHASE_DESKTOP2_SPEC section 9): in low windows the computer layout
// shows with every menu entry in reach, no line's name is cut and the map's buttons do not lie on
// each other. One page, resized; in Russian, the language with the longest names.
const SIZES = [
  [1280, 500],
  [1093, 520],
  [800, 480],
  [1280, 600],
  [1280, 760],
];
const START = '?ar=trogir&pl=necujam&detail=low&lang=ru';

/** What stands over the view, by name: only what shows. */
const PARTS = {
  numbers: '.instrument-strip',
  menu: '.console-menu',
  'mini-map': '.mini-map',
  'time and Attention': '.time-bar',
  'chip row': '.settings-button',
  sails: '.console-sails',
  band: '.console-band',
};
const MAP_PARTS = {
  numbers: '.instrument-strip',
  menu: '.console-menu',
  scale: '.map-scale',
  close: '.map-close',
  'north up': '.map-orient-group',
  wind: '.map-wind-box',
  tools: '.map-tools',
  in: '[data-testid="map-zoom-in"]',
  out: '[data-testid="map-zoom-out"]',
  settings: '.settings-button',
  band: '.console-band',
};

const overlaps = (page, parts) =>
  page.evaluate((wanted) => {
    const boxes = Object.entries(wanted).flatMap(([name, selector]) => {
      const node = document.querySelector(selector);
      if (!node?.checkVisibility({ visibilityProperty: true })) return [];
      return [{ name, box: node.getBoundingClientRect() }];
    });
    const found = [];
    for (const [k, a] of boxes.entries()) {
      for (const b of boxes.slice(k + 1)) {
        const over =
          Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 1 &&
          Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 1;
        if (over) found.push(`${a.name} on ${b.name}`);
      }
    }
    return found;
  }, parts);

export async function liveM160Checks({ openPage, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M160 ${what}: ${detail}`);
    console.log(`live M160 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [[width, height]] = SIZES;
  const { context, page } = await openPage({ name: 'm160', width, height }, 'm160 low', START, {
    testClock: true,
  });
  for (const map of [false, true]) {
    if (map) await page.keyboard.press('KeyM');
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(400);
      await page.realWaitForTimeout(300);
      const now = await page.evaluate(() => {
        const menu = document.querySelector('.console-menu');
        return {
          layout: document.documentElement.dataset.layout,
          cut: [...document.querySelectorAll('.console-line-name, .autopilot-tack')]
            .filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth)
            .map((n) => n.textContent),
          hiddenEntries: menu.scrollHeight - menu.clientHeight,
          low: [...document.querySelectorAll('.console-wheel button, .harbour-toggle')]
            .filter((n) => n.offsetWidth > 0 && (n.offsetWidth < 44 || n.offsetHeight < 44))
            .map((n) => n.textContent),
          scrolls: document.documentElement.scrollHeight > window.innerHeight,
        };
      });
      const over = await overlaps(page, map ? MAP_PARTS : PARTS);
      check(
        `${w}x${h}${map ? ' map' : ''}: computer layout, whole names, every menu entry, nothing on another`,
        now.layout === 'console' &&
          now.cut.length === 0 &&
          now.low.length === 0 &&
          now.hiddenEntries <= 1 &&
          !now.scrolls &&
          over.length === 0,
        JSON.stringify({ ...now, over }),
      );
    }
  }
  await context.close();
  await wheelAndNotice({ openPage, check });
}

/** The longest angle in Norwegian fits beside the buttons, Start beside the thrusters, and a warning
 *  over the boat lies on nothing. */
async function wheelAndNotice({ openPage, check }) {
  const { context, page } = await openPage(
    { name: 'm160-no', width: 1366, height: 560 },
    'm160 notice',
    '?mode=easy&ms=22&js=30&wd=60&ws=25&hdg=0&ap=wind&detail=low&lang=no',
    { testClock: true },
  );
  const notice = page.locator('.rig-alert:not([hidden])').first();
  for (let k = 0; k < 40 && !(await notice.isVisible()); k += 1) await page.waitForTimeout(500);
  for (const [w, h] of [
    [1366, 560],
    [1152, 500],
    [820, 500],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(400);
    await page.realWaitForTimeout(400);
    const tight = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const angle = document.querySelector('.wheel-angle');
      const was = angle.textContent;
      angle.textContent = '35,5° styrbord';
      const shown = ['.wheel-angle', '.wheel-keys'].map(box).filter((r) => r.width > 0);
      const block = box('.console-wheel');
      const side = box('.wheel-side');
      const wide = document.documentElement.dataset.console === 'wide';
      const found = [];
      if (Math.min(...shown.map((r) => r.left)) < block.left) found.push('angle cut on the left');
      if (Math.max(...shown.map((r) => r.bottom)) > block.bottom + 1) found.push('angle cut below');
      if (wide && Math.max(...shown.map((r) => r.right)) > side.left)
        found.push('angle on buttons');
      if (wide && box('.engine-startstop').right > box('.engine-thrusters').left)
        found.push('Start on the thrusters');
      angle.textContent = was;
      return found;
    });
    const over =
      h < 720 ? await overlaps(page, { notice: '.rig-alert:not([hidden])', ...PARTS }) : [];
    const seen = await notice.isVisible();
    check(
      `${w}x${h}: a long angle and Start have their room, the warning lies on nothing`,
      seen && tight.length === 0 && over.length === 0,
      JSON.stringify({ seen, tight, over }),
    );
  }
  await context.close();
}
