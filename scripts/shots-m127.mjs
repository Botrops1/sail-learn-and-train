// M127 (Touching land and the bottom, PHASE_REAL_AREA_SPEC 8.5): a live check that joins group
// m125. The contact and grounding formulas are unit tests (tests/realCoast.test.ts); here only the
// run in the app: full ahead north from the Trogir start until a contact shows in the alerts.
export async function liveM127Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M127 ${what}: ${detail}`);
    console.log(`live M127 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const phone = viewports.find((v) => v.name.startsWith('phone-390')) ?? viewports[0];
  const kinds = async (page) => {
    // The list is in the page only while the Attention card is open.
    if (!(await page.getByTestId('alert-centre').isVisible())) {
      await page.getByTestId('alert-chip').click();
    }
    return page.evaluate(() =>
      [...document.querySelectorAll('[data-testid="alert-item"]')].map((n) =>
        n.getAttribute('data-kind'),
      ),
    );
  };
  const { context, page } = await openPage(
    phone,
    'm127 aground',
    '?ar=trogir&hdg=0&eng=1&lv=100&ws=0',
    { testClock: true },
  );
  let at = 0;
  let found = false;
  for (; at < 120 && !found; at += 10) {
    await page.waitForTimeout(10000);
    found = (await kinds(page)).includes('contact');
  }
  check('motoring north from Trogir, a contact report within 120 s', found, `after ${at} s`);
  await context.close();
}
