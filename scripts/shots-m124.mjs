// M124 (What you are doing, and controls, PHASE_CONSOLE_SPEC section 12): live checks for
// scripts/shots.mjs, group m38 (GROUP_ALIASES), on the test clock, in English. The mode picker has
// two groups, What you are doing (Learn, Sail freely, Exercise) and Controls (Easy, Realistic); the
// chip reads "Sail freely · Easy" (the controls alone where that does not fit: German on the
// 820 px console); an old m=harbour link opens Sail freely.
import { showSection, showTab, waitForLink } from './ui.mjs';

export async function liveM124Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M124 ${what}: ${detail}`);
    console.log(`live M124 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const desktop = viewports.find((v) => v.name.startsWith('desktop'));
  const phone = viewports.find((v) => v.name.startsWith('phone-390'));
  // Issue #318: at 820 x 700 the full German name does not fit the chip row (at 820 x 1000 it does).
  const narrow = { name: 'console-820x700', width: 820, height: 700, layout: 'console' };
  const E = '?wd=60&ws=8';
  const chip = async (page) =>
    (await page.getByTestId('mode-chip').innerText()).replace('▾', '').replace(/\s+/g, ' ').trim();
  const checked = async (page, id) =>
    (await page.getByTestId(id).getAttribute('aria-checked')) === 'true';
  const openCard = async (page) => {
    if (!(await page.getByTestId('mode-card').isVisible())) {
      await page.getByTestId('mode-chip').click();
      await page.getByTestId('mode-card').waitFor({ state: 'visible' });
    }
  };

  // 1, 2. The chip, the two groups, Realistic, then Learn (desktop).
  {
    const { context, page } = await openPage(desktop, 'm124 picker', E, { testClock: true });
    await page.waitForTimeout(500);
    check(
      '1: the chip reads "Sail freely · Easy"',
      (await chip(page)) === 'Sail freely · Easy',
      await chip(page),
    );
    await openCard(page);
    check(
      '1: both groups show, Sail freely and Easy are checked',
      (await page.getByTestId('activity-choices').isVisible()) &&
        (await page.getByTestId('controls-choices').isVisible()) &&
        (await checked(page, 'activity-choice-sail')) &&
        (await checked(page, 'controls-choice-easy')),
      'groups',
    );
    await page.getByTestId('controls-choice-realistic').click();
    const link = await waitForLink(page, ['mode=realistic']);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check(
      '1: Realistic: the chip, the link, the port drawing and the walk to starboard',
      (await chip(page)) === 'Sail freely · Realistic' &&
        (await page.getByTestId('station-walk-starboard').isVisible()) &&
        (await page.getByTestId('station-drawing-port').isVisible()),
      `${await chip(page)} ${link}`,
    );
    await openCard(page);
    await page.getByTestId('activity-choice-learn').click();
    const learn = await waitForLink(page, ['m=learn']);
    await openCard(page);
    check(
      '2: Learn: m=learn, the chip reads "Learn", Realistic stays checked',
      (await chip(page)) === 'Learn' && (await checked(page, 'controls-choice-realistic')),
      `${await chip(page)} ${learn}`,
    );
    await context.close();
  }

  // 1b. A 1,366 x 768 laptop: all three activities lie inside the card without scrolling.
  {
    const laptop = { ...desktop, name: 'laptop-1366x768', width: 1366, height: 768 };
    const { context, page } = await openPage(laptop, 'm124 laptop', E, { testClock: true });
    await page.waitForTimeout(500);
    await openCard(page);
    const inside = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="mode-card"]').getBoundingClientRect();
      const choice = document
        .querySelector('[data-testid="activity-choice-exercise"]')
        .getBoundingClientRect();
      return choice.top >= card.top && choice.bottom <= card.bottom + 1;
    });
    check('1b: laptop 1366x768: Exercise lies inside the mode card', inside, String(inside));
    await context.close();
  }

  // 3. An old Harbour-mode link: Sail freely, Easy, at the marina; the phone puts the engine first.
  {
    const old = '?m=harbour&pl=marina&wd=60&ws=8';
    const wide = await openPage(desktop, 'm124 old link', old, { testClock: true });
    await wide.page.waitForTimeout(500);
    check(
      '3: an old m=harbour link: the chip reads "Sail freely · Easy"',
      (await chip(wide.page)) === 'Sail freely · Easy',
      await chip(wide.page),
    );
    await wide.context.close();
    const { context, page } = await openPage(phone, 'm124 old link phone', old, {
      testClock: true,
    });
    await page.waitForTimeout(500);
    await showTab(page, 'sail');
    const first = await page.evaluate(
      () =>
        [...document.querySelectorAll('.panel-body > [data-section]')]
          // The kind of controls and Sail to stand above them.
          .filter(
            (node) => !node.hidden && !['mode', 'goal'].includes(node.getAttribute('data-section')),
          )
          .map((node) => node.getAttribute('data-section'))[0] ?? null,
    );
    check('3: phone: Sail lists the engine first', first === 'engine', String(first));
    await context.close();
  }

  // 4. Phone: the first section of Sail has the controls; Practise opens the exercise list.
  {
    const { context, page } = await openPage(phone, 'm124 phone picker', E, { testClock: true });
    await page.waitForTimeout(500);
    await showSection(page, 'mode');
    check(
      '4: phone: the picker has the controls only (M170)',
      !(await page.getByTestId('activity-choices').isVisible()) &&
        (await page.getByTestId('controls-choices').isVisible()),
      'groups',
    );
    await showTab(page, 'practise');
    await page.waitForTimeout(500);
    const list = page.locator('[data-testid^="exercise-item-"]').first();
    check(
      '4: phone: Exercise opens the exercise list',
      (await list.isVisible()) && (await waitForLink(page, ['m=exercise'])).includes('m=exercise'),
      'exercise list',
    );
    await context.close();
  }

  // 5. The dinghy has no Realistic.
  {
    const { context, page } = await openPage(desktop, 'm124 dinghy', '?boat=dinghy', {
      testClock: true,
    });
    await page.waitForTimeout(500);
    await openCard(page);
    check(
      '5: dinghy: no Realistic choice',
      (await page.getByTestId('controls-choice-realistic').count()) === 0 &&
        (await page.getByTestId('controls-choice-easy').isVisible()),
      'controls',
    );
    await context.close();
  }

  // 6. Issue #318: on the 820 px console in German the chip is never cut: it reads the full name
  // while the sails strip leaves room (M139), else the controls alone; the aria label keeps the full
  // name, and the camera chip keeps its width.
  {
    const { context, page } = await openPage(
      narrow,
      // Sailing, as the owner saw it: a label with "m<digits>" would open her held still, where
      // the row is wider and the full name fits. The chip does not depend on app time.
      'narrow german chip',
      `${E}&lang=de&mode=realistic`,
    );
    await page.getByTestId('mode-chip').waitFor();
    await page.waitForTimeout(1500);
    const fit = await page.evaluate(() => {
      const chip = document.querySelector('[data-testid="mode-chip"]');
      const label = chip?.querySelector('.chip-label');
      const camera = document.querySelector('[data-testid="camera-chip"]');
      return {
        text: label?.textContent,
        cut: label ? label.scrollWidth > label.clientWidth : true,
        aria: chip?.getAttribute('aria-label') ?? '',
        cameraSquashed: camera ? camera.scrollWidth > camera.clientWidth : true,
      };
    });
    check(
      '6: narrow German console: the chip names the controls uncut, the aria label has the full name',
      ['Realistisch', 'Frei segeln · Realistisch'].includes(fit.text) &&
        !fit.cut &&
        fit.aria.includes('Frei segeln · Realistisch') &&
        !fit.cameraSquashed,
      JSON.stringify(fit),
    );
    await context.close();
  }
}
