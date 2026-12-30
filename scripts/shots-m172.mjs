// M172 (the phone's list of exercises, PHASE_PHONE_SPEC section 8): scenes and live checks for
// scripts/shots.mjs, on the test clock, in the group of M96 (GROUP_ALIASES).
import { auditPage } from './a11y-audit.mjs';
import { findClipped } from './shots-m23.mjs';
import { showSection } from './ui.mjs';

export const M172_SCENES = [
  { name: 'list', query: '?m=exercise', sheet: 'full' },
  {
    name: 'harbour-ru',
    query: '?m=exercise&lang=ru',
    sheet: 'full',
    click: ['exercise-group-harbour'],
    clickConsole: [],
  },
  { name: 'card', query: '?m=exercise&ex=tacking', sheet: 'full' },
];

export async function liveM172Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M172 ${what}: ${detail}`);
    console.log(`live M172 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const small = { name: 'phone-360x640', width: 360, height: 640 };
  const clock = { testClock: true };
  const settle = async (page) => {
    await page.realWaitForTimeout(350);
    await page.waitForTimeout(400);
  };
  const runOf = (page) => page.evaluate(() => window.__sailExercise.state());

  // 1. The list, a watched exercise, one done, and the start at once.
  {
    const { context, page } = await openPage(small, 'm172 list', '?m=exercise&debug=1', clock);
    const tid = (id) => page.getByTestId(id);
    await settle(page);
    const top = await tid('list-next').innerText();
    check(
      'First sail is on top, and the list has the height of the screen',
      /Start here · 5 steps/.test(top) &&
        /First sail/.test(top) &&
        (await tid('sheet').getAttribute('data-sheet')) === 'full',
      top.replace(/\n+/g, ' / '),
    );
    const marks = async () => page.locator('.list-row:visible .list-row-mark').allInnerTexts();
    check(
      'Sailing: every row is done here',
      (await marks()).every((mark) => mark === 'Do it'),
      (await marks()).join(),
    );
    await tid('exercise-group-harbour').click();
    check(
      'Harbour: seven rows, all watched here',
      (await marks()).join() === Array(7).fill('Watch').join(),
      (await marks()).join(),
    );
    await tid('exercise-item-enter-berth').click();
    await settle(page);
    const card = {
      watch: await tid('exercise-watch').isVisible(),
      start: await tid('exercise-start').count(),
      other: await tid('section-toggle-ropes').isVisible(),
      text: await tid('exercise-setup').locator('ol').isVisible(),
    };
    check(
      'its card: Watch it alone, nothing else in the sheet, the long text put away',
      card.watch && card.start === 0 && !card.other && !card.text,
      JSON.stringify(card),
    );
    await page.evaluate(() =>
      window.__sailExercise.dispatch({ type: 'select', partId: 'rope_mainsheet' }),
    );
    await settle(page);
    check(
      'a line tapped before the start leaves the card',
      await tid('exercise-setup').isVisible(),
      'gone',
    );
    await tid('exercise-list').click();
    await settle(page);
    check(
      'Back to the list: the same group',
      (await tid('exercise-group-harbour').getAttribute('aria-pressed')) === 'true',
      '',
    );
    await tid('list-next-go').click();
    await settle(page);
    const run = await runOf(page);
    check(
      'Do it starts First sail at once',
      run?.id === 'first-sail' &&
        run.status === 'running' &&
        (await tid('sheet').getAttribute('data-sheet')) === 'peek',
      `${run?.id} ${run?.status}`,
    );
    await context.close();
  }

  // 2. The four languages at the smallest size.
  for (const lang of ['en', 'de', 'no', 'ru']) {
    const { context, page } = await openPage(
      small,
      `m172 ${lang}`,
      `?m=exercise&lang=${lang}`,
      clock,
    );
    await settle(page);
    const faults = [];
    for (const group of ['sailing', 'wind', 'sails', 'harbour', 'dinghy']) {
      await page.getByTestId(`exercise-group-${group}`).click();
      const cut = (await findClipped(page)).filter((text) => /list-|exercise-/.test(text));
      const wide = await page
        .locator('.list-chip, .list-row:visible, .list-next button')
        .evaluateAll((all) =>
          all.filter((one) => one.scrollWidth > one.clientWidth).map((one) => one.textContent),
        );
      faults.push(...cut, ...wide);
    }
    check(`${lang}: every group fits`, faults.length === 0, JSON.stringify(faults));
    problems.push(...(await auditPage(page, `m172 list ${lang}`)));
    await context.close();
  }

  // 3. A computer keeps its list.
  {
    const desktop = viewports.find(({ name }) => name === 'desktop-1440x900');
    const { context, page } = await openPage(desktop, 'm172 desktop', '?m=exercise', clock);
    await showSection(page, 'exercises');
    await settle(page);
    const phone = await page.locator('.list-row, .list-next, .list-chip').count();
    const items = await page.locator('.exercise-item').count();
    check('a computer keeps its list', phone === 0 && items === 23, `${phone}, ${items}`);
    await context.close();
  }
}
