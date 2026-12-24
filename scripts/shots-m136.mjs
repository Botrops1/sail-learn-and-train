// M136 (Lines beside their winch, PHASE_CONSOLE_SPEC section 16): scenes and live checks for
// scripts/shots.mjs, group m121 (GROUP_ALIASES), on the test clock, in English. What the text line
// says is a unit test (tests/stationSay.test.ts); here only the real page: the columns, every
// gesture of the station card with the mouse, a finger and the keyboard, and the walk between sides.
import { auditPage } from './a11y-audit.mjs';
import { goToStation, waitForLink, waitForWalk } from './ui.mjs';

const J = '?mode=realistic&wd=60&ws=14&ms=30&mf=100&co=a5&wsb=a5.3.t';
const SHEET = `${J}&st=starboard&sel=rope_jib_sheet`;
const DESKTOP = 'desktop-1440x900';
const FOLD6 = 'fold6-904x840';

export const M136_SCENES = [
  { name: 'starboard', query: SHEET },
  { name: 'port', query: `${J}&st=port&sel=rope_vang` },
  { name: 'helm', query: `${J}&st=helm` },
].map((scene) => ({ ...scene, waitMs: 2500, viewports: [DESKTOP, FOLD6], ciSize: DESKTOP }));

export async function liveM136Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M136 ${what}: ${detail}`);
    console.log(`live M136 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const desktop = viewports.find((v) => v.name === DESKTOP);
  const foldable = viewports.find((v) => v.name === 'foldable-820x1000');
  const tid = (page, id) => page.getByTestId(id);
  const shown = (page, id) => tid(page, id).isVisible();
  const text = async (page, id) => ((await tid(page, id).textContent()) ?? '').trim();
  const width = async (page, id) => (await tid(page, id).boundingBox())?.width ?? 0;
  const rows = (page, id) => tid(page, id).locator('.card-line').count();
  const clutch = (page, key) => page.locator(`.card-switch[data-key="${key}"]`);
  const openNow = (page, key) =>
    clutch(page, key).evaluate((node) => node.classList.contains('is-open'));
  const param = (page, name) =>
    page.evaluate((key) => Number(new URLSearchParams(location.search).get(key) ?? NaN), name);
  /** Holds a button with the mouse for `ms` of app time; what the text line said meanwhile. */
  const hold = async (page, id, ms) => {
    const box = await tid(page, id).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    const said = await text(page, 'station-say');
    const during = await tid(page, id).boundingBox();
    await page.mouse.up();
    await page.waitForTimeout(700);
    return { said, moved: Math.hypot(during.x - box.x, during.y - box.y) };
  };

  {
    const { context, page } = await openPage(desktop, 'm136 starboard', SHEET, {
      testClock: true,
    });
    await page.waitForTimeout(800);
    // The band's columns ease in real time (a CSS transition).
    await page.realWaitForTimeout(400);

    // 1. The columns.
    const widths = {
      starboard: await width(page, 'console-block-starboard'),
      wheel: await width(page, 'console-block-wheel'),
      engine: await width(page, 'console-block-engine'),
    };
    check(
      '1: the card is 450 px wide, Wheel and Engine are open',
      Math.abs(widths.starboard - 450) <= 2 && widths.wheel > 340 && widths.engine > 340,
      JSON.stringify(widths),
    );
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll('[data-testid="console-block-port"] *')]
        .filter((node) => node.childElementCount === 0 && node.clientWidth > 0)
        .filter((node) => node.scrollWidth > node.clientWidth)
        .map((node) => node.textContent),
    );
    check(
      '1: Port shows its lines whole and its walk button; the Wheel has the way to the helm',
      cut.length === 0 &&
        (await shown(page, 'away-list-port')) &&
        (await shown(page, 'station-walk-port')) &&
        (await shown(page, 'helm-go')),
      cut.join(', ') || 'whole',
    );

    // 2. The jib sheet out and in again, with the winch.
    const start = await param(page, 'js');
    const refused = await hold(page, 'act-ease', 300);
    check(
      '2: Ease with the line in the self-tailer says why not',
      refused.said === 'Free the self-tailer first.',
      refused.said,
    );
    await tid(page, 'act-jaw').click();
    await hold(page, 'act-ease', 2500);
    const eased = await param(page, 'js');
    check('2: Ease lets the sheet out', eased > (Number.isNaN(start) ? 0 : start), `${eased}`);
    await tid(page, 'act-jaw').click();
    const hauled = await hold(page, 'act-button', 2500);
    const after = await param(page, 'js');
    check('2: Winch in takes it in', after < eased, `${eased} -> ${after}, ${hauled.said}`);
    check('2: the button stays under the finger', hauled.moved <= 1, `${hauled.moved}`);

    // 3. The switches, and the line that nothing holds.
    await clutch(page, 'a1').click();
    await page.waitForTimeout(100);
    const chosen = await tid(page, 'station-line-a1').getAttribute('aria-pressed');
    check(
      '3: a tap on a switch opens the clutch and chooses the line',
      (await openNow(page, 'a1')) && chosen === 'true',
      `${chosen}`,
    );
    const lever = await clutch(page, 'a1').boundingBox();
    await page.mouse.move(lever.x + 22, lever.y + 10);
    await page.mouse.down();
    await page.mouse.move(lever.x + 22, lever.y + 40, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    check('3: a drag down closes it', !(await openNow(page, 'a1')), 'open');
    await clutch(page, 'a1').press('ArrowUp');
    const up = await openNow(page, 'a1');
    await clutch(page, 'a1').press('ArrowDown');
    check('3: the arrow keys work it too', up && !(await openNow(page, 'a1')), `${up}`);
    // Nothing holds a loaded sheet for long: it is all out within half a second of app time.
    await tid(page, 'act-winch').click();
    await page.waitForTimeout(100);
    const runs = await text(page, 'station-say');
    check('3: off the winch the jib sheet runs out', runs === 'Jib sheet runs out!', runs);
    await clutch(page, 'a5').click();
    await page.waitForTimeout(100);
    const stopped = await text(page, 'station-say');
    check(
      '3: its switch stops it',
      !(await openNow(page, 'a5')) && stopped.startsWith('Stopped'),
      stopped,
    );

    // The "?" begins with what the line does now (16.2).
    await tid(page, 'console-help').click();
    const help = await page.getByTestId('console-help-pop').innerText();
    check('3: the "?" begins with the line now', /^\W*Now\n+Clutch closed/.test(help), help);
    await tid(page, 'console-help-close').click();

    // 4. The walk to the other side, and to the helm.
    await goToStation(page, 'port');
    await page.waitForTimeout(300);
    check(
      '4: at Port the card has its five lines; Starboard has its walk button',
      (await rows(page, 'station-drawing-port')) === 5 &&
        (await tid(page, 'console-block-port').getByTestId('station-winch').isVisible()) &&
        (await shown(page, 'station-walk-starboard')),
      `${await rows(page, 'station-drawing-port')} rows`,
    );

    // 5. Every size of the console, at Port.
    for (const [w, h] of [
      [1440, 900],
      [1366, 650],
      [1024, 768],
      [904, 840],
      [820, 1000],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.realWaitForTimeout(400);
      await page.waitForTimeout(300);
      const wrong = await page.evaluate(() => {
        const block = document.querySelector('[data-testid="console-block-port"]');
        const edge = block.getBoundingClientRect();
        const outside = [...block.querySelectorAll('.station-card button')]
          .map((node) => [node, node.getBoundingClientRect()])
          .filter(([, box]) => box.width > 0)
          .filter(
            ([, box]) =>
              box.left < edge.left ||
              box.right > edge.right ||
              box.top < edge.top ||
              box.bottom > edge.bottom,
          )
          .map(([node]) => node.dataset.testid ?? node.dataset.key);
        const list = block.querySelector('.card-lines');
        if (list.scrollHeight > list.clientHeight) outside.push('the rows scroll');
        return outside;
      });
      check(`5: ${w}x${h}: the whole card shows`, wrong.length === 0, wrong.join(', ') || 'yes');
      problems.push(...(await auditPage(page, `m136 ${w}x${h}`)));
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.realWaitForTimeout(400);
    await tid(page, 'helm-go').click();
    await waitForWalk(page);
    check(
      '4: Go to the helm walks there; both sides show their lines',
      (await shown(page, 'away-list-port')) &&
        (await shown(page, 'away-list-starboard')) &&
        !(await shown(page, 'helm-layer')),
      'wrong',
    );
    await context.close();
  }

  // 6. A finger on a tablet.
  {
    const { context, page } = await openPage(
      foldable,
      'm136 finger',
      `${J}&st=port&sel=rope_vang&vg=60&wp=b5.4.t`,
      { testClock: true, touch: true },
    );
    await page.waitForTimeout(800);
    await page.realWaitForTimeout(400);
    const before = await param(page, 'vg');
    const box = await tid(page, 'act-button').boundingBox();
    const cdp = await context.newCDPSession(page);
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await page.waitForTimeout(1000);
    const still = await page.evaluate(
      () => window.scrollY === 0 && (window.getSelection()?.toString() ?? '') === '',
    );
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await waitForLink(page, [], [`vg=${before}`]);
    const after = await param(page, 'vg');
    check(
      '6: a finger held on Winch in takes the vang in',
      after < before,
      `${before} -> ${after}`,
    );
    check('6: nothing scrolls and no text is selected', still, `${still}`);
    await context.close();
  }
}
