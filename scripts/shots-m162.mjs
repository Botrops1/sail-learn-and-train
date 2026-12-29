// M162 (Own window, PHASE_DESKTOP2_SPEC section 11): the field in Settings, and the app opened
// after the web server is gone. On a server and in a browser window of its own, because every
// other check blocks the service worker. The worker's rules are in tests/ownWindow.test.ts.
import { preview } from 'vite';
import { auditPage } from './a11y-audit.mjs';

export async function liveM162Checks({ browser, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M162 ${what}: ${detail}`);
    console.log(`live M162 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const server = await preview({ preview: { port: 4190, strictPort: false }, logLevel: 'warn' });
  const site = server.resolvedUrls.local[0];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => localStorage.setItem('sail-learn.welcome', '1'));
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await page.goto(`${site}?cam=side-port&detail=low&held=1`);
  await page.getByTestId('settings-button').click();
  await page.getByTestId('settings-open-help').click();

  // 1. What the browser itself thinks of the manifest. A test window can never install an app.
  const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
  const wrong = installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito');
  check('the browser can install the app', wrong.length === 0, wrong.join(', ') || 'yes');

  // 2. Without an offer the field says where to look; with one it has the button.
  const button = page.getByTestId('own-window');
  const before = await button.isVisible();
  await page.evaluate(() => {
    const offer = new Event('beforeinstallprompt', { cancelable: true });
    offer.prompt = async () => void (window.__asked = (window.__asked ?? 0) + 1);
    window.dispatchEvent(offer);
  });
  await button.scrollIntoViewIfNeeded();
  problems.push(...(await auditPage(page, 'm162 settings')));
  await button.click();
  const asked = await page.evaluate(() => window.__asked);
  check(
    'the button comes with the browser’s offer, asks once and goes',
    !before && asked === 1 && !(await button.isVisible()),
    `before ${before}, asked ${asked}`,
  );

  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  check(
    'once installed, Settings no longer explains how',
    !(await page.getByTestId('own-window-how').isVisible()),
    'hidden',
  );

  // 3. Saved, then the server goes away: the app opens, also the real area, never opened before.
  const state = page.getByTestId('offline-state');
  await state.filter({ hasText: 'Saved on this device' }).waitFor({ timeout: 60000 });
  const spare = () =>
    page
      .locator('[data-testid="settings-card"] .chip-card-body')
      .evaluate((body) => body.clientHeight - body.scrollHeight);
  const afterwards = await spare();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true }));
  });
  const offered = await spare();
  check(
    'saved, without and with the offer: Help and about does not scroll',
    (await state.isVisible()) && (await button.isVisible()) && afterwards >= 0 && offered >= 0,
    `${afterwards}, ${offered}`,
  );
  await page.close();
  await new Promise((resolve) => {
    server.httpServer.close(resolve);
    server.httpServer.closeAllConnections();
  });
  const away = await context.newPage();
  const errors = [];
  away.on('pageerror', (error) => errors.push(error.message));
  await away.goto(`${site}?ar=trogir&pl=necujam&detail=low&held=1`);
  const opened = await away
    .locator('.console')
    .waitFor({ timeout: 60000 })
    .then(() => true)
    .catch(() => false);
  check(
    'without the server the app opens in the real area',
    opened && errors.length === 0,
    errors.join(', ') || String(opened),
  );
  await context.close();
}
