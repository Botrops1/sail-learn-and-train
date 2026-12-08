// M128 (Buoys, beacons and lights, PHASE_REAL_AREA_SPEC 9.6): a night scene and a live tap that
// join group m125. The lights' rhythms, the entries and the data are unit tests.
import path from 'node:path';

export const M128_SCENES = [
  {
    name: 'night',
    query: '?ar=trogir&pe=300&pn=-45&hdg=90&clk=202606012200&cam=side-port',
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
    '?ar=trogir&pe=300&pn=-45&hdg=90&clk=202606011200&debug=1',
  );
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
}
