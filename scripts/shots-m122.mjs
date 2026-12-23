// M122 (Harbour gear and conditions, PHASE_CONSOLE_SPEC section 10): scenes and live checks for
// scripts/shots.mjs, group m121 (GROUP_ALIASES), on the test clock, in English. Widths are read
// after a real 300 ms wait (the CSS transition runs in real time).
import { auditPage } from './a11y-audit.mjs';
import { holdWindlass, lineAction, pickGear, waitForLink } from './ui.mjs';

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

  /**
   * Every control the harbour card shows is whole inside it with no scrolling, each at least 44 px
   * tall (owner, after M122; PHASE_CONSOLE_SPEC 15). Returns the controls that are not, or the
   * scroll, as a list for the report; empty when all is well.
   */
  const hidden = (page) =>
    page.evaluate(() => {
      const content = document.getElementById('console-harbour-content');
      if (!content || !content.getClientRects().length) return ['no content'];
      const c = content.getBoundingClientRect();
      const out = [];
      if (content.scrollHeight > content.clientHeight + 1)
        out.push(`scrolls ${content.scrollHeight}`);
      for (const node of content.querySelectorAll('button, label.segment')) {
        if (!node.getClientRects().length) continue;
        const n = node.getBoundingClientRect();
        const name = node.dataset.testid ?? node.textContent.trim();
        if (
          n.top < c.top - 1 ||
          n.bottom > c.bottom + 1 ||
          n.left < c.left - 1 ||
          n.right > c.right + 1
        )
          out.push(`${name} outside`);
        if (n.height < 43.5) out.push(`${name} ${n.height} px`);
      }
      return out;
    });
  /** Chooses each part on the drawing in turn: its controls all show. */
  const allShown = async (page, what, parts) => {
    const out = [];
    for (const part of parts) {
      await pickGear(page, part);
      await page.waitForTimeout(50);
      out.push(...(await hidden(page)).map((text) => `${part}: ${text}`));
    }
    check(what, out.length === 0, out.join(', ') || 'all shown');
  };
  const MARINA_PARTS = ['sp', 'ss', 'll', 'anchor'];

  // 1 to 3. Unfolded, the wheel, the engine and the thrusters stay; the sail ropes are strips, and
  //    the band keeps its height; a tap on a strip folds the card (PHASE_CONSOLE_SPEC 15). A wide
  //    console, a low window, a narrow console and the foldable.
  for (const [label, size, ropes] of [
    ['wide', null, ['port', 'starboard']],
    ['low window', { width: 1366, height: 650 }, ['port', 'starboard']],
    ['narrow 1100', { width: 1100, height: 800 }, ['port']],
    ['foldable', undefined, ['port']],
  ]) {
    const { context, page } = await openPage(
      size === undefined ? foldable : desktop,
      `m122 ${label}`,
      MARINA,
      { testClock: true },
    );
    if (size) await page.setViewportSize(size);
    await page.waitForTimeout(800);
    const toggle = tid(page, 'harbour-toggle');
    const folded = await block(page, 'harbour');
    const before = await block(page, 'port');
    const low = await box(page, '.console-band');
    check(
      `${label}: folded at the start, 46 px`,
      (await toggle.getAttribute('aria-expanded')) === 'false' && Math.abs(folded.width - 46) < 1.5,
      `${folded.width}`,
    );
    await toggle.click();
    await settle(page);
    const open = await block(page, 'harbour');
    const band = await box(page, '.console-band');
    check(
      `${label}: unfolded inside the band, which keeps its height`,
      open.width > 350 &&
        open.bottom <= band.bottom + 1 &&
        open.top >= band.top - 1 &&
        Math.abs(band.height - low.height) < 1.5,
      `${open.width} wide, band ${low.height} -> ${band.height}`,
    );
    const wheel = await box(page, '.wheel-drawing');
    const lever = await tid(page, 'console-block-engine').locator('.joystick-track').count();
    check(
      `${label}: the wheel, the engine and the thrusters stay`,
      wheel !== null &&
        wheel.width > 90 &&
        lever === 2 &&
        !(await tid(page, 'wheel-fold').isVisible()) &&
        !(await tid(page, 'engine-fold').isVisible()),
      `wheel ${wheel?.width}, ${lever} thrusters`,
    );
    for (const side of ropes) {
      const strip = await block(page, side);
      check(
        `${label}: the ${side} ropes are a strip`,
        Math.abs(strip.width - 46) < 1.5 && (await tid(page, `${side}-fold`).isVisible()),
        `${strip.width}`,
      );
    }
    await allShown(page, `${label}: every harbour control shows without scrolling`, MARINA_PARTS);
    problems.push(...(await auditPage(page, `m122 ${label}`)));
    await tid(page, 'port-fold').click();
    await settle(page);
    const after = await block(page, 'port');
    check(
      `${label}: a tap on the strip folds the harbour gear`,
      Math.abs(after.width - before.width) < 1.5 &&
        (await toggle.getAttribute('aria-expanded')) === 'false',
      `${before.width} -> ${after.width}`,
    );
    await context.close();
  }

  // 3b. Parking with the glow (PHASE_CONSOLE_SPEC 15.3): the fenders, both stern lines, the lazy line;
  //    each is done with the button that glows, and what is let go does not glow again.
  {
    const query = '?pl=marina&m=harbour&pe=2.8&pn=1490.4&hdg=180&bs=0&ws=0&fd=0';
    const { context, page } = await openPage(desktop, 'm122 glow', query, { testClock: true });
    await page.waitForTimeout(800);
    await tid(page, 'harbour-toggle').click();
    await settle(page);
    const glow = () =>
      page.evaluate(() => document.getElementById('console-harbour-content')?.dataset.glow ?? '-');
    const steps = [await glow()];
    await page.locator('.console [data-testid="fenders"] .segments').click();
    await page.waitForTimeout(100);
    steps.push(await glow());
    for (const code of ['sp', 'ss', 'll']) {
      await tid(page, `line-${code}-take`).click();
      await page.waitForTimeout(100);
      steps.push(await glow());
    }
    check(
      'the fenders glow, then the stern lines, then the lazy line',
      steps.join('|') === 'fenders|sp ss|ss|ll|',
      steps.join('|'),
    );
    await lineAction(page, 'sp', 'letGo');
    await page.waitForTimeout(100);
    check('a line let go does not glow again', (await glow()) === '', await glow());
    await tid(page, 'harbour-help').click();
    check('the "?" explains the gear', await tid(page, 'harbour-help-pop').isVisible(), 'popup');
    await context.close();
  }

  // 4. Realistic in the bay, on the foldable (the owner's Fold): the windlass shows when the
  //    block unfolds and works from it, no walk, no scrolling.
  {
    const { context, page } = await openPage(
      foldable,
      'm122 anchor',
      '?pl=bay&mode=realistic&wd=60&ws=8',
      { testClock: true },
    );
    await page.waitForTimeout(800);
    await tid(page, 'harbour-toggle').click();
    await settle(page);
    await allShown(page, 'Realistic bay: every harbour control shows without scrolling', [
      'bl',
      'sl',
      'anchor',
    ]);
    await holdWindlass(page, 'down', 2000, '');
    await page.waitForTimeout(300);
    const text = (await tid(page, 'chain-counter').textContent()) ?? '';
    const metres = Number.parseFloat(text.replace(',', '.'));
    check('chain goes out in Realistic', metres > 0, text.trim());
    await allShown(page, 'Realistic bay, chain out: every harbour control still shows', ['anchor']);
    await context.close();
  }

  // 5 and 6. The widget, Set up, and the wind following.
  {
    const { context, page } = await openPage(desktop, 'm122 conditions', E, { testClock: true });
    await page.waitForTimeout(800);
    const speed = tid(page, 'conditions-widget-speed');
    const inCard = await page.evaluate(() =>
      Boolean(
        document.querySelector(
          '[data-testid="instrument-strip"] [data-testid="conditions-widget"]',
        ),
      ),
    );
    const at = await box(page, '[data-testid="conditions-widget"]');
    check(
      'the compass is in the instrument card, top left',
      inCard && at && at.left < 480 && at.top < 160,
      `${at?.left},${at?.top}`,
    );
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
