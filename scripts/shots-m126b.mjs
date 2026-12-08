// M126b (Buildings, trees and stones on land, PHASE_REAL_AREA_SPEC 7b.5): scenes and live checks
// that join group m125. The placement rules are unit tests; here only what a browser shows.
export const M126B_SCENES = [
  {
    name: 'trogir-town',
    query: '?ar=trogir&clk=202606011200&pe=600&pn=-60&hdg=90&cam=side-port',
  },
  { name: 'saldun', query: '?ar=trogir&pe=605&pn=-2193&hdg=77&clk=202606011200&cam=side-port' },
];

export async function liveM126bChecks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M126b ${what}: ${detail}`);
    console.log(`live M126b ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const phone = viewports.find((v) => v.name.startsWith('phone-390')) ?? viewports[0];
  const counts = async (query) => {
    const { context, page } = await openPage(phone, 'm126b', query);
    await page.waitForTimeout(600);
    const c = await page.evaluate(() => window.__sailDebug.landObjects());
    await context.close();
    return c;
  };

  const high = await counts('?ar=trogir&debug=1&detail=high');
  check(
    'Trogir at High: buildings, trees, bushes and stones',
    !!high && high.buildings > 0 && high.trees > 0 && high.bushes > 0 && high.stones > 0,
    JSON.stringify(high),
  );
  const low = await counts('?ar=trogir&debug=1&detail=low');
  check(
    'fewer plants at Low than at High, the same buildings',
    !!low &&
      !!high &&
      low.trees + low.bushes < high.trees + high.bushes &&
      low.buildings === high.buildings,
    JSON.stringify(low),
  );
  const adriatic = await counts('?debug=1');
  check('the Adriatic has no land objects', adriatic === null, JSON.stringify(adriatic));
}
