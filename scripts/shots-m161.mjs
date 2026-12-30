// M161 (First sail, PHASE_DESKTOP2_SPEC section 10): on a computer the first lesson is seen from
// behind the boat, lights only the line it needs, says how fast she goes, stops time after a step
// and shows the next one to read. The steps' sailing is in tests/firstSail.test.ts, the welcome
// card's button in the M85 check.
import { exerciseLine } from './ui.mjs';
import { act, controls, read, run, setSpeed, waitForStep } from './exercise-drive.mjs';

const SIZE = { name: 'desktop-1440x900', width: 1440, height: 900 };
/** Where the buoy lies (content/exercises/exercises.json), metres east and north. */
const BUOY = [-200, 0];
const START = '?m=exercise&ex=first-sail&cam=side-port&debug=1';

export const M161_SCENES = [
  {
    name: 'first-sail',
    query: '?m=exercise&ex=first-sail&cam=free',
    waitMs: 1500,
    viewports: [SIZE],
  },
];

export async function liveM161Checks({ openPage, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M161 ${what}: ${detail}`);
    console.log(`live M161 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const { context, page } = await openPage(SIZE, 'm161', START, { testClock: true });
  const tid = (id) => page.getByTestId(id);
  /** The middle of the bow and of the stern in the picture, px. */
  const ends = () =>
    page.evaluate(() => {
      const { project } = window.__sailDebug;
      return { bow: project(6.9, 1.5, 0), stern: project(-8.6, 1.5, 0) };
    });

  // 1. From the list: the lesson opens in the free view, from behind.
  await tid('exercise-list').click();
  await tid('exercise-item-first-sail').click();
  await page.waitForTimeout(1500);
  const seen = await ends();
  check(
    'from the list it is seen from behind: the bow over the stern',
    seen.stern.y > seen.bow.y && Math.abs(seen.stern.x - seen.bow.x) < 60,
    JSON.stringify(seen),
  );
  check(
    'the setup card offers no "pause after each step"',
    (await tid('exercise-pause-on-step').count()) === 0,
    'it always stops',
  );

  // 2. Step 1: only the mainsheet is lit.
  await tid('exercise-start').click();
  await page.waitForTimeout(300);
  await page.realWaitForTimeout(300);
  const lines = await page.evaluate(() =>
    [...document.querySelectorAll('.console-line')]
      .filter((row) => row.checkVisibility())
      .map((row) => ({
        name: row.querySelector('.console-line-name').textContent,
        lit: getComputedStyle(row).opacity === '1',
      })),
  );
  check(
    'step 1 lights the mainsheet and no other line',
    lines.length > 4 && lines.every((line) => line.lit === (line.name === 'Mainsheet')),
    JSON.stringify(lines),
  );
  const row = () => tid('step-card-targets').innerText();
  check('step 1 says the speed to reach', /3 knots.*now 0/.test(await row()), await row());

  // 3. A view moved by hand goes back behind the boat when the next step begins.
  await page.mouse.move(560, 520);
  await page.mouse.down();
  await page.mouse.move(860, 520, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const dragged = await ends();

  // 4. Key W pulls the sheet in; time stops when the step is done and the card shows step 2.
  for (let i = 0; i < 14; i += 1) await page.keyboard.press('KeyW');
  await setSpeed(page, 4);
  await waitForStep(page, 1, 60);
  await setSpeed(page, 1);
  const now = await run(page);
  const card = await tid('step-card').innerText();
  check(
    'after step 1 time stands still and the card says how step 2 goes',
    now.step === 1 && now.stepPause && /yellow buoy[\s\S]*Turn the wheel/.test(card),
    card.replace(/\s+/g, ' '),
  );
  await page.waitForTimeout(1500);
  const again = await ends();
  const buoy = await page.evaluate(() => window.__sailDebug.project(193, 0, 52));
  const cardBox = await tid('step-card').boundingBox();
  check(
    'the view moved by hand is behind her again, the buoy clear of the card',
    Math.abs(dragged.stern.x - dragged.bow.x) > 100 &&
      Math.abs(again.stern.x - again.bow.x) < 60 &&
      buoy.x > again.bow.x &&
      buoy.x < cardBox.x - 20,
    JSON.stringify({ dragged, again, buoy, card: cardBox.x }),
  );
  await tid('step-card-next').click();
  await page.waitForTimeout(300);
  const line = await exerciseLine(page);
  check(
    'Next goes on with step 2, which says how far the bow is off',
    line.startsWith('2/5') && /now \d+° off/.test(await row()),
    `${line} | ${await row()}`,
  );

  // 4. Sailed to the buoy and stopped there: the summary leads on to the next exercise.
  // On the map, which draws fast, and in quick time.
  await act(page, { type: 'setCameraPreset', preset: 'map' });
  await setSpeed(page, 4);
  for (let i = 0; i < 200; i += 1) {
    const now = await run(page);
    if (now.status !== 'running') break;
    if (now.stepPause) await act(page, { type: 'setPaused', paused: false });
    const her = await read(page);
    const [toE, toN] = [BUOY[0] - her.eastM, BUOY[1] - her.northM];
    const off = (Math.atan2(toE, toN) * 180) / Math.PI - her.headingDeg;
    const letGo = now.step === 2 || (now.step > 2 && Math.hypot(toE, toN) < 95);
    await controls(page, {
      ctl_mainsheet: letGo ? 100 : 25,
      ctl_rudder: Math.max(-20, Math.min(20, ((off + 540) % 360) - 180)),
    });
    await page.waitForTimeout(500);
  }
  const ended = await run(page);
  const leads = await tid('exercise-next').isVisible();
  check('sailed by hand to the end, its summary has Next', leads, `${ended.status} ${ended.step}`);
  await context.close();
}
