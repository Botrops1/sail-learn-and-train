// M122 (Harbour gear and conditions, PHASE_CONSOLE_SPEC section 10): scenes and live checks for
// scripts/shots.mjs, group m121 (GROUP_ALIASES), on the test clock, in English. Widths are read
// after a real 300 ms wait (the CSS transition runs in real time).
import { holdWindlass, waitForLink } from './ui.mjs';

const E = '?wd=60&ws=12&ms=40&js=40&held=1&sea=flat&ap=off&step=5';
const MARINA = '?pl=marina&wd=60&ws=8';
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';

/** Screenshots at the desktop and foldable sizes only (the phone keeps its stacked sections). */
export const M122_SCENES = [
  { name: 'harbour-folded', query: MARINA },
  { name: 'harbour-open', query: MARINA, click: ['harbour-toggle'] },
  { name: 'conditions-open', query: E, click: ['conditions-widget'] },
].map((scene) => ({ ...scene, waitMs: 2500, viewports: [DESKTOP, FOLDABLE] }));

export async function liveM122Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M122 ${what}: ${detail}`);
    console.log(`live M122 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [, foldable, desktop] = viewports;
  const tid = (page, id) => page.getByTestId(id);
  const box = (page, selector) =>
    page.evaluate(
      (s) => document.querySelector(s)?.getBoundingClientRect().toJSON() ?? null,
      selector,
    );
  const block = (page, id) => box(page, `[data-testid="console-block-${id}"]`);
  const settle = (page) => page.realWaitForTimeout(300);

  // 1. Wide console: folded 46 px, unfolded 420 px, the other blocks give way, folded again.
  {
    const { context, page } = await openPage(desktop, 'm122 wide', MARINA, { testClock: true });
    await page.waitForTimeout(800);
    const toggle = tid(page, 'harbour-toggle');
    check(
      'folded at the start',
      (await toggle.getAttribute('aria-expanded')) === 'false' && (await toggle.isVisible()),
      'toggle',
    );
    const folded = await block(page, 'harbour');
    const portBefore = await block(page, 'port');
    check('folded block is 46 px', Math.abs(folded.width - 46) < 1.5, `${folded.width}`);
    await toggle.click();
    await settle(page);
    const open = await block(page, 'harbour');
    const portAfter = await block(page, 'port');
    const inside = (id) =>
      page.evaluate(
        (x) =>
          Boolean(
            document
              .querySelector(`[data-testid="console-block-harbour"] [data-testid="${x}"]`)
              ?.getClientRects().length,
          ),
        id,
      );
    check('unfolded block is 420 px', Math.abs(open.width - 420) < 1.5, `${open.width}`);
    check(
      'fenders and windlass are inside it',
      (await inside('fenders')) && (await inside('windlass-down')),
      'visible',
    );
    check(
      'the port block is narrower',
      portAfter.width < portBefore.width,
      `${portBefore.width} -> ${portAfter.width}`,
    );
    await toggle.click();
    await settle(page);
    const again = await block(page, 'harbour');
    check('folds again to 46 px', Math.abs(again.width - 46) < 1.5, `${again.width}`);
    await context.close();
  }

  // 2. Narrow console (1,000 px and wider): 240 px unfolded, in the band.
  {
    const { context, page } = await openPage(desktop, 'm122 narrow', MARINA, { testClock: true });
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.waitForTimeout(600);
    await tid(page, 'harbour-toggle').click();
    await settle(page);
    const open = await block(page, 'harbour');
    const band = await box(page, '.console-band');
    check(
      'narrow unfolded is 240 px, inside the band',
      Math.abs(open.width - 240) < 1.5 &&
        open.bottom <= band.bottom + 1 &&
        open.top >= band.top - 1,
      `${open.width} wide, top ${open.top}, band ${band.top}-${band.bottom}`,
    );
    await context.close();
  }

  // 3. Foldable: the content rises above the band; the band's blocks keep their widths.
  {
    const { context, page } = await openPage(foldable, 'm122 foldable', MARINA, {
      testClock: true,
    });
    await page.waitForTimeout(800);
    const before = await block(page, 'port');
    await tid(page, 'harbour-toggle').click();
    await settle(page);
    const content = await box(page, '#console-harbour-content');
    const band = await box(page, '.console-band');
    const after = await block(page, 'port');
    check(
      'content stands above the band',
      content && content.bottom <= band.top + 1 && content.height > 100,
      `content bottom ${content?.bottom}, band top ${band.top}`,
    );
    check(
      'the band keeps its widths',
      Math.abs(before.width - after.width) < 1.5,
      `${before.width} -> ${after.width}`,
    );
    await context.close();
  }

  // 4. Realistic in the bay: the windlass works from the block, no walk.
  {
    const { context, page } = await openPage(
      desktop,
      'm122 anchor',
      '?pl=bay&mode=realistic&wd=60&ws=8',
      { testClock: true },
    );
    await page.waitForTimeout(800);
    await tid(page, 'harbour-toggle').click();
    await settle(page);
    await holdWindlass(page, 'down', 2000, '');
    await page.waitForTimeout(300);
    const text = (await tid(page, 'chain-counter').textContent()) ?? '';
    const metres = Number.parseFloat(text.replace(',', '.'));
    check('chain goes out in Realistic', metres > 0, text.trim());
    await context.close();
  }

  // 5 and 6. The widget, Set up, and the wind following.
  {
    const { context, page } = await openPage(desktop, 'm122 conditions', E, { testClock: true });
    await page.waitForTimeout(800);
    const speed = tid(page, 'conditions-widget-speed');
    check('widget reads 12 kn', ((await speed.textContent()) ?? '').trim() === '12 kn', 'text');
    await tid(page, 'conditions-widget').click();
    await page.getByTestId('drawer').waitFor({ state: 'visible' });
    const drawer = await tid(page, 'drawer').getAttribute('data-drawer');
    const inert = () =>
      page.evaluate(() =>
        Boolean(document.querySelector('[data-testid="section-conditions"] [inert]')),
      );
    check(
      'the drawer is Conditions and its body is inert',
      drawer === 'conditions' && (await inert()),
      `${drawer}`,
    );
    await tid(page, 'conditions-setup').click();
    check('Set up frees the body', (await inert()) === false, 'inert');
    await tid(page, 'sea-open').locator('xpath=..').click();
    await waitForLink(page, ['sea=open']);
    check('a wave size works after Set up', true, 'sea=open');
    await tid(page, 'wind-speed').evaluate((node) => {
      node.value = '20';
      node.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForTimeout(600);
    check(
      'the widget follows the wind',
      ((await speed.textContent()) ?? '').trim() === '20 kn',
      ((await speed.textContent()) ?? '').trim(),
    );
    // A focused slider keeps Escape for itself (isTypingTarget): let go of it first.
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const focused = await page.evaluate(() => document.activeElement?.dataset.testid ?? null);
    check('Escape returns the focus to the widget', focused === 'conditions-widget', `${focused}`);
    await tid(page, 'conditions-widget').click();
    await page.getByTestId('drawer').waitFor({ state: 'visible' });
    check(
      'Set up is off again after closing',
      (await tid(page, 'conditions-setup').getAttribute('aria-pressed')) !== 'true',
      'aria-pressed',
    );
    await context.close();
  }
}
