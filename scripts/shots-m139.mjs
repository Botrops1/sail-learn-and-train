// M139 (Trim in words, PHASE_DESKTOP_SPEC 8): one scene and live checks for scripts/shots.mjs,
// group m119 (GROUP_ALIASES), on the test clock. The advice itself is a unit test
// (tests/trimAdvice.test.ts); here that the strip shows it, fits, and that the mouse and the offer work.
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';
const LOOSE = '?ms=60&js=30&wd=60&ws=14&hdg=0&ap=wind';

export const M139_SCENES = [
  {
    name: 'advice',
    query: LOOSE,
    waitMs: 6000,
    viewports: [DESKTOP, FOLDABLE],
    ciSize: DESKTOP,
  },
];

export async function liveM139Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M139 ${what}: ${detail}`);
    console.log(`live M139 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const size = (name) => viewports.find((v) => v.name === name);
  const text = async (page, id) => ((await page.getByTestId(id).textContent()) ?? '').trim();
  /** Until the speed she could make is worked out, in slices of the app's frames. */
  const known = async (page) => {
    for (let i = 0; i < 100; i += 1) {
      if (/ of /.test(await text(page, 'sails-speed'))) return;
      await page.waitForTimeout(200);
    }
  };

  {
    const { context, page } = await openPage(size(DESKTOP), 'm139 advice', LOOSE, {
      testClock: true,
    });
    // Nine good trims behind her: the next one brings the offer.
    await page.evaluate(() => localStorage.setItem('sail-learn.goodTrims', '9'));
    await page.reload();
    await page.getByTestId('sails-strip-main').waitFor({ state: 'visible' });
    await known(page);
    const main = await text(page, 'sails-strip-main');
    const jib = await text(page, 'sails-strip-jib');
    const speed = await text(page, 'sails-speed');
    check(
      'the strip says what to do with the mainsail, names the jib, and tells the speed',
      /pull in\s*W$/.test(main) && !/ease|pull in/.test(jib) && /^\d\.\d of \d\.\d kn/.test(speed),
      JSON.stringify({ main, jib, speed }),
    );

    const row = page.getByTestId('line-row-ctl_mainsheet');
    const ahead = () =>
      row.evaluate((node) => ({
        ring: !node.querySelector('.console-line-ghost').hidden,
        words: node.querySelector('.console-line-ahead').textContent,
      }));
    await row.locator('button.console-line-step').first().hover();
    await page.waitForTimeout(600);
    const resting = await ahead();
    await page.mouse.move(700, 300);
    await page.waitForTimeout(200);
    const gone = await ahead();
    check(
      'the mouse on − shows the next place and its speed; away from it both go',
      resting.ring && /^→ \d\.\d kn$/.test(resting.words) && !gone.ring && gone.words === '',
      JSON.stringify({ resting, gone }),
    );

    const mark = await row.locator('.zone-mark').boundingBox();
    const track = await row.locator('.console-line-track').boundingBox();
    const y = track.y + track.height / 2;
    await page.mouse.move(track.x + track.width * 0.6, y);
    await page.mouse.down();
    await page.mouse.move(mark.x + mark.width / 2, y, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(1000);
    const good = await text(page, 'sails-strip-main');
    const early = await page.getByTestId('learned-card').isVisible();
    await page.waitForTimeout(5000);
    const offered = await page.getByTestId('learned-card').isVisible();
    await page.getByTestId('zones-hide').click();
    await page.waitForTimeout(500);
    const green = await row.locator('.zone-mark').isVisible();
    check(
      'dragged into the green: Good; after 5 s the offer; Hide takes the green away',
      /Good$/.test(good) && !early && offered && !green,
      JSON.stringify({ good, early, offered, green }),
    );
    await context.close();
  }

  {
    const { context, page } = await openPage(size(FOLDABLE), 'm139 foldable', LOOSE, {
      testClock: true,
    });
    await known(page);
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll('.console-sails .sails-word')]
        .filter((word) => word.scrollWidth > word.clientWidth + 1)
        .map((word) => word.textContent),
    );
    check('on the foldable no word is cut off', cut.length === 0, JSON.stringify(cut));
    await context.close();
  }
}
