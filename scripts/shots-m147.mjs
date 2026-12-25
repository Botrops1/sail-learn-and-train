// M147 (Your course, PHASE_PRACTISE_SPEC 10): live checks for scripts/shots.mjs, group m85
// (GROUP_ALIASES), on the test clock. The order and what comes next is a unit test
// (tests/course.test.ts); here the page, its ways in and out, and the change of boat.
import { waitForLink } from './ui.mjs';

const DESKTOP = 'desktop-1440x900';
const PHONE = 'phone-390x844';
const SAILING = '?mode=easy&detail=low&sea=flat&wd=60&ws=12&debug=1';
const DONE = ['first-sail', 'points-of-sail', 'dinghy-go-stop', 'tacking'];

export async function liveM147Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M147 ${what}: ${detail}`);
    console.log(`live M147 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const open = (name, label, options = {}) =>
    openPage(
      viewports.find((v) => v.name === name),
      `m147 ${label}`,
      SAILING,
      { testClock: true, ...options },
    );
  /** The ticks of an earlier visit, then the page as it opens with them. */
  const withTicks = async (page) => {
    await page.evaluate((ids) => {
      const done = Object.fromEntries(ids.map((id) => [id, { bestS: 90, at: '2026-12-20' }]));
      localStorage.setItem('sail-learn.exercises', JSON.stringify({ v: 1, done, watched: {} }));
      localStorage.setItem('sail-learn.lastExercise', 'tacking');
    }, DONE);
    await page.reload();
    await page.waitForSelector('canvas.scene-canvas', { state: 'attached', timeout: 30_000 });
    await page.waitForTimeout(500);
  };
  const look = (page) =>
    page.evaluate(() => {
      const root = document.querySelector('[data-testid="course"]');
      if (!root) return { open: false };
      const text = (id) => root.querySelector(`[data-testid="${id}"]`)?.textContent ?? '';
      const small = [...root.querySelectorAll('button')]
        .map((node) => node.getBoundingClientRect())
        .filter((box) => box.width < 43.5 || box.height < 43.5).length;
      const cut = [...root.querySelectorAll('.course-item, .course-stage h3, .course-next')].filter(
        (node) => node.scrollWidth > node.clientWidth + 1,
      ).length;
      return {
        open: true,
        count: text('course-count'),
        next: text('course-next-title'),
        items: root.querySelectorAll('.course-item').length,
        ticks: root.querySelectorAll('.course-item[data-is="done"]').length,
        focus: document.activeElement?.getAttribute('data-testid'),
        small,
        cut,
        wide: root.scrollWidth > root.clientWidth,
      };
    });
  const paused = (page) => page.getByTestId('pause-button').textContent();

  {
    const { context, page } = await open(DESKTOP, 'page');
    await page.getByTestId('menu-exercises').click();
    await page.getByTestId('list-course').click();
    await page.waitForTimeout(300);
    const fresh = await look(page);
    check(
      'before anything is sailed: all 27 exercises, the first sail is next, Continue has the focus',
      fresh.items === 27 &&
        fresh.ticks === 0 &&
        /^0 of 27/.test(fresh.count) &&
        fresh.next === 'First sail' &&
        fresh.focus === 'course-continue',
      JSON.stringify(fresh),
    );
    const waits = await paused(page);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const runs = await paused(page);
    check(
      'time stands still behind it; Escape goes back and it runs on',
      waits === 'Resume' && runs.startsWith('Pause') && !(await look(page)).open,
      JSON.stringify({ waits, runs }),
    );

    await withTicks(page);
    await page.getByTestId('menu-exercises').click();
    await page.getByTestId('list-course').click();
    for (const [width, height] of [
      [1440, 900],
      [1152, 500],
      [820, 1000],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      const seen = await look(page);
      check(
        `${width} x ${height}: ticks and the next one, nothing cut or too small to hit`,
        seen.open &&
          seen.ticks === DONE.length &&
          seen.next === 'Getting out of irons' &&
          !seen.wide &&
          seen.cut === 0 &&
          seen.small === 0,
        JSON.stringify(seen),
      );
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId('course-continue').click();
    await page.waitForTimeout(500);
    const run = await page.evaluate(() => window.__sailExercise.state());
    check(
      'Continue starts the next exercise',
      run?.id === 'irons' && run.status === 'running' && !(await look(page)).open,
      JSON.stringify({ id: run?.id, status: run?.status }),
    );
    await context.close();
  }

  {
    // Another boat: the app starts again with it, and Back returns to the yacht.
    const { context, page } = await open(DESKTOP, 'dinghy');
    await page.getByTestId('menu-exercises').click();
    await page.getByTestId('list-course').click();
    await Promise.all([
      page.waitForEvent('load'),
      page.getByTestId('course-item-dinghy-tack').click(),
    ]);
    await page.waitForSelector('canvas.scene-canvas', { state: 'attached', timeout: 30_000 });
    const there = await waitForLink(page, ['boat=dinghy', 'ex=dinghy-tack']);
    await Promise.all([page.waitForEvent('load'), page.getByTestId('menu-back').click()]);
    await page.waitForSelector('canvas.scene-canvas', { state: 'attached', timeout: 30_000 });
    const back = await waitForLink(page, ['wd=60']);
    check(
      'an exercise of the dinghy changes the boat, and Back brings the yacht again',
      there.includes('boat=dinghy') && !back.includes('boat=') && !back.includes('ex='),
      JSON.stringify({ there, back }),
    );
    // The welcome goes on with the course too.
    await withTicks(page);
    await page.getByTestId('settings-button').click();
    await page.getByTestId('welcome-again').scrollIntoViewIfNeeded();
    await page.getByTestId('welcome-again').click();
    const first = await page.getByTestId('welcome-first').textContent();
    await page.getByTestId('welcome-course').click();
    await page.waitForTimeout(300);
    check(
      'the welcome says how to go on, and opens the course',
      first === 'Continue: Getting out of irons' && (await look(page)).open,
      first,
    );
    await context.close();
  }

  {
    const { context, page } = await open(PHONE, 'phone');
    const rows = await page.locator('[data-testid="list-course"]').count();
    check('a phone keeps its list as it is', rows === 0, `${rows} rows`);
    await context.close();
  }
}
