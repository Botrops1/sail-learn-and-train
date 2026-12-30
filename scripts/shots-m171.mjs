// M171 (the phone's Boat, PHASE_PHONE_SPEC section 7): scenes and live checks for
// scripts/shots.mjs, on the test clock, in the group of M51 (GROUP_ALIASES).
import { readFileSync } from 'node:fs';
import { auditPage } from './a11y-audit.mjs';
import { findClipped } from './shots-m23.mjs';

const BOAT = '?cam=side-port&m=learn&debug=1';
const NAMES = JSON.parse(readFileSync('content/exercises/find-it.json', 'utf8')).hanse508;
const TEXTS = JSON.parse(readFileSync('content/lang/en/glossary.json', 'utf8')).entries;

export const M171_SCENES = [
  { name: 'part', query: '?cam=side-port&m=learn&sel=rope_mainsheet', sheet: 'peek' },
  { name: 'part-ru', query: '?cam=side-port&m=learn&sel=sail_main&lang=ru', sheet: 'peek' },
];

export async function liveM171Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M171 ${what}: ${detail}`);
    console.log(`live M171 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const small = { name: 'phone-360x640', width: 360, height: 640 };
  const clock = { testClock: true };
  const settle = async (page) => {
    await page.realWaitForTimeout(350);
    await page.waitForTimeout(400);
  };
  const spotlight = (page) => page.evaluate(() => window.__sailDebug.spotlight()?.partId ?? null);
  /** A place on the bare view where a tap finds one of the parts. */
  const placeOf = (page, ids) =>
    page.evaluate((wanted) => {
      const canvas = document.querySelector('.scene-canvas');
      const box = canvas.getBoundingClientRect();
      for (let y = 60; y < box.height; y += 6)
        for (let x = 6; x < box.width; x += 6) {
          if (document.elementFromPoint(x + box.left, y + box.top) !== canvas) continue;
          const id = window.__sailDebug.partAt(x, y);
          if (wanted ? wanted.includes(id) : id && !id.startsWith('env_'))
            return { x: x + box.left, y: y + box.top, id };
        }
      return null;
    }, ids);

  // 1. Tap a part, move it, read about it, come back, close; then from the list.
  {
    const { context, page } = await openPage(small, 'm171 part', BOAT, clock);
    const tid = (id) => page.getByTestId(id);
    await settle(page);
    const sail = await placeOf(page, ['sail_main']);
    await page.mouse.click(sail.x, sail.y);
    await settle(page);
    check(
      'a tap on the mainsail opens its card in the place of the sheet, and the rest fades',
      (await tid('part-name').innerText()) === TEXTS.sail_main.name &&
        !(await tid('sheet').isVisible()) &&
        (await spotlight(page)) === 'sail_main',
      `${await tid('part-name').innerText()}, ${await spotlight(page)}`,
    );
    const before = await tid('part-value-ctl_mainsheet').innerText();
    await tid('part-ctl_mainsheet-more').click();
    await page.waitForTimeout(300);
    const after = await tid('part-value-ctl_mainsheet').innerText();
    check(
      'its slider moves the mainsheet, and the fading stays',
      before !== after && (await spotlight(page)) === 'sail_main',
      `${before} → ${after}`,
    );
    await tid('part-read').click();
    await settle(page);
    check(
      'Read more opens the entry',
      (await tid('learn-name').innerText()) === TEXTS.sail_main.name &&
        !(await tid('part-card').isVisible()) &&
        (await spotlight(page)) === null,
      await tid('learn-name').innerText(),
    );
    await tid('learn-back').click();
    await settle(page);
    check('Back: the card again', await tid('part-card').isVisible(), 'hidden');
    await tid('part-close').click();
    await settle(page);
    check(
      '× brings the sheet back and ends the fading',
      (await tid('sheet').isVisible()) && (await spotlight(page)) === null,
      `${await spotlight(page)}`,
    );

    await tid('boat-group-ropes').click();
    await settle(page);
    const rows = await tid('learn-one-group').locator('button').allInnerTexts();
    check(
      'Lines: only the lines, the most used first',
      rows[0] === TEXTS.rope_mainsheet.name && !rows.includes(TEXTS.sail_main.name),
      rows.slice(0, 3).join(', '),
    );
    await tid('learn-entry-rope_vang').click();
    await settle(page);
    check(
      'a line of the list is shown on the boat',
      (await tid('part-card').getAttribute('data-part-id')) === 'rope_vang' &&
        (await spotlight(page)) === 'rope_vang',
      `${await spotlight(page)}`,
    );
    await page.getByTestId('camera-chip').click();
    await page.getByTestId('camera-option-bow').click();
    await settle(page);
    check(
      'another view keeps the card and the fading',
      (await tid('part-card').isVisible()) && (await spotlight(page)) === 'rope_vang',
      `${await spotlight(page)}`,
    );
    await tid('part-show').click();
    await settle(page);
    check(
      'Show it working keeps the card',
      (await tid('part-card').getAttribute('data-part-id')) === 'rope_vang' &&
        (await spotlight(page)) === 'rope_vang',
      `${await spotlight(page)}`,
    );
    await tid('part-close').click();
    await tid('learn-search').fill('fender');
    await settle(page);
    await tid('learn-hit-fit_fender').click();
    await settle(page);
    check(
      'a part that is stowed now opens its entry',
      (await tid('learn-name').isVisible()) && !(await tid('part-card').isVisible()),
      'card',
    );
    await tid('learn-search').fill('beam reach');
    await settle(page);
    await tid('learn-hit-term_beam_reach').click();
    await settle(page);
    check(
      'a word that is no part opens its entry',
      (await tid('learn-name').innerText()) === TEXTS.term_beam_reach.name,
      await tid('learn-name').innerText(),
    );
    await context.close();
  }

  // 2. To the exercise with it, and to the settings.
  {
    const { context, page } = await openPage(
      small,
      'm171 practise',
      `${BOAT}&sel=rope_jib_sheet`,
      clock,
    );
    const tid = (id) => page.getByTestId(id);
    await settle(page);
    await tid('panel-tab-settings').click();
    await settle(page);
    check(
      'the gear puts the card away',
      !(await tid('part-card').isVisible()) && (await tid('sheet').isVisible()),
      '',
    );
    await tid('panel-tab-settings').click();
    await settle(page);
    await tid('part-practise').click();
    await settle(page);
    const run = await page.evaluate(() => window.__sailExercise.state());
    check(
      'Practise with it opens an exercise that works the jib sheet',
      run?.id === 'points-of-sail' && !(await tid('part-card').isVisible()),
      `${run?.id}`,
    );
    await context.close();
  }

  // 3. The card in every language: nothing cut, a third of the screen for the boat, full-size buttons.
  for (const lang of ['en', 'de', 'no', 'ru']) {
    const { context, page } = await openPage(
      small,
      `m171 card ${lang}`,
      `${BOAT}&sel=rope_vang&lang=${lang}`,
      clock,
    );
    await settle(page);
    const measure = () =>
      page.evaluate(() => {
        const card = document.querySelector('[data-testid="part-card"]');
        const top = document.querySelector('.view-top').getBoundingClientRect().bottom;
        return {
          free: (card.getBoundingClientRect().top - top) / window.innerHeight,
          scrolls: card.scrollHeight > card.clientHeight + 1,
        };
      });
    const box = await measure();
    const cut = (await findClipped(page)).filter((text) => /part-|bar-/.test(text));
    check(
      `${lang}: the card leaves the boat a third and cuts nothing`,
      box.free >= 1 / 3 && !box.scrolls && cut.length === 0,
      JSON.stringify({ ...box, cut }),
    );
    const faults = await auditPage(page, `m171 card ${lang}`);
    check(`${lang}: the audit of the card`, faults.length === 0, JSON.stringify(faults));
    await page.getByTestId('part-close').click();
    await settle(page);
    const list = (await findClipped(page)).filter((text) => /learn-|boat-group/.test(text));
    const narrow = await page
      .locator('.learn-group-button')
      .evaluateAll((all) =>
        all.filter((one) => one.scrollWidth > one.clientWidth).map((one) => one.textContent),
      );
    check(
      `${lang}: the head of the list fits`,
      list.length + narrow.length === 0,
      JSON.stringify({ list, narrow }),
    );
    await context.close();
  }

  // 4. The quiz: the boat has the screen, a tap answers.
  {
    const { context, page } = await openPage(small, 'm171 quiz', BOAT, clock);
    const tid = (id) => page.getByTestId(id);
    await settle(page);
    await tid('learn-quiz').click();
    await settle(page);
    check(
      'the quiz: no sheet, no top line, no card',
      !(await tid('sheet').isVisible()) &&
        !(await tid('view-top').isVisible()) &&
        (await tid('find-line').innerText()).startsWith('Tap it'),
      await tid('find-line').innerText(),
    );
    let right = 0;
    for (let i = 0; i < 8; i += 1) {
      const name = await tid('find-name').innerText();
      const ask = NAMES.find(({ id }) => TEXTS[id].name === name);
      const at = await placeOf(page, [ask.id, ...(ask.also ?? [])]);
      if (at) {
        await page.mouse.click(at.x, at.y);
        right += (await tid('find-line').innerText()).startsWith('Yes') ? 1 : 0;
      } else {
        right += 1;
        await tid('find-show').click();
      }
      if (i === 0) check('an answer opens no card', !(await tid('part-card').isVisible()), name);
      await tid('find-next').click();
      await page.waitForTimeout(at ? 600 : 2500);
    }
    const end = await tid('find-name').innerText();
    check(
      'eight names, and the end counts the taps',
      right === 8 && end.includes('first tap'),
      `${right}: ${end}`,
    );
    await tid('find-close').click();
    await settle(page);
    check(
      '× brings Boat back, sailing on',
      (await tid('sheet').isVisible()) &&
        (await tid('view-top').isVisible()) &&
        !(await tid('part-card').isVisible()) &&
        !(await page.evaluate(() => window.__sailExercise.read().paused)),
      '',
    );
    await context.close();
  }

  // 5. A computer keeps its card and has none of this.
  {
    const desktop = viewports.find(({ name }) => name === 'desktop-1440x900');
    const { context, page } = await openPage(
      desktop,
      'm171 desktop',
      `${BOAT}&sel=rope_vang`,
      clock,
    );
    await settle(page);
    const shown = await page.evaluate(() =>
      ['.part-card', '.learn-quiz', '.learn-group-buttons'].filter((one) =>
        document.querySelector(one)?.checkVisibility(),
      ),
    );
    check('a computer has none of this', shown.length === 0, shown.join());
    await context.close();
  }
}
