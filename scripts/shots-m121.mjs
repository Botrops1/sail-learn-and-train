// M121 (Port and starboard lines, PHASE_CONSOLE_SPEC section 9): scenes and live checks for
// scripts/shots.mjs, group m121, on the test clock, in English. Which line is on which side is a
// unit test (tests/consoleLines.test.ts); here only the real page: the rows, the wheel, the walk
// buttons and a finger on a tablet. The Realistic card is shots-m136.mjs.
import { waitForLink } from './ui.mjs';

const E = '?wd=60&ws=12&ms=40&js=40&held=1&sea=flat&ap=off&step=5';
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';

/** Screenshots at the desktop and foldable sizes only (the phone keeps its Ropes section). */
export const M121_SCENES = [
  { name: 'lines-easy', query: E },
  { name: 'lines-realistic', query: `${E}&mode=realistic&st=starboard` },
  { name: 'lines-gennaker', query: `${E}&gn=4&mode=easy` },
].map((scene) => ({ ...scene, waitMs: 2500, viewports: [DESKTOP, FOLDABLE] }));

export async function liveM121Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M121 ${what}: ${detail}`);
    console.log(`live M121 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [, , desktop] = viewports;
  const tablet = { name: 'tablet-1024x768', width: 1024, height: 768, hasTouch: true };
  const tid = (page, id) => page.getByTestId(id);
  const number = async (page, id) =>
    Number.parseInt(
      ((await tid(page, id).locator('.console-line-value').textContent()) ?? '').trim(),
      10,
    );
  const inside = (page, outer, inner) =>
    page.evaluate(
      ([a, b]) => {
        const box = document.querySelector(`[data-testid="${a}"]`);
        return Boolean(box?.querySelector(`[data-testid="${b}"]`));
      },
      [outer, inner],
    );
  const shown = (page, id) => tid(page, id).isVisible();

  // 1. Easy: the rows of each side, the steppers, the key.
  {
    const { context, page } = await openPage(desktop, 'm121 easy rows', E, { testClock: true });
    await page.waitForTimeout(800);
    const rowsOk =
      (await inside(page, 'console-block-port', 'line-row-ctl_vang')) &&
      (await inside(page, 'console-block-port', 'line-row-ctl_mainsheet-port')) &&
      (await inside(page, 'console-block-starboard', 'line-row-ctl_jib_sheet')) &&
      (await inside(page, 'console-block-starboard', 'line-row-ctl_mainsheet'));
    check('the rows stand on their sides', rowsOk, rowsOk ? 'yes' : 'missing row');
    check('no Lines drawer item', (await tid(page, 'menu-lines').count()) === 0, 'present');
    const row = tid(page, 'line-row-ctl_mainsheet');
    await row.getByRole('button').nth(2).click();
    await row.getByRole('button').nth(2).click();
    await row.getByRole('button').nth(2).click();
    await page.waitForTimeout(600);
    await waitForLink(page, ['ms=55']);
    const a = await number(page, 'line-row-ctl_mainsheet');
    const b = await number(page, 'line-row-ctl_mainsheet-port');
    check('+ three times moves both rows alike', a === b && a > 0, `${a} / ${b}`);
    await page.keyboard.press('w');
    await page.waitForTimeout(300);
    const c = await number(page, 'line-row-ctl_mainsheet');
    const d = await number(page, 'line-row-ctl_mainsheet-port');
    check(
      'W moves the main sheet one step in both rows',
      c === d && c === a - 5,
      `${a} -> ${c} / ${d}`,
    );
    const wheelBefore = await number(page, 'line-row-ctl_jib_sheet');
    const wheelBox = await tid(page, 'line-row-ctl_jib_sheet').boundingBox();
    if (!wheelBox) throw new Error('jib sheet row has no box');
    await page.mouse.move(wheelBox.x + wheelBox.width / 2, wheelBox.y + wheelBox.height / 2);
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(300);
    const wheelAfter = await number(page, 'line-row-ctl_jib_sheet');
    check(
      'the wheel moves the jib sheet one step',
      wheelAfter === wheelBefore + 5,
      `${wheelBefore} -> ${wheelAfter}`,
    );
    await context.close();
  }

  // Tabs, the station card and the folds (spec 9.4a). The band is `.console-band`.
  const bandBox = (page) =>
    page.evaluate(() => document.querySelector('.console-band')?.getBoundingClientRect().toJSON());
  const boxOf = (page, id) =>
    page.evaluate((x) => {
      const node = document.querySelector(`[data-testid="${x}"]`);
      return node && !node.hidden ? node.getBoundingClientRect().toJSON() : null;
    }, id);
  // 5a and 6. A finger on a tablet (1024 × 768: the narrow console): one tabbed block, a 320 px band,
  // Wheel and Engine open, the jib sheet on the Starboard tab.
  {
    const { context, page } = await openPage(tablet, 'm121 tablet', E, {
      testClock: true,
      touch: true,
    });
    await page.waitForTimeout(800);
    const band = await bandBox(page);
    check('the band is 256 px tall', Math.abs(band.height - 256) <= 1, `${band.height}`);
    check(
      'the Port tab shows the port rows, the starboard block is hidden',
      (await shown(page, 'line-row-ctl_vang')) && !(await shown(page, 'console-block-starboard')),
      'wrong',
    );
    const overflow = await page.evaluate(() => {
      const list = document.querySelector('[data-testid="lines-list-port"]');
      return list ? list.scrollHeight - list.clientHeight : -1;
    });
    check('no scrollbar in the list', overflow <= 1, `${overflow}`);
    const wheel = await boxOf(page, 'console-block-wheel');
    const engine = await boxOf(page, 'console-block-engine');
    check(
      'Wheel and Engine are open',
      Boolean(wheel && engine && wheel.width > 200 && engine.width > 150),
      JSON.stringify({ wheel: wheel?.width, engine: engine?.width }),
    );
    await page.locator('[data-testid="lines-tab-starboard"]:visible').tap();
    await page.waitForTimeout(300);
    const before = await number(page, 'line-row-ctl_jib_sheet');
    await tid(page, 'line-row-ctl_jib_sheet').getByRole('button').nth(2).tap();
    await page.waitForTimeout(300);
    const after = await number(page, 'line-row-ctl_jib_sheet');
    check(
      'a tap on + moves the jib sheet one step',
      Math.abs(after - before) === 5,
      `${before} -> ${after}`,
    );
    // M137: a finger on the bar. Up or down and a tap move nothing (a tap selects the line, whose
    // name lies under the strip); sideways drags.
    const strip = await tid(page, 'line-row-ctl_jib_sheet')
      .locator('.console-line-bar')
      .boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const finger = async (dx, dy) => {
      const x = strip.x + strip.width / 2;
      const y = strip.y + strip.height / 2;
      const send = (type, touchPoints) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await send('touchStart', [{ x, y }]);
      for (let i = 1; i <= 6 && (dx || dy); i += 1) {
        await send('touchMove', [{ x: x + (dx * i) / 6, y: y + (dy * i) / 6 }]);
      }
      await send('touchEnd', []);
      await page.waitForTimeout(300);
      return number(page, 'line-row-ctl_jib_sheet');
    };
    const up = await finger(0, -70);
    const tapped = await finger(0, 0);
    const selected = await page.evaluate(() => new URLSearchParams(location.search).get('sel'));
    const dragged = await finger(strip.width * 0.3, 2);
    check(
      'a finger on the bar: up and a tap move nothing, the tap selects, sideways drags',
      up === after && tapped === after && selected === 'rope_jib_sheet' && dragged > 70,
      JSON.stringify({ after, up, tapped, selected, dragged }),
    );
    await context.close();
  }

  // 7. Mast and Bow are not on the console: both walk buttons show.
  {
    const { context, page } = await openPage(desktop, 'm121 mast', `${E}&mode=realistic&st=mast`, {
      testClock: true,
    });
    await page.waitForTimeout(800);
    const both =
      (await shown(page, 'station-walk-port')) && (await shown(page, 'station-walk-starboard'));
    check('both walk buttons show', both, 'no');
    check('no mast drawing', (await tid(page, 'station-drawing-mast').count()) === 0, 'present');
    await context.close();
  }

  // 8. After M121 (owner): the dinghy's blocks use the whole width.
  {
    const { context, page } = await openPage(
      desktop,
      'm121 dinghy',
      '?boat=dinghy&wd=60&ws=8&held=1&sea=flat',
      {
        testClock: true,
      },
    );
    await page.waitForTimeout(800);
    const gap = await page.evaluate(() => {
      const band = document.querySelector('.console-band')?.getBoundingClientRect();
      const blocks = Array.from(document.querySelectorAll('.console-band > .console-block'))
        .filter((node) => !node.hidden)
        .map((node) => node.getBoundingClientRect());
      if (!band || blocks.length === 0) return -1;
      return band.right - Math.max(...blocks.map((box) => box.right));
    });
    check('the dinghy fills the band to its right edge', gap >= 0 && gap < 24, `${gap} px left`);
    await context.close();
  }
}
