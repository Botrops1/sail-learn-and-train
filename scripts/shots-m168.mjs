// M168 (choices remembered, PHASE_LOOK_SPEC section 7): a choice made in the settings is there when
// the app is opened again, for scripts/shots.mjs. The rules are unit tests (remembered.test.ts).
import { openSettings, waitForLink } from './ui.mjs';

export async function liveM168Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M168 ${what}: ${detail}`);
    console.log(`live M168 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const desktop = viewports[2];
  const { context, page } = await openPage(desktop, 'm168 desktop', '?detail=low&held=1&mm=1');
  const base = new URL(page.url());
  const visit = async (query) => {
    await page.goto(`${base.origin}${base.pathname}${query}`);
    await page.getByTestId('settings-button').waitFor();
    await openSettings(page, 'see');
    return page.evaluate(() => ({
      lang: document.documentElement.lang,
      names: document.getElementById('labels-toggle').checked,
      map: document.getElementById('mini-map-toggle').checked,
    }));
  };
  await openSettings(page, 'see');
  await page.locator('label[for="labels-toggle"]').click();
  await page.locator('label[for="mini-map-toggle"]').click();
  await waitForLink(page, ['lb=1', 'mm=0']);

  const plain = await visit('?held=1');
  check('opened again: as chosen', plain.names && !plain.map, JSON.stringify(plain));
  const linked = await visit('?held=1&lb=0&mm=1&lang=de');
  check('a link wins', !linked.names && linked.map && linked.lang === 'de', JSON.stringify(linked));
  await page.reload();
  await page.getByTestId('settings-button').waitFor();
  const link = await waitForLink(page, ['lb=0', 'mm=1', 'lang=de']);
  check('and still after loading it again', true, link);
  const after = await visit('?held=1');
  check(
    'and is not stored',
    after.names && !after.map && after.lang === 'en',
    JSON.stringify(after),
  );
  await context.close();
}
