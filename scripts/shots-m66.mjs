// M66 (Exercises mode and the coach, PHASE10_SPEC 6.8): scenes and live checks for scripts/shots.mjs,
// on the test clock (a hold and a run depend on app time). Labels contain "m66", so openPage starts
// with every section folded and sails (no held=1).
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import { act, controls, FAST, run, setSpeed, turn, waitForStep } from './exercise-drive.mjs';
import {
  exerciseLine,
  isConsole,
  isStacked,
  sectionIds,
  setMode,
  setSheet,
  showSection,
  waitForLink,
} from './ui.mjs';

const START = 'm=exercise&ex=points-of-sail';

export const M66_SCENES = [
  { name: 'exercise-list', query: '?m=exercise', section: 'exercises', sheet: 'half' },
  { name: 'exercise-setup', query: `?${START}`, section: 'exercises', sheet: 'half' },
  { name: 'exercise-setup-ru', query: `?${START}&lang=ru`, section: 'exercises', sheet: 'half' },
];

export async function liveM66Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M66 ${what}: ${detail}`);
    console.log(`live M66 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const phone = viewports[0];
  const desktop = viewports[2];
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });
  const link = (page) => page.evaluate(() => window.location.search);

  for (const viewport of [phone, desktop]) {
    const name = viewport.name;

    // 1 to 3, and 6 to 10: one page, in order.
    {
      const { context, page } = await openPage(viewport, 'm66 flow', '?wd=60&ws=12&debug=1', {
        testClock: true,
      });
      await setMode(page, 'exercise');
      await page.waitForTimeout(500);
      if (await isStacked(page)) await showSection(page, 'exercises');
      const item = page.getByTestId('exercise-item-points-of-sail');
      check(
        `mode: the list ${name}`,
        (await item.isVisible()) &&
          ((await isStacked(page)) ? /5 steps/ : /Trim through/).test(await item.innerText()),
        await item.innerText(),
      );
      problems.push(...(await auditPage(page, `m66 ${name} list`)));

      await item.click();
      await page.waitForTimeout(500);
      const setup = page.getByTestId('exercise-setup');
      const headings = await setup.locator('h4').allTextContents();
      const steps = await setup.locator('ol.exercise-steps li').count();
      // M174: a phone has no choice of the lines: they are Easy there.
      const easyPressed =
        (await isStacked(page)) ||
        (await page.getByTestId('exercise-ropes-easy').getAttribute('aria-pressed')) === 'true';
      const search = await link(page);
      await page.waitForTimeout(3000);
      const idle = (await run(page)).elapsedS;
      check(
        `setup card ${name}`,
        // M172: on a phone the right action stands above, without its heading.
        headings
          .join()
          .startsWith(
            (await isStacked(page))
              ? 'What you see,What is happening,The typical mistake'
              : 'What you see,What is happening,The right action,The typical mistake',
          ) &&
          steps === 5 &&
          easyPressed &&
          search.includes('ex=points-of-sail') &&
          search.includes('mode=easy') &&
          idle === 0,
        JSON.stringify({ headings, steps, easyPressed, search, idle }),
      );
      await shot(page, `live-${name}-m66-setup`);
      problems.push(...(await auditPage(page, `m66 ${name} setup`)));

      // 3. Locked. (M172: before the start a phone shows the exercise's card alone.)
      const alone = await isStacked(page);
      if (!alone) await showSection(page, 'conditions');
      const note = alone || (await page.getByTestId('exercise-locked-conditions').isVisible());
      const inert = await page
        .locator('[data-section="conditions"] .section-body')
        .evaluate((n) => n.hasAttribute('inert'));
      await act(page, { type: 'setControls', values: { ctl_wind_speed: 20 } });
      const wind = await page.evaluate(() => window.__sailExercise.read().twsKn);
      check(
        `locked conditions ${name}`,
        note && inert && Math.round(wind) === 12,
        JSON.stringify({ note, inert, wind }),
      );
      await showSection(page, 'exercises');

      // 4. Run.
      await page.getByTestId('exercise-start').click();
      await page.waitForTimeout(500);
      const first = await exerciseLine(page);
      check(
        `run starts ${name}`,
        first !== null &&
          first.startsWith('1/5 · Close-hauled: trim the main until it stops flapping.'),
        String(first),
      );
      const plan = [
        [async () => controls(page, { ctl_mainsheet: 12 }), 15],
        [
          async () => {
            await turn(page, 2);
            await controls(page, { ctl_mainsheet: 25 });
          },
          30,
        ],
        [
          async () => {
            await turn(page, 3);
            await controls(page, { ctl_mainsheet: 50, ctl_jib_sheet: 100 });
          },
          30,
        ],
        [
          async () => {
            await turn(page, 4);
            await controls(page, { ctl_mainsheet: 100 });
          },
          30,
        ],
        [async () => turn(page, 3), 35],
      ];
      // The good run goes at ×16 (a step's limit is in app seconds, which the scale multiplies).
      await setSpeed(page, FAST);
      let slow = '';
      for (const [index, [doStep, limit]] of plan.entries()) {
        await doStep();
        const took = await waitForStep(page, index + 1, limit);
        if (!(took <= limit)) slow += ` step ${index + 1} took ${took}`;
      }
      await setSpeed(page, 1);
      await page.waitForTimeout(500);
      const finalRun = await run(page);
      check(
        `run to the end ${name}`,
        slow === '' && finalRun.status === 'done',
        `${finalRun.status} step ${finalRun.step}${slow}`,
      );
      const doneVisible = await page
        .getByTestId('exercise-done')
        .isVisible()
        .catch(() => false);
      if (!doneVisible) await showSection(page, 'exercises');
      const doneText = await page.getByTestId('exercise-done').innerText();
      const doneLine = await exerciseLine(page);
      check(
        `done card and line ${name}`,
        /Well done!/.test(doneText) &&
          /Time: \d+:\d\d/.test(doneText) &&
          /^Done ✓/.test(doneLine ?? ''),
        `${doneText} | ${doneLine}`,
      );
      await shot(page, `live-${name}-m66-done`);

      // 5. Tick.
      await page.getByTestId('exercise-list').click();
      await page.waitForTimeout(300);
      const tick = await page.getByTestId('exercise-tick-points-of-sail').innerText();
      // The address bar is written a moment after a change: reload only once it is the list's.
      await waitForLink(page, ['m=exercise'], ['ex=']);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      await showSection(page, 'exercises');
      const tickAfter = await page
        .getByTestId('exercise-tick-points-of-sail')
        .innerText()
        .catch(() => 'missing');
      check(
        `tick kept ${name}`,
        ((await isStacked(page)) ? /^done$/ : /^✓ best \d+:\d\d$/).test(tick) && tickAfter === tick,
        `${tick} / ${tickAfter}`,
      );
      await context.close();
    }

    // 6 to 9: How?, Stop, a mode change, the line tap.
    {
      const { context, page } = await openPage(viewport, 'm66 how', `?${START}&debug=1`, {
        testClock: true,
      });
      await showSection(page, 'exercises');
      await page.getByTestId('exercise-start').click();
      await page.waitForTimeout(500);
      // Starting closes the Exercises drawer on the console: open it again.
      await showSection(page, 'exercises');
      await page.getByTestId('exercise-how').click();
      const how = await page.getByTestId('exercise-how-text').isVisible();
      await page.getByTestId('exercise-open').click();
      await page.waitForTimeout(500);
      // The console has line blocks in place of the Ropes section (M121).
      const ropesOpen = (await isConsole(page))
        ? String(await page.getByTestId('console-block-port').isVisible())
        : await page.getByTestId('section-ropes').getAttribute('data-open');
      check(
        `How? and Show the controls ${name}`,
        how && ropesOpen === 'true',
        `how ${how}, ropes open ${ropesOpen}`,
      );
      problems.push(...(await auditPage(page, `m66 ${name} step card`)));

      if (await isStacked(page)) {
        await setSheet(page, 'peek');
        // M93: the running step's card opens on a tap; its Open in Exercises button shows the section.
        const head = page.getByTestId('step-card-head');
        if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
        await page.getByTestId('step-card-open').click();
        await page.waitForTimeout(600);
        const shown = await page.getByTestId('exercise-step').isVisible();
        check(`Open in Exercises shows the Exercises section ${name}`, shown, String(shown));
      }

      await showSection(page, 'exercises');
      const stop = page.getByTestId('exercise-stop');
      await stop.click();
      await stop.click();
      await page.waitForTimeout(300);
      const listBack = await page.getByTestId('exercise-item-points-of-sail').isVisible();
      await showSection(page, 'conditions');
      const noNote = !(await page.getByTestId('exercise-locked-conditions').isVisible());
      check(
        `stop returns to the list, unlocked ${name}`,
        listBack && noNote,
        JSON.stringify({ listBack, noNote }),
      );
      await context.close();
    }

    // Owner, PR 144: unused sections hidden, the hint window with live targets, no part card, the
    // wheel in the Steering section.
    {
      const { context, page } = await openPage(viewport, 'm66 coach', `?${START}&debug=1`, {
        testClock: true,
      });
      await showSection(page, 'exercises');
      const hiddenNote = await page.getByTestId('exercise-sections-hidden').innerText();
      const lockedNote = await page.getByTestId('exercise-sections-locked').innerText();
      const ids = await sectionIds(page);
      // On the console the steering lives in the wheel block, not in a section (M120).
      // The Ropes section is the phone's: the console has the line blocks (M121).
      const needed = ['sails', 'conditions', 'learn', 'exercises'];
      const stacked = await isStacked(page);
      if (stacked) needed.push('ropes', 'autopilot');
      // M123 (PHASE_CONSOLE_SPEC 11.5): on the console an exercise hides drawers only; the harbour
      // gear and anchor are a block of the band and stay.
      const hidden = stacked
        ? ['engine', 'anchor', 'harbour', 'place', 'status']
        : ['place', 'status'];
      check(
        `unused sections are hidden ${name}`,
        hidden.every((id) => !ids.includes(id)) &&
          needed.every((id) => ids.includes(id)) &&
          /Engine/.test(hiddenNote) &&
          /Anchor/.test(hiddenNote) &&
          /wind/.test(lockedNote),
        JSON.stringify({ ids, hiddenNote, lockedNote }),
      );
      await page.getByTestId('exercise-start').click();
      await page.waitForTimeout(500);
      if (await isStacked(page)) await setSheet(page, 'peek');
      const coach = page.getByTestId('step-card');
      // M80: on a phone the hint starts folded at a start and at every step; open it first.
      const hintToggle = page.getByTestId('step-card-head');
      const openHint = async () => {
        if ((await hintToggle.getAttribute('aria-expanded')) !== 'true') await hintToggle.click();
      };
      await openHint();
      const howText = await page.getByTestId('step-card-how').innerText();
      const rows = () => page.getByTestId('step-card-targets').locator('li').allInnerTexts();
      const first = await rows();
      check(
        `hint window shows the step and its targets ${name}`,
        (await coach.isVisible()) &&
          /Mainsheet/.test(howText) &&
          first.length === 4 &&
          /Wind 38–52° from the bow · now \d+°/.test(first[0] ?? '') &&
          /starboard/.test(first[1] ?? ''),
        JSON.stringify({ howText, first }),
      );
      await shot(page, `live-${name}-m66-coach`);
      // The targets tick as the boat gets there.
      await controls(page, { ctl_mainsheet: 12 });
      let ticked = [];
      for (let i = 0; i < 20; i += 1) {
        await page.waitForTimeout(500);
        ticked = await rows();
        if (ticked.every((row) => row.startsWith('✓'))) break;
      }
      check(
        `targets tick live ${name}`,
        ticked.every((row) => row.startsWith('✓')),
        JSON.stringify(ticked),
      );
      // Fold and open the window.
      const toggle = hintToggle;
      await openHint();
      await toggle.click();
      const folded =
        !(await page.getByTestId('step-card-how').isVisible()) &&
        (await toggle.getAttribute('aria-expanded')) === 'false';
      await toggle.click();
      const opened = await page.getByTestId('step-card-how').isVisible();
      check(`hint window folds ${name}`, folded && opened, JSON.stringify({ folded, opened }));
      // No part card over the view in Exercises mode.
      await showSection(page, 'ropes');
      // The console has line rows in place of the Ropes list (M121).
      await page.locator('.rope-item, .console-line-name').first().click();
      await page.waitForTimeout(300);
      const card = await page.getByTestId('info-card').isVisible();
      check(`no part card in Exercises mode ${name}`, !card, String(card));
      // The wheel is in Steering, not in the rope list.
      const listed = await page.locator('[data-select="part_rudder"]').count();
      await showSection(page, 'autopilot');
      const wheel = await page
        .locator(
          '[data-section="autopilot"] [data-part-id="part_rudder"], [data-testid="console-block-wheel"] [data-part-id="part_rudder"]',
        )
        .first()
        .isVisible();
      const autopilot = await page
        .locator(
          '[data-section="autopilot"] [data-testid="autopilot"], [data-testid="console-block-wheel"] [data-testid="autopilot"]',
        )
        .first()
        .isVisible();
      check(
        `the wheel is in the Steering section ${name}`,
        listed === 0 && wheel && autopilot,
        JSON.stringify({ listed, wheel, autopilot }),
      );
      problems.push(...(await auditPage(page, `m66 ${name} hint window`)));
      await context.close();
    }

    {
      const { context, page } = await openPage(viewport, 'm66 mode', `?${START}&debug=1`, {
        testClock: true,
      });
      await showSection(page, 'exercises');
      await page.getByTestId('exercise-start').click();
      await page.waitForTimeout(300);
      // M170: the phone's places are out of reach during a run: Stop (asked twice) ends it first.
      if (await isStacked(page)) {
        await showSection(page, 'exercises');
        await page.getByTestId('exercise-stop').click();
        await page.getByTestId('exercise-stop').click();
        await page.waitForTimeout(300);
      }
      await setMode(page, 'easy');
      await page.waitForTimeout(300);
      const hidden = !(await page.getByTestId('step-card').isVisible());
      const state = await run(page);
      check(
        `mode change ends the run ${name}`,
        hidden && state === null,
        JSON.stringify({ hidden, state }),
      );
      await context.close();
    }

    // Russian: the setup card fits and the audit passes.
    {
      const { context, page } = await openPage(viewport, 'm66 ru', `?${START}&lang=ru`, {
        testClock: true,
      });
      await showSection(page, 'exercises');
      const overflow = await page.evaluate(() =>
        Math.max(
          0,
          ...[...document.querySelectorAll('.panel-scroll, .section-body')].map(
            (n) => n.scrollWidth - n.clientWidth,
          ),
        ),
      );
      check(`Russian setup card fits ${name}`, overflow <= 0, `overflow ${overflow}`);
      problems.push(...(await auditPage(page, `m66 ${name} setup ru`)));
      await context.close();
    }
  }
}
