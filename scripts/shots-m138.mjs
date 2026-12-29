// M138 (Green zones, PHASE_DESKTOP_SPEC 7): one scene and one live check for scripts/shots.mjs,
// group m121 (GROUP_ALIASES), on the test clock. Where a zone lies is a unit test
// (tests/trimZone.test.ts); here only that the page draws it, moves it and can hide it.
import { openSettings } from './ui.mjs';

const DESKTOP = 'desktop-1440x900';
const LOOSE = '?ms=60&js=30&wd=60&ws=14&hdg=0&ap=wind';

const REALISTIC = '?mode=realistic&ms=60&wd=60&ws=14&hdg=0&ap=wind';

export const M138_SCENES = [
  { name: 'zones', query: LOOSE, waitMs: 3000, viewports: [DESKTOP], ciSize: DESKTOP },
];

export async function liveM138Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M138 ${what}: ${detail}`);
    console.log(`live M138 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const desktop = viewports.find((v) => v.name === DESKTOP);
  const { context, page } = await openPage(desktop, 'm138 zones', LOOSE, { testClock: true });
  const row = (id) => page.getByTestId(`line-row-${id}`);
  /** The green of a row: its ends in % of the bar as drawn, or null; and the ring round the knob. */
  const green = (id) =>
    row(id).evaluate((node) => {
      const mark = node.querySelector('.zone-mark');
      const track = node.querySelector('.console-line-track').getBoundingClientRect();
      const box = mark.getBoundingClientRect();
      if (box.width === 0) return null;
      const at = (x) => Math.round(((x - track.left) / track.width) * 100);
      return { from: at(box.left), to: at(box.right), ring: node.classList.contains('is-in-zone') };
    });
  const settle = () => page.waitForTimeout(3000);

  await settle();
  const main = await green('ctl_mainsheet');
  const jib = await green('ctl_jib_sheet');
  check(
    'both sheets have a green zone; 60 % is far outside the main’s',
    main !== null && jib !== null && main.to < 45 && !main.ring,
    JSON.stringify({ main, jib }),
  );

  const bar = await row('ctl_mainsheet').locator('.console-line-track').boundingBox();
  const y = bar.y + bar.height / 2;
  await page.mouse.move(bar.x + bar.width * 0.6, y);
  await page.mouse.down();
  await page.mouse.move(bar.x + (bar.width * (main.from + main.to)) / 200, y, { steps: 5 });
  await page.mouse.up();
  await settle();
  const inside = await green('ctl_mainsheet');
  const words = await row('ctl_mainsheet').textContent();
  check(
    'dragged into the green: the knob has its ring, and the row says the range',
    inside?.ring === true && /Best between \d+ and \d+ %/.test(words),
    JSON.stringify({ inside, words }),
  );

  for (let i = 0; i < 4; i += 1) await page.getByTestId('autopilot-turn--10').click();
  await page.waitForTimeout(12000);
  const away = await green('ctl_mainsheet');
  check(
    'turned 40° from the wind: the green has moved out',
    away !== null && away.from > main.to,
    JSON.stringify({ before: main, away }),
  );

  await openSettings(page, 'see');
  await page.locator('#zones-toggle').click();
  await page.waitForTimeout(300);
  const off = await green('ctl_mainsheet');
  check('Settings, "Show the best range" off: no green', off === null, JSON.stringify(off));
  await context.close();

  // In Realistic the lines stand on the station's card, without bars, and the switch is off.
  const real = await openPage(desktop, 'm138 realistic', REALISTIC, { testClock: true });
  const strips = () =>
    real.page.evaluate(() =>
      [...document.querySelectorAll('.card-line-zone')]
        .filter((strip) => strip.getBoundingClientRect().width > 0)
        .map((strip) => {
          const green = strip.querySelector('.zone-mark').getBoundingClientRect();
          const at = strip.querySelector('.card-line-at').getBoundingClientRect();
          return { green: Math.round(green.width), markRightOfIt: at.left > green.right };
        }),
    );
  await real.page.waitForTimeout(3000);
  const without = await strips();
  await openSettings(real.page, 'see');
  await real.page.locator('#zones-toggle').click();
  await real.page.waitForTimeout(3000);
  const withGreen = await strips();
  check(
    'Realistic: no green until it is switched on; then the mainsheet at 60 % stands right of it',
    without.length === 0 && withGreen.some((strip) => strip.green > 0 && strip.markRightOfIt),
    JSON.stringify({ without, withGreen }),
  );
  await real.context.close();
}
