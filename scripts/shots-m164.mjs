// M164 (Your run as a picture, PHASE_DESKTOP2_SPEC section 13): on a computer the summary of a run
// with the ropes left in on a beam reach shows the way she sailed and names exactly that; the log
// folds away under it. The sums are in tests/runPicture.test.ts.
import { speedPictureChecks } from './shots-m165.mjs';
import { controls, FAST, setSpeed, turn, waitForStep } from './exercise-drive.mjs';

const SIZE = { name: 'desktop-1440x900', width: 1440, height: 900 };
const LINK = '?m=exercise&ex=points-of-sail&cam=side-port&detail=low&debug=1';

export async function liveM164Checks({ openPage, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M164 ${what}: ${detail}`);
    console.log(`live M164 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const { context, page } = await openPage(SIZE, 'm164', LINK, { testClock: true });
  const tid = (id) => page.getByTestId(id);
  const settle = async () => {
    await page.waitForTimeout(400);
    await page.realWaitForTimeout(300);
  };
  const step = async (n, turns, values) => {
    await turn(page, turns);
    await controls(page, values);
    await waitForStep(page, n, 90);
  };

  await tid('exercise-start').click();
  await settle();
  await setSpeed(page, FAST);
  await step(1, 0, { ctl_mainsheet: 12 });
  await step(2, 2, { ctl_mainsheet: 25 });
  // The wind from the side, and the sheets forgotten for most of a minute.
  await turn(page, 3);
  await page.waitForTimeout(3000);
  await step(3, 0, { ctl_mainsheet: 50, ctl_jib_sheet: 100 });
  await step(4, 4, { ctl_mainsheet: 100 });
  await step(5, 3, {});
  await tid('run-finding').first().waitFor({ timeout: 20000 });
  await settle();

  const findings = await tid('run-finding').evaluateAll((items) =>
    items.map((item) => `${item.dataset.cause}: ${item.innerText.replace(/\s+/g, ' ')}`),
  );
  check(
    'the ropes left in are the first thing it names',
    /^tight\.both.*wind from the side/.test(findings[0] ?? ''),
    findings.join(' | '),
  );
  const seen = await page.evaluate(() => {
    const box = (node) => node?.getBoundingClientRect();
    const drawer = box(document.querySelector('.console-drawer'));
    const inside = [...document.querySelectorAll('.run-map > span')].filter((node) => {
      const map = box(document.querySelector('.run-map'));
      const own = box(node);
      return own.left >= map.left && own.right <= map.right && own.top >= map.top;
    }).length;
    return {
      words: document.querySelectorAll('.run-map > span').length,
      inside,
      wide: Math.round(drawer.width),
      log: document.querySelector('[data-testid="debrief-list"]')?.checkVisibility() === true,
    };
  });
  check(
    'every word stands inside the picture, and the log is folded away',
    seen.words >= 3 && seen.inside === seen.words && seen.wide >= 600 && !seen.log,
    JSON.stringify(seen),
  );
  await tid('run-details').locator('summary').click();
  check('its button opens the log', await tid('debrief-list').isVisible(), 'All steps and times');
  await speedPictureChecks({ page, problems });
  await tid('menu-exercises').click();
  await tid('exercise-next').click();
  await settle();
  const next = await page.evaluate(() => window.__sailExercise.state());
  check('Next leads on', next.id === 'tacking' && next.status === 'setup', next.id);
  await context.close();
}
