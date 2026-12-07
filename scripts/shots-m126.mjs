// M126 (Real land and sea bottom in 3D, PHASE_REAL_AREA_SPEC 7.4): scenes and live checks that
// join group m125. The horizon's formula is a unit test; here only what a browser shows.
export const M126_SCENES = [
  { name: 'trogir', query: '?ar=trogir&clk=202606011200&cam=side-port' },
  { name: 'channel', query: '?ar=trogir&pl=channel&clk=202606011200&cam=side-port' },
];

export async function liveM126Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M126 ${what}: ${detail}`);
    console.log(`live M126 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const phone = viewports.find((v) => v.name.startsWith('phone-390')) ?? viewports[0];
  const terrain = (page) => page.evaluate(() => window.__sailDebug.realTerrain());
  const settle = async (page) => {
    await page.waitForTimeout(600);
    return terrain(page);
  };

  {
    const { context, page } = await openPage(phone, 'm126 high', '?ar=trogir&debug=1&detail=high');
    const t = await settle(page);
    check(
      'terrain at High: 40,401 vertices round (0, 0)',
      t?.vertices === 40401 && t.centreE === 0 && t.centreN === 0,
      JSON.stringify(t),
    );
    await context.close();
  }
  {
    const { context, page } = await openPage(
      phone,
      'm126 low',
      '?ar=trogir&debug=1&detail=low&pe=400&pn=0',
    );
    const t = await settle(page);
    check(
      'terrain at Low from (400, 0): 10,201 vertices round (500, 0)',
      t?.vertices === 10201 && t.centreE === 500 && t.centreN === 0,
      JSON.stringify(t),
    );
    await context.close();
  }
  {
    const { context, page } = await openPage(phone, 'm126 adriatic', '?debug=1');
    await page.waitForTimeout(500);
    const t = await terrain(page);
    check('the Adriatic has no real terrain', t === null, JSON.stringify(t));
    await context.close();
  }
}
