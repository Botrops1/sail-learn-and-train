// M121 (Port and starboard lines, PHASE_CONSOLE_SPEC section 9): scenes and live checks for
// scripts/shots.mjs, group m121, on the test clock, in English. Which line is on which side is a
// unit test (tests/consoleLines.test.ts); here only the real page: the rows, the wheel, the walk
// buttons, the clutch gesture, the station card inside the band and a finger on a tablet.
import { auditPage } from './a11y-audit.mjs';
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
  // Wide: every control lies inside the band. Narrow: the tools column scrolls inside the card, so
  // its content may run on below, but nothing stands above the band and the column itself is inside.
  const insideBand = async (page, label, wide) => {
    const band = await bandBox(page);
    const ids = [
      `station-drawing-${label}`,
      'real-strip',
      'handle-bar',
      'station-alerts',
      'real-practice',
    ];
    const outside = [];
    for (const id of ids) {
      const box = await boxOf(page, id);
      if (!box || box.width === 0) continue;
      if (box.top < band.top - 1 || (wide && box.bottom > band.bottom + 1)) outside.push(id);
    }
    const buttons = await page.evaluate(
      ([top, bottom, strict]) =>
        Array.from(document.querySelectorAll('.console-station button'))
          .filter((b) => b.getBoundingClientRect().width > 0 && !b.closest('details:not([open])'))
          .filter((b) => {
            const r = b.getBoundingClientRect();
            return r.top < top - 1 || (strict && r.bottom > bottom + 1);
          })
          .map((b) => b.getAttribute('data-testid') ?? b.textContent),
      [band.top, band.bottom, wide],
    );
    if (!wide) {
      const column = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.console-station-tools'))
          .map((node) => node.getBoundingClientRect().toJSON())
          .find((box) => box.width > 0),
      );
      if (!column || column.top < band.top - 1 || column.bottom > band.bottom + 1) {
        outside.push('tools column');
      }
    }
    return [...outside, ...buttons];
  };

  // 3. Realistic at Starboard on the wide console: the card, the band, the clutch, the walk.
  {
    const query = `${E}&mode=realistic&st=starboard&sel=rope_mainsheet`;
    const { context, page } = await openPage(desktop, 'm121 walk', query, { testClock: true });
    await page.waitForTimeout(800);
    check(
      'the starboard drawing is here, the port block shows the walk button',
      (await shown(page, 'station-drawing-starboard')) &&
        !(await shown(page, 'station-drawing-port')) &&
        (await shown(page, 'station-walk-port')) &&
        !(await shown(page, 'station-walk-starboard')),
      'wrong',
    );
    check(
      'the tools are in the starboard block',
      await inside(page, 'console-block-starboard', 'real-strip'),
      'elsewhere',
    );
    const outside = await insideBand(page, 'starboard', true);
    check(
      'wide starboard: everything stays inside the band',
      outside.length === 0,
      outside.join(', ') || 'yes',
    );
    // 4. The clutch gesture on the compact drawing: a first tap selects, a second one works it.
    const clutch = page.locator('[data-testid="station-drawing-starboard"] [data-key="a5"]');
    const before = await clutch.getAttribute('aria-label');
    check(
      'the Genoa sheet clutch is not selected yet',
      (await clutch.getAttribute('aria-pressed')) === 'false',
      `${before}`,
    );
    await clutch.click();
    await page.waitForTimeout(500);
    check(
      'a first tap selects the clutch and does not open it',
      (await clutch.getAttribute('aria-pressed')) === 'true' &&
        (await clutch.getAttribute('aria-label')) === before,
      `${await clutch.getAttribute('aria-pressed')} ${await clutch.getAttribute('aria-label')}`,
    );
    await clutch.click();
    await page.waitForTimeout(800);
    const after = await clutch.getAttribute('aria-label');
    check('a second tap opens it', before !== after, `${before} -> ${after}`);
    const box = await clutch.boundingBox();
    if (!box) throw new Error('clutch has no box');
    const x = box.x + box.width / 2;
    await page.mouse.move(x, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, box.y + box.height / 2 + 30, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(800);
    const dragged = await clutch.getAttribute('aria-label');
    check('a drag down closes it', dragged === before, `${dragged}`);
    await goToStation(page, 'port');
    await page.waitForTimeout(600);
    check(
      'after the walk the drawing and the tools are in the port block',
      (await shown(page, 'station-drawing-port')) &&
        (await shown(page, 'station-walk-starboard')) &&
        (await inside(page, 'console-block-port', 'real-strip')),
      'wrong',
    );
    await context.close();
  }

  // 5. Nothing rises above the band at Port on the wide console; 5c the strip beside the drawing.
  {
    const query = `${E}&mode=realistic&st=port&sel=rope_vang`;
    const { context, page } = await openPage(desktop, 'm121 band wide port', query, {
      testClock: true,
    });
    await page.waitForTimeout(800);
    const outside = await insideBand(page, 'port', true);
    check(
      'wide port: everything stays inside the band',
      outside.length === 0,
      outside.join(', ') || 'yes',
    );
    const drawing = await boxOf(page, 'station-drawing-port');
    const strip = await boxOf(page, 'real-strip');
    check(
      '5c the strip stands right of the drawing',
      Boolean(drawing && strip && strip.left >= drawing.right - 1),
      JSON.stringify({ drawing, strip }),
    );
    check(
      '5c the starboard block shows its walk button',
      await shown(page, 'station-walk-starboard'),
      'no',
    );
    await context.close();
  }

  // 5b. Narrow Realistic: the walk from the helm folds Wheel and Engine, a tap on a strip walks back.
  {
    const query = `${E}&mode=realistic&st=helm&sel=rope_vang`;
    const { context, page } = await openPage(foldable, 'm121 narrow walk', query, {
      testClock: true,
    });
    await page.waitForTimeout(800);
    check(
      'at the helm: a walk button, no drawing',
      (await shown(page, 'station-walk-port')) && !(await shown(page, 'station-drawing-port')),
      'wrong',
    );
    const wheelBefore = await boxOf(page, 'console-block-wheel');
    await goToStation(page, 'port');
    await page.waitForTimeout(600);
    const folded = await boxOf(page, 'console-block-wheel');
    check(
      'at Port: the drawing shows, Wheel folds to a strip',
      (await shown(page, 'station-drawing-port')) &&
        (await shown(page, 'wheel-fold')) &&
        Boolean(folded && folded.width <= 48),
      JSON.stringify({ folded: folded?.width, before: wheelBefore?.width }),
    );
    const outsideNarrow = await insideBand(page, 'port', false);
    check(
      'narrow port: nothing stands above the band, the tools column is inside',
      outsideNarrow.length === 0,
      outsideNarrow.join(', ') || 'yes',
    );
    await tid(page, 'wheel-fold').click();
    await waitForWalk(page);
    await page.waitForTimeout(600);
    const after = await boxOf(page, 'console-block-wheel');
    check(
      'a tap on the strip walks back, the wheel is open again',
      Boolean(after && wheelBefore && Math.abs(after.width - wheelBefore.width) <= 2),
      `${after?.width}`,
    );
    await context.close();
  }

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

  // 7b. No clutch chosen yet (PHASE_CONSOLE_SPEC 14.5): the side's lines stand beside the clutches,
  // whole and inside the band, and a click on one chooses its clutch.
  {
    const query = `${E}&mode=realistic&st=port`;
    const { context, page } = await openPage(desktop, 'm121 overview', query, { testClock: true });
    await page.waitForTimeout(800);
    const band = await bandBox(page);
    const boxes = await page.evaluate(() =>
      [...document.querySelectorAll('.overview-tile')]
        .map((node) => node.getBoundingClientRect())
        .filter((box) => box.width > 0)
        .map((box) => ({ h: box.height, b: box.bottom })),
    );
    await page.locator('.overview-tile', { hasText: 'Vang' }).locator('visible=true').click();
    await page.waitForTimeout(200);
    const name =
      (await page.locator('.console-tools-head .control-name').first().innerText()) ?? '';
    check(
      'before a clutch is chosen the lines stand beside it, and a click chooses one',
      boxes.length === 5 &&
        boxes.every((box) => box.h >= 44 && box.b <= band.bottom) &&
        name.includes('Vang') &&
        !(await shown(page, 'station-overview-port')),
      `${JSON.stringify(boxes)} ${name}`,
    );
    await context.close();
  }

  // 7c. A low window (PHASE_CONSOLE_SPEC 14): the drawing's words are still large enough to read and
  // every line of the list shows. One page, two widths: a wide and a narrow console.
  {
    const low = { name: 'low-1366x650', width: 1366, height: 650, layout: 'console' };
    const query = `${E}&mode=realistic&st=port`;
    const { context, page } = await openPage(low, 'm121 low', query, { testClock: true });
    for (const width of [1366, 1024]) {
      await page.setViewportSize({ width, height: 650 });
      await page.realWaitForTimeout(300);
      await page.waitForTimeout(300);
      problems.push(...(await auditPage(page, `m121 low ${width}`)));
      const hidden = await page.evaluate(() => {
        const list = [...document.querySelectorAll('.station-overview')].find(
          (node) => node.getBoundingClientRect().width > 0,
        );
        return list ? list.scrollHeight - list.clientHeight : -1;
      });
      check(`a low window ${width} wide shows every line of the list`, hidden === 0, `${hidden}`);
    }
    await context.close();
  }

  // 8. After M121 (owner): the card header is one short line, the line's state is in its name,
  // a "?" opens the explaining text in a popup, no hand crank with the electric winches, and the
  // dinghy's blocks use the whole width.
  {
    const query = `${E}&mode=realistic&st=port&sel=rope_vang`;
    const { context, page } = await openPage(desktop, 'm121 card', query, { testClock: true });
    await page.waitForTimeout(800);
    const title = await page.evaluate(() => {
      const node = document.querySelector('[data-testid="console-block-port"] .console-title');
      // It stands on its side beside the clutches: one line is its width.
      return node ? node.getBoundingClientRect().width : -1;
    });
    check('the Port header is one line', title > 0 && title <= 24, `${title} px`);
    const name =
      (await page.locator('.console-tools-head .control-name').first().textContent()) ?? '';
    check('the line state is in the name', /Vang.+–.+,/.test(name), name);
    check('no hand crank on the console', !(await shown(page, 'handle-bar')), 'shown');
    check('no practice or hint lines', (await tid(page, 'real-practice').count()) === 0, 'present');
    check(
      'the popup is closed at first',
      (await tid(page, 'console-help-pop').count()) === 0,
      'open',
    );
    await tid(page, 'console-help').click();
    check('? opens the popup', await shown(page, 'console-help-pop'), 'no');
    await tid(page, 'console-help-close').click();
    check('X closes it', (await tid(page, 'console-help-pop').count()) === 0, 'still open');
    await tid(page, 'console-help').click();
    await page.mouse.click(5, 5);
    check('a click outside closes it', (await tid(page, 'console-help-pop').count()) === 0, 'open');
    await tid(page, 'console-help').click();
    await page.keyboard.press('Escape');
    check('Escape closes it', (await tid(page, 'console-help-pop').count()) === 0, 'open');
    await context.close();
  }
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
  void waitForWalk;
}
