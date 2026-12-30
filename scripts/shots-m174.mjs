// M174 (Sail and wind on the phone, PHASE_PHONE_SPEC section 10): scenes and live checks for
// scripts/shots.mjs, on the test clock, in the group of M51. Labels contain "m174", so openPage
// starts as a link does.
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import { findClipped } from './shots-m23.mjs';
import { showSection, waitForLink } from './ui.mjs';

export const M174_SCENES = [
  { name: 'sail', query: '?cam=side-port' },
  { name: 'marina', query: '?cam=side-port&pl=marina' },
];

export async function liveM174Checks({ openPage, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M174 ${what}: ${detail}`);
    console.log(`live M174 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const small = { name: 'phone-360x640', width: 360, height: 640 };
  const clock = { testClock: true };
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });
  const settled = async (page) => {
    await page.realWaitForTimeout(250);
    await page.waitForTimeout(500);
  };
  const param = (page, name) =>
    page.evaluate((key) => new URLSearchParams(window.location.search).get(key), name);
  /** The part of the screen's height between the top line and the sheet, %. */
  const free = (page) =>
    page.evaluate(() => {
      const top = document.querySelector('[data-testid="view-top"]').getBoundingClientRect();
      const sheet = document.querySelector('[data-testid="sheet"]').getBoundingClientRect();
      return Math.round((100 * (sheet.top - top.bottom)) / window.innerHeight);
    });

  // 1. Turning, one slider at a time, the four winds and where the wind comes from.
  {
    const { context, page } = await openPage(small, 'm174 sail', '?cam=side-port&debug=1', clock);
    const tid = (id) => page.getByTestId(id);
    await settled(page);
    check('a third of the screen for the boat', (await free(page)) >= 33, `${await free(page)} %`);
    check(
      'one slider',
      (await page.locator('.sail-card input[type="range"]:visible').count()) === 1 &&
        (await tid('sail-slider-ctl_mainsheet').isVisible()),
      'the mainsheet',
    );
    const before = await page.evaluate(() => window.__sailExercise.read().headingDeg);
    await tid('sail-turn-starboard').click();
    await page.waitForTimeout(15000);
    const after = await page.evaluate(() => window.__sailExercise.read().headingDeg);
    const turned = ((after - before + 540) % 360) - 180;
    check('Starboard 10° turns her about 10°', Math.abs(turned - 10) <= 3, turned.toFixed(1));
    await tid('sail-choice-jib').click();
    await tid('sail-ctl_jib_sheet-more').click();
    check('the jib sheet has the slider', await tid('sail-slider-ctl_jib_sheet').isVisible(), '');
    await tid('sail-choice-wind').click();
    await settled(page);
    check(
      'the wind: a third of the screen for the boat',
      (await free(page)) >= 33 && !(await tid('sail-turn-port').isVisible()),
      `${await free(page)} %`,
    );
    const wd = Number(await param(page, 'wd'));
    await tid('sail-wind-strong').click();
    await tid('sail-wind-right').click();
    await waitForLink(page, ['ws=25']);
    const shifted = Number(await param(page, 'wd')) - wd;
    check('Strong is 25 kn, ↻ moves the wind 10°', ((shifted % 360) + 360) % 360 === 10, `${wd}`);
    await shot(page, 'm174-phone-wind');
    problems.push(...(await auditPage(page, 'm174 wind')));
    await tid('sail-choice-mainsheet').click();
    problems.push(...(await auditPage(page, 'm174 sail')));
    check(
      'no alerts report, no speed of time, no map in the views',
      !(await tid('alert-chip').isVisible()) &&
        !(await tid('time-open').isVisible()) &&
        !(await tid('mini-map').isVisible()),
      '',
    );
    await tid('camera-chip').click();
    check(
      'the views without the map',
      (await tid('camera-option-top').isVisible()) && !(await tid('camera-option-map').isVisible()),
      '',
    );
    await context.close();
  }

  // 2. Links to what the phone leaves out; the languages.
  {
    const { context, page } = await openPage(small, 'm174 real', '?mode=realistic&cam=map', clock);
    await settled(page);
    check(
      'a Realistic link sails with simple lines and says so',
      (await page.getByTestId('sail-note').isVisible()) &&
        (await page.getByTestId('sail-slider-ctl_mainsheet').isVisible()),
      '',
    );
    await context.close();
  }
  for (const lang of ['en', 'de', 'no', 'ru']) {
    const { context, page } = await openPage(
      small,
      `m174 marina ${lang}`,
      `?pl=marina&lang=${lang}`,
      clock,
    );
    await settled(page);
    const cut = [...(await findClipped(page))];
    await page.getByTestId('sail-open-water').click();
    await settled(page);
    cut.push(...(await findClipped(page)));
    await page.getByTestId('sail-choice-wind').click();
    cut.push(...(await findClipped(page)));
    check(
      `${lang}: the marina offers open water, nothing cut`,
      (await page.getByTestId('sail-wind-gentle').isVisible()) && cut.length === 0,
      cut.join(' | '),
    );
    await context.close();
  }

  // 3. The dinghy: tiller, sheet, where you sit, the wind.
  {
    const { context, page } = await openPage(small, 'm174 dinghy', '?boat=dinghy&lang=de', clock);
    await page.getByTestId('sail-choice-seat').click();
    await page.getByTestId('sail-sit-out').click();
    await settled(page);
    const cut = await findClipped(page);
    check(
      'the dinghy: lean out, nothing cut',
      (await page.getByTestId('sail-sit-out').getAttribute('aria-pressed')) === 'true' &&
        cut.length === 0,
      cut.join(' | '),
    );
    await context.close();
  }

  // 4. The small map: only in a step with a buoy (First sail: not in step 1, in step 2).
  {
    const query = '?m=exercise&ex=first-sail&debug=1';
    const { context, page } = await openPage(small, 'm174 buoy', query, clock);
    await showSection(page, 'exercises');
    await page.getByTestId('exercise-watch').click();
    await settled(page);
    const map = page.getByTestId('mini-map');
    const first = await map.isVisible();
    await page.getByTestId('exercise-demo-next').click();
    for (let i = 0; i < 60; i += 1) {
      if ((await page.evaluate(() => window.__sailExercise.state().step)) === 1) break;
      await page.waitForTimeout(500);
    }
    await settled(page);
    const second = await map.isVisible();
    check('the small map in the step with the buoy only', !first && second, `${first} ${second}`);
    problems.push(...(await auditPage(page, 'm174 buoy')));
    await shot(page, 'm174-phone-buoy');
    await context.close();
  }
}
