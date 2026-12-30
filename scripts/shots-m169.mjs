// M169 (one control at a time on the phone, PHASE_PHONE_SPEC section 5): live checks for
// scripts/shots.mjs, on the test clock, in the group of M79 (the step bar). The rules are unit tests
// (exerciseBar.test.ts, exercisePilots.test.ts, sheet.test.ts).
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import { act } from './exercise-drive.mjs';
import { setSheet, showBarControl, showSection } from './ui.mjs';

export async function liveM169Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M169 ${what}: ${detail}`);
    console.log(`live M169 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const phone = viewports[0];
  const small = { name: 'phone-360x640', width: 360, height: 640 };
  const tid = (page, id) => page.getByTestId(id);
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });
  const run = (page) => page.evaluate(() => window.__sailExercise.state());
  const read = (page) => page.evaluate(() => window.__sailExercise.read());
  /** The free height between the step card and the step bar, in % of the screen. */
  const clear = (page) =>
    page.evaluate(() => {
      const bar = document.querySelector('[data-testid="exercise-bar"]').getBoundingClientRect();
      const card = document.querySelector('[data-testid="step-card"]').getBoundingClientRect();
      return Math.round((100 * (bar.top - card.bottom)) / window.innerHeight);
    });
  const rowsShown = (page) => page.locator('.exercise-bar .bar-row:visible').count();

  // 1. One control at a time, worked with its slider; the boat keeps a third of a small screen.
  {
    const { context, page } = await openPage(
      small,
      'm169 one control',
      '?m=exercise&ex=points-of-sail&debug=1',
      { testClock: true },
    );
    await showSection(page, 'exercises');
    await tid(page, 'exercise-start').click();
    await page.waitForTimeout(500);
    const free = await clear(page);
    check('360 × 640: a third of the screen is free for the boat', free >= 33, `${free} %`);
    check('one control shows', (await rowsShown(page)) === 1, `${await rowsShown(page)} rows`);
    await showBarControl(page, 'bar-slider-ctl_mainsheet');
    await tid(page, 'bar-slider-ctl_mainsheet').fill('10');
    await page.waitForTimeout(250);
    const main = Math.round((await read(page)).controls.ctl_mainsheet);
    const value = (await tid(page, 'bar-value-ctl_mainsheet').innerText()).trim();
    check('the slider works the mainsheet', main === 10 && value.startsWith(String(main)), value);
    await shot(page, 'm169-phone-one-control');
    problems.push(...(await auditPage(page, 'm169 step bar')));
    await context.close();
  }

  // 1b. The steps with the most controls, and the longest names, at the same size. (M170: also in Russian.)
  for (const [what, query, tabs, least] of [
    ['Setting the sails, step 3', '?m=exercise&ex=set-sails&exw=2', 2, 33],
    ['Points of sail, step 3, in Russian', '?m=exercise&ex=points-of-sail&exw=2&lang=ru', 3, 33],
  ]) {
    const { context, page } = await openPage(small, `m169 full step ${query}`, `${query}&debug=1`, {
      testClock: true,
    });
    await page.waitForTimeout(500);
    const start = tid(page, 'exercise-start');
    if (await start.isVisible()) await start.click();
    await page.waitForTimeout(500);
    const buttons = page.locator('[data-testid^="bar-tab-"]');
    const free = [];
    for (let i = 0; i < (await buttons.count()); i += 1) {
      await buttons.nth(i).click();
      free.push(await clear(page));
    }
    check(
      `${what}: at least ${least} % stays free with each control`,
      free.length === tabs && free.every((pct) => pct >= least),
      `${free.join(' / ')} %`,
    );
    await context.close();
  }

  // 2. A harbour exercise is watched: no way to do it, and stopping offers to watch the rest.
  {
    const { context, page } = await openPage(
      phone,
      'm169 watch only',
      '?m=exercise&ex=enter-berth&debug=1',
      { testClock: true },
    );
    await showSection(page, 'exercises');
    check(
      'the setup card offers only to watch, and says why',
      (await tid(page, 'exercise-watch').isVisible()) &&
        (await tid(page, 'exercise-start').count()) === 0 &&
        (await tid(page, 'exercise-watch-only').isVisible()),
      'exercise-watch and the hint, no exercise-start',
    );
    await tid(page, 'exercise-watch').click();
    await page.waitForTimeout(1500);
    const free = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="watch-card"]').getBoundingClientRect();
      const head = document.querySelector('.watch-head').getBoundingClientRect();
      return Math.round((100 * (card.top - head.bottom)) / window.innerHeight);
    });
    check('watching leaves a third of the screen free', free >= 33, `${free} %`);
    await shot(page, 'm169-phone-watch-berth');
    // (What an own run met on the phone looks like, without unfolding and folding.)
    await act(page, { type: 'exercise', command: { demo: null } });
    await page.waitForTimeout(300);
    const stopped = { paused: (await read(page)).paused, rows: await rowsShown(page) };
    check(
      'a run of the learner pauses and offers to watch the rest',
      stopped.paused &&
        stopped.rows === 0 &&
        (await tid(page, 'pause-button').isDisabled()) &&
        (await tid(page, 'bar-room').isVisible()),
      JSON.stringify(stopped),
    );
    await shot(page, 'm169-phone-needs-room');
    problems.push(...(await auditPage(page, 'm169 watch the rest')));
    await tid(page, 'exercise-bar-watch-on').click();
    await page.waitForTimeout(500);
    const r = await run(page);
    check(
      'Watch the rest goes on',
      r.demo === 'watch' && !(await read(page)).paused,
      `demo ${r.demo}`,
    );
    await context.close();
  }

  {
    const { context, page } = await openPage(
      small,
      'm169 setup card ru',
      '?m=exercise&ex=stern-to-anchor&lang=ru&debug=1',
      { testClock: true },
    );
    await showSection(page, 'exercises');
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll('[data-testid="exercise-panel"] *')]
        .filter((n) => n.getClientRects().length > 0 && n.scrollWidth > n.clientWidth + 1)
        .map((n) => `${n.tagName}.${n.className}`),
    );
    check('the Russian setup card fits a small phone', wide.length === 0, JSON.stringify(wide));
    await context.close();
  }

  // 3. Folding the phone in the middle of a harbour exercise pauses; unfolding goes on with it.
  {
    const { context, page } = await openPage(
      { name: 'unfolded-1180x820', width: 1180, height: 820 },
      'm169 folding',
      '?m=exercise&ex=enter-berth&debug=1',
      { testClock: true },
    );
    await showSection(page, 'exercises');
    await tid(page, 'exercise-start').click();
    await page.waitForTimeout(500);
    const resize = async (width, height) => {
      await page.setViewportSize({ width, height });
      await page.realWaitForTimeout(800);
      await page.waitForTimeout(500);
      return {
        paused: (await read(page)).paused,
        room: await tid(page, 'bar-room').isVisible(),
        status: (await run(page)).status,
      };
    };
    const folded = await resize(phone.width, phone.height);
    const unfolded = await resize(1180, 820);
    check(
      'folded: paused with Watch the rest; unfolded: the run goes on',
      folded.paused && folded.room && !unfolded.paused && !unfolded.room,
      JSON.stringify({ folded, unfolded }),
    );
    await context.close();
  }

  // 4. The card of a tapped line: its two names stand above the text, never over it.
  {
    const { context, page } = await openPage(phone, 'm169 line card', '?sel=rope_mainsheet');
    await setSheet(page, 'peek');
    await tid(page, 'info-card').waitFor();
    const gap = await page.evaluate(() => {
      const head = document.querySelector('.info-card .card-head');
      const last = Math.max(...[...head.children].map((n) => n.getBoundingClientRect().bottom));
      return Math.round(head.nextElementSibling.getBoundingClientRect().top - last);
    });
    check('the line card does not print over itself', gap >= 0, `${gap} px between`);
    await shot(page, 'm169-phone-line-card');
    await context.close();
  }
}
