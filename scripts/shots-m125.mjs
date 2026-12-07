// M125 (Choose the area, real map, PHASE_REAL_AREA_SPEC section 6.9): the scene and live checks of
// group m125 for scripts/shots.mjs. The real area's map draws the coast; on a phone, Settings →
// Area switches to Trogir and back (the link's `ar`, the depth sounder, the four places, the Split
// channel's depth); a real-area link offers no Exercise and About shows the map credits.
import { openSettings, setMode, showSection, showTab } from './ui.mjs';

export const M125_SCENES = [{ name: 'map', query: '?ar=trogir&cam=map&debug=1', waitMs: 3000 }];

export async function liveM125Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M125 ${what}: ${detail}`);
    console.log(`live M125 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [phone] = viewports;
  const canvasReady = (page) =>
    page.waitForSelector('canvas.scene-canvas', { state: 'attached', timeout: 30_000 });
  /** The sounder's number, or NaN while it is hidden. */
  const depth = async (page) => {
    const cell = page.getByTestId('strip-depth');
    if (!(await cell.isVisible())) return NaN;
    return Number(/-?\d+(\.\d+)?/.exec(await cell.innerText())?.[0] ?? NaN);
  };
  /** Waits (app time) until the sounder shows a number. */
  const settledDepth = async (page) => {
    for (let i = 0; i < 40; i += 1) {
      const d = await depth(page);
      if (Number.isFinite(d)) return d;
      await page.waitForTimeout(100);
    }
    return NaN;
  };
  const reloadTo = async (page, has) => {
    try {
      await page.waitForURL((url) => has(url.search), { timeout: 20_000 });
    } catch {
      // Reported by the check below.
    }
    await page.waitForLoadState('networkidle');
    await canvasReady(page);
    return page.url();
  };

  // 1. The map draws the coast (scene m125-map shows it at every size).
  {
    const { context, page } = await openPage(phone, 'm125 map', '?ar=trogir&cam=map&debug=1');
    await page.waitForFunction(() => window.__sailMap?.drawOrder().length > 0, null, {
      timeout: 30_000,
    });
    const order = await page.evaluate(() => window.__sailMap.drawOrder());
    check(
      '1: the map draws the coast right after the seabed',
      order.indexOf('coast') === order.indexOf('seabed') + 1,
      order.join(','),
    );
    await context.close();
  }

  // 2. Settings → Area on a phone (touch): to Trogir, the sounder, the places, the channel; back.
  {
    const { context, page } = await openPage(phone, 'm125 switch', '?wd=60&ws=8', {
      testClock: true,
    });
    await canvasReady(page);
    await openSettings(page);
    const selected = await page.getByTestId('area-select').inputValue();
    check('2: the area select shows the Adriatic', selected === 'adriatic', selected);
    await page.getByTestId('area-select').selectOption('trogir');
    const link = await reloadTo(page, (s) => s.includes('ar=trogir'));
    check('2: after the reload the link has ar=trogir', link.includes('ar=trogir'), link);
    await showTab(page, 'controls');
    const start = await settledDepth(page);
    check('2: the sounder at the Trogir start reads 3.4–7 m', start >= 3.4 && start <= 7, start);
    await showSection(page, 'place');
    const places = await page
      .getByTestId('place-choice')
      .locator('button')
      .evaluateAll((buttons) => buttons.map((b) => b.dataset.testid));
    check(
      '2: the Place section lists the four places',
      places.join(',') === 'place-trogir,place-channel,place-saldun,place-necujam',
      places.join(','),
    );
    await page.getByTestId('place-channel').tap();
    await page.waitForTimeout(500);
    await showTab(page, 'controls');
    const channel = await settledDepth(page);
    check('2: in the Split channel the sounder reads more than 50 m', channel > 50, channel);
    await openSettings(page);
    await page.getByTestId('area-select').selectOption('adriatic');
    const back = await reloadTo(page, (s) => !s.includes('ar='));
    check('2: back in the Adriatic the link has no ar', !back.includes('ar='), back);
    await context.close();
  }

  // 3. A real-area link: no Exercise in the mode picker; About shows the credits.
  {
    const { context, page } = await openPage(phone, 'm125 link', '?ar=trogir');
    await canvasReady(page);
    await setMode(page, 'easy');
    const exercise = await page.getByTestId('activity-choice-exercise').count();
    check('3: the mode picker offers no Exercise', exercise === 0, `${exercise} choice(s)`);
    await openSettings(page);
    const credits = page.getByTestId('area-credits');
    await credits.scrollIntoViewIfNeeded();
    const text = (await credits.count()) > 0 ? await credits.innerText() : '';
    check(
      '3: About shows the map credits',
      text.includes('OpenStreetMap') && text.includes('EMODnet'),
      text.slice(0, 80),
    );
    await context.close();
  }
}
