// M26 (phone layout with a pull-up sheet): scenes and live checks for scripts/shots.mjs
// (PHASE5_SPEC 7.9). Labels contain "m26", so openPage adds nothing: the app opens as it does
// without a link (Sailing, Coastal waves, the clock chip shown), the top area's height is read from the page.
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import { dragHandle, setSheet, viewBottom } from './ui.mjs';

const BOAT = '?m=learn&wd=60&ws=12&cam=side-port'; // the phone's Boat: sailing freely its sheet is a card (M174)

/** Phone size (CI) and wider: the sheet at its three heights. */
export const M26_SCENES = [
  { name: 'sheet-peek', query: BOAT, sheet: 'peek' },
  { name: 'sheet-half', query: BOAT },
  { name: 'sheet-full', query: BOAT, sheet: 'full' },
];

export async function liveM26Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M26 ${what}: ${detail}`);
    console.log(`live M26 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [phone, , desktop] = viewports;
  const landscape = viewports[3];
  const near = (value, target, tolerance = 1) => Math.abs(value - target) <= tolerance;
  const sheetBox = (page) => page.getByTestId('sheet').boundingBox();
  // The full height is the view less the top area and the chip row's 60 px (sheetGeometry.ts).
  // Read from the page: the top area's height changes with the strip and the time bar (M92).
  const fullPx = (page) =>
    page.evaluate(() => {
      const view = document.querySelector('.view');
      const top = parseFloat(view.style.getPropertyValue('--view-top-h')) || 0;
      return Math.round(view.getBoundingClientRect().height - top - 60);
    });
  const heightOf = (page) => page.getByTestId('sheet').getAttribute('data-sheet');
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });

  // 1. Opens at half; the canvas fills the view; the page does not scroll.
  {
    const { context, page } = await openPage(phone, 'm26 half', BOAT);
    await page.waitForTimeout(500);
    const box = await sheetBox(page);
    const canvas = await page.locator('canvas.scene-canvas').boundingBox();
    const scroll = await page.evaluate(() => ({
      w: document.documentElement.scrollWidth - window.innerWidth,
      h: document.documentElement.scrollHeight - window.innerHeight,
    }));
    check('opens at half', (await heightOf(page)) === 'half', await heightOf(page));
    check('half is 422 px', near(box.height, 422), `${box.height}`);
    check('the canvas is 844 px tall', near(canvas.height, 844), `${canvas.height}`);
    check('the page does not scroll', scroll.w <= 0 && scroll.h <= 0, JSON.stringify(scroll));
    await context.close();
  }

  // 2. Taps on the handle: half → full → peek → half.
  {
    const { context, page } = await openPage(phone, 'm26 taps', BOAT);
    const handle = page.getByTestId('sheet-handle');
    const settle = () =>
      page.waitForFunction(
        () =>
          document.querySelector('[data-testid="sheet"]')?.getAttribute('data-sheet-moving') ===
          'false',
      );
    await handle.click();
    await settle();
    let box = await sheetBox(page);
    const full = await fullPx(page);
    const chips = await page.getByTestId('view-bottom').boundingBox();
    check(
      'half → full',
      (await heightOf(page)) === 'full' && near(box.height, full),
      `${box.height} (full ${full})`,
    );
    check(
      'full: the sheet starts at or below the chip row',
      box.y >= chips.y + chips.height - 1,
      `sheet top ${box.y}, chip row bottom ${chips.y + chips.height}`,
    );
    await handle.click();
    await settle();
    box = await sheetBox(page);
    const visibility = await page
      .locator('.panel-body')
      .evaluate((body) => getComputedStyle(body).visibility);
    check(
      'full → peek',
      (await heightOf(page)) === 'peek' && near(box.height, 188),
      `${box.height}`,
    );
    check('at peek the panel body is hidden', visibility === 'hidden', visibility);
    await handle.click();
    await settle();
    box = await sheetBox(page);
    check(
      'peek → half',
      (await heightOf(page)) === 'half' && near(box.height, 422),
      `${box.height}`,
    );
    await context.close();
  }

  // 3. Drags: slow past halfway, a fling, and a short slow drag that falls back.
  {
    const { context, page } = await openPage(phone, 'm26 drag', BOAT);
    await dragHandle(page, -190, 12, 50);
    check('drag up 190 px slowly → full', (await heightOf(page)) === 'full', await heightOf(page));
    await dragHandle(page, 120, 6, 0);
    check('a fling down from full → half', (await heightOf(page)) === 'half', await heightOf(page));
    await dragHandle(page, 50, 12, 50);
    check('drag down 50 px slowly → half', (await heightOf(page)) === 'half', await heightOf(page));
    await context.close();
  }

  // 4. Keyboard on the handle.
  {
    const { context, page } = await openPage(phone, 'm26 keys', BOAT);
    await page.getByTestId('sheet-handle').focus();
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(400);
    check('ArrowDown → peek', (await heightOf(page)) === 'peek', await heightOf(page));
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(400);
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(400);
    check('ArrowUp twice → full', (await heightOf(page)) === 'full', await heightOf(page));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    check('Enter taps → peek', (await heightOf(page)) === 'peek', await heightOf(page));
    await context.close();
  }

  // 5. Framing: the masthead and the bottom of the keel lie between the top area and the chip
  // row (the whole boat is in view), at peek and at half.
  {
    const { context, page } = await openPage(phone, 'm26 framing', `${BOAT}&debug=1`);
    for (const height of ['peek', 'half']) {
      await setSheet(page, height);
      await page.waitForTimeout(800);
      const points = await page.evaluate(() => ({
        masthead: window.__sailDebug.project(0, 22, 0),
        keel: window.__sailDebug.project(0, -2.4, 0),
        top: document.querySelector('[data-testid="view-top"]').getBoundingClientRect().bottom,
      }));
      const canvas = await page.locator('canvas.scene-canvas').boundingBox();
      const bottom = await viewBottom(page);
      const inside = (point) => canvas.y + point.y > points.top && canvas.y + point.y < bottom;
      check(
        `the whole boat is framed at ${height}`,
        inside(points.masthead) && inside(points.keel),
        `masthead y ${Math.round(canvas.y + points.masthead.y)}, keel y ${Math.round(canvas.y + points.keel.y)}, free ${Math.round(points.top)}–${Math.round(bottom)}`,
      );
      if (height === 'half') await shot(page, 'live-phone-m26-framing-half');
    }
    await context.close();
  }

  // 8. The console (a computer) has no sheet and no handle; a landscape phone keeps the sheet.
  {
    const { context, page } = await openPage(desktop, 'm26 console', BOAT);
    const handle = await page.getByTestId('sheet-handle').isHidden();
    const sheet = await page.getByTestId('sheet').isHidden();
    const band = await page.getByTestId('console').isVisible();
    check(
      `console layout ${desktop.name}`,
      handle && sheet && band,
      `handle hidden ${handle}, sheet hidden ${sheet}, console ${band}`,
    );
    await context.close();
  }
  {
    const { context, page } = await openPage(landscape, 'm26 landscape', BOAT);
    const layout = await page.evaluate(() => document.documentElement.dataset.layout);
    const handle = await page.getByTestId('sheet-handle').isVisible();
    check(
      `phone layout ${landscape.name}`,
      layout === 'stacked' && handle,
      `layout ${layout}, handle ${handle}`,
    );
    await context.close();
  }

  // 9. Rotation: full, sideways, back → full.
  {
    const { context, page } = await openPage(phone, 'm26 rotate', BOAT);
    await setSheet(page, 'full');
    const layoutIs = (layout) =>
      page.waitForFunction((wanted) => document.documentElement.dataset.layout === wanted, layout);
    await page.setViewportSize({ width: 844, height: 390 });
    await layoutIs('stacked');
    const side = await page.evaluate(() => document.documentElement.dataset.layout);
    await page.setViewportSize({ width: 390, height: 844 });
    await layoutIs('stacked');
    await page.waitForTimeout(400);
    const box = await sheetBox(page);
    const full = await fullPx(page);
    check(
      'rotating away and back keeps full',
      side === 'stacked' && (await heightOf(page)) === 'full' && near(box.height, full),
      `${side}, ${await heightOf(page)}, ${box.height} (full ${full})`,
    );
    await context.close();
  }

  // 10. Accessibility audit at each height.
  {
    const { context, page } = await openPage(phone, 'm26 audit', BOAT);
    for (const height of ['peek', 'half', 'full']) {
      await setSheet(page, height);
      problems.push(...(await auditPage(page, `m26 sheet ${height}`)));
    }
    await context.close();
  }

  // 11. Frame times (reported only; the owner checks the phone).
  {
    const { context, page } = await openPage(
      phone,
      'm26 frames',
      '?debug=1&wd=60&ws=20&wm=gusty&detail=low',
    );
    for (const height of ['peek', 'half']) {
      await setSheet(page, height);
      await page.waitForTimeout(3000);
      const overlay = (await page.getByTestId('debug-overlay').innerText()).replace(/\s+/g, ' ');
      console.log(`live M26 frame figures at ${height} (reported only): ${overlay.slice(0, 160)}`);
    }
    await context.close();
  }

  // 12. Reduced motion: the change is immediate.
  {
    const { context, page } = await openPage(phone, 'm26 reduced', BOAT);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByTestId('sheet-handle').click();
    await page.waitForTimeout(50);
    const moving = await page.getByTestId('sheet').getAttribute('data-sheet-moving');
    const box = await sheetBox(page);
    const full = await fullPx(page);
    check(
      'reduced motion: no animation',
      (await heightOf(page)) === 'full' && moving === 'false' && near(box.height, full),
      `${await heightOf(page)}, moving ${moving}, ${box.height} (full ${full})`,
    );
    await context.close();
  }
}
