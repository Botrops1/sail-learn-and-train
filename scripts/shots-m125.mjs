// M125 (Choose the area, real map, PHASE_REAL_AREA_SPEC 6.9): live checks for
// scripts/shots.mjs, new group m125 (M126–M129 join it). On the phone with touch: Location →
// Area switches to the real map and back; the depth sounder and the places follow the area. The formulas (depth, coast index, places, link keys) are unit tests.
import path from 'node:path';
import { openSettings, showSection, showTab, waitForLink } from './ui.mjs';

export const M125_SCENES = [];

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

  // 1. The map of the real area opens with the coast round the boat in the picture (not on the
  // boat alone), zooms out to the whole area, and its chart gets painted at both scales.
  {
    const { context, page } = await openPage(phone, 'm125 map', '?ar=trogir&cam=map&debug=1');
    const painted = async () => {
      const ready = () =>
        page.evaluate(
          () => window.__sailMap.drawOrder().length > 0 && window.__sailMap.tilesMissing() === 0,
        );
      for (let i = 0; i < 100 && !(await ready()); i += 1) await page.waitForTimeout(100);
      return ready();
    };
    await page.waitForTimeout(500);
    const near = await painted();
    const scale = await page.getByTestId('map-scale').innerText();
    for (let i = 0; i < 4; i += 1) {
      await page.getByTestId('map-zoom-out').tap();
      await page.waitForTimeout(150);
    }
    const far = await painted();
    const order = await page.evaluate(() => window.__sailMap.drawOrder());
    check(
      '1: the map opens on the coast round the boat and is painted there and zoomed out',
      near && far && scale === '200 m' && order[0] === 'chart' && order.includes('mapEdge'),
      `${scale}, close ${near}, far ${far}: ${order.join(',')}`,
    );
    await shot(page, 'phone-map-far');
    await context.close();
    const adriatic = await openPage(phone, 'm125 adriatic map', '?cam=map&debug=1');
    await adriatic.page.waitForTimeout(500);
    const plain = await adriatic.page.evaluate(() => window.__sailMap.drawOrder());
    check('1: the Adriatic map has no map edge', !plain.includes('mapEdge'), plain.join(','));
    await adriatic.context.close();
  }

  // 2. Location → Area on the phone (in Settings until 2026-12-08): to the real map, the sounder,
  // the places, and back. After each reload the Location section is open again.
  {
    const { context, page } = await openPage(phone, 'm125 switch', '?wd=60&ws=8', {
      testClock: true,
    });
    await page.waitForTimeout(500);
    await showSection(page, 'place');
    const select = page.getByTestId('area-select');
    check(
      '2: the area select (Location) shows the Adriatic',
      (await select.inputValue()) === 'adriatic' &&
        (await page.getByTestId('area-hint').innerText()).includes('Practice waters'),
      await select.inputValue(),
    );
    await Promise.all([page.waitForEvent('load'), select.selectOption('trogir')]);
    await page.waitForTimeout(800);
    const link = await waitForLink(page, ['ar=trogir']);
    check('2: the link has ar=trogir after the reload', link.includes('ar=trogir'), link);
    // The app may still be starting. Until its 3D view is there, steps of the test clock take no
    // real time, so counting steps ran out before a slow machine had loaded the page: the limit is
    // real time, and the clock moves on in between.
    let reopened = false;
    const giveUpAt = Date.now() + 30_000;
    while (!reopened && Date.now() < giveUpAt) {
      reopened = await page.getByTestId('area-select').isVisible();
      if (!reopened) {
        await page.waitForTimeout(100);
        await page.realWaitForTimeout(100);
      }
    }
    check('2: the Location section is open again after the reload', reopened, String(reopened));
    const start = await waitDepth(page, 3.4, 7);
    check('2: the sounder shows 3.4–7 m at Trogir', start >= 3.4 && start <= 7, String(start));
    await showSection(page, 'place');
    const places = await page.locator('[data-testid="place-choice"] button').count();
    check('2: the Location section lists five places', places === 5, String(places));
    await shot(page, 'phone-trogir-places');
    await page.getByTestId('place-channel').tap();
    const deep = await waitDepth(page, 50, 200);
    check('2: Split channel: the sounder shows more than 50 m', deep > 50, String(deep));
    await showSection(page, 'place');
    await Promise.all([
      page.waitForEvent('load'),
      page.getByTestId('area-select').selectOption('adriatic'),
    ]);
    await page.waitForTimeout(800);
    const back = await page.evaluate(() => window.location.search);
    check('2: back in the Adriatic: no ar in the link', !back.includes('ar='), back);
    await context.close();
  }

  // 2b. The dinghy (no harbour gear) still has the Location section, with only the area.
  {
    const { context, page } = await openPage(phone, 'm125 dinghy area', '?boat=dinghy');
    await showSection(page, 'place');
    const area = await page.getByTestId('area-select').isVisible();
    const places = await page.getByTestId('place-choice').count();
    check(
      '2b: dinghy: Location shows the area, no places',
      area && places === 0,
      `${area} ${places}`,
    );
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
    await openSettings(page, 'help');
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
