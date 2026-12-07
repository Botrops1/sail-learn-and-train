// M125 (Choose the area, real map, PHASE_REAL_AREA_SPEC 6.9): one scene and live checks for
// scripts/shots.mjs, new group m125 (M126–M129 join it). On the phone with touch: Settings →
// Area switches to the real map and back; the depth sounder and the Place section follow the
// area. The formulas (depth, coast index, places, link keys) are unit tests.
import path from 'node:path';
import { closeSettings, openSettings, showSection, showTab, waitForLink } from './ui.mjs';

export const M125_SCENES = [{ name: 'map', query: '?ar=trogir&cam=map&debug=1' }];

export async function liveM125Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M125 ${what}: ${detail}`);
    console.log(`live M125 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const phone = viewports.find((v) => v.name.startsWith('phone-390')) ?? viewports[0];
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });
  const depthShown = async (page) => {
    const text = await page.getByTestId('strip-depth').innerText();
    return Number((text.match(/-?\d+(\.\d+)?/) ?? ['NaN'])[0]);
  };
  /** Waits (app time) for the sounder to show a number in the band. */
  const waitDepth = async (page, min, max) => {
    let metres = NaN;
    for (let i = 0; i < 40; i += 1) {
      if (await page.getByTestId('strip-depth').isVisible()) {
        metres = await depthShown(page);
        if (metres >= min && metres <= max) break;
      }
      await page.waitForTimeout(100);
    }
    return metres;
  };

  // 1. The map scene's draw order has the coast (the scene's picture is the scene shot).
  {
    const { context, page } = await openPage(phone, 'm125 map', '?ar=trogir&cam=map&debug=1');
    await page.waitForTimeout(500);
    const order = await page.evaluate(() => window.__sailMap?.drawOrder() ?? []);
    check('1: the map draws the coast after the seabed', order.includes('coast'), order.join(','));
    await context.close();
  }

  // 2. Settings → Area on the phone: to the real map, the sounder, the places, and back.
  {
    const { context, page } = await openPage(phone, 'm125 switch', '?wd=60&ws=8', {
      testClock: true,
    });
    await page.waitForTimeout(500);
    await openSettings(page);
    const select = page.getByTestId('area-select');
    check(
      '2: the area select shows the Adriatic',
      (await select.inputValue()) === 'adriatic' &&
        (await page.getByTestId('area-hint').innerText()).includes('Practice waters'),
      await select.inputValue(),
    );
    await Promise.all([page.waitForEvent('load'), select.selectOption('trogir')]);
    await page.waitForTimeout(800);
    const link = await waitForLink(page, ['ar=trogir']);
    check('2: the link has ar=trogir after the reload', link.includes('ar=trogir'), link);
    await closeSettings(page);
    const start = await waitDepth(page, 3.4, 7);
    check('2: the sounder shows 3.4–7 m at Trogir', start >= 3.4 && start <= 7, String(start));
    await showSection(page, 'place');
    const places = await page.locator('[data-testid="place-choice"] button').count();
    check('2: the Place section lists four places', places === 4, String(places));
    await shot(page, 'phone-trogir-places');
    await page.getByTestId('place-channel').tap();
    const deep = await waitDepth(page, 50, 200);
    check('2: Split channel: the sounder shows more than 50 m', deep > 50, String(deep));
    await openSettings(page);
    await Promise.all([
      page.waitForEvent('load'),
      page.getByTestId('area-select').selectOption('adriatic'),
    ]);
    await page.waitForTimeout(800);
    const back = await page.evaluate(() => window.location.search);
    check('2: back in the Adriatic: no ar in the link', !back.includes('ar='), back);
    await context.close();
  }

  // 3. The real area offers no Exercise; About shows the map credits.
  {
    const { context, page } = await openPage(phone, 'm125 no exercise', '?ar=trogir');
    await page.waitForTimeout(500);
    // On the phone the mode picker is the Mode tab.
    await showTab(page, 'mode');
    await page.getByTestId('activity-choice-sail').waitFor({ state: 'visible' });
    const exercise = await page.getByTestId('activity-choice-exercise').count();
    check('3: the mode picker offers no Exercise', exercise === 0, String(exercise));
    await openSettings(page);
    const credits = page.getByTestId('area-credits');
    const text = (await credits.count()) > 0 ? await credits.innerText() : '';
    check(
      '3: About shows the map credits',
      text.includes('OpenStreetMap') && text.includes('not for navigation'),
      text.slice(0, 80),
    );
    await context.close();
  }
}
