// M107 (Gennaker sheets on the winches, PHASE_RIGGING_SPEC 9.6): scenes and live checks for
// scripts/shots.mjs. Joins the m33 group, on the test clock. The rules (no clutch, holds on the
// winch, runs out off it, the lazy sheet moves nothing, the links) are unit tests
// (tests/realistic.test.ts); here only what the console's station cards show of it.
import { showSection, lowDetail } from './ui.mjs';

const BASE = 'wd=120&ws=12&ms=60&jf=0&gn=4&gx=p&gu=100&gs=25&ap=wind&apt=120&sea=flat&cam=helm';
const PORT = `?mode=realistic&st=port&${BASE}`;
const STBD = `?mode=realistic&st=starboard&${BASE}`;

/** Screenshots of the two station cards with the sheet's own position and no clutch. */
export const M107_SCENES = [
  { name: 'port', query: PORT },
  { name: 'starboard-on-winch', query: `${STBD}&wp=g1.3.t&wsb=g2.2.h` },
].map((scene) => ({
  ...scene,
  waitMs: 1500,
  viewports: ['desktop-1440x900', 'foldable-820x1000'],
  ciSize: 'desktop-1440x900',
}));

export async function liveM107Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M107 ${what}: ${detail}`);
    console.log(`live M107 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const desktop = lowDetail(viewports[2]);
  const open = async (label, query) => {
    const opened = await openPage(desktop, `m107 ${label}`, `${query}&debug=1`, {
      testClock: true,
    });
    await opened.page.waitForTimeout(800);
    return opened;
  };
  const param = async (page, name) =>
    new URLSearchParams(await page.evaluate(() => window.location.search)).get(name);
  const trim = (page) => page.getByTestId('gennaker-trim').getAttribute('data-state');
  /** Waits app time (in 500 ms steps) until the trim state is `state`; the seconds waited, or null. */
  const waitForTrim = async (page, state, withinS) => {
    for (let waited = 0; waited <= withinS; waited += 0.5) {
      if ((await trim(page)) === state) return waited;
      await page.waitForTimeout(500);
    }
    return null;
  };
  const card = (page) => page.locator('[data-testid^="station-card-"]:visible');
  /** The sheet onto the winch, three turns, into the self-tailer: the card's buttons. */
  const wrapAndJaw = async (page, key) => {
    await page.getByTestId(`station-line-${key}`).click();
    await page.getByTestId('act-winch').click();
    await page.waitForTimeout(300);
    for (let i = 0; i < 6 && !(await card(page).innerText()).includes('3 turns'); i += 1) {
      await page.getByTestId('act-add-turn').click();
      await page.waitForTimeout(200);
    }
    await page.getByTestId('act-jaw').click();
    await page.waitForTimeout(400);
  };
  /** Holds the winch's button for `ms` of app time. */
  const hold = async (page, ms) => {
    const box = await page.getByTestId('act-button').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
    await page.waitForTimeout(300);
  };

  // 1. An older link (no gennaker) shows the station as before: no sheet position.
  {
    const { context, page } = await open('older link', '?mode=realistic&st=port&wd=120&ws=12');
    const count = await page.getByTestId('station-line-g1').count();
    check('older link: no gennaker sheet at the Port station', count === 0, String(count));
    await context.close();
  }

  // 2. The Port station: off the winch the sheet runs out and the sail flaps; on the winch (three
  //    turns, self-tailer) and pulled in with the button it fills.
  {
    const { context, page } = await open('port', PORT);
    const count = await page.getByTestId('station-line-g1').count();
    check('port: the gennaker sheet is in the list', count === 1, String(count));
    await showSection(page, 'sails');
    const sheetRow = await page.getByTestId('gennaker-sheet-row').isVisible();
    const sheetLine = await page.getByTestId('gennaker-sheet-winch').isVisible();
    check(
      'Sails block: the sheet stepper is replaced by the winch line',
      !sheetRow && sheetLine,
      `${sheetRow} ${sheetLine}`,
    );
    const ranOut = await waitForTrim(page, 'luffing', 5);
    check(
      'port: off the winch the sheet runs out and the sail luffs',
      ranOut !== null,
      `after ${ranOut} s of app time, gs ${await param(page, 'gs')}`,
    );
    await wrapAndJaw(page, 'g1');
    check(
      'port: sheet on the winch, three turns, in the self-tailer',
      (await param(page, 'wp')) === 'g1.3.t',
      String(await param(page, 'wp')),
    );
    const before = Number(await param(page, 'gs'));
    let good = null;
    for (let i = 0; i < 12 && good === null; i += 1) {
      await hold(page, 1000);
      if ((await trim(page)) === 'good') good = i + 1;
    }
    check(
      'port: with the button the sheet comes in and the trim reads Drawing well',
      good !== null && Number(await param(page, 'gs')) < before,
      `gs ${before} → ${await param(page, 'gs')}, trim ${await trim(page)}, after ${good} holds`,
    );
    await context.close();
  }

  // 3. The Starboard station: the same sheet position is the lazy one. Put on its winch and pulled
  //    there it changes nothing (the working sheet is held on the Port winch).
  {
    const { context, page } = await open('starboard', `${STBD}&wp=g1.3.t`);
    await wrapAndJaw(page, 'g2');
    const before = await param(page, 'gs');
    await hold(page, 2000);
    await page.waitForTimeout(400);
    check(
      'starboard: the lazy sheet on its winch, pulled in: nothing changes',
      (await param(page, 'wsb')) === 'g2.3.t' && (await param(page, 'gs')) === before,
      `wsb ${await param(page, 'wsb')}, gs ${before} → ${await param(page, 'gs')}`,
    );
    await context.close();
  }
}
