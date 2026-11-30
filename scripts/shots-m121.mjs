// M121 (Port and starboard lines, PHASE_CONSOLE_SPEC section 9): scenes and live checks for
// scripts/shots.mjs, group m121, on the test clock, in English. Which line is on which side is a
// unit test (tests/consoleLines.test.ts); here only the real page: the rows, the wheel, the walk
// layers, the clutch gesture, the raised tools and a finger on a tablet.
import { goToStation, waitForLink, waitForWalk } from './ui.mjs';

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
  const [, foldable, desktop] = viewports;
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
      c === d && c !== a,
      `${a} -> ${c} / ${d}`,
    );
    await context.close();
  }

  // 2. The mouse wheel over a row.
  {
    const { context, page } = await openPage(desktop, 'm121 wheel', E, { testClock: true });
    await page.waitForTimeout(800);
    const before = await number(page, 'line-row-ctl_jib_sheet');
    const box = await tid(page, 'line-row-ctl_jib_sheet').boundingBox();
    if (!box) throw new Error('jib sheet row has no box');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(300);
    const after = await number(page, 'line-row-ctl_jib_sheet');
    check(
      'the wheel moves the jib sheet one step',
      Math.abs(after - before) === 5,
      `${before} -> ${after}`,
    );
    await context.close();
  }

  // 3. Realistic: both drawings, the walk layers, the tools follow the captain.
  {
    const query = `${E}&mode=realistic&st=starboard`;
    const { context, page } = await openPage(desktop, 'm121 walk', query, { testClock: true });
    await page.waitForTimeout(800);
    const drawings =
      (await shown(page, 'station-drawing-port')) &&
      (await shown(page, 'station-drawing-starboard'));
    check('both drawings are visible', drawings, 'no');
    const layers =
      (await shown(page, 'station-walk-port')) && !(await shown(page, 'station-walk-starboard'));
    check('the port layer covers, the starboard one does not', layers, 'wrong layers');
    check(
      'the tools are in the starboard block',
      await inside(page, 'console-block-starboard', 'real-strip').catch(() => false),
      'elsewhere',
    );
    await goToStation(page, 'port');
    const moved =
      (await shown(page, 'station-walk-starboard')) && !(await shown(page, 'station-walk-port'));
    check('after the walk the layers swap', moved, 'no');
    check(
      'the tools are in the port block',
      await inside(page, 'console-block-port', 'console-tools'),
      'elsewhere',
    );
    await context.close();
  }

  // 4. The clutch gesture on the drawing.
  {
    const query = `${E}&mode=realistic&st=starboard&sel=rope_jib_sheet`;
    const { context, page } = await openPage(desktop, 'm121 clutch', query, { testClock: true });
    await page.waitForTimeout(800);
    const clutch = page.locator('[data-testid="station-drawing-starboard"] [data-key="a5"]');
    const before = await clutch.getAttribute('aria-label');
    await clutch.locator('.clutch-body').click();
    await page.waitForTimeout(800);
    const after = await clutch.getAttribute('aria-label');
    check('a tap on the clutch opens it', before !== after, `${before} -> ${after}`);
    await context.close();
  }

  // 5. The narrow console: the tools rise above the starboard block and the view buttons.
  {
    const query = `${E}&mode=realistic&st=starboard`;
    const { context, page } = await openPage(foldable, 'm121 narrow', query, { testClock: true });
    await page.waitForTimeout(800);
    const geometry = await page.evaluate(() => {
      const tools = document
        .querySelector('[data-testid="console-tools"]')
        ?.getBoundingClientRect();
      const block = document
        .querySelector('[data-testid="console-block-starboard"]')
        ?.getBoundingClientRect();
      const wheel = document
        .querySelector('[data-testid="console-block-wheel"]')
        ?.getBoundingClientRect();
      return { tools, block, wheel };
    });
    const { tools, block, wheel } = geometry;
    const chip = await tid(page, 'mode-chip').boundingBox();
    const raised = Boolean(
      tools && block && chip && tools.bottom <= chip.y + 1 && tools.bottom <= block.top - 40,
    );
    const clear = Boolean(
      tools && wheel && (tools.left >= wheel.right - 1 || tools.bottom <= wheel.top + 1),
    );
    check(
      'the tools rise above the block and the Mode button',
      raised,
      JSON.stringify({ tools, block, chip }),
    );
    check('and do not cover the wheel block', clear, JSON.stringify({ tools, wheel }));
    await context.close();
  }

  // 6. A finger on a tablet.
  {
    const { context, page } = await openPage(tablet, 'm121 tablet', E, {
      testClock: true,
      touch: true,
    });
    await page.waitForTimeout(800);
    const before = await number(page, 'line-row-ctl_jib_sheet');
    await tid(page, 'line-row-ctl_jib_sheet').getByRole('button').nth(2).tap();
    await page.waitForTimeout(300);
    const after = await number(page, 'line-row-ctl_jib_sheet');
    check(
      'a tap on + moves the jib sheet one step',
      Math.abs(after - before) === 5,
      `${before} -> ${after}`,
    );
    await context.close();
  }

  // 7. Mast and Bow are not on the console: both walk layers show.
  {
    const { context, page } = await openPage(desktop, 'm121 mast', `${E}&mode=realistic&st=mast`, {
      testClock: true,
    });
    await page.waitForTimeout(800);
    const both =
      (await shown(page, 'station-walk-port')) && (await shown(page, 'station-walk-starboard'));
    check('both walk layers show', both, 'no');
    check('no mast drawing', (await tid(page, 'station-drawing-mast').count()) === 0, 'present');
    await context.close();
  }
  void waitForWalk;
}
