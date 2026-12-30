// M137 (Front door, PHASE_DESKTOP_SPEC section 6): scenes and live checks for scripts/shots.mjs,
// group m101 (GROUP_ALIASES), on the test clock, in English. The sums (bar values, the size factors,
// which key does what) are unit tests (tests/frontDoor.test.ts, tests/keyboard.test.ts); here only
// the real page: three clicks from Trogir into an exercise and back, a bar dragged with the mouse,
// the keys after a click, and the sizes on large monitors.
import { exerciseLine, setCamera, waitForLink } from './ui.mjs';

const DESKTOP = 'desktop-1440x900';
const LAPTOP = { name: 'laptop-1366x768', width: 1366, height: 768 };
const SETUP = '?m=exercise&ex=points-of-sail';
const SAILING = '?ms=22&js=30&wd=60&ws=14&hdg=0&ap=wind';
const FIRST_EXERCISE = 'exercise-item-points-of-sail';

export const M137_SCENES = [{ name: 'setup', query: SETUP, waitMs: 1500, viewports: [DESKTOP] }];

export async function liveM137Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M137 ${what}: ${detail}`);
    console.log(`live M137 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const desktop = viewports.find((v) => v.name === DESKTOP);
  const tid = (page, id) => page.getByTestId(id);
  const url = (page) => page.evaluate(() => window.location.search);
  const param = async (page, name) => new URLSearchParams(await url(page)).get(name);
  /** The middle of the element is inside the window and the element itself is what a click hits. */
  const inSight = (page, id) =>
    page.evaluate((testId) => {
      const node = document.querySelector(`[data-testid="${testId}"]`);
      if (!node) return false;
      const b = node.getBoundingClientRect();
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return b.width > 0 && b.bottom <= window.innerHeight && (hit === node || node.contains(hit));
    }, id);
  /** A click where the element is now: no scrolling, as a learner who only clicks. */
  const clickAt = async (page, id) => {
    const box = await tid(page, id).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  const ready = (page) => tid(page, 'view-top').waitFor({ timeout: 60000 });

  // ---- Three clicks from Trogir into a run, and back ----
  {
    const { context, page } = await openPage(LAPTOP, 'm137 door', '?ar=trogir&pe=300&pn=-200', {
      testClock: true,
    });
    check(
      'the first picture is gone once the app runs',
      (await page.locator('#first-paint').count()) === 0,
      'no #first-paint',
    );
    // Its line for a slow connection, 20 s on, with the app's script held back.
    const slow = await context.newPage();
    await slow.route(/\/assets\/.*\.js/, (route) => route.abort());
    await slow.goto(page.url());
    const slowLine = slow.locator('#first-paint p');
    const early = await slowLine.isVisible();
    await slow.evaluate(() => {
      for (const motion of document.getAnimations())
        if (motion.animationName === 'first-paint-slow') motion.finish();
    });
    const late = await slowLine.isVisible();
    check('loading that takes long says so, not at once', !early && late, `${early} ${late}`);
    await slow.close();
    await clickAt(page, 'menu-exercises');
    await page.waitForTimeout(400);
    const listed = await inSight(page, FIRST_EXERCISE);
    check('click 1: the list, its first exercise in sight', listed, String(listed));
    await Promise.all([page.waitForEvent('load'), clickAt(page, FIRST_EXERCISE)]);
    await ready(page);
    await page.waitForTimeout(600);
    const start = await inSight(page, 'exercise-start');
    check('click 2: the exercise, "Do it myself" in sight', start, String(start));
    await clickAt(page, 'exercise-start');
    await page.waitForTimeout(600);
    const line = await exerciseLine(page);
    check('click 3: the exercise runs, its first step on the view', !!line, String(line));

    const back = tid(page, 'menu-back');
    const words = async () => ((await back.textContent()) ?? '').replace('‹', '').trim();
    const first = await words();
    await back.click();
    const asked = await words();
    check(
      'Back to Trogir asks once during a run',
      first === 'Back to Trogir' && asked === 'Leave the exercise?',
      `${first} / ${asked}`,
    );
    await Promise.all([page.waitForEvent('load'), back.click()]);
    await ready(page);
    const link = await url(page);
    check(
      'the second click brings her back where she lay',
      link.includes('ar=trogir') && link.includes('pe=300') && link.includes('pn=-200'),
      link,
    );
    await context.close();
  }

  // ---- The card opens at its top; Back in the same waters ----
  {
    const { context, page } = await openPage(desktop, 'm137 same waters', SAILING, {
      testClock: true,
    });
    await clickAt(page, 'menu-exercises');
    await clickAt(page, FIRST_EXERCISE);
    await page.waitForTimeout(300);
    const drawer = tid(page, 'drawer-body');
    await drawer.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    const sticky = await inSight(page, 'exercise-start');
    await clickAt(page, 'exercise-start');
    await page.waitForTimeout(300);
    const top = await drawer.evaluate((node) => node.scrollTop);
    check(
      'the start button stays in sight and the run starts at the top',
      sticky && top === 0,
      JSON.stringify({ sticky, top }),
    );
    await tid(page, 'menu-back').click();
    await tid(page, 'menu-back').click();
    const link = await waitForLink(page, ['ms=22'], ['m=exercise']);
    check('Back to sailing: her sheets as before', link.includes('ap=wind'), link);

    // ---- A bar dragged with the mouse ----
    const bar = tid(page, 'line-row-ctl_mainsheet').locator('.console-line-bar');
    const box = await bar.boundingBox();
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.22, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.4, y, { steps: 4 });
    await page.mouse.move(box.x + box.width * 0.6, y, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    const ms = Number(await param(page, 'ms'));
    check('the main sheet bar dragged to 60 %', Math.abs(ms - 60) <= 2, String(ms));

    // ---- The keys, after a click on a button (the focus must not swallow Space) ----
    await setCamera(page, 'top');
    await page.keyboard.press('Space');
    const paused = await tid(page, 'pause-button').getAttribute('aria-pressed');
    await page.keyboard.press('Space');
    const resumed = await tid(page, 'pause-button').getAttribute('aria-pressed');
    check(
      'Space pauses and goes on',
      paused === 'true' && resumed === 'false',
      `${paused} / ${resumed}`,
    );
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(400);
    const map = await tid(page, 'map-canvas').isVisible();
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(400);
    const boat = !(await tid(page, 'map-canvas').isVisible());
    check('M opens the map and closes it', map && boat, `${map} / ${boat}`);
    await context.close();
  }

  // ---- Large monitors: the sizes grow, nothing is cut or covered ----
  const sizes = {};
  for (const [width, height] of [
    [1920, 950],
    [2560, 1300],
  ]) {
    const { context, page } = await openPage(
      { name: `m137-${width}`, width, height },
      `m137 ${width}`,
      SAILING,
      { testClock: true },
    );
    sizes[width] = await page.evaluate(() => ({
      px: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--px')),
      cut: [
        ...document.querySelectorAll('.console-line-name, .console-menu-item, .time-bar button'),
      ]
        .filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 1)
        .map((n) => n.textContent),
      scrolls: document.documentElement.scrollHeight > window.innerHeight,
    }));
    await context.close();
  }
  const all = Object.values(sizes);
  check(
    'the sizes: larger at 1920 and again at 2560, no cut names, no page scroll',
    sizes[1920].px > 1.1 &&
      sizes[2560].px > sizes[1920].px &&
      all.every((s) => s.cut.length === 0 && !s.scrolls),
    JSON.stringify(sizes),
  );
}
