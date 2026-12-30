// M128 (Buoys, beacons and lights, PHASE_REAL_AREA_SPEC 9.6): a night scene and a live tap that
// join group m125. The lights' rhythms, the entries and the data are unit tests.
import { setSheet } from './ui.mjs';
import path from 'node:path';

export const M128_SCENES = [
  {
    name: 'night',
    query: '?ar=trogir&pe=300&pn=-45&hdg=90&clk=202606012200&cam=bow',
    waitMs: 2500,
    viewports: ['phone-390x844', 'desktop-1440x900'],
  },
];

export async function liveM128Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M128 ${what}: ${detail}`);
    console.log(`live M128 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const phone = viewports.find((v) => v.name.startsWith('phone-390')) ?? viewports[0];
  const { context, page } = await openPage(
    phone,
    'm128 tap',
    '?ar=trogir&pe=300&pn=-45&hdg=90&clk=202606011200&cam=bow&debug=1',
  );
  // The sheet low, so that the mark is clear of the top line and the gear.
  await setSheet(page, 'peek');
  await page.waitForTimeout(1500);
  const spot = await page.evaluate(() => window.__sailWater.seamarkScreen('port'));
  check('a port mark is on the screen', spot !== null, JSON.stringify(spot));
  if (spot) {
    const box = await page.locator('canvas.scene-canvas').boundingBox();
    await page.touchscreen.tap(box.x + spot.x, box.y + spot.y);
    await page.waitForTimeout(600);
    const name = await page
      .locator('[data-testid="info-card"] .card-name')
      .first()
      .textContent()
      .catch(() => null);
    check('a tap on it opens "Port-hand mark"', name === 'Port-hand mark', JSON.stringify(name));
    await page.screenshot({ path: path.join(outDir, `${prefix}m128-tap.png`) });
  }
  await context.close();

  // At night the lights flash: some are showing at some moment, none by day.
  const night = await openPage(
    phone,
    'm128 night',
    '?ar=trogir&pe=300&pn=-45&hdg=90&clk=202606012200&cam=bow&debug=1',
    { testClock: true },
  );
  let most = 0;
  for (let i = 0; i < 12; i += 1) {
    await night.page.waitForTimeout(250);
    most = Math.max(most, await night.page.evaluate(() => window.__sailDebug.seamarkLights()));
  }
  check('at night some lights are showing', most > 0, `${most} at most`);
  await night.context.close();
  const day = await openPage(
    phone,
    'm128 day',
    '?ar=trogir&pe=300&pn=-45&hdg=90&clk=202606011200&cam=bow&debug=1',
    { testClock: true },
  );
  await day.page.waitForTimeout(500);
  const byDay = await day.page.evaluate(() => window.__sailDebug.seamarkLights());
  check('by day no light is showing', byDay === 0, `${byDay}`);
  await day.context.close();
}
