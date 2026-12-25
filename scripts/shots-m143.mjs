// M143 (Close-up window, PHASE_PRACTISE_SPEC 6): scenes and live checks for scripts/shots.mjs, group
// m103 (GROUP_ALIASES), on the test clock. What it shows and says is a unit test
// (tests/closeUp.test.ts); here that the picture is drawn, stands clear of everything, changes
// places with the view and stays closed once closed.
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';
const PHONE = 'phone-390x844';
const LINK = '?mode=easy&ms=0&js=30&wd=60&ws=14&hdg=0&ap=wind&sea=flat&cam=side-port&detail=low';
const BERTH = '?ar=trogir&pl=aci&detail=low&sea=flat';
const EXERCISE = '?ex=tacking&mode=realistic&detail=low&sea=flat';

export const M143_SCENES = [
  {
    name: 'telltales',
    query: LINK,
    waitMs: 3000,
    viewports: [DESKTOP, FOLDABLE],
    ciSize: DESKTOP,
    closeUp: true,
  },
  {
    name: 'berth',
    query: BERTH,
    waitMs: 3000,
    viewports: [DESKTOP],
    ciSize: DESKTOP,
    closeUp: true,
  },
];

export async function liveM143Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M143 ${what}: ${detail}`);
    console.log(`live M143 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const open = (name, label, query) =>
    openPage(
      viewports.find((v) => v.name === name),
      `m143 ${label}`,
      query,
      { testClock: true, closeUp: true },
    );
  /** The window: what it shows and says, how many colours its picture has, what it stands on. */
  const look = (page) =>
    page.evaluate(() => {
      const root = document.querySelector('[data-testid="close-up"]');
      const box = root.getBoundingClientRect();
      if (box.width === 0) return { open: false };
      const picture = root.querySelector('canvas');
      const { width, height } = picture;
      // Read from a copy: Chromium warns when the app's own picture is read more than once.
      const copy = Object.assign(document.createElement('canvas'), { width, height });
      const context = copy.getContext('2d', { willReadFrequently: true });
      context.drawImage(picture, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      const colours = new Set();
      for (let i = 0; i < data.length; i += 4 * 97)
        colours.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
      const others =
        '.step-card, .top-right > *, .view-bottom > *, .console, .console-menu, .rig-alerts, .time-bar';
      const on = [...document.querySelectorAll(others)]
        .filter((node) => {
          const other = node.getBoundingClientRect();
          return (
            other.width > 0 &&
            other.height > 0 &&
            other.left < box.right &&
            box.left < other.right &&
            other.top < box.bottom &&
            box.top < other.bottom
          );
        })
        .map((node) => node.className);
      const small = [...root.querySelectorAll('button')]
        .map((node) => node.getBoundingClientRect())
        .filter((b) => b.width > 0 && (b.width < 43.5 || b.height < 43.5)).length;
      const line = root.querySelector('[data-testid="close-up-line"]');
      return {
        open: true,
        cut: line.scrollHeight > line.clientHeight + 1 || root.scrollHeight > root.clientHeight + 1,
        shows: picture.dataset.shows,
        says: root.dataset.says,
        colours: colours.size,
        on,
        small,
      };
    });
  const fine = (seen, shows, says) =>
    seen.open &&
    seen.shows === shows &&
    seen.says === says &&
    seen.colours > 8 &&
    seen.on.length === 0 &&
    seen.small === 0 &&
    !seen.cut;
  const camera = (page) => page.evaluate(() => new URLSearchParams(location.search).get('cam'));

  {
    const { context, page } = await open(DESKTOP, 'window', LINK);
    await page.waitForTimeout(2500);
    const first = await look(page);
    check(
      'Easy: it opens by itself with the badly trimmed mainsail, clear of everything',
      fine(first, 'main', 'stalled'),
      JSON.stringify(first),
    );
    for (let i = 0; i < 2; i += 1) await page.keyboard.press('f');
    await page.waitForTimeout(3000);
    const jib = await look(page);
    check(
      'easing the jib sheet: the picture changes to the jib, which stays in good trim',
      fine(jib, 'jib', 'good'),
      JSON.stringify(jib),
    );
    await page.getByTestId('close-up-main').click();
    await page.waitForTimeout(500);
    const picked = await look(page);
    check('a click on "Main telltales"', picked.shows === 'main', JSON.stringify(picked));

    await page.getByTestId('close-up-picture').click();
    await page.waitForTimeout(2500);
    const swapped = await look(page);
    const during = await camera(page);
    await page.getByTestId('close-up-swap').click();
    await page.waitForTimeout(2500);
    const back = { ...(await look(page)), camera: await camera(page) };
    check(
      'a click on the picture: the whole boat is in the window; the second click brings all back',
      swapped.shows === 'home' && back.shows === 'main' && back.camera === 'side-port',
      JSON.stringify({ swapped: swapped.shows, during, back: back.shows, camera: back.camera }),
    );

    await page.getByTestId('close-up-picture').click();
    await page.waitForTimeout(1500);
    const once = await look(page);
    await page.locator('canvas.scene-canvas').evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('1');
    await page.waitForTimeout(1500);
    const chosen = await look(page);
    check(
      'choosing the view she had before brings all back too',
      once.shows === 'home' && chosen.shows === 'main',
      JSON.stringify({ once: once.shows, chosen: chosen.shows }),
    );

    await page.keyboard.press('v');
    await page.waitForTimeout(300);
    const closed = await look(page);
    await page.reload();
    await page.getByTestId('close-up').waitFor({ state: 'attached' });
    await page.waitForTimeout(1500);
    const later = await look(page);
    await page.getByTestId('close-up-chip').click();
    await page.waitForTimeout(1000);
    const again = await look(page);
    check(
      'V closes it, it stays closed after a reload, its button opens it',
      !closed.open && !later.open && again.open,
      JSON.stringify({ closed: closed.open, later: later.open, again: again.open }),
    );

    // No sail set and no berth near: nothing to show, and the choice stays as it is.
    await page.goto(page.url().replace(/([?&])(mf|jf|js)=[^&]*/g, '$1') + '&mf=0&jf=0&js=100');
    await page.getByTestId('close-up').waitFor({ state: 'attached' });
    await page.waitForTimeout(1500);
    const empty = await page.getByTestId('close-up').isVisible();
    const dimmed = await page.getByTestId('close-up-chip').getAttribute('aria-disabled');
    await page.keyboard.press('v');
    await page.waitForTimeout(300);
    const why = await page.getByTestId('close-up-line').textContent();
    const told = await page.getByTestId('close-up').isVisible();
    await page.waitForTimeout(7000);
    const gone = !(await page.getByTestId('close-up').isVisible());
    const kept = await page.evaluate(() => localStorage.getItem('sail-learn.teaching'));
    check(
      'nothing to show: the button is dimmed, V says why for a moment, and it stays switched on',
      !empty &&
        dimmed === 'true' &&
        told &&
        /set a sail/.test(why) &&
        gone &&
        /"closeUp.easy":true/.test(kept),
      JSON.stringify({ empty, dimmed, told, why, gone, kept }),
    );
    await context.close();
  }

  {
    const { context, page } = await open(DESKTOP, 'berth', BERTH);
    await page.waitForTimeout(2500);
    const seen = await look(page);
    const line = await page.getByTestId('close-up-line').textContent();
    check(
      'in Trogir: her berth from above, with the metres to the quay',
      fine(seen, 'berth', 'quay') && /^\d+\.\d m from the stern to the quay/.test(line),
      JSON.stringify({ ...seen, line }),
    );
    await context.close();
  }

  {
    const { context, page } = await open(FOLDABLE, 'exercise', EXERCISE);
    await page.getByTestId('exercise-start').click();
    await page.waitForTimeout(2500);
    const seen = await look(page);
    check(
      'an exercise in Realistic, foldable: it opens under the step card',
      fine(seen, seen.shows, seen.says),
      JSON.stringify(seen),
    );
    // The lowest window with the console (M160): it fits, or it is not there; never on a card.
    await page.setViewportSize({ width: 1152, height: 500 });
    await page.waitForTimeout(1500);
    const low = await look(page);
    check('in a low window it covers nothing', !low.open || !low.on.length, JSON.stringify(low));
    await context.close();
  }

  const { context, page } = await open(PHONE, 'phone', LINK);
  await page.waitForTimeout(500);
  const phone = await look(page);
  const chip = await page.getByTestId('close-up-chip').isVisible();
  check('the phone has no such window', !phone.open && !chip, JSON.stringify({ phone, chip }));
  await context.close();
}
