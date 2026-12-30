// M173 (watching on the phone, PHASE_PHONE_SPEC section 9): scenes and live checks for
// scripts/shots.mjs, on the test clock, in the group of M96 (GROUP_ALIASES).
import { auditPage } from './a11y-audit.mjs';
import { findClipped } from './shots-m23.mjs';

export const M173_SCENES = [
  { name: 'line', query: '?m=exercise&ex=leave-berth', click: ['exercise-watch'], waitMs: 1500 },
  { name: 'sail-ru', query: '?m=exercise&ex=gybing&lang=ru', click: ['exercise-watch'] },
];

export async function liveM173Checks({ openPage, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M173 ${what}: ${detail}`);
    console.log(`live M173 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const small = { name: 'phone-360x640', width: 360, height: 640 };
  const clock = { testClock: true };
  const settle = async (page) => {
    await page.realWaitForTimeout(350);
    await page.waitForTimeout(400);
  };
  const lit = (page) => page.evaluate(() => window.__sailDebug.spotlight()?.partId ?? null);
  const run = (page) => page.evaluate(() => window.__sailExercise.state());
  const until = async (page, done, limitMs = 60000) => {
    for (let ms = 0; ms < limitMs; ms += 500) {
      if (await done()) return true;
      await page.waitForTimeout(500);
    }
    return false;
  };

  // 1. Leaving the berth, from Watch to the second step, and out again.
  {
    const { context, page } = await openPage(
      small,
      'm173 watch',
      '?m=exercise&ex=leave-berth&debug=1',
      clock,
    );
    const tid = (id) => page.getByTestId(id);
    await settle(page);
    await tid('exercise-watch').click();
    await settle(page);
    const box = await page.evaluate(() => {
      const card = document.querySelector('.watch-card').getBoundingClientRect();
      const head = document.querySelector('.watch-head').getBoundingClientRect();
      return {
        free: (card.top - head.bottom) / window.innerHeight,
        controls: document.querySelector('.exercise-bar').checkVisibility(),
        step: document.querySelector('.step-card').checkVisibility(),
        sheet: document.querySelector('.sheet').checkVisibility(),
      };
    });
    check(
      'the boat has more than half the screen; no controls, no step card, no sheet',
      box.free > 0.5 && !box.controls && !box.step && !box.sheet,
      JSON.stringify(box),
    );
    check(
      'which step, and what happens in it',
      (await tid('watch-where').innerText()) === 'Watching · step 1 of 4' &&
        (await tid('watch-title').innerText()) === 'The lazy line is let go.',
      `${await tid('watch-where').innerText()} | ${await tid('watch-title').innerText()}`,
    );
    check('the lazy line stays bright', (await lit(page)) === 'rope_lazy_line', await lit(page));
    check('the step waits for its words', (await run(page)).elapsedS === 0, 'it runs');
    const ended = await until(page, async () =>
      (await tid('watch-where').innerText()).startsWith('✓'),
    );
    check('the step ends and time stands still', ended, await tid('watch-where').innerText());
    await tid('watch-again').click();
    await settle(page);
    check(
      'Again: the same step from its start',
      (await run(page)).step === 0 &&
        (await run(page)).demo === 'watch' &&
        (await tid('watch-where').innerText()) === 'Watching · step 1 of 4',
      await tid('watch-where').innerText(),
    );
    await tid('watch-pause').click();
    await settle(page);
    check('Pause', (await tid('watch-pause').innerText()) === 'Resume', '');
    await tid('exercise-demo-next').click();
    const moved = await until(page, async () => (await run(page)).step === 1, 20000);
    await settle(page);
    check(
      'Next in the middle of a step leads to the next one',
      moved && (await tid('watch-where').innerText()) === 'Watching · step 2 of 4',
      await tid('watch-where').innerText(),
    );
    await tid('watch-fast').click();
    const scale = await page.evaluate(() => window.__sailExercise.read().timeScale);
    check(
      '×2',
      (await tid('watch-fast').getAttribute('aria-pressed')) === 'true' && scale === 2,
      `${scale}`,
    );
    await tid('watch-again').click();
    await settle(page);
    const after = await page.evaluate(() => window.__sailExercise.read().timeScale);
    check('Again keeps ×2', after === 2, `${after}`);
    await tid('watch-close').click();
    await settle(page);
    check(
      '×: the list again, everything bright',
      (await run(page)) === null && (await tid('list-next').isVisible()) && !(await lit(page)),
      `${await lit(page)}`,
    );
    await context.close();
  }

  // 2. Show me in an own run is watched the same way, then it is the learner's turn.
  {
    const { context, page } = await openPage(
      small,
      'm173 show me',
      '?m=exercise&ex=gybing&debug=1',
      clock,
    );
    const tid = (id) => page.getByTestId(id);
    await settle(page);
    await tid('exercise-start').click();
    await settle(page);
    await tid('exercise-bar-showme').click();
    await settle(page);
    check(
      'Show me: the mainsail bright, no Next',
      (await tid('watch-where').innerText()) === 'Showing · step 1 of 4' &&
        (await lit(page)) === 'rope_mainsheet' &&
        !(await tid('exercise-demo-next').isVisible()),
      `${await tid('watch-where').innerText()}, ${await lit(page)}`,
    );
    const over = await until(page, () => tid('exercise-demo-back').isVisible());
    check('then Now you', over && !(await tid('watch-card').isVisible()), `${over}`);
    await context.close();
  }

  // 3. The four languages at the smallest size.
  for (const lang of ['en', 'de', 'no', 'ru']) {
    const { context, page } = await openPage(
      small,
      `m173 ${lang}`,
      `?m=exercise&ex=enter-berth&lang=${lang}`,
      clock,
    );
    await settle(page);
    await page.getByTestId('exercise-watch').click();
    await settle(page);
    const cut = (await findClipped(page)).filter((text) => /watch-|part-/.test(text));
    const wide = await page
      .locator('.watch-buttons button:visible, .watch-where')
      .evaluateAll((all) =>
        all.filter((one) => one.scrollWidth > one.clientWidth).map((one) => one.textContent),
      );
    check(`${lang}: nothing is cut`, cut.length + wide.length === 0, JSON.stringify([cut, wide]));
    problems.push(...(await auditPage(page, `m173 ${lang}`)));
    await context.close();
  }
}
