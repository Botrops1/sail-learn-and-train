// M119 (Console shell, PHASE_CONSOLE_SPEC 7.12): scenes and live checks for scripts/shots.mjs, group
// m119, on the test clock, in English. The layout rule and the place table are unit tests
// (tests/layoutMode.test.ts, tests/modes.test.ts, tests/consoleLayout.test.ts); here only the real
// page: the console and its band, the menu and the drawer, the boat's framing above the band, the
// resize between layouts, a finger on a tablet and the phone as before.
import { auditPage } from './a11y-audit.mjs';
import { sectionShown, setMode, showSection, waitForLink } from './ui.mjs';

const E = '?wd=60&ws=12&ms=40&held=1&sea=flat';
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';

/** Screenshots at the desktop and foldable sizes only (the phone is unchanged). */
export const M119_SCENES = [
  { name: 'console-easy', query: E },
  { name: 'console-realistic', query: `${E}&mode=realistic` },
  { name: 'console-drawer', query: E, click: ['menu-learn'] },
].map((scene) => ({ ...scene, waitMs: 2500, viewports: [DESKTOP, FOLDABLE] }));

export async function liveM119Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M119 ${what}: ${detail}`);
    console.log(`live M119 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [phone, foldable, desktop] = viewports;
  const tablet = { name: 'tablet-1024x768', width: 1024, height: 768 };
  const landscape = { name: 'phone-landscape-844x390', width: 844, height: 390 };
  const tid = (page, id) => page.getByTestId(id);
  const visible = (page, id) => tid(page, id).isVisible();
  const drawerNow = (page) =>
    page.evaluate(
      () => document.querySelector('[data-testid="drawer"]:not([hidden])')?.dataset.drawer ?? null,
    );

  // 1. The console at 1440 × 900: layout, band, blocks, and the old arrangement gone.
  {
    const { context, page } = await openPage(desktop, 'm119 console', E, { testClock: true });
    await page.waitForTimeout(500);
    const facts = await page.evaluate(() => {
      const root = document.documentElement.dataset;
      const consoleBox = document.querySelector('[data-testid="console"]')?.getBoundingClientRect();
      const view = document.querySelector('.view, [data-testid="view"]')?.getBoundingClientRect();
      const has = (block, inner) =>
        !!document.querySelector(`[data-testid="console-block-${block}"] [data-testid="${inner}"]`);
      return {
        layout: root.layout,
        size: root.console,
        wide: 'wide' in root,
        bottom: consoleBox?.bottom,
        height: consoleBox?.height,
        viewWidth: view?.width,
        windowH: window.innerHeight,
        wheel: has('wheel', 'wheel-drag'),
        engine: has('engine', 'engine-startstop'),
        trim: [...document.querySelectorAll('[data-testid^="console-block-"]')].some((node) =>
          node.querySelector('[data-testid="trim-row-main"]'),
        ),
      };
    });
    const sheetHidden = !(await visible(page, 'sheet').catch(() => false));
    const leftover = await page
      .locator(
        '[data-testid^="column-chip-"], [data-testid^="column-grip-"], [data-testid="second-column"], [data-testid="layout-menu"], [data-testid^="section-grip-"]',
      )
      .count();
    check(
      'the console: layout, wide, band 240 px at the bottom, blocks filled, trim rows in the Sails drawer, sheet and old controls gone',
      facts.layout === 'console' &&
        facts.size === 'wide' &&
        !facts.wide &&
        Math.abs(facts.bottom - facts.windowH) <= 1 &&
        Math.round(facts.height) === 240 &&
        sheetHidden &&
        facts.viewWidth === 1440 &&
        facts.wheel &&
        facts.engine &&
        !facts.trim &&
        leftover === 0,
      JSON.stringify({ ...facts, sheetHidden, leftover }),
    );
    await context.close();
  }

  // 2. The menu and the drawer: order, open, switch, Escape, status, close.
  {
    const { context, page } = await openPage(desktop, 'm119 menu', E, { testClock: true });
    await page.waitForTimeout(500);
    const items = await page
      .locator('[data-testid^="menu-"]:visible')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
    await tid(page, 'menu-sails').click();
    await tid(page, 'drawer').waitFor({ state: 'visible' });
    const sails = await drawerNow(page);
    await tid(page, 'menu-learn').click();
    const learn = await drawerNow(page);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const afterEscape = await drawerNow(page);
    await tid(page, 'menu-status').click();
    const status = await drawerNow(page);
    await tid(page, 'drawer-close').click();
    await page.waitForTimeout(300);
    const afterClose = await drawerNow(page);
    check(
      'the menu: six items in order (M122: Harbour and Conditions left it; M130: Sail to; M137: Exercises); Sails, Learn, Escape, Status, close',
      items.join() === 'menu-exercises,menu-goal,menu-learn,menu-sails,menu-place,menu-status' &&
        sails === 'sails' &&
        learn === 'learn' &&
        afterEscape === null &&
        status === 'status' &&
        afterClose === null,
      JSON.stringify({ items, sails, learn, afterEscape, status, afterClose }),
    );
    await context.close();
  }

  // 3. showSection: a drawer section opens its drawer; a block section leaves the drawer alone.
  {
    const { context, page } = await openPage(desktop, 'm119 showSection', E, { testClock: true });
    await page.waitForTimeout(500);
    await showSection(page, 'ropes');
    const first = await drawerNow(page);
    const portBox = await tid(page, 'console-block-port').boundingBox();
    const portInView = !!portBox && portBox.y >= 0 && portBox.y + portBox.height <= desktop.height;
    await showSection(page, 'engine');
    const second = await drawerNow(page);
    const engineBox = await tid(page, 'engine-startstop').boundingBox();
    const engineInView =
      !!engineBox && engineBox.y >= 0 && engineBox.y + engineBox.height <= desktop.height;
    check(
      'showSection: ropes (the line blocks) and engine leave the drawer as it was; both blocks are in view',
      first === null && second === null && engineInView && portInView,
      JSON.stringify({ first, second, engineBox, portBox }),
    );
    await context.close();
  }

  // 4. Framing: the boat's masthead and bow sit above the console and the chip row.
  {
    const { context, page } = await openPage(desktop, 'm119 framing', `${E}&debug=1`, {
      testClock: true,
    });
    await page.waitForTimeout(2500);
    const facts = await page.evaluate(() => {
      const canvas = document.querySelector('canvas').getBoundingClientRect();
      const top = (id) =>
        document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect().top;
      const limit = Math.min(top('console'), top('view-bottom'));
      const a = window.__sailDebug.project(0, -2.4, 0);
      const b = window.__sailDebug.project(-7.85, 2.2, 0);
      return { limit, a: canvas.top + a.y, b: canvas.top + b.y };
    });
    check(
      'framing: the boat is above the console and the chip row',
      facts.a < facts.limit && facts.b < facts.limit,
      JSON.stringify(facts),
    );
    await context.close();
  }

  // 5. Exercise mode opens the Exercises drawer.
  {
    const { context, page } = await openPage(desktop, 'm119 exercise', E, { testClock: true });
    await page.waitForTimeout(500);
    await setMode(page, 'exercise');
    await page.waitForTimeout(400);
    const now = await drawerNow(page);
    check('Exercise mode opens the Exercises drawer', now === 'exercises', String(now));
    await context.close();
  }

  // 6. One page through the sizes.
  {
    const { context, page } = await openPage(desktop, 'm119 resize', E, { testClock: true });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const state = () =>
      page.evaluate(() => ({
        layout: document.documentElement.dataset.layout,
        size: document.documentElement.dataset.console ?? null,
      }));
    const steps = [];
    await page.waitForTimeout(400);
    steps.push(await state());
    await page.setViewportSize({ width: foldable.width, height: foldable.height });
    await page.waitForTimeout(500);
    steps.push(await state());
    await page.setViewportSize({ width: landscape.width, height: landscape.height });
    await page.waitForTimeout(500);
    steps.push(await state());
    const stackedShown = {
      sheet: await visible(page, 'sheet'),
      console: await visible(page, 'console'),
    };
    await page.setViewportSize({ width: desktop.width, height: desktop.height });
    await page.waitForTimeout(500);
    steps.push(await state());
    const drawerClosed = (await drawerNow(page)) === null;
    check(
      'resize: console, narrow console, stacked (sheet, no console), console again; drawer closed; no errors',
      steps[0].layout === 'console' &&
        steps[0].size === 'wide' &&
        steps[1].layout === 'console' &&
        steps[1].size === 'narrow' &&
        steps[2].layout === 'stacked' &&
        steps[3].layout === 'console' &&
        stackedShown.sheet &&
        !stackedShown.console &&
        drawerClosed &&
        errors.length === 0,
      JSON.stringify({ steps, stackedShown, drawerClosed, errors }),
    );
    await context.close();
  }

  // 7. A finger on a tablet: the menu and the autopilot's heading button.
  {
    const { context, page } = await openPage(
      tablet,
      'm119 tablet',
      '?wd=60&ws=12&ms=40&sea=flat&ap=off',
      {
        testClock: true,
        touch: true,
      },
    );
    await page.waitForTimeout(500);
    await tid(page, 'menu-learn').tap();
    await tid(page, 'drawer').waitFor({ state: 'visible' });
    const opened = await drawerNow(page);
    await tid(page, 'drawer-close').tap();
    // The steering block scrolls on a tablet: bring the button into view (and let the scroll end), then tap.
    await tid(page, 'autopilot-heading').scrollIntoViewIfNeeded();
    await page.realWaitForTimeout(600); // a smooth scroll runs on real time, not on the test clock
    await tid(page, 'autopilot-heading').tap();
    await page.waitForTimeout(600); // the link is written 300 ms (app time) after the change
    let tapLink = '';
    const linked = await waitForLink(page, [], ['ap=off']).then(
      () => true,
      (error) => {
        tapLink = String(error.message);
        return false;
      },
    );
    check(
      'a tablet tap opens the Learn drawer and turns the autopilot on',
      opened === 'learn' && linked,
      JSON.stringify({ opened, linked, tapLink }),
    );
    await context.close();
  }

  // 8. The phone: no console, no menu; sheet and tabs.
  {
    const { context, page } = await openPage(phone, 'm119 phone', E, { testClock: true });
    await page.waitForTimeout(500);
    const facts = {
      layout: await page.evaluate(() => document.documentElement.dataset.layout),
      console: await visible(page, 'console'),
      menu: await visible(page, 'console-menu'),
      sheet: await visible(page, 'sheet'),
      tabs: await page.locator('[data-testid^="panel-tab-"]').count(),
    };
    await tid(page, 'panel-tab-controls').click();
    const tab = await page
      .locator('[data-testid="panel-tab-controls"]')
      .getAttribute('aria-selected');
    const ropes = await sectionShown(page, 'ropes');
    check(
      'the phone keeps the sheet and tabs; no console, no menu',
      facts.layout === 'stacked' &&
        !facts.console &&
        !facts.menu &&
        facts.sheet &&
        facts.tabs === 5 &&
        tab === 'true' &&
        ropes,
      JSON.stringify({ ...facts, tab, ropes }),
    );
    await context.close();
  }

  // 9. Accessibility of the console with the Learn drawer open.
  {
    const { context, page } = await openPage(desktop, 'm119 a11y', E, { testClock: true });
    await page.waitForTimeout(500);
    await tid(page, 'menu-learn').click();
    await tid(page, 'drawer').waitFor({ state: 'visible' });
    problems.push(...(await auditPage(page, 'm119 a11y console')));
    await context.close();
  }

  // 10. The dinghy: its own section in the engine block; no harbour. The Location item stays,
  // for the area (owner, 2026-12-08, PR #336).
  {
    const { context, page } = await openPage(
      desktop,
      'm119 dinghy',
      '?boat=dinghy&wd=60&ws=8&ms=40&held=1&sea=flat',
      { testClock: true },
    );
    await page.waitForTimeout(500);
    const inside = await page
      .locator('[data-testid="console-block-engine"] [data-testid="section-dinghy"]')
      .count();
    const harbour = await visible(page, 'harbour-toggle');
    const place = await visible(page, 'menu-place');
    check(
      'the dinghy: section-dinghy in the engine block; no harbour item; a Location item',
      inside > 0 && !harbour && place,
      JSON.stringify({ inside, harbour, place }),
    );
    await context.close();
  }

  // 11. An exercise's setup card changes the ropes mode alone: the wheel block follows.
  {
    const { context, page } = await openPage(
      desktop,
      'm119 setup ropes',
      '?m=exercise&ex=set-sails',
      {
        testClock: true,
      },
    );
    await page.waitForTimeout(500);
    await tid(page, 'exercise-ropes-easy').click();
    await page.waitForTimeout(300);
    const easy = await page
      .locator('[data-testid="console-block-wheel"] [data-testid="autopilot"]')
      .count();
    await tid(page, 'exercise-ropes-realistic').click();
    await page.waitForTimeout(300);
    const helm = await page
      .locator('[data-testid="console-block-wheel"] [data-testid="helm-station"]')
      .count();
    check(
      "an exercise's setup card moves the wheel block between the steering and the Helm station",
      easy > 0 && helm > 0,
      JSON.stringify({ easy, helm }),
    );
    await context.close();
  }

  // 12. The button in the chip row (and C) puts the band away: the yacht has the whole window.
  {
    const { context, page } = await openPage(desktop, 'm119 controls away', `${E}&debug=1`, {
      testClock: true,
    });
    await page.waitForTimeout(600);
    const bottom = async (id) => {
      const b = await tid(page, id).boundingBox();
      return b ? b.y + b.height : NaN;
    };
    const distance = () =>
      page.evaluate(() => {
        const { position: p, target: q } = window.__sailDebug.cameraPose();
        return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      });
    const before = { row: await bottom('view-bottom'), away: await distance() };
    await tid(page, 'console-chip').click();
    await page.waitForTimeout(1500);
    const after = { row: await bottom('view-bottom'), away: await distance() };
    check(
      'controls away: the band is gone, the chips stand at the foot, the yacht is bigger',
      !(await visible(page, 'console')) &&
        after.row > before.row + 200 &&
        after.row <= desktop.height &&
        after.away < before.away - 1,
      JSON.stringify({ before, after }),
    );
    await page.keyboard.press('c');
    await page.waitForTimeout(1500);
    const back = { row: await bottom('view-bottom'), away: await distance() };
    check(
      'C brings the controls back',
      (await visible(page, 'console')) &&
        Math.abs(back.row - before.row) < 2 &&
        Math.abs(back.away - before.away) < 0.5,
      JSON.stringify(back),
    );
    await context.close();
  }
}
