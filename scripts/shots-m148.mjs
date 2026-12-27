// M148 (Find it on the boat, Worth repeating, PHASE_PRACTISE_SPEC 11): live checks for
// scripts/shots.mjs, group m85 (GROUP_ALIASES), on the test clock. Which names come and what is
// remembered is a unit test (tests/findIt.test.ts); here a whole round by mouse on the boat, that
// nothing tells the name, and the two cards on the page of the course.
import { readFileSync } from 'node:fs';

const DESKTOP = 'desktop-1440x900';
const SAILING = '?mode=easy&detail=low&sea=flat&wd=60&ws=12&debug=1';
const NAMES = JSON.parse(readFileSync('content/exercises/find-it.json', 'utf8')).hanse508;
const TEXTS = JSON.parse(readFileSync('content/lang/en/glossary.json', 'utf8')).entries;

export async function liveM148Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M148 ${what}: ${detail}`);
    console.log(`live M148 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const { context, page } = await openPage(
    viewports.find((v) => v.name === DESKTOP),
    'm148 round',
    SAILING,
    { testClock: true, closeUp: true },
  );
  const tid = (id) => page.getByTestId(id);
  const openCourse = async () => {
    await tid('menu-exercises').click();
    await tid('list-course').click();
    await page.waitForTimeout(200);
  };
  await page.evaluate(() =>
    localStorage.setItem(
      'sail-learn.mistakes',
      JSON.stringify({ tacking: { at: '2026-12-20T10:00:00Z', times: { 'in-irons': 2 } } }),
    ),
  );

  await openCourse();
  const repeat = await tid('course-repeat').innerText();
  check(
    'what went wrong twice is named, with a button',
    /Tacking: stopping head to wind, 2 times/.test(repeat) &&
      (await tid('course-repeat-go').isVisible()),
    repeat.replace(/\n+/g, ' / '),
  );
  await tid('course-find-go').click();
  await page.waitForTimeout(500);

  /** The first place on the view where a click finds each part, as the camera stands now. */
  const look = () =>
    page.evaluate(() => {
      const canvas = document.querySelector('.scene-canvas');
      const box = canvas.getBoundingClientRect();
      const found = {};
      for (let y = 8; y < box.height; y += 12) {
        for (let x = 300; x < box.width - 480; x += 12) {
          if (document.elementFromPoint(x + box.left, y + box.top) !== canvas) continue;
          const partId = window.__sailDebug.partAt(x, y);
          if (partId) found[partId] ??= { x: x + box.left, y: y + box.top };
        }
      }
      return found;
    });
  const asked = async () => {
    const name = await tid('find-name').innerText();
    return NAMES.find(({ id }) => TEXTS[id].name === name);
  };
  const seen = [];
  const missed = [];
  // The names come in a random order, so the first one can be hidden from this side as well.
  let shown = 0;
  for (let i = 0; i < 8; i += 1) {
    const ask = await asked();
    const places = await look();
    const right = [ask.id, ...(ask.also ?? [])].find((id) => places[id]);
    const wrong = Object.keys(places).find(
      (id) => id !== ask.id && !ask.also?.includes(id) && !id.startsWith('env_'),
    );
    if (i === 0) {
      // A row of the panel lights its rope (M141), but not now; and the sea is no answer.
      await page.locator('[data-rope-line="rope_mainsheet"]').first().hover();
      await page.waitForTimeout(200);
      const lit = await page.evaluate(() => window.__sailDebug.pointedRopes());
      const sea = places.env_water;
      await page.mouse.click(sea.x, sea.y);
      const unanswered = await tid('find-line').innerText();
      check(
        'a row of the panel lights nothing, and a click on the sea is no answer',
        lit.length === 0 && unanswered.startsWith('Click it on the boat'),
        JSON.stringify({ lit, unanswered }),
      );
      const at = places[wrong];
      await page.mouse.move(at.x, at.y);
      await page.waitForTimeout(600);
      const told = await page.evaluate(() =>
        ['.point-label', '.info-card', '.close-up', '.labels3d'].filter((one) =>
          document.querySelector(one)?.checkVisibility(),
        ),
      );
      await page.mouse.click(at.x, at.y);
      const line = await tid('find-line').innerText();
      check(
        'nothing on the view tells the name; a wrong click says what it is and asks again',
        told.length === 0 &&
          line.startsWith(`That is: ${TEXTS[wrong].name}.`) &&
          (await tid('find-show').isVisible()),
        JSON.stringify({ told, line }),
      );
    }
    if (i === 0) await page.waitForTimeout(600);
    // The last one is shown, and so is one that lies hidden from this side.
    const shows = i === 7 || !right;
    if (shows) {
      shown += 1;
      await tid('find-show').click();
    } else await page.mouse.click(places[right].x, places[right].y);
    await page.waitForTimeout(100);
    if (i === 0 || shows) missed.push(TEXTS[ask.id].name);
    seen.push(`${ask.id}: ${(await tid('find-line').innerText()).split('.')[0]}`);
    if (shows) {
      await page.waitForTimeout(500);
      const light = await page.evaluate(() => window.__sailDebug.spotlight());
      if (!light) seen.push('no light');
    }
    await tid('find-next').click();
    // The camera flies back; and two quick clicks close together are a double click.
    await page.waitForTimeout(shows ? 2500 : 600);
  }
  const end = await tid('find-it').innerText();
  check(
    'a round of eight: right clicks are right, the last one is shown, and the end counts them',
    seen.length === 8 &&
      seen.filter((one) => one.endsWith(': Yes')).length === 8 - shown &&
      missed.length <= 5 &&
      end.includes(`${8 - missed.length} of 8 at the first click`) &&
      missed.every((name) => end.includes(name)),
    JSON.stringify({ seen, end: end.replace(/\n+/g, ' / ') }),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const after = {
    card: await tid('find-it').isVisible(),
    pause: await tid('pause-button').innerText(),
  };
  await openCourse();
  const find = await tid('course-find').innerText();
  check(
    'Escape ends it, time runs on, and the page names what to repeat',
    !after.card &&
      after.pause.startsWith('Pause') &&
      missed.slice(0, 3).some((name) => find.includes(name)),
    JSON.stringify({ ...after, find: find.replace(/\n+/g, ' / ') }),
  );
  await tid('course-repeat-go').click();
  await page.waitForTimeout(300);
  const run = await page.evaluate(() => window.__sailExercise.state());
  check(
    '"Try it again" starts that exercise',
    run?.id === 'tacking' && run.status === 'running',
    JSON.stringify({ id: run?.id, status: run?.status }),
  );
  await context.close();
  await rolledCheck({ openPage, viewports, check });
}

/** The mainsail rolled into the mast: the quiz does not ask for it. */
async function rolledCheck({ openPage, viewports, check }) {
  const { context, page } = await openPage(
    viewports.find((v) => v.name === DESKTOP),
    'm148 rolled in',
    `${SAILING}&mf=0&jf=0`,
    { testClock: true },
  );
  await page.waitForTimeout(500);
  await page.getByTestId('menu-exercises').click();
  await page.getByTestId('list-course').click();
  await page.getByTestId('course-find-go').click();
  const names = [];
  for (let i = 0; i < 8; i += 1) {
    names.push(await page.getByTestId('find-name').innerText());
    await page.getByTestId('find-show').click();
    await page.getByTestId('find-next').click();
  }
  check(
    'a sail that is rolled into the mast is not asked for',
    new Set(names).size === 8 && !names.includes('Mainsail'),
    names.join(', '),
  );
  await context.close();
}
