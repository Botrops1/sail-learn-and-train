// M163 (Once more, by yourself, PHASE_DESKTOP2_SPEC section 12): on a computer an own try says the
// goal only; Help lights the step and offers Show me; the summary counts it, and the star in the
// list comes only from a try without help. That every own try can be sailed is in tests/ownTry.test.ts.
import { act, controls, FAST, run, setSpeed, waitForStep } from './exercise-drive.mjs';

const SIZE = { name: 'desktop-1440x900', width: 1440, height: 900 };
const OWN = '?m=exercise&ex=reduce-sail.own1&cam=side-port&detail=low&debug=1';

export async function liveM163Checks({ openPage, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M163 ${what}: ${detail}`);
    console.log(`live M163 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const { context, page } = await openPage(SIZE, 'm163', OWN, { testClock: true });
  const tid = (id) => page.getByTestId(id);
  const settle = async () => {
    await page.waitForTimeout(400);
    await page.realWaitForTimeout(300);
  };
  /** What the screen gives away about the step. */
  const told = () =>
    page.evaluate(() => {
      const shown = (id) =>
        document.querySelector(`[data-testid="${id}"]`)?.checkVisibility() === true;
      return {
        lit: document.querySelectorAll('.console [data-need="true"]').length,
        words: shown('step-card-own-help'),
        how: shown('step-card-how'),
        showMe: shown('step-card-showme'),
        help: shown('step-card-help'),
      };
    });
  /** Rolls both sails in and trims, as `reduceSailPilot` does, to the end of the run. */
  const sail = async () => {
    await setSpeed(page, FAST);
    await controls(page, { ctl_jib_sheet: 100 });
    await page.waitForTimeout(300);
    await controls(page, { ctl_jib_furl: 40 });
    await waitForStep(page, 1, 60);
    await controls(page, { ctl_jib_sheet: 75, ctl_main_furl: 60 });
    await waitForStep(page, 2, 60);
    await controls(page, { ctl_mainsheet: 35 });
    await waitForStep(page, 3, 90);
    await settle();
  };

  const wind = await tid('exercise-own-wind').innerText();
  check(
    'the card before it says what is different and has no Watch it',
    /other side.*lighter/.test(wind) && (await tid('exercise-watch').count()) === 0,
    wind,
  );
  await tid('exercise-start').click();
  await settle();
  const alone = await told();
  check(
    'nothing gives the step away',
    alone.lit === 0 && !alone.words && !alone.how && !alone.showMe && alone.help,
    JSON.stringify(alone),
  );
  await tid('step-card-help').click();
  await settle();
  const helped = await told();
  check(
    'Help lights the step and offers Show me',
    helped.lit > 0 && helped.words && !helped.how && helped.showMe && !helped.help,
    JSON.stringify(helped),
  );
  await sail();
  const result = await tid('exercise-own-result').innerText();
  check('the summary counts the help', /1 of 3/.test(result), result);

  await tid('exercise-again').click();
  await settle();
  await tid('exercise-start').click();
  await settle();
  const second = await told();
  await sail();
  const status = (await run(page)).status;
  const alone2 = await tid('exercise-own-result').innerText();
  check(
    'a second try without help is by yourself',
    status === 'done' && second.help && /by yourself/.test(alone2),
    `${status}: ${alone2}`,
  );
  await tid('exercise-own').click();
  await settle();
  const next = await page.evaluate(() => window.__sailExercise.state().id);
  check('its button leads on to the stronger wind', next === 'reduce-sail.own2', next);
  await act(page, { type: 'exercise', command: 'stop' });
  await settle();
  check(
    'the list has the star, and no tick for the exercise itself',
    (await tid('exercise-alone-reduce-sail').count()) === 1 &&
      (await tid('exercise-tick-reduce-sail').count()) === 0,
    await tid('exercise-item-reduce-sail').innerText(),
  );
  await context.close();
}
